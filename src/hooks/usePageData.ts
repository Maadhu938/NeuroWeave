import { useCallback, useEffect, useRef, useState } from 'react';
import { auth } from '@/lib/firebase';

type Entry = { data: unknown; at: number };
const entries = new Map<string, Entry>();
let generation = 0;
export function clearPageData() {
  generation++;
  entries.clear();
}
window.addEventListener('neuroweave:updated', event => {
  if ((event as CustomEvent).detail === 'DELETE') return clearPageData();
  generation++;
  for (const entry of entries.values()) entry.at = 0;
});
window.addEventListener('neuroweave:dataCleared', clearPageData);

// Session-only snapshots. Returning to a stale page refreshes it in the background.
export function usePageData<T>(name: string, loader: () => Promise<T>, enabled = true) {
  const key = JSON.stringify([auth.currentUser?.uid, name, new Date().toDateString()]);
  const cachedOnMount = useRef(entries.has(key)).current;
  const [state, setState] = useState(() => ({
    key, data: entries.get(key)?.data as T | undefined, failed: false, fetching: false,
  }));
  const load = useRef(loader);
  load.current = loader;
  const sequence = useRef(0);
  const refresh = useCallback(async (fetchData = load.current): Promise<void> => {
    const id = ++sequence.current;
    const version = generation;
    setState(old => ({ key, data: old.key === key ? old.data : undefined, failed: false, fetching: true }));
    try {
      const data = await fetchData();
      if (id !== sequence.current) return;
      if (version !== generation) {
        if (auth.currentUser && JSON.parse(key)[0] === auth.currentUser.uid) return refresh();
        return;
      }
      entries.set(key, { data, at: Date.now() });
      if (entries.size > 48) entries.delete(entries.keys().next().value!);
      setState({ key, data, failed: false, fetching: false });
    } catch {
      if (id === sequence.current) setState(old => ({ ...old, failed: true, fetching: false }));
    }
  }, [key]);

  useEffect(() => {
    if (!enabled) return;
    const cached = entries.get(key);
    if (!cached || Date.now() - cached.at >= 60000) void refresh();
    else setState({ key, data: cached.data as T, failed: false, fetching: false });
    return () => { sequence.current++; };
  }, [key, enabled, refresh]);
  const data = state.key === key ? state.data : entries.get(key)?.data as T | undefined;
  const failed = state.key === key && state.failed;
  return { data, cachedOnMount, failed, loading: enabled && data === undefined && !failed, fetching: state.fetching, refresh };
}
