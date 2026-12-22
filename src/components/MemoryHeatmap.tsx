import { usePageData } from '@/hooks/usePageData';
import { motion, useReducedMotion } from 'motion/react';
import { TrendingUp, AlertTriangle, CheckCircle } from '@/components/Symbols';
import { getMemoryHeatmap } from '@/lib/api';

export function MemoryHeatmap() {
  const reducedMotion = useReducedMotion();
  const { cachedOnMount, data: topicStrengths = [] } = usePageData('heatmap', getMemoryHeatmap);

  const getColorClass = (strength: number) => {
    if (strength >= 85) return 'from-[#30CFFB] to-[#0058F8]'; // Cyan - strong
    if (strength >= 70) return 'from-[#FFB800] to-[#FF8C00]'; // Yellow - moderate
    if (strength >= 60) return 'from-[#FF8C00] to-[#FF4D6D]'; // Orange - weak
    return 'from-[#FF4D6D] to-[#CC0033]'; // Red - critical
  };

  const getIcon = (strength: number) => {
    if (strength >= 85) return <CheckCircle className="w-4 h-4 text-[#30CFFB]" />;
    if (strength >= 70) return <TrendingUp className="w-4 h-4 text-[#FFB800]" />;
    return <AlertTriangle className="w-4 h-4 text-destructive" />;
  };

  const getCategoryStats = (category: string) => {
    return topicStrengths.filter(t => t.category === category).length;
  };

  if (!topicStrengths.length) return null;

  return (
    <motion.div
      initial={cachedOnMount ? false : { opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="soft-card p-6"
    >
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-foreground mb-2 flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-primary" />
          Memory Strength Heatmap
        </h2>
        <p className="text-sm text-muted-foreground">NAMA Algorithm Output - Topic Mastery Levels</p>
      </div>

      <ul className="flex flex-wrap gap-x-6 gap-y-2 pb-5 text-sm text-muted-foreground">
        {['strong', 'moderate', 'weak', 'critical'].map(category => (
          <li key={category}><strong className="text-foreground">{getCategoryStats(category)}</strong> {category}</li>
        ))}
      </ul>
      {/* Topic Strength Bars */}
      <div className="space-y-4">
        {topicStrengths.map((topic, index) => (
          <div key={topic.topic}>
            <div className="flex items-center justify-between gap-3 mb-1.5">
              <div className="flex min-w-0 items-center gap-2 [&>svg]:shrink-0">
                {getIcon(topic.strength)}
                <span className="text-sm text-foreground font-medium [overflow-wrap:anywhere]">{topic.topic}</span>
              </div>
              <span className="text-sm font-bold tabular-nums" style={{
                color: topic.strength >= 85 ? 'var(--accent)' :
                       topic.strength >= 60 ? 'var(--warning)' : 'var(--danger)'
              }}>
                {topic.strength}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={topic.topic + ' memory strength'}
              aria-valuenow={topic.strength}
              className="h-3 w-full overflow-hidden rounded-full bg-muted ring-1 ring-inset ring-border"
            >
              <motion.div
                initial={cachedOnMount || reducedMotion ? false : { width: 0 }}
                animate={{ width: topic.strength + '%' }}
                transition={reducedMotion ? { duration: 0 } : { delay: Math.min(index, 5) * 0.04, duration: 0.5, ease: 'easeOut' }}
                className={`h-full rounded-full bg-gradient-to-r ${getColorClass(topic.strength)}`}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="mt-6 pt-6 border-t border-border flex flex-wrap gap-3 text-xs">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-[#30CFFB]" />
          <span className="text-muted-foreground">Strong Memory</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-[#FFB800]" />
          <span className="text-muted-foreground">Good Retention</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-[#FF8C00]" />
          <span className="text-muted-foreground">Needs Review</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-[#FF4D6D]" />
          <span className="text-muted-foreground">Critical</span>
        </div>
      </div>
    </motion.div>
  );
}
