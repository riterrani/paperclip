import { Link } from "@/lib/router";
import { useQuery } from "@tanstack/react-query";
import { issuesApi, type IssueClarification } from "../api/issues";
import { queryKeys } from "../lib/queryKeys";
import { cn } from "../lib/utils";

interface OpenClarificationsPanelProps {
  companyId: string;
}

export function OpenClarificationsPanel({ companyId }: OpenClarificationsPanelProps) {
  const { data: clarifications } = useQuery({
    queryKey: queryKeys.issues.clarifications(companyId),
    queryFn: () => issuesApi.listClarifications(companyId, { status: "todo,in_progress,blocked,in_review" }),
    enabled: !!companyId,
  });

  const items = clarifications ?? [];

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Open Clarifications
        </h3>
        <span className="text-xs text-muted-foreground">{items.length}</span>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-border p-4">
          <p className="text-sm text-muted-foreground">No open clarification requests.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.slice(0, 6).map((item) => (
            <ClarificationCard key={item.requestCommentId} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}

function ClarificationCard({ item }: { item: IssueClarification }) {
  return (
    <Link
      to={`/issues/${item.issueId}`}
      className="block rounded-xl border border-border bg-background/70 p-4 no-underline transition-colors hover:bg-accent/40"
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-xs font-mono text-muted-foreground">
            {item.issueTitle}
          </div>
          <div className="mt-1 line-clamp-2 text-sm font-medium text-foreground">
            {item.summary || "Clarification needed"}
          </div>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide",
            item.blocking
              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
              : "bg-sky-500/15 text-sky-700 dark:text-sky-300",
          )}
        >
          {item.blocking ? "blocking" : "non-blocking"}
        </span>
      </div>

      <p className="line-clamp-3 text-sm text-muted-foreground">
        {item.question}
      </p>

      {item.recommendation ? (
        <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Recommendation:</span> {item.recommendation}
        </p>
      ) : null}
    </Link>
  );
}
