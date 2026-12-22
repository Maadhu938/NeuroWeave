import { usePageData } from '@/hooks/usePageData';
import { motion } from 'motion/react';
import { Coverage } from '@/components/Symbols';
import { LottieIcon } from '@/components/AnimatedIcons';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { MemoryDecayChart } from '@/components/MemoryDecayChart';
import { getInsights } from '@/lib/api';
import { PageSkeleton } from '@/components/ui/skeleton';

export function Insights() {
  const { cachedOnMount, data, loading, failed: loadError } = usePageData('insights', getInsights);
  const { knowledgeCoverage = [], learningPatterns = [], subjectRetention = [] } = data ?? {};
  const insights = (data?.insights ?? []).map(item => {
    const config: Record<string, { icon: React.ReactNode; color: string }> = {
      success: { icon: <div className="w-6 h-6"><LottieIcon name="success" size={24} /></div>, color: '#30CFFB' },
      warning: { icon: <div className="w-6 h-6"><LottieIcon name="warning" size={24} /></div>, color: '#FFB800' },
      info: { icon: <div className="w-6 h-6"><LottieIcon name="info" size={24} /></div>, color: '#4F8CFF' },
      danger: { icon: <div className="w-6 h-6"><LottieIcon name="alert" size={24} /></div>, color: '#FF4D6D' },
    };
    const c = config[item.type] ?? config.info;
    return { ...item, icon: c.icon, color: c.color };
  });

  return (
    <div className="space-y-4 md:space-y-6">
      {loadError && <p role="alert" className="soft-card p-4">Unable to load this page. <button className="underline" onClick={() => location.reload()}>Retry</button></p>}
      {/* Header */}
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-1">Learning insights</h1>
        <p className="text-sm text-muted-foreground">Deep analysis of your learning patterns and knowledge retention</p>
      </div>

      {loading ? <PageSkeleton /> : loadError && !data ? null : (
        <>

      <MemoryDecayChart />

      {/* Insight Cards */}
      <div className="reading-list">
        {insights.map((insight, index) => (
          <motion.div
            key={insight.title}
            initial={cachedOnMount ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20, delay: index * 0.08 }}
            className="py-4"
          >
            <div className="flex items-start gap-4">
              <div
                className="p-3 rounded-lg flex-shrink-0"
                style={{ backgroundColor: `${insight.color}20`, color: insight.color }}
              >
                {insight.icon}
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-foreground mb-2">{insight.title}</h3>
                <p className="text-muted-foreground text-sm leading-relaxed">{insight.description}</p>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="chart-pair">
        {/* Knowledge coverage */}
        <motion.div
          initial={cachedOnMount ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.15 }}
          className="soft-card p-4 md:p-6"
        >
          <h2 className="text-lg md:text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
            <div className="w-5 h-5">
              <Coverage />
            </div>
            Knowledge Coverage Analysis
          </h2>
          <ul className="space-y-3">
            {knowledgeCoverage.map(item => (
              <li key={item.subject} className="text-sm">
                <div className="flex justify-between gap-2 mb-1">
                  <span>{item.subject}</span><strong className="tabular-nums">{item.score}%</strong>
                </div>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                  <div className="h-full rounded-full bg-primary" style={{ width: item.score+'%' }} />
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 bg-primary/10 border border-border rounded-lg p-4">
            <p className="text-sm text-muted-foreground">
              {(() => {
                if (knowledgeCoverage.length === 0) return 'Upload knowledge to see coverage analysis.';
                const weakest = [...knowledgeCoverage].sort((a, b) => a.score - b.score)[0];
                return (<><span className="text-primary font-semibold">{weakest.subject}</span> shows the lowest coverage at {weakest.score}%. Consider reviewing foundational concepts.</>);
              })()}
            </p>
          </div>
        </motion.div>

        {/* Learning Pattern Effectiveness */}
        <motion.div
          initial={cachedOnMount ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.2 }}
          className="soft-card p-4 md:p-6"
        >
          <h2 className="text-lg md:text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
            <div className="w-5 h-5">
              <LottieIcon name="clock" size={20} />
            </div>
            Learning Pattern Analysis
          </h2>
          {learningPatterns.length > 0 && (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={learningPatterns}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="time" stroke="var(--muted-foreground)" tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} />
              <YAxis domain={[0, 100]} tickFormatter={v => v + "%"} width={44} stroke="var(--muted-foreground)" tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} />
              <Tooltip cursor={false} formatter={value => [value + '%', 'Effectiveness']}
                itemStyle={{ color: 'var(--primary)' }}
                contentStyle={{
                  backgroundColor: 'var(--popover)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                }}
              />
              <Bar isAnimationActive={!cachedOnMount} maxBarSize={62} dataKey="effectiveness" radius={[8, 8, 0, 0]}>
                {learningPatterns.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={`rgba(79, 140, 255, ${0.4 + (entry.effectiveness / 100) * 0.6})`}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>)}
          <div className="mt-4 bg-accent/10 border border-accent/20 rounded-lg p-4">
            <p className="text-sm text-muted-foreground">
              {learningPatterns.length === 0
                ? 'No review data yet. Complete some reviews to see your optimal study times.'
                : (() => {
                    const best = [...learningPatterns].sort((a, b) => b.effectiveness - a.effectiveness)[0];
                    return (<>Peak effectiveness observed during <span className="text-accent font-semibold">{best.time}</span> sessions. Schedule critical reviews around that time.</>);
                  })()}
            </p>
          </div>
        </motion.div>
      </div>

      {/* Subject Retention Breakdown */}
      <motion.div
        initial={cachedOnMount ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.25 }}
        className="soft-card p-4 md:p-6"
      >
        <h2 className="text-lg md:text-xl font-semibold text-foreground mb-4 md:mb-6 flex items-center gap-2">
          <div className="w-5 h-5">
            <LottieIcon name="chart" size={20} />
          </div>
          Subject Retention Breakdown
        </h2>
        <div className="space-y-4">
          {subjectRetention.map((subject, index) => (
            <motion.div
              key={subject.subject}
              initial={cachedOnMount ? false : { opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.7 + index * 0.1 }}
              className="space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-foreground">{subject.subject}</span>
                <span className="text-sm text-muted-foreground">{subject.retention}%</span>
              </div>
              <div className="h-3 bg-[rgba(255,255,255,0.05)] rounded-full overflow-hidden">
                <motion.div
                  initial={cachedOnMount ? false : { width: 0 }}
                  animate={{ width: `${subject.retention}%` }}
                  transition={{ delay: 0.8 + index * 0.1, duration: 0.8 }}
                  className="h-full rounded-full"
                  style={{
                    background: 'linear-gradient(90deg, var(--primary), var(--logo-cyan))',
                  }}
                />
              </div>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* Recommendations */}
      <motion.div
        initial={cachedOnMount ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.3 }}
        className="bg-gradient-to-r from-primary/10 to-accent/10 border border-primary/25 rounded-xl p-4 md:p-6"
      >
        <h2 className="text-lg md:text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
          <div className="w-5 h-5">
            <LottieIcon name="sparkles" size={20} />
          </div>
          Review suggestions
        </h2>
        <div className="space-y-5">
          <div className="border-t border-border pt-4">
            <h4 className="text-foreground font-semibold mb-2">Focus Areas</h4>
            <ul className="space-y-1 text-sm text-muted-foreground">
              {subjectRetention.length > 0
                ? [...subjectRetention]
                    .sort((a, b) => a.retention - b.retention)
                    .slice(0, 3)
                    .map((s) => <li key={s.subject}>• Reinforce {s.subject} ({s.retention}% retention)</li>)
                : <li>• Upload knowledge to see focus areas</li>}
            </ul>
          </div>
          <div className="border-t border-border pt-4">
            <h4 className="text-foreground font-semibold mb-2">Highest scoring hours</h4>
            <ul className="space-y-1 text-sm text-muted-foreground">
              {learningPatterns.length > 0
                ? [...learningPatterns]
                    .sort((a, b) => b.effectiveness - a.effectiveness)
                    .slice(0, 3)
                    .map((p) => <li key={p.time}>• Study at {p.time} ({p.effectiveness}% effectiveness)</li>)
                : <li>• Complete a quiz to see your study times</li>}
            </ul>
          </div>
        </div>
      </motion.div>


        </>
      )}
    </div>
  );
}