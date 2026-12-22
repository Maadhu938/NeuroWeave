function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`skeleton-shimmer rounded-md ${className || ""}`}
      {...props}
    />
  );
}

export { Skeleton };

export function PageSkeleton({ summary = false }: { summary?: boolean }) {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">Loading study data</span>
      {summary && <div className="grid grid-cols-2 sm:grid-cols-4 gap-5">
        {[0,1,2,3].map(i => <div key={i} className="space-y-3">
          <Skeleton className="h-3 w-2/3" />
          <Skeleton className="h-7 w-1/3" />
        </div>)}
      </div>}
      <div className="divide-y divide-border">
        {[0,1,2].map(i => <div key={i} className="flex gap-4 py-5 items-center">
          <Skeleton className="size-10 shrink-0 rounded-xl" />
          <div className="space-y-3 flex-1">
            <Skeleton className="h-4 w-2/5 max-w-64" />
            <Skeleton className={i === 1 ? 'h-3 w-2/3' : 'h-3 w-5/6'} />
          </div>
        </div>)}
      </div>
      <div className="chart-pair">
        {[0,1].map(i => <div key={i} className="soft-card p-5 space-y-5">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-2 w-4/5" />
          <Skeleton className="h-2 w-3/5" />
          <Skeleton className="h-2 w-2/5" />
        </div>)}
      </div>
    </div>
  );
}
