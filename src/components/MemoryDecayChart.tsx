import { useState } from 'react';
import { usePageData } from '@/hooks/usePageData';
import { motion } from 'motion/react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { TrendingDown, Info } from '@/components/Symbols';
import { getMemoryDecay, getMemoryHeatmap } from '@/lib/api';

export function MemoryDecayChart() {
  const [choice, setChoice] = useState('');
  const topics = usePageData('heatmap', getMemoryHeatmap);
  const options = topics.data ?? [];
  const strongest = options.reduce((best, item) =>
    item.strength > best.strength ? item : best, options[0]);
  const concept = options.find(item => item.topic === choice)?.topic ?? strongest?.topic;
  const { cachedOnMount, data: decayData = [], failed, loading } = usePageData(
    'decay:' + concept, () => getMemoryDecay(concept), Boolean(concept));

  // Use backend-provided decay curve directly (already NAMA-aligned)
  const displayData = decayData.map((point) => ({
    ...point,
    strength: Math.max(0.0, Math.min(1.0, point.strength)),
  }));

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="glass-panel rounded-lg p-3 shadow-lg">
          <p className="text-foreground font-semibold">Day {data.day}</p>
          <p className="text-primary">
            Memory Strength: {(data.strength * 100).toFixed(1)}%
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <motion.div
      initial={cachedOnMount ? false : { opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="soft-card p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-xl font-semibold mb-1 flex items-center gap-2">
            <TrendingDown className="w-5 h-5 text-primary" /> Memory Decay Curve
          </h2>
          <p className="text-sm text-muted-foreground">Predicted memory strength over the next 30 days</p>
        </div>
        {options.length > 0 && <select aria-label="Forecast concept" value={concept}
          onChange={e => setChoice(e.target.value)}
          className="min-w-0 max-w-full sm:max-w-72 rounded-lg bg-card border border-border px-3 py-2">
          {options.map(item => <option key={item.topic} value={item.topic}>{item.topic} ({item.strength}%)</option>)}
        </select>}
      </div>
      {topics.failed || failed ? <p role="alert">Memory forecast unavailable.</p>
        : topics.loading || loading ? <p role="status">Loading forecast…</p>
        : !concept ? <p>Upload a document to see your first forecast.</p>
        : !displayData.length ? <p>No forecast available for this concept.</p>
        : <>
      <ResponsiveContainer width="100%" height={250}>
        <LineChart data={displayData}>
          <defs>
            <linearGradient id="decayGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#FF4D6D" stopOpacity={0.1} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis axisLine={false} tickLine={false} height={44}
            dataKey="day" ticks={[0, 5, 10, 15, 20, 25, 30]} minTickGap={18}
            stroke="var(--muted-foreground)"
            label={{ value: 'Days from today', position: 'insideBottom', offset: -5, fill: 'var(--muted-foreground)' }}
          />
          <YAxis axisLine={false} tickLine={false}
            stroke="var(--muted-foreground)"
            domain={[0, 1]}
            ticks={[0, 0.25, 0.5, 0.75, 1.0]}
            tickFormatter={(value) => `${(value * 100).toFixed(0)}%`}
            width={50}
          />
          <Tooltip content={<CustomTooltip />} />

          {/* Critical threshold line */}
          <ReferenceLine
            y={0.3}
            stroke="#FF4D6D"
            strokeDasharray="5 5"
            label={{ value: 'Critical Review Needed', position: 'insideTopRight', fill: '#FF4D6D', fontSize: 12 }}
          />

          <Line isAnimationActive={!cachedOnMount}
            type="monotone"
            dataKey="strength"
            stroke="var(--primary)"
            strokeWidth={3}
            dot={false}
            activeDot={{ r: 8, fill: 'var(--primary)', stroke: '#fff', strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
      {displayData.every(point => point.strength === 0) &&
        <p className="text-sm text-muted-foreground mt-2">The forecast stays at 0%. Review this concept or choose another topic above.</p>}

      <div className="mt-4 flex flex-wrap gap-3 [&>*]:flex-auto">
        <div className="bg-primary/10 border border-border rounded-lg p-3">
          <p className="text-xs text-muted-foreground mb-1">Current Strength</p>
          <p className="text-lg font-bold text-primary">
            {displayData.length > 0 ? (displayData[0].strength * 100).toFixed(1) : '--'}%
          </p>
        </div>
        <div className="bg-[rgba(255,184,0,0.1)] border border-[rgba(255,184,0,0.2)] rounded-lg p-3">
          <p className="text-xs text-muted-foreground mb-1">Projection</p>
          <p className="text-lg font-bold text-[#FFB800]">{displayData.length > 0 ? displayData.length - 1 : '--'} days</p>
        </div>
        <div className="bg-[rgba(48,207,251,0.1)] border border-[rgba(48,207,251,0.2)] rounded-lg p-3">
          <p className="text-xs text-muted-foreground mb-1">Reviews</p>
          <p className="text-lg font-bold text-[#30CFFB]">
            {displayData[0]?.reviewCount ?? '--'}
          </p>
        </div>
      </div>

      <div className="mt-4 bg-primary/5 border border-border rounded-lg p-3 flex items-start gap-2">
        <Info className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          This 30-day forecast assumes no further reviews. Strength below 30% calls for review.
          The review count includes completed reviews of this concept only.
        </p>
      </div>
      </>}
    </motion.div>
  );
}
