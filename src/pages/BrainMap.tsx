import { usePageData } from '@/hooks/usePageData';
import { useEffect, useRef, useState, useCallback } from 'react';
import { motion } from 'motion/react';
import { LottieIcon } from '@/components/AnimatedIcons';
import { Plus, Minus } from '@/components/Symbols';
import { getKnowledgeGraph, deleteKnowledgeNode, type GraphNode } from '@/lib/api';
import { ReviewQuiz } from '@/components/ReviewQuiz';

function getNodeColor(strength: number) {
  return strength >= 85 ? '#30CFFB' : strength >= 70 ? '#FFB800' : '#FF4D6D';
}

interface BrainMapProps {
  query: string;
  setQuery: (query: string) => void;
  onNavigate?: (page: string) => void;
}

export function BrainMap({ query, setQuery, onNavigate }: BrainMapProps) {
  const [selectedId, setSelectedId] = useState('');
  const [shared, setShared] = useState(false);
  const [pinned, setPinned] = useState('');
  const [preview, setPreview] = useState('');
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [width, setWidth] = useState(720);
  const viewport = useRef<HTMLDivElement>(null);
  const { cachedOnMount, data, loading, failed: loadError, refresh } = usePageData('map', getKnowledgeGraph);
  const nodes = data?.nodes ?? [];
  const [reviewConcept, setReviewConcept] = useState<{ label: string; strength: number } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  useEffect(() => { if (query.trim()) setPickerOpen(true); }, [query]);
  const matches = nodes.filter(node =>
    node.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  const selectedNode = nodes.find(n => n.id === selectedId) ??
    nodes.reduce<GraphNode | undefined>((best, n) =>
      !best || n.connections.length > best.connections.length ? n : best, undefined);
  const byId = new Map(nodes.map(n => [n.id, n]));
  const related = (selectedNode?.connections ?? []).map(id => byId.get(id))
    .filter((node): node is GraphNode => !!node && node.id !== selectedNode?.id);
  const compact = width < 560;
  const limit = compact ? 4 : 8;
  const pages = Math.max(1, Math.ceil(related.length / limit));
  const current = Math.min(page, pages - 1);
  const visible = related.slice(current * limit, (current + 1) * limit);
  const reset = () => { setZoom(1); setPan({ x: 0, y: 0 }); };
  const selectNode = (node: GraphNode) => {
    setPickerOpen(false);
    setSelectedId(node.id);
    setPinned('');
    setPreview('');
    setPage(0);
    setQuery('');
    reset();
  };

  useEffect(() => {
    const element = viewport.current!;
    const observer = new ResizeObserver(() => {
      setWidth(element.clientWidth);
      reset();
    });
    observer.observe(element);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoom(z => Math.min(2.5, Math.max(.65, z - Math.sign(e.deltaY) * .1)));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      observer.disconnect();
      element.removeEventListener('wheel', wheel);
    };
  }, []);

  // Branches occupy separate rows on either side of the active concept.
  const positions = visible.map((node, i) => {
    const side = i % 2;
    const count = Math.ceil((visible.length - side) / 2);
    const row = Math.floor(i / 2);
    const offset = count === 1 ? 0 : (row / (count - 1) - .5);
    return { node, x: compact ? 50 + offset * 48 : side ? 83 : 17,
      y: compact ? side ? 83 : 17 : 50 + offset * 72 };
  });

  const linked = (a: GraphNode, b: GraphNode) => a.id !== b.id &&
    (a.connections.includes(b.id) || b.connections.includes(a.id));
  const anchor = shared ? positions.find(p => p.node.id === preview) ??
    positions.find(p => p.node.id === pinned) ??
    positions.find(p => related.some(n => linked(p.node, n))) ?? positions[0] : undefined;
  const common = anchor ? related.filter(n => linked(anchor.node, n)) : [];
  const inspected = anchor?.node ?? byId.get(preview) ?? visible[0];
  const alternatives = nodes.filter(n => n.id !== selectedNode?.id)
    .sort((a,b) => b.connections.length - a.connections.length || a.label.localeCompare(b.label));
  const sharedIds = new Set(common.map(n => n.id));

  // Route links between neighbours around the central label.
  function linkPath(a: typeof positions[number], b: typeof positions[number]) {
    const [x,y,u,v] = compact ? [a.y,a.x,b.y,b.x] : [a.x,a.y,b.x,b.y];
    const point = (h: number, k: number) => compact ? `${k} ${h}` : `${h} ${k}`;
    const start = 'M' + point(x,y);
    if (x === u) {
      if (compact) return start + ' L' + point(u,v);
      const outside = x < 50 ? 1.5 : 98.5;
      return start + ' H' + outside + ' V' + v + ' H' + u;
    }
    const lane = y + v <= 100 ? 24 : 76;
    const left = x < 50 ? 33 : 67;
    const right = 100 - left;
    return start + ' L' + point(left,y) + ' Q' + point(left,lane) + ' ' + point(50,lane)
      + ' Q' + point(right,lane) + ' ' + point(right,v) + ' L' + point(u,v);
  }

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;

    if (!document.fullscreenEnabled) {
      setIsFullscreen(value => !value);
      return;
    }
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-1">Brain Map</h1>
          <p className="text-sm text-muted-foreground">{nodes.length} concepts · Select a concept to explore its connections</p>
        </div>
        
        {/* Controls */}
        <div className="flex items-center gap-2">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            aria-label="Zoom in" onClick={() => setZoom(Math.min(zoom + 0.2, 3))}
            className="p-3 glass-panel rounded-lg hover:border-primary/40 transition-all"
          >
            <Plus className="w-5 h-5 text-foreground" />
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            aria-label="Zoom out" onClick={() => setZoom(Math.max(zoom - 0.2, 0.5))}
            className="p-3 glass-panel rounded-lg hover:border-primary/40 transition-all"
          >
            <Minus className="w-5 h-5 text-foreground" />
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            aria-label="Toggle fullscreen" onClick={toggleFullscreen}
            className="p-3 glass-panel rounded-lg hover:border-primary/40 transition-all"
          >
            <div className="w-5 h-5">
              <LottieIcon name={isFullscreen ? 'minimize' : 'maximize'} size={20} />
            </div>
          </motion.button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_19rem] gap-4 items-start">
        <div className="min-w-0">
          <motion.div ref={containerRef}
            className={isFullscreen ? 'fixed inset-0 z-50 bg-background flex flex-col' : 'soft-card overflow-hidden'}>
            <div className="flex flex-wrap gap-3 items-center border-b border-border p-3">
              <div className="relative flex-1 min-w-[12rem]" onBlur={e => {
                if (!e.currentTarget.contains(e.relatedTarget)) setPickerOpen(false);
              }} onKeyDown={e => { if (e.key === 'Escape') setPickerOpen(false); }}>
                <input type="search" aria-label="Find or choose a concept" placeholder="Find or choose a concept"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  value={query} onChange={e => setQuery(e.target.value)} disabled={!nodes.length}
                  onFocus={() => setPickerOpen(true)} onClick={() => setPickerOpen(true)}
                  onKeyDown={e => { if (e.key === 'Enter' && matches.length) selectNode(
                    matches.find(n => n.label.toLowerCase() === query.trim().toLowerCase()) ?? matches[0]); }} />
                {pickerOpen && nodes.length > 0 && <div className="absolute left-0 top-full z-30 mt-1 w-full max-h-64 overflow-auto rounded-xl border border-border bg-card p-2 shadow-lg">
                  {!matches.length && <p className="p-2" role="status">No matching concepts.</p>}
                  {Array.from(new Set(matches.map(n => n.category))).sort().map(category => (
                    <div key={category}>
                      <p className="p-2 text-xs font-semibold text-muted-foreground">{category}</p>
                      {matches.filter(n => n.category === category).sort((a,b) => a.label.localeCompare(b.label))
                        .map(n => <button key={n.id} aria-current={selectedNode?.id === n.id}
                          className="block w-full rounded-lg p-2 text-left hover:bg-muted aria-current:bg-primary/10 [overflow-wrap:anywhere]"
                          onClick={() => selectNode(n)}>{n.label}</button>)}
                    </div>
                  ))}
                </div>}
              </div>
              {related.length > 1 && <button aria-pressed={shared} onClick={() => { setShared(!shared); setPreview(''); }}
                className="rounded-lg border border-border px-2 py-1 aria-pressed:bg-primary/10 aria-pressed:text-primary aria-pressed:border-primary">
                Shared links
              </button>}
              <button className="text-primary font-semibold" onClick={reset}>Fit map</button>
              {isFullscreen && <button onClick={toggleFullscreen}>Exit fullscreen</button>}
            </div>
            <div ref={viewport} className="map-surface min-h-0 relative overflow-hidden touch-none cursor-grab active:cursor-grabbing"
              style={{ height: isFullscreen ? '100%' : selectedNode && !related.length ? '17rem' : 'clamp(444px, 57dvh, 650px)' }}
              onPointerDown={e => {
                if ((e.target as Element).closest('button') || !e.isPrimary) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
              }}
              onPointerMove={e => {
                if (drag.current && e.isPrimary) setPan({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y });
              }}
              onLostPointerCapture={() => { drag.current = null; }}>
              {selectedNode && (
                <div className="absolute inset-0" style={{ transform: `translate(${pan.x}px,${pan.y}px) scale(${zoom})` }}>
                  <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    {positions.map(({ node, x, y }) => (
                      <path key={node.id} fill="none" stroke="var(--primary)" strokeOpacity={anchor && anchor.node.id !== node.id && !sharedIds.has(node.id) ? .13 : .48}
                        vectorEffect="non-scaling-stroke" strokeWidth="1.6"
                        d={compact ? `M50 50 C50 ${(50+y)/2} ${x} ${(50+y)/2} ${x} ${y}` :
                          `M50 50 C${(50+x)/2} 50 ${(50+x)/2} ${y} ${x} ${y}`} />
                    ))}
                    {anchor && positions.filter(p => sharedIds.has(p.node.id)).map(p => (
                      <path key={'shared-'+p.node.id} d={linkPath(anchor,p)} fill="none"
                        stroke="var(--accent)" strokeDasharray="5 4" strokeWidth="2"
                        strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                    ))}
                  </svg>
                  <div className="map-node map-center" title={selectedNode.label}
                    style={{ width: compact ? '66%' : '29%' }}>
                    <span className="line-clamp-3">{selectedNode.label}</span>
                    <span className="text-xs font-medium">{related.length} {related.length === 1 ? 'connection' : 'connections'}</span>
                  </div>
                  {positions.map(({ node, x, y }) => (
                    <button key={node.id} className="map-node" title={node.label}
                      data-link={anchor?.node.id === node.id ? 'anchor' : sharedIds.has(node.id) ? 'shared' : undefined}
                      aria-pressed={anchor ? anchor.node.id === node.id : undefined}
                      onMouseEnter={() => { setPreview(node.id); }}
                      onMouseLeave={() => setPreview('')}
                      onFocus={() => { setPreview(node.id); }}
                      onBlur={() => setPreview('')}
                      onClick={() => anchor ? setPinned(node.id) : selectNode(node)}
                      style={{ left: x+'%', top: y+'%', width: compact ? visible.length < 3 ? '67%' : '44%' : '28%' }}>
                      <span className="block text-xs font-medium text-accent">{selectedNode.relations?.[node.id] ?? 'related to'}</span>
                      <span className="line-clamp-2">{node.label}</span>
                      <span className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                        <span className="size-2 rounded-full" style={{ background: getNodeColor(node.strength) }} />
                        {node.strength}%
                      </span>
                    </button>
                  ))}
                </div>
              )}
            {/* Loading overlay */}
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center bg-background/80">
                <div className="flex flex-col items-center gap-3">
                  <div className="w-10 h-10">
                    <LottieIcon name="loading" size={40} />
                  </div>
                  <span className="text-sm text-muted-foreground">Loading knowledge graph…</span>
                </div>
              </div>
            )}

            {/* Empty state */}
            {loadError && <p role="alert" className="absolute inset-6">Could not load your map. <button className="underline" onClick={() => location.reload()}>Retry</button></p>}
            {!loading && !loadError && nodes.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center text-muted-foreground space-y-3">
                  <div className="w-16 h-16 mx-auto opacity-30">
                    <LottieIcon name="brain" size={64} />
                  </div>
                  <p className="text-lg font-medium text-foreground">No knowledge nodes yet</p>
                  <p className="text-sm max-w-xs">Upload documents to start building your knowledge graph</p>
                  {onNavigate && (
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => onNavigate('upload')}
                      className="mt-2 px-5 py-2 bg-gradient-to-r from-primary to-accent text-white rounded-lg text-sm"
                    >
                      Upload Knowledge
                    </motion.button>
                  )}
                </div>
              </div>
            )}
            </div>
            {selectedNode && !related.length && alternatives.length > 0 && (
              <div className="border-t border-border p-4 text-sm">
                <p className="mb-2 font-semibold">Explore other topics</p>
                <div className="flex flex-wrap gap-2">{alternatives.slice(0, 5).map(n =>
                  <button key={n.id} onClick={() => selectNode(n)} className="rounded-lg bg-primary/10 px-3 py-1 text-primary">{n.label}</button>
                )}</div>
              </div>
            )}
            {anchor && <div className="border-t border-border p-3 text-sm max-h-40 overflow-auto shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{anchor.node.label} · {common.length} shared {common.length === 1 ? 'topic' : 'topics'}</strong>
                <button className="font-semibold text-primary" onClick={() => { setShared(false); selectNode(anchor.node); }}>Centre this topic</button>
              </div>
              <p className="text-xs text-muted-foreground my-1">Select a topic to pin it. Dashed lines show shared links on this page.</p>
              <div className="flex flex-wrap gap-2">
                {common.filter(n => !visible.includes(n)).map(n => <button key={n.id} className="text-accent underline underline-offset-2"
                  onClick={() => { setShared(false); selectNode(n); }}>{n.label}</button>)}
              </div>
            </div>}
            <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-t border-border text-xs text-muted-foreground">
              {['Strong ≥85%', 'Moderate 70–84%', 'Weak <70%'].map((label, i) =>
                <span key={label} className="flex gap-1.5 items-center"><span className="size-2 rounded-full" style={{ background: getNodeColor([85,70,0][i]) }} />{label}</span>)}
              {pages > 1 && <div className="ml-auto flex items-center gap-3">
                <button disabled={!current} className="text-primary" onClick={() => { reset(); setPage(current-1); }}>Previous</button>
                {current+1} / {pages}
                <button disabled={current+1 >= pages} className="text-primary" onClick={() => { reset(); setPage(current+1); }}>Next</button>
              </div>}
            </div>
          </motion.div>
        </div>

        {/* Concept Details Panel */}
        <div>
          {selectedNode ? (
            <motion.div
              initial={cachedOnMount ? false : { opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="soft-card p-5 space-y-5 break-words"
            >
              <div>
                <h3 className="text-2xl font-bold text-foreground mb-2 [overflow-wrap:anywhere]">{selectedNode.label}</h3>
                <span className="inline-block px-3 py-1 bg-primary/15 text-primary rounded-full text-sm">
                  {selectedNode.category}
                </span>
              </div>

              <div>
                <p className="text-sm text-muted-foreground mb-2">Memory strength · {selectedNode.strength >= 85 ? 'Strong' : selectedNode.strength >= 70 ? 'Moderate' : 'Weak'}</p>
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-3 bg-muted rounded-full overflow-hidden">
                    <motion.div
                      initial={cachedOnMount ? false : { width: 0 }}
                      animate={{ width: `${selectedNode.strength}%` }}
                      className="h-full"
                      style={{
                        background: `linear-gradient(to right, ${getNodeColor(selectedNode.strength)}, ${getNodeColor(selectedNode.strength)}dd)`,
                      }}
                    />
                  </div>
                  <span className="text-lg font-bold text-foreground">{selectedNode.strength}%</span>
                </div>
              </div>

              <p className="text-sm text-muted-foreground">
                {anchor ? 'Choose a neighbour to see the topics it shares with the centre. Select Centre this topic to explore its network.' : related.length ? 'Choose a connected concept to make it the centre of your map.' : 'No confirmed links in your saved text yet. Add notes that explain how these topics relate.'}
              </p>

              {inspected && <div className="rounded-xl bg-primary/5 p-3 text-sm [overflow-wrap:anywhere]">
                <strong>{selectedNode.label}</strong> {selectedNode.relations?.[inspected.id] ?? 'related to'} <strong>{inspected.label}</strong>
                {selectedNode.evidence?.[inspected.id] && <blockquote className="mt-2 border-l-2 border-primary/40 pl-3 text-muted-foreground">{selectedNode.evidence[inspected.id]}</blockquote>}
              </div>}

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setReviewConcept({ label: selectedNode.label, strength: selectedNode.strength })}
                className="w-full bg-gradient-to-r from-primary to-accent text-white py-3 rounded-lg"
              >
                Review This Concept
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={async () => {
                  if (!confirm(`Delete "${selectedNode.label}"? This cannot be undone.`)) return;
                  try {
                    await deleteKnowledgeNode(selectedNode.label);
                    setSelectedId('');
                    setPage(0);
                    reset();
                    await refresh();
                  } catch { alert('Could not confirm deletion. Reload the map to check.'); }
                }}
                className="w-full border border-[rgba(255,77,109,0.3)] text-destructive py-3 rounded-lg flex items-center justify-center gap-2 hover:bg-[rgba(255,77,109,0.1)] transition-colors"
              >
                <div className="w-4 h-4">
                  <LottieIcon name="trash" size={16} />
                </div> Delete Concept
              </motion.button>
            </motion.div>
          ) : null}
        </div>
      </div>

      {/* Review Quiz Modal */}
      {reviewConcept && (
        <ReviewQuiz
          concept={reviewConcept.label}
          strength={reviewConcept.strength}
          onClose={() => setReviewConcept(null)}
          onComplete={() => { void refresh(); }}
        />
      )}
    </div>
  );
}