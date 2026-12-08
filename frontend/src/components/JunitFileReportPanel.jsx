import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { getJunitCaseDetail } from "../services/api";
import { getInvokeErrorMessage } from "../utils/invokeError";
import { useDetailFind } from "../hooks/useDetailFind";
import DetailFindBar from "./DetailFindBar";
import DetailPanel from "./DetailPanel";
import { CaseResultIcon } from "./CaseResultButtons";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "failed", label: "Failed" },
  { id: "passed", label: "Passed" },
  { id: "skipped", label: "Skipped" },
];

function matchesFilter(result, filter) {
  const r = (result || "").toLowerCase();
  if (filter === "all") return true;
  if (filter === "failed") return r === "failed" || r === "error";
  return r === filter;
}

function formatDuration(sec) {
  if (sec == null || Number.isNaN(Number(sec))) return "—";
  return `${Number(sec).toFixed(3)}s`;
}

function caseKey(suiteName, c) {
  return `${suiteName}:${c.case_index}:${c.name}`;
}

function StatsBlock({ stats }) {
  if (!stats) return null;
  return (
    <dl className="grid grid-cols-[7rem_1fr] gap-2 text-sm">
      <dt className="text-slate-500 dark:text-slate-400">Total</dt>
      <dd className="tabular-nums">{stats.total ?? 0}</dd>
      <dt className="text-slate-500 dark:text-slate-400">Passed</dt>
      <dd className="tabular-nums text-emerald-700 dark:text-emerald-300">{stats.passed ?? 0}</dd>
      <dt className="text-slate-500 dark:text-slate-400">Failed</dt>
      <dd className="tabular-nums text-red-700 dark:text-red-300">{stats.failed ?? 0}</dd>
      <dt className="text-slate-500 dark:text-slate-400">Errors</dt>
      <dd className="tabular-nums text-red-700 dark:text-red-300">{stats.error ?? 0}</dd>
      <dt className="text-slate-500 dark:text-slate-400">Skipped</dt>
      <dd className="tabular-nums text-amber-700 dark:text-amber-300">{stats.skipped ?? 0}</dd>
    </dl>
  );
}

function CaseExpandedBody({ caseRow, detail, loading, error }) {
  const result = (detail?.result || caseRow.result || "").toLowerCase();
  const isFailure = result === "failed" || result === "error";
  const failureMessage = detail?.failure_message ?? caseRow.failure_message ?? null;
  const failureBody = detail?.failure_body ?? null;
  const systemOut = detail?.system_out ?? null;
  const duration = detail?.duration_sec ?? caseRow.duration_sec;
  const classname = detail?.classname ?? caseRow.classname;

  return (
    <div className="space-y-3 border-t border-slate-100 px-2 py-3 pl-9 dark:border-slate-800">
      {loading ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">Loading details…</p>
      ) : null}
      {error ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">{error}</p>
      ) : null}

      <dl className="grid grid-cols-[6.5rem_1fr] gap-x-2 gap-y-1 text-sm">
        <dt className="text-slate-500 dark:text-slate-400">Result</dt>
        <dd className="capitalize">{result || "unknown"}</dd>
        {classname ? (
          <>
            <dt className="text-slate-500 dark:text-slate-400">Class</dt>
            <dd className="min-w-0 break-all font-mono text-xs">{classname}</dd>
          </>
        ) : null}
        <dt className="text-slate-500 dark:text-slate-400">Duration</dt>
        <dd className="tabular-nums">{formatDuration(duration)}</dd>
      </dl>

      {isFailure && !failureMessage && !failureBody && !loading ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          No failure message was recorded for this test.
        </p>
      ) : null}

      {failureMessage ? (
        <div>
          <h4 className="mb-1 text-xs font-semibold text-red-700 dark:text-red-300">
            Failure message
          </h4>
          <pre className="whitespace-pre-wrap rounded bg-red-50 p-2.5 text-xs text-red-900 dark:bg-red-950/40 dark:text-red-100">
            {failureMessage}
          </pre>
        </div>
      ) : null}

      {failureBody ? (
        <div>
          <h4 className="mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
            Stack trace
          </h4>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded bg-slate-100 p-2.5 font-mono text-xs text-slate-800 dark:bg-slate-900 dark:text-slate-100">
            {failureBody}
          </pre>
        </div>
      ) : null}

      {systemOut ? (
        <div>
          <h4 className="mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
            System out
          </h4>
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-slate-100 p-2.5 font-mono text-xs dark:bg-slate-900">
            {systemOut}
          </pre>
        </div>
      ) : null}
    </div>
  );
}

/**
 * File-level JUnit report: totals, filter chips, suites with expandable cases.
 */
function JunitFileReportPanel({
  fileName,
  filePath,
  /** Absolute path for the detail subtitle; API calls still use relative `filePath`. */
  displayPath = null,
  summary = null,
  repoSlug = null,
}) {
  const subtitlePath = displayPath || filePath;
  const findRootRef = useRef(null);
  const [filter, setFilter] = useState("all");
  const [expandedKeys, setExpandedKeys] = useState({});
  const [detailByKey, setDetailByKey] = useState({});
  const [loadingKeys, setLoadingKeys] = useState({});
  const [errorByKey, setErrorByKey] = useState({});

  const summaryPathKey = summary?.path ?? filePath;
  useEffect(() => {
    setFilter("all");
    setExpandedKeys({});
    setDetailByKey({});
    setLoadingKeys({});
    setErrorByKey({});
  }, [summaryPathKey]);

  const suites = useMemo(() => {
    const list = summary?.suites ?? [];
    return list
      .map((suite) => ({
        ...suite,
        cases: (suite.cases || []).filter((c) => matchesFilter(c.result, filter)),
      }))
      .filter((suite) => suite.cases.length > 0 || filter === "all");
  }, [summary, filter]);

  const findContentKey = useMemo(
    () =>
      `${Object.keys(expandedKeys).filter((k) => expandedKeys[k]).sort().join(",")}|${Object.keys(detailByKey).sort().join(",")}|${filter}`,
    [expandedKeys, detailByKey, filter],
  );

  const find = useDetailFind(findRootRef, true, summaryPathKey, findContentKey);

  const loadCaseDetail = useCallback(
    async (key, suiteName, c) => {
      if (!repoSlug || !filePath || detailByKey[key] != null) return;
      setLoadingKeys((prev) => ({ ...prev, [key]: true }));
      setErrorByKey((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      try {
        const detail = await getJunitCaseDetail(
          filePath,
          {
            classname: c.classname ?? null,
            name: c.name,
            suiteName: suiteName ?? null,
            caseIndex: c.case_index ?? null,
          },
          repoSlug,
        );
        setDetailByKey((prev) => ({ ...prev, [key]: detail }));
      } catch (err) {
        setErrorByKey((prev) => ({
          ...prev,
          [key]: getInvokeErrorMessage(err) || "Failed to load test case",
        }));
      } finally {
        setLoadingKeys((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    },
    [repoSlug, filePath, detailByKey],
  );

  const toggleCase = useCallback(
    (suiteName, c) => {
      const key = caseKey(suiteName, c);
      setExpandedKeys((prev) => {
        const open = !prev[key];
        if (open) void loadCaseDetail(key, suiteName, c);
        return { ...prev, [key]: open };
      });
    },
    [loadCaseDetail],
  );

  return (
    <DetailPanel
      title={fileName}
      subtitle={
        subtitlePath ? (
          <span className="break-all font-mono" title={subtitlePath}>
            {subtitlePath}
          </span>
        ) : null
      }
    >
      <div ref={findRootRef} className="flex min-h-0 flex-1 flex-col">
        {find.open ? (
          <DetailFindBar
            query={find.query}
            onQueryChange={find.onQueryChange}
            matchIndex={find.matchIndex}
            matchCount={find.matchCount}
            onNext={find.goNext}
            onPrev={find.goPrev}
            onClose={find.close}
            inputRef={find.inputRef}
            onInputKeyDown={find.onInputKeyDown}
          />
        ) : null}
        <div className="space-y-5 p-2">
          <StatsBlock stats={summary?.stats} />

          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={
                    active
                      ? "rounded-ui bg-slate-800 px-2.5 py-1 text-xs font-medium text-white dark:bg-slate-200 dark:text-slate-900"
                      : "rounded-ui border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-list-hover dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
                  }
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {suites.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {filter === "all"
                ? "No test cases in this file."
                : `No ${filter} cases in this file.`}
            </p>
          ) : (
            suites.map((suite) => (
              <section key={suite.name} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 px-1">
                  <h3 className="min-w-0 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {suite.name}
                  </h3>
                  <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {suite.stats?.failed || suite.stats?.error
                      ? `${(suite.stats.failed ?? 0) + (suite.stats.error ?? 0)} failed / ${suite.case_count}`
                      : `${suite.case_count} tests`}
                  </span>
                </div>
                <ul className="divide-y divide-slate-100 rounded-ui border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                  {suite.cases.map((c) => {
                    const key = caseKey(suite.name, c);
                    const open = Boolean(expandedKeys[key]);
                    const iconResult =
                      (c.result || "").toLowerCase() === "error" ? "failed" : c.result;
                    return (
                      <li key={key} className={open ? "bg-slate-50/80 dark:bg-slate-900/40" : ""}>
                        <button
                          type="button"
                          aria-expanded={open}
                          onClick={() => toggleCase(suite.name, c)}
                          className="flex w-full items-start gap-1.5 px-1.5 py-2 text-left transition hover:bg-list-hover dark:hover:bg-slate-800/60"
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-slate-400">
                            {open ? (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                            )}
                          </span>
                          <span className="mt-0.5 shrink-0">
                            <CaseResultIcon result={iconResult} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm text-slate-800 dark:text-slate-100">
                              {c.name}
                            </span>
                            {c.classname ? (
                              <span className="block truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {c.classname}
                              </span>
                            ) : null}
                            {!open && c.failure_message ? (
                              <span className="mt-0.5 line-clamp-1 block text-xs text-red-600 dark:text-red-400">
                                {c.failure_message}
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 shrink-0 tabular-nums text-xs text-slate-500 dark:text-slate-400">
                            {formatDuration(c.duration_sec)}
                          </span>
                        </button>
                        {open ? (
                          <CaseExpandedBody
                            caseRow={c}
                            detail={detailByKey[key]}
                            loading={Boolean(loadingKeys[key])}
                            error={errorByKey[key] || null}
                          />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>
      </div>
    </DetailPanel>
  );
}

export default JunitFileReportPanel;
