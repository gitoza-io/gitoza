import { ResultStackBar } from "./RunSuiteBreakdownList";

function runResultCounts(run) {
  const total = Number(run?.total_cases) || 0;
  const passed = Number(run?.passed) || 0;
  const failed = Number(run?.failed) || 0;
  const skipped = Number(run?.skipped) || 0;
  const pending = Math.max(0, total - passed - failed - skipped);
  return { total, passed, failed, skipped, pending };
}

/**
 * Overall execution phase for the run row (pass / fail / not run / in progress).
 */
function runExecutionPhase({ total, passed, failed, pending, status }) {
  const s = String(status || "").trim().toLowerCase();
  if (total <= 0 || s === "not_started" || (passed === 0 && failed === 0 && pending === total)) {
    return { key: "not_run", label: "Not run" };
  }
  if (s === "in_progress" || pending > 0) {
    return { key: "in_progress", label: "In progress" };
  }
  if (failed > 0 || s === "failed") {
    return { key: "fail", label: "Fail" };
  }
  return { key: "pass", label: "Pass" };
}

const PHASE_PILL = {
  pass: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300",
  fail: "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300",
  not_run: "bg-slate-100 text-slate-600 dark:bg-slate-600/30 dark:text-slate-400",
  in_progress: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
};

const COUNT_BADGE = {
  pass: "bg-emerald-500/15 text-emerald-700 ring-emerald-500/25 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-400/30",
  fail: "bg-rose-500/15 text-rose-700 ring-rose-500/25 dark:bg-rose-500/20 dark:text-rose-300 dark:ring-rose-400/30",
  not_run:
    "bg-slate-500/10 text-slate-600 ring-slate-400/30 dark:bg-slate-500/20 dark:text-slate-300 dark:ring-slate-500/40",
  in_progress:
    "bg-amber-500/15 text-amber-800 ring-amber-500/25 dark:bg-amber-500/20 dark:text-amber-300 dark:ring-amber-400/30",
};

function CountBadge({ tone, label, count, title }) {
  if (count <= 0) return null;
  return (
    <span
      className={`inline-flex h-5 min-w-[1.25rem] items-center justify-center gap-0.5 rounded-full px-1.5 text-[10px] font-semibold tabular-nums ring-1 ring-inset ${COUNT_BADGE[tone]}`}
      title={title || `${count} ${label}`}
    >
      <span className="opacity-70">{label}</span>
      <span>{count}</span>
    </span>
  );
}

/** Same-line execution summary: phase pill + stack bar + count badges. */
export default function RunExecutionInline({ run }) {
  const counts = runResultCounts(run);
  const { total, passed, failed, skipped, pending } = counts;
  const phase = runExecutionPhase({ ...counts, status: run?.status });
  // Remaining open cases while a run is active read as "in progress"; otherwise "not run".
  const openTone = phase.key === "in_progress" ? "in_progress" : "not_run";
  const openLabel = phase.key === "in_progress" ? "Open" : "Not run";

  return (
    <div
      className="flex min-w-0 shrink-0 items-center gap-2"
      title={`${phase.label}: ${passed} pass, ${failed} fail, ${pending} ${openLabel.toLowerCase()}${skipped ? `, ${skipped} skip` : ""} of ${total}`}
    >
      <span
        className={`hidden shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium sm:inline ${PHASE_PILL[phase.key]}`}
      >
        {phase.label}
      </span>
      <div className="w-14 shrink-0 sm:w-20">
        {total > 0 ? (
          <ResultStackBar
            passed={passed}
            failed={failed}
            skipped={skipped}
            pending={pending}
            thin
          />
        ) : (
          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
            role="img"
            aria-label="No cases in run"
          />
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <CountBadge tone="pass" label="Pass" count={passed} title={`${passed} passed`} />
        <CountBadge tone="fail" label="Fail" count={failed} title={`${failed} failed`} />
        <CountBadge
          tone={openTone}
          label={phase.key === "in_progress" ? "Open" : "Not run"}
          count={pending}
          title={`${pending} ${openLabel.toLowerCase()}`}
        />
        <CountBadge tone="not_run" label="Skip" count={skipped} title={`${skipped} skipped`} />
      </div>
    </div>
  );
}
