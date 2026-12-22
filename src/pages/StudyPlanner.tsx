import { usePageData } from '@/hooks/usePageData';
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { LottieIcon } from '@/components/AnimatedIcons';
import { getStudyPlan } from '@/lib/api';
import { ReviewQuiz } from '@/components/ReviewQuiz';
import { PageSkeleton } from '@/components/ui/skeleton';

interface StudyPlannerProps {
  onNavigate?: (page: string) => void;
}

export function StudyPlanner({ onNavigate }: StudyPlannerProps) {
  const dateLabel = (index: number) => {
    const date = new Date();
    date.setDate(date.getDate() + index - todayIndex);
    return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  };
  const todayIndex = (new Date().getDay() + 6) % 7; // 0=Mon ... 6=Sun
  
  const { cachedOnMount, data, loading, failed: error, fetching, refresh } = usePageData('plan', () => getStudyPlan(false));
  const { recommendations = [], weekSchedule = [], milestones: upcomingMilestones = [],
    manualRequired = false, stats = { totalReviews: 0, completed: 0, remainingMinutes: 0, avgScore: 0 } } = data ?? {};
  const [reviewConcept, setReviewConcept] = useState<{ label: string; strength: number } | null>(null);
  const [saved, setSaved] = useState<{label: string; strength: number; date: string} | null>(null);
  const latest = saved?.date === new Date().toDateString() ? saved : null;
  const todayRecommendations = recommendations;
  const upcoming = data?.upcoming ?? [];
  const nextDue = upcoming[0]?.nextReviewAt;
  useEffect(() => {
    if (!nextDue || error) return;
    const delay = Math.max(1000, Date.parse(nextDue) - Date.now() + 500);
    const timer = window.setTimeout(() => void refresh(() => getStudyPlan(!manualRequired)),
      Math.min(delay, 86400000));
    return () => window.clearTimeout(timer);
  }, [nextDue, data, error, manualRequired, refresh]);
  const [selectedDay, setSelectedDay] = useState(todayIndex);
  const fetchPlan = (manual: boolean) => refresh(() => getStudyPlan(manual));

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-1">Adaptive Study Planner</h1>
          <p className="text-sm text-muted-foreground">Review your weakest concepts first</p>
        </div>
        <motion.button disabled={fetching}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => fetchPlan(true)}
          className="bg-gradient-to-r from-primary to-accent px-5 py-2.5 md:px-6 md:py-3 rounded-lg flex items-center gap-2 cursor-pointer shadow-lg shadow-sky-500/20 text-white self-start sm:self-auto"
        >
          <div className="w-4 h-4 md:w-5 md:h-5">
            <LottieIcon name="calendar" size={20} />
          </div>
          <span className="text-white text-sm md:text-base">{fetching ? 'Refreshing...' : manualRequired ? 'Generate Plan' : 'Refresh Plan'}</span>
        </motion.button>
      </div>

      {error && <p role="alert">Could not refresh your plan. Use Refresh Plan to retry.</p>}
      {loading ? <PageSkeleton summary /> : !data ? null : (
        <>

      <dl className="summary">
        <div><dt>Reviews this week</dt><dd>{stats.totalReviews}</dd></div>
        <div><dt>Completed today</dt><dd>{stats.completed}</dd></div>
        <div><dt>Planned today</dt><dd>{stats.remainingMinutes ?? '--'} min</dd></div>
        <div><dt>Average score</dt><dd>{stats.totalReviews ? stats.avgScore + '%' : '--'}</dd></div>
      </dl>

      <div className="flex flex-col gap-6">
        {/* Today's Recommendations */}
        <div className="lg:col-span-2 space-y-4 md:space-y-6">
          <motion.div
            initial={cachedOnMount ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.15 }}
            className="soft-card p-4 md:p-6"
          >
            <h2 className="text-lg md:text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
              <div className="w-5 h-5">
                <LottieIcon name="target" size={20} />
              </div>
              Today's Priority Reviews
            </h2>
            <div className="space-y-3">
              {latest && <p role="status" className="rounded-lg bg-primary/10 px-3 py-2 text-sm">
                Reviewed <strong>{latest.label}</strong> &middot; Memory strength <strong>{latest.strength}%</strong>
              </p>}
              {!todayRecommendations.length && !fetching && !error && (manualRequired ?
                <p>Automatic planning is off. Select Generate Plan to plan this session.</p> :
                upcoming.length || stats.completed ? <p>No reviews due right now.</p> :
                <button className="text-primary underline" onClick={() => onNavigate?.('upload')}>Upload knowledge to start planning</button>)}
              {todayRecommendations.map(rec => (
                <div key={rec.concept}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 py-4 border-b border-border last:border-0">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <h3 className="text-base font-semibold [overflow-wrap:anywhere]">{rec.concept}</h3>
                    <span className={`rounded-md px-2 py-0.5 text-xs font-medium capitalize ${
                      rec.priority === 'critical' ? 'bg-destructive/10 text-destructive' :
                      rec.priority === 'high' ? 'bg-warning/10 text-warning' : 'bg-primary/10 text-primary'
                    }`}>{rec.priority}</span>
                  </div>
                  <span className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground">
                    <LottieIcon name="clock" size={16} />{rec.time}
                  </span>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
                    <span>Current strength <strong className="text-foreground">{rec.strength}%</strong></span>
                    <div className="h-1.5 w-32 max-w-full rounded-full overflow-hidden bg-muted">
                      <div className="h-full bg-primary rounded-full" style={{ width: `${rec.strength}%` }} />
                    </div>
                  </div>
                  <button type="button" aria-label={`Start review for ${rec.concept}`}
                    onClick={() => setReviewConcept({ label: rec.concept, strength: rec.strength })}
                    className="primary-action px-5 py-2 motion-safe:active:scale-[0.97] motion-reduce:active:scale-100 duration-100">
                    Start
                  </button>
                </div>
              ))}
            </div>
          </motion.div>

          {upcoming.length > 0 && <section className="soft-card p-4 md:p-6">
            <h2 className="text-lg font-semibold mb-3">Upcoming reviews</h2>
            <ul className="max-h-72 overflow-auto divide-y divide-border">
              {upcoming.map(item => <li key={item.concept} className="flex flex-wrap justify-between gap-2 py-3">
                <strong className="break-words">{item.concept}</strong>
                <time className="text-primary" dateTime={item.nextReviewAt}>
                  {new Date(item.nextReviewAt).toLocaleString(undefined, {dateStyle:'medium', timeStyle:'short'})}
                </time>
              </li>)}
            </ul>
          </section>}

          {/* Week Calendar */}
          <motion.div
            initial={cachedOnMount ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.25 }}
            className="soft-card p-4 md:p-6"
          >
            <h2 className="text-lg md:text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
              <div className="w-5 h-5">
                <LottieIcon name="calendar" size={20} />
              </div>
              Week Overview
            </h2>
            <p className="text-sm text-muted-foreground mb-4">Completed reviews by day</p>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {weekSchedule.map((day, index) => (
                <button key={day.day} aria-pressed={selectedDay === index}
                  aria-current={index === todayIndex ? 'date' : undefined}
                  onClick={() => setSelectedDay(index)}
                  className="rounded-xl py-3 border border-border hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary/10">
                  <span className="block text-sm font-semibold">{index === todayIndex ? 'Today' : day.day}</span>
                  <span className="block text-xs text-muted-foreground">{dateLabel(index)}</span>
                  <span className="block mt-2 text-xl font-semibold tabular-nums">
                    {index > todayIndex ? '—' : day.completed}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-4 text-sm" aria-live="polite">
              <p className="font-semibold">{dateLabel(selectedDay)}</p>
              {selectedDay > todayIndex ? <p className="text-muted-foreground">Upcoming day</p>
                : !weekSchedule[selectedDay]?.completed ? <p className="text-muted-foreground">No reviews recorded.</p>
                : <ul className="divide-y divide-border">
                  {weekSchedule[selectedDay].reviews?.map((review, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 py-2">
                      <span>{review.concept}</span>
                      <span className="font-medium text-primary">{review.score == null ? 'Reviewed' : review.score + '%'}</span>
                    </li>
                  ))}
                  {!weekSchedule[selectedDay].reviews && <li>{weekSchedule[selectedDay].completed} completed</li>}
                </ul>}
            </div>
          </motion.div>
        </div>

        {/* Upcoming Milestones */}
        <motion.div
          initial={cachedOnMount ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
          className="soft-card p-6"
        >
          <h2 className="text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
            <div className="w-5 h-5">
              <LottieIcon name="chart" size={20} />
            </div>
            Milestones
          </h2>
          <div className="space-y-4">
            {upcomingMilestones.map((milestone, index) => (
              <motion.div
                key={milestone.title}
                initial={cachedOnMount ? false : { opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.9 + index * 0.1 }}
                className="bg-primary/5 border border-border rounded-lg p-4"
              >
                <div className="flex items-start gap-2 justify-between mb-3">
                  <h4 className="text-foreground font-semibold text-sm">{milestone.title}</h4>
                  <span className="text-xs text-muted-foreground">{milestone.dueDate}</span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Progress</span>
                    <span className="text-sm font-semibold text-primary">{milestone.progress}%</span>
                  </div>
                  <div className="h-2 bg-[rgba(255,255,255,0.1)] rounded-full overflow-hidden">
                    <motion.div
                      initial={cachedOnMount ? false : { width: 0 }}
                      animate={{ width: `${milestone.progress}%` }}
                      transition={{ delay: 1.0 + index * 0.1, duration: 0.8 }}
                      className="h-full bg-gradient-to-r from-primary to-accent"
                    />
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Review Quiz Modal */}
      {reviewConcept && (
        <ReviewQuiz
          concept={reviewConcept.label}
          strength={reviewConcept.strength}
          onComplete={strength => {
            setSaved({ label: reviewConcept.label, strength, date: new Date().toDateString() });
            void fetchPlan(true);
          }}
          onClose={() => setReviewConcept(null)}
        />
      )}
        </>
      )}
    </div>
  );
}
