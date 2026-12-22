import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { getTopBarMetrics, getNotifications, type NotificationItem } from '@/lib/api';
import { Bell, Flame, Menu, Moon, Search, Sun, TrendingUp, Brain } from '@/components/Symbols';

interface TopBarProps {
  onSearch: (query: string) => void;
  onMenuToggle?: () => void;
  onNavigate?: (page: string) => void;
}

import { useTheme } from '@/lib/theme';

export function TopBar({ onSearch, onMenuToggle, onNavigate }: TopBarProps) {
  const [metrics, setMetrics] = useState({ knowledgeScore: '--', retentionRate: '--', studyStreak: '--' });
  const { dark: isDark, toggle: toggleTheme } = useTheme();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notificationError, setNotificationError] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    let version = 0;
    const refresh = () => {
      const request = ++version;
      getTopBarMetrics().then(data => {
        if (request === version) setMetrics(data);
      }).catch(() => {
        if (request === version) setMetrics({ knowledgeScore: '--', retentionRate: '--', studyStreak: '--' });
      });
      getNotifications().then(data => {
        if (request !== version) return;
        setNotificationError(false);
        setNotifications(data.notifications);
      }).catch(() => {
        if (request === version) { setNotificationError(true); setNotifications([]); }
      });
    };
    refresh();
    window.addEventListener('neuroweave:dataCleared', refresh);
    window.addEventListener('neuroweave:updated', refresh);
    return () => {
      version++;
      window.removeEventListener('neuroweave:dataCleared', refresh);
      window.removeEventListener('neuroweave:updated', refresh);
    };
  }, [notifOpen]);

  const handleSearch = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      onSearch(e.currentTarget.value.trim());
      e.currentTarget.value = '';
    }
  };

  const priorityColor: Record<string, string> = {
    critical: 'bg-destructive',
    high: 'bg-warning',
    success: 'bg-success',
    info: 'bg-primary',
  };

  return (
    <motion.header
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 20 }}
      className="nn-topbar fixed top-0 left-0 md:left-72 right-0 z-40 border-b border-border"
    >
      <div className="topbar-inner flex h-14 md:h-16 items-center justify-between px-4 md:px-7">
        <div className="flex min-w-0 flex-1 mr-2 items-center gap-2 md:gap-4">
          <button
            onClick={onMenuToggle}
            className="md:hidden shrink-0 grid h-10 w-10 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <label className="flex min-w-0 h-10 w-full max-w-80 items-center gap-2 rounded-xl border border-border bg-muted/50 px-3 text-muted-foreground">
            <Search className="h-4 w-4" />
            <input
              aria-label="Search concepts" className="min-w-0 w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
              placeholder="Search"
              onKeyDown={handleSearch}
            />
          </label>
        </div>

        <div className="flex items-center gap-2 md:gap-3">
          <MetricChip className="hidden sm:flex" label="Knowledge score" icon={Brain} value={metrics.knowledgeScore} />
          <MetricChip label="Retention rate" icon={TrendingUp} value={metrics.retentionRate} className="hidden lg:flex" />
          <MetricChip label="Study streak" icon={Flame} value={metrics.studyStreak} className="hidden xl:flex" />

          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={toggleTheme}
            className="grid h-10 w-10 place-items-center rounded-xl border border-border bg-muted/50 text-muted-foreground hover:text-foreground"
            aria-label="Toggle theme"
          >
            {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </motion.button>

          <div className="relative">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setNotifOpen(v => !v)}
              className="relative grid h-10 w-10 place-items-center rounded-xl border border-border bg-muted/50 text-muted-foreground hover:text-foreground"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {notifications.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center">
                  {notifications.length}
                </span>
              )}
            </motion.button>

            {notifOpen && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className="absolute right-0 top-12 w-[min(20rem,calc(100vw-3.5rem))] break-words glass-panel-strong border border-border rounded-xl shadow-xl z-50 overflow-hidden"
              >
                <div className="p-3 border-b border-border flex items-center justify-between">
                  <p className="text-sm font-semibold text-foreground">Notifications</p>
                  <button onClick={() => setNotifOpen(false)} className="text-xs text-muted-foreground hover:text-foreground">Close</button>
                </div>
                <div className="max-h-[min(20rem,60dvh)] overflow-y-auto">
                  {notificationError ? <p role="alert" className="p-4 text-sm">Could not load notifications. Reopen to retry.</p> : notifications.length === 0 ? (
                    <p className="p-4 text-xs text-muted-foreground text-center">No notifications yet. Upload knowledge or complete reviews to see them here.</p>
                  ) : (
                    notifications.map((n) => (
                      <button key={n.id} onClick={() => {
                        setNotifOpen(false);
                        onNavigate?.(['welcome', 'uploads'].includes(n.id) ? 'upload' :
                          ['overdue', 'weak-concepts'].includes(n.id) ? 'planner' : 'insights');
                      }} className="w-full text-left p-3 border-b border-border last:border-b-0 hover:bg-muted/50 transition-colors cursor-pointer">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className={`h-2 w-2 rounded-full ${priorityColor[n.priority] || 'bg-muted-foreground'}`} />
                          <p className="text-sm font-medium text-foreground">{n.title}</p>
                        </div>
                        <p className="text-xs text-muted-foreground pl-4">{n.description}</p>
                        <p className="text-[10px] text-muted-foreground mt-1 pl-4">{n.time}</p>
                      </button>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </motion.header>
  );
}

function MetricChip({ label, icon: Icon, value, className = '' }: { label: string; icon: typeof Brain; value: string; className?: string }) {
  return (
    <motion.div
      whileHover={{ y: -1 }}
      title={label}
      className={`items-center gap-2 px-2 py-2 text-sm font-semibold text-foreground ${className || 'flex'}`}
    >
      <Icon className="h-4 w-4 text-primary" />
      <span><span className="sr-only">{label} </span>{value}</span>
    </motion.div>
  );
}