import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, TrendingUp, Lightbulb, Target } from '@/components/Symbols';
import { getAIInsights, type AIInsight } from '@/lib/api';

interface InsightDisplay extends AIInsight {
  icon: React.ReactNode;
}

interface AIInsightCardsProps {
  insights?: AIInsight[];
}

const iconMap: Record<string, React.ReactNode> = {
  warning: <AlertCircle className="w-5 h-5" />,
  success: <TrendingUp className="w-5 h-5" />,
  suggestion: <Lightbulb className="w-5 h-5" />,
  info: <Target className="w-5 h-5" />,
};

export function AIInsightCards({ insights: propInsights }: AIInsightCardsProps = {}) {
  const [insights, setInsights] = useState<InsightDisplay[]>([]);

  useEffect(() => {
    if (propInsights) {
      setInsights(propInsights.map((item) => ({ ...item, icon: iconMap[item.type] ?? iconMap.info })));
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const data = await getAIInsights();
        if (cancelled) return;
        setInsights(data.map((item) => ({ ...item, icon: iconMap[item.type] ?? iconMap.info })));
      } catch {
        // ignore
      }
    })();

    return () => { cancelled = true; };
  }, [propInsights]);

  return (
    <div className="reading-list">
      {insights.map((insight, index) => {
        return (
          <motion.div
            key={insight.title}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
            className="py-4"
          >
            <div className="flex items-start gap-4">
              <div className="text-primary shrink-0">
                {insight.icon}
              </div>
              <div className="flex-1">
                <h3 className="text-foreground font-semibold mb-1.5 text-lg">{insight.title}</h3>
                <p className="text-muted-foreground text-base leading-relaxed">{insight.description}</p>
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
