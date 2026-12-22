import { usePageData } from '@/hooks/usePageData';
import { motion } from 'motion/react';
import { AreaChart, Area, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { MemoryHeatmap } from '@/components/MemoryHeatmap';
import { MemoryDecayChart } from '@/components/MemoryDecayChart';
import { AIInsightCards } from '@/components/AIInsightCards';
import { getDashboard, getAIInsights } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { LottieIcon } from '@/components/AnimatedIcons';
import { PageSkeleton } from '@/components/ui/skeleton';

interface DashboardProps {
  onSearch: (query: string) => void;
  onNavigate?: (page: string) => void;
}

export function Dashboard({ onSearch, onNavigate }: DashboardProps) {
  const { user } = useAuth();
  const { cachedOnMount, data, loading, failed: loadError } = usePageData('dashboard', getDashboard);
  const { data: insightCards = [] } = usePageData('recommendations', getAIInsights);
  const { retentionData = [], knowledgeStrength = [], weakAreas = [], upcomingReviews = [], aiInsight = '' } = data ?? {};
  const m = data?.metrics;
  const metrics = {
    knowledgeScore: m?.knowledgeScore + '%',
    retentionRate: m?.retentionRate + '%',
    conceptsMastered: m?.conceptsMastered,
    studyStreak: m?.studyStreakDays + (m?.studyStreakDays === 1 ? ' day' : ' days'),
  };

  return (
    <div className="space-y-6">
      {loadError && <p role="alert" className="soft-card p-4">Unable to load this page. <button className="underline" onClick={() => location.reload()}>Retry</button></p>}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-heading">
            {user?.displayName ? `Welcome back, ${user.displayName.split(' ')[0]}` : 'Dashboard'}
          </h1>
          <p className="page-subtitle">Your progress and upcoming reviews</p>
        </div>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => onNavigate?.('insights')}
          className="primary-action px-4 py-2.5 flex items-center gap-2 self-start sm:self-auto"
        >
          <div className="w-4 h-4">
            <LottieIcon name="sparkles" size={16} />
          </div>
          <span className="text-sm">AI Insights</span>
        </motion.button>
      </div>

      {loading ? <PageSkeleton summary /> : loadError && !data ? null : (
        <>

      <dl className="summary">
        <div><dt>Knowledge score</dt><dd>{metrics.knowledgeScore}</dd></div>
        <div><dt>Average quiz score</dt><dd>{metrics.retentionRate}</dd></div>
        <div><dt>Concepts mastered</dt><dd>{metrics.conceptsMastered}</dd></div>
        <div><dt>Study streak</dt><dd>{metrics.studyStreak}</dd></div>
      </dl>

      <div className="chart-pair">
        {/* Knowledge Strength Meter */}
        <motion.div
          initial={cachedOnMount ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="soft-card p-5 md:p-6"
        >
          <div className="flex flex-wrap gap-2 items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <div className="w-5 h-5">
                <LottieIcon name="brain" size={20} />
              </div>
              Knowledge Strength
            </h2>
            <button
              onClick={() => onNavigate?.('brain-map')}
              className="text-sm text-primary hover:text-primary/80 font-medium flex items-center gap-1"
            >
              View Details
              <div className="w-4 h-4">
                <LottieIcon name="arrowRight" size={16} />
              </div>
            </button>
          </div>
          {knowledgeStrength.length < 3 ? (
            <ul className="space-y-3">
              {knowledgeStrength.map(item => <li key={item.subject} className="flex justify-between gap-2">
                <span>{item.subject}</span><strong>{item.score}%</strong>
              </li>)}
              {!knowledgeStrength.length && <li><button className="text-primary hover:underline" onClick={() => onNavigate?.('upload')}>Upload your first set of notes</button></li>}
            </ul>
          ) : (
          <ResponsiveContainer width="100%" height={250}>
            <RadarChart data={knowledgeStrength}>
              <PolarGrid stroke="var(--border)" />
              <PolarAngleAxis dataKey="subject" stroke="var(--muted-foreground)" fontSize={12} />
              <PolarRadiusAxis stroke="var(--muted-foreground)" fontSize={10} />
              <Radar isAnimationActive={!cachedOnMount}
                name="Strength"
                dataKey="score"
                stroke="var(--primary)"
                fill="var(--primary)"
                fillOpacity={0.2}
              />
            </RadarChart>
          </ResponsiveContainer>
          )}
        </motion.div>

        {/* Memory Retention Chart */}
        <motion.div
          initial={cachedOnMount ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="soft-card p-5 md:p-6"
        >
            <div className="flex flex-wrap gap-2 items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                <div className="w-5 h-5">
                  <LottieIcon name="chart" size={20} />
                </div>
                Quiz performance
              </h2>
              <span className="text-xs text-muted-foreground bg-muted px-2.5 py-1 rounded-lg border border-border">{retentionData.length === 1 ? retentionData[0].date : 'Last 7 review days'}</span>
            </div>
          {retentionData.length === 0 ?
            <button className="text-primary text-left hover:underline" onClick={() => onNavigate?.('planner')}>
              Finish a review to see your scores here.
            </button> :
          retentionData.length === 1 ?
            <figure className="flex min-h-[250px] flex-col items-center justify-center gap-4 text-center">
              <div className="relative grid size-44 place-items-center" role="meter"
                aria-label="Daily average quiz score" aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={retentionData[0].retention}>
                <svg viewBox="0 0 120 120" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
                  <defs>
                    <linearGradient id="quizRing" x1="0" y1="0" x2="1" y2="1">
                      <stop stopColor="var(--primary)" />
                      <stop offset="1" stopColor="var(--logo-cyan)" />
                    </linearGradient>
                  </defs>
                  <circle cx="60" cy="60" r="54" fill="none" stroke="var(--muted)" strokeWidth="9" />
                  {retentionData[0].retention > 0 && <circle cx="60" cy="60" r="54" fill="none"
                    stroke="url(#quizRing)" strokeWidth="9" strokeLinecap="round" pathLength="100"
                    strokeDasharray={retentionData[0].retention + ' 100'} />}
                </svg>
                <div>
                  <strong className="block text-3xl tabular-nums">{retentionData[0].retention}%</strong>
                  <span className="text-sm text-muted-foreground">Daily average</span>
                </div>
              </div>
              <figcaption className="text-sm text-muted-foreground">
                Review on another day to see your score trend.
              </figcaption>
            </figure> :
          <ResponsiveContainer width="100%" height={250}>
            <AreaChart data={retentionData}>
              <defs>
                <linearGradient id="retentionGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={12} />
              <YAxis domain={[0, 100]} unit="%" stroke="var(--muted-foreground)" fontSize={12} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--popover)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                }}
              />
              <Area isAnimationActive={!cachedOnMount}
                type="monotone"
                dataKey="retention" unit="%" name="Quiz score" dot={{ r: 5, fill: "var(--primary)", stroke: "var(--card)", strokeWidth: 2 }}
                stroke="var(--primary)"
                strokeWidth={2}
                fill="url(#retentionGradient)"
              />
            </AreaChart>
          </ResponsiveContainer>}
        </motion.div>
      </div>

      {knowledgeStrength.length > 0 && <div className="flex flex-col gap-5">
        {/* Weak Knowledge Areas */}
        <motion.div
          initial={cachedOnMount ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="soft-card p-4 md:p-6"
        >
          <div className="flex flex-wrap gap-2 items-center justify-between mb-4">
            <h2 className="text-base md:text-lg font-semibold text-foreground flex items-center gap-2">
              <div className="w-4 h-4 md:w-5 md:h-5">
                <LottieIcon name="alert" size={18} />
              </div>
              Areas to Review
            </h2>
            <button
              onClick={() => onNavigate?.('brain-map')}
              className="text-xs md:text-sm text-primary hover:text-primary/80 font-medium"
            >
              View All
            </button>
          </div>
          <div className="space-y-2 md:space-y-3">
            {weakAreas.length > 0 ? weakAreas.map((area, index) => (
              <motion.div
                key={area.topic}
                initial={cachedOnMount ? false : { opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.3 + index * 0.1 }}
                onClick={() => onSearch(area.topic)}
                className="soft-tile p-3 md:p-4 hover:border-primary/30 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between mb-1.5 md:mb-2">
                  <span className="text-foreground font-medium text-sm md:text-base">{area.topic}</span>
                  <span className={`text-[10px] md:text-xs px-1.5 py-0.5 md:px-2 md:py-1 rounded-full font-medium ${
                    area.review === 'Critical' ? 'bg-destructive/10 text-destructive' :
                    area.review === 'Urgent' ? 'bg-warning/10 text-warning' :
                    'bg-primary/10 text-primary'
                  }`}>
                    {area.review}
                  </span>
                </div>
                <div className="flex items-center gap-2 md:gap-3">
                  <div className="flex-1 h-1.5 md:h-2 bg-muted rounded-full overflow-hidden">
                    <motion.div
                      initial={cachedOnMount ? false : { width: 0 }}
                      animate={{ width: `${area.strength}%` }}
                      transition={{ delay: 0.5 + index * 0.1, duration: 0.8 }}
                      className={`h-full rounded-full ${
                        area.strength < 40 ? 'bg-destructive' :
                        area.strength < 70 ? 'bg-warning' :
                        'bg-success'
                      }`}
                    />
                  </div>
                  <span className="text-xs md:text-sm text-muted-foreground w-8 md:w-10">{area.strength}%</span>
                </div>
              </motion.div>
            )) : (
              <div className="text-center py-6 md:py-8 text-muted-foreground">
                <div className="w-10 h-10 md:w-12 md:h-12 mx-auto mb-2 md:mb-3 opacity-50">
                  <LottieIcon name="success" size={40} />
                </div>
                <p className="text-sm">No weak areas detected. Great job!</p>
              </div>
            )}
          </div>
        </motion.div>

        {/* Upcoming Reviews */}
        <motion.div
          initial={cachedOnMount ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="soft-card p-4 md:p-6"
        >
          <div className="flex flex-wrap gap-2 items-center justify-between mb-4">
            <h2 className="text-base md:text-lg font-semibold text-foreground flex items-center gap-2">
              <div className="w-4 h-4 md:w-5 md:h-5">
                <LottieIcon name="calendar" size={18} />
              </div>
              Upcoming Reviews
            </h2>
            <button
              onClick={() => onNavigate?.('planner')}
              className="text-xs md:text-sm text-primary hover:text-primary/80 font-medium"
            >
              View Planner
            </button>
          </div>
          <div className="space-y-2 md:space-y-3">
            {upcomingReviews.length > 0 ? upcomingReviews.map((review, index) => (
              <motion.div
                key={review.concept}
                initial={cachedOnMount ? false : { opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.4 + index * 0.1 }}
                whileHover={{ x: 4 }}
                onClick={() => onNavigate?.('planner')}
                className="soft-tile p-3 md:p-4 cursor-pointer hover:border-primary/30 transition-all"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-foreground font-medium text-sm md:text-base mb-0.5 md:mb-1">{review.concept}</p>
                    <p className="text-xs md:text-sm text-muted-foreground">{review.nextReviewAt
                      ? Date.parse(review.nextReviewAt) <= Date.now() ? 'Due now'
                        : new Date(review.nextReviewAt).toLocaleString(undefined, {dateStyle:'medium', timeStyle:'short'})
                      : review.time}</p>
                  </div>
                  <div className={`w-1.5 h-1.5 md:w-2 md:h-2 rounded-full ${
                    review.priority === 'critical' ? 'bg-destructive' :
                    review.priority === 'high' ? 'bg-warning' :
                    review.priority === 'medium' ? 'bg-accent' :
                    'bg-success'
                  }`} />
                </div>
              </motion.div>
            )) : (
              <div className="text-center py-6 md:py-8 text-muted-foreground">
                <div className="w-10 h-10 md:w-12 md:h-12 mx-auto mb-2 md:mb-3 opacity-50">
                  <LottieIcon name="calendar" size={40} />
                </div>
                <p className="text-sm">No upcoming reviews scheduled</p>
              </div>
            )}
          </div>
        </motion.div>
      </div>}

      {!insightCards.length && aiInsight && <p className="border-l-2 border-primary pl-4 text-lg">{aiInsight}</p>}

      {/* AI-Generated Insight Cards */}
      {insightCards.length > 0 && (
        <motion.div
          initial={cachedOnMount ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <h2 className="text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
            <div className="w-5 h-5">
              <LottieIcon name="sparkles" size={20} />
            </div>
            Personalized Recommendations
          </h2>
          <AIInsightCards insights={insightCards} />
        </motion.div>
      )}

      {/* Memory Strength Heatmap */}
      <MemoryHeatmap />

      {/* Memory Decay Prediction */}
      <MemoryDecayChart />
        </>
      )}
    </div>
  );
}
