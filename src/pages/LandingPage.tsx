import { ArrowRight, ChevronDown, Moon, Sun } from '@/components/Symbols';
import { useTheme } from '@/lib/theme';

interface LandingPageProps {
  onGetStarted: () => void;
  onSignIn: () => void;
  onViewDemo?: () => void;
}

const guides = [
  {
    title: 'Turn a chapter into a map you can explain',
    image: '/assets/knowledge-graph.svg',
    intro: 'Start with one topic and follow its connections in Brain Map.',
    body: [
      'Upload a short chapter or paste your notes. Open Brain Map and search for a term you remember. Choose a result to see its position, strength and related concepts.',
      'For example, start with a chapter on operating systems. If you see a connection between paging and virtual memory, explain the link in your own words. Then open the second concept and check its definition against the chapter.',
      'Connections suggest that two ideas are related. They do not tell you why. Write a sentence that explains each link you follow, then use Review This Concept to test yourself.'
    ],
  },
  {
    title: 'Plan a 15-minute review before class',
    image: '/assets/smart-planning.svg',
    intro: 'Use the planner to decide where a short study session will help.',
    body: [
      'In Settings, set Preferred Study Duration to 15 minutes. Open Study Planner and select Generate Plan if automatic planning is off. The planner puts lower-strength concepts first and leaves out topics you reviewed today.',
      'Choose Start beside the first recommendation. Read every question before looking at the options. After you answer, use the explanation to locate the line in your notes that supports it.',
      'Close the quiz and check your completed reviews. Planned minutes are estimates. If the first topic took the full session, save the remaining questions for later.'
    ],
  },
  {
    title: 'Read a memory forecast without confusing it with a score',
    image: '/assets/memory-prediction.svg',
    intro: 'Learn what today’s value means and why the curve changes.',
    body: [
      'The first point is the current strength of a concept. The rest of the curve estimates how it might change over the next 30 days if you skip further reviews. The red line marks the 30% threshold.',
      'Quiz scores describe your answers. Strength also reflects factors such as review history and connected concepts. A correct answer can improve both numbers by different amounts.',
      'Pick one concept below the threshold, complete a quiz and reopen the dashboard. Check the review count and the new starting point. The forecast may now feature a different concept if your weakest topic changed.'
    ],
  },
  {
    title: 'Ask a better question about your notes',
    image: '/assets/ai.svg',
    intro: 'Get a focused explanation by naming the concepts and the example.',
    body: [
      'Start with the exact terms in your notes. Instead of asking for an entire module summary, try “Compare FIFO and LRU using the reference string in my notes. At which request do they first differ?”',
      'Open the related concepts and compare the answer with the original example. Check each step, especially when a formula or a numerical result is involved. The assistant can miss context.',
      'Close the explanation and work through the same example on paper. If your result differs, ask about the first step where your calculations diverge.'
    ],
  },
  {
    title: 'Use your insights to choose a topic',
    image: '/assets/quick-insights.svg',
    intro: 'Look for a topic that needs another review.',
    body: [
      'Open Insights and compare your recent results. Pick one topic you found difficult and explain it without looking at your notes.',
      'Check your explanation against the original material. Write down one question about the part you missed and try it again in your next session.',
    ],
  },
  {
    title: 'Space your reviews over several days',
    image: '/assets/space-repetion.svg',
    intro: 'Practise recalling an answer after a gap.',
    body: [
      'After a study session, close your notes and write down the main idea. Try the same question tomorrow before you read the answer.',
      'If you remember it easily, wait a few days before trying again. If you struggle, check the missing step and revisit it sooner.',
    ],
  },
];

function ConceptMap() {
  const topics = [
    ['Processes', 91, 86], ['Threads', 227, 39], ['Scheduling', 398, 85],
    ['Memory', 86, 255], ['Paging', 228, 307], ['File systems', 401, 259],
  ] as const;
  return (
    <svg viewBox="0 0 490 350" className="w-full max-w-md"
      role="img"
      aria-label="Example map connecting operating systems to processes, scheduling, memory and file systems">
      <g stroke="var(--primary)" strokeOpacity=".55" strokeWidth="2" fill="none">
        <path d="M91 86 Q117 172 245 174 T398 85 M86 255 Q152 189 245 174 T401 259" />
        <path d="M91 86 Q130 23 227 39 T398 85 M86 255 Q130 322 228 307" />
      </g>
      {topics.map(([label,x,y]) => (
        <g key={label} transform={`translate(${x} ${y})`}>
          <circle r="14" fill="var(--background)" stroke="var(--primary)" strokeWidth="2" />
          <circle r="7" fill={y < 160 ? "var(--logo-cyan)" : "var(--primary)"} />
          <text textAnchor="middle" y={y < 160 ? -23 : 35} fill="currentColor" fontSize="18" fontWeight="530">{label}</text>
        </g>
      ))}
      <rect x="134" y="143" width="222" height="60" rx="30" fill="var(--primary)" />
      <text x="245" y="180" textAnchor="middle" fill="var(--primary-foreground)" fontSize="21" fontWeight="600">Operating systems</text>
    </svg>
  );
}

export function LandingPage({ onGetStarted, onSignIn, onViewDemo }: LandingPageProps) {
  const { dark, toggle } = useTheme();
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-10">
      <header className="flex items-center justify-between py-5 border-b border-border">
        <div className="flex items-center gap-2">
          <img className="rounded-xl" src="/neuroweave-logo.png" width="36" height="36" alt="" />
          <span className="wordmark">Neuroweave</span>
        </div>
        <div className="flex items-center gap-3 sm:gap-6">
          <button aria-label="Toggle theme" onClick={toggle} className="p-2 rounded-full hover:bg-muted">
            {dark ? <Sun /> : <Moon />}
          </button>
          <button onClick={onSignIn} className="font-semibold text-primary">Sign in</button>
        </div>
      </header>
      <section className="flex flex-col lg:flex-row items-center gap-6 lg:gap-12 py-12 sm:py-20">
        <div className="flex-1">
          <h1 className="reading-title text-[clamp(3rem,5.7vw,5.5rem)]">
            See how your<br />notes <em className="text-primary">connect.</em>
          </h1>
          <p className="mt-5 max-w-md text-lg sm:text-xl leading-relaxed text-muted-foreground">
            Turn your study material into a concept map. Test what you remember and plan what to review next.
          </p>
          <div className="flex items-center gap-6 flex-wrap mt-8">
            <button onClick={onGetStarted} className="primary-action flex items-center gap-3 py-3 px-5 text-base">
              Get started <ArrowRight size={18} />
            </button>
            <button onClick={onViewDemo} className="text-base font-semibold hover:underline">Study guides</button>
          </div>
        </div>
        <img src="/assets/ai-tutor.svg" alt="" className="landing-tutor w-full max-w-md lg:w-[46%] h-64 sm:h-80 lg:h-96 object-contain" />
      </section>
      <section id="landing-features" className="border-t border-border pt-10 pb-12 scroll-mt-4">
        <h2 className="reading-title text-4xl sm:text-5xl mb-5">Study guides</h2>
        <div className="reading-list">
          {guides.map(guide => (
            <article key={guide.title}>
              <details className="group">
                <summary className="flex items-center gap-3 sm:gap-7 list-none [&::-webkit-details-marker]:hidden">
                  <img src={guide.image} alt="" loading="lazy" className="guide-animation object-contain w-16 h-16 sm:w-32 sm:h-24" />
                  <div className="flex-1">
                    <h3 className="text-lg sm:text-2xl font-semibold tracking-tight group-hover:text-primary">{guide.title}</h3>
                    <p className="text-muted-foreground mt-1 hidden sm:block">{guide.intro}</p>
                  </div>
                  <ChevronDown className="shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <div className="sm:ml-[9.75rem] max-w-[65ch] space-y-5 text-lg leading-relaxed py-6">
                  {guide.image === '/assets/knowledge-graph.svg' && <ConceptMap />}
                  {guide.body.map(text => <p key={text}>{text}</p>)}
                </div>
              </details>
            </article>
          ))}
        </div>
      </section>
      <footer className="border-t border-border py-6 text-muted-foreground text-sm">
        &copy; {new Date().getFullYear()} Neuroweave
      </footer>
    </div>
  );
}
