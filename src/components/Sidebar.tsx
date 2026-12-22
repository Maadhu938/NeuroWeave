import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '@/hooks/useAuth';
import { LottieIcon } from './AnimatedIcons';
import { BarChart3, BookOpenCheck, CalendarDays, LayoutDashboard, LogOut, MessageCircleQuestion, Network, Settings, UploadCloud, X } from '@/components/Symbols';

interface SidebarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  open?: boolean;
  onClose?: () => void;
}

const navItems = [
  { id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { id: 'brain-map', icon: Network, label: 'Brain Map' },
  { id: 'upload', icon: UploadCloud, label: 'Upload Knowledge' },
  { id: 'insights', icon: BarChart3, label: 'Insights' },
  { id: 'planner', icon: CalendarDays, label: 'Study Planner' },
  { id: 'ask', icon: MessageCircleQuestion, label: 'Ask Your Brain' },
  { id: 'settings', icon: Settings, label: 'Settings' },
];

export function Sidebar({ currentPage, onNavigate, open, onClose }: SidebarProps) {
  const { user, signOut } = useAuth();

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open || window.matchMedia('(min-width: 768px)').matches) return;
    const body = document.body;
    const y = window.scrollY;
    const previous = { position: body.style.position, top: body.style.top, width: body.style.width, overflow: body.style.overflow };
    Object.assign(body.style, { position: 'fixed', top: `-${y}px`, width: '100%', overflow: 'hidden' });
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') closeRef.current?.(); };
    const media = window.matchMedia('(min-width: 768px)');
    const closeOnDesktop = () => { if (media.matches) closeRef.current?.(); };
    window.addEventListener('keydown', closeOnEscape);
    media.addEventListener('change', closeOnDesktop);
    return () => {
      Object.assign(body.style, previous);
      window.scrollTo({ top: y, left: 0, behavior: 'instant' });
      window.removeEventListener('keydown', closeOnEscape);
      media.removeEventListener('change', closeOnDesktop);
    };
  }, [open]);

  const handleNav = (page: string) => {
    onNavigate(page);
    onClose?.();
  };

  const sidebarContent = (
    <>
      <div className="p-5 md:p-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <LottieIcon name="neuroweave" size={36} />
          <span className="wordmark text-foreground">Neuroweave</span>
        </div>
        <button onClick={onClose} className="md:hidden p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors" aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 px-4 pb-4 space-y-1 overflow-y-auto min-h-0 overscroll-contain">
        <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Workspace</p>
        {navItems.map((item) => {
          const isActive = currentPage === item.id;
          const Icon = item.icon;
          
          return (
            <motion.button
              key={item.id}
              onClick={() => handleNav(item.id)}
              whileHover={{ x: 2 }}
              whileTap={{ scale: 0.98 }}
              className={`
                group w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200
                ${isActive 
                  ? 'bg-primary/10 text-primary font-semibold'
                  : 'text-muted-foreground hover:bg-muted/75 hover:text-foreground'
                }
              `}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="text-base">{item.label}</span>
              {isActive && (
                <motion.div
                  layoutId="activeIndicator"
                  className="ml-auto h-2 w-2 rounded-full bg-primary"
                />
              )}
            </motion.button>
          );
        })}
      </nav>

      <div className="p-4 space-y-3">
        <button className="soft-tile w-full p-4 text-left hover:border-primary" onClick={() => handleNav('planner')}>
          <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <BookOpenCheck className="h-4 w-4 text-primary" />
            Open review plan
          </span>
        </button>
        {user && (
          <div className="flex items-center gap-3 rounded-xl px-2 py-2">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-primary/12">
              <LottieIcon name="user" size={32} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-foreground font-medium truncate">{user.displayName || 'Explorer'}</p>
              <p className="text-xs text-muted-foreground truncate">{user.email}</p>
            </div>
          </div>
        )}
        <motion.button
          whileHover={{ x: 2 }}
          whileTap={{ scale: 0.98 }}
          onClick={async () => { await signOut(); onNavigate('landing'); onClose?.(); }}
          className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-all duration-200"
        >
          <LogOut className="h-[18px] w-[18px]" />
          <span className="text-sm">Sign Out</span>
        </motion.button>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <motion.aside
        initial={{ x: -20, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
        className="hidden md:flex w-72 h-screen glass-panel border-r border-sidebar-border flex-col fixed left-0 top-0 z-30"
      >
        {sidebarContent}
      </motion.aside>
 
      {/* Mobile overlay + drawer */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onClose}
              className="md:hidden fixed inset-0 touch-none overscroll-none bg-black/40 backdrop-blur-sm z-50"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="md:hidden fixed left-0 top-0 bottom-0 w-72 max-w-[85vw] overflow-y-auto overscroll-contain glass-panel-strong border-r border-sidebar-border flex flex-col z-50"
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
