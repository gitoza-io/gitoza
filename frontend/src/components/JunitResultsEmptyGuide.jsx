import { BookOpen, CloudDownload, Settings2 } from "lucide-react";
import DetailPanelEmpty from "./DetailPanelEmpty";
import { SUPPORT_URLS } from "../constants/supportLinks";
import { SECONDARY_BUTTON_CLASS } from "../constants/uiRadius";
import { openExternalUrl } from "../utils/openExternalUrl";

/**
 * Example Import path shown in empty / zero-discovery guidance.
 * @param {string | null | undefined} repoSlug
 * @returns {string}
 */
export function testResultsImportExamplePath(repoSlug) {
  const slug = (repoSlug ?? "").trim() || "{workspace_slug}";
  return `${slug}/test_results/run-987/junit.xml`;
}

/**
 * Guided empty state when Test Results has no JUnit XML or Import discovered nothing.
 *
 * @param {{
 *   repoSlug?: string | null;
 *   variant?: "folder" | "import";
 *   storageSyncConfigured?: boolean;
 *   onImport?: (() => void) | null;
 *   onOpenStorageSyncSettings?: (() => void) | null;
 * }} props
 */
function JunitResultsEmptyGuide({
  repoSlug = null,
  variant = "folder",
  storageSyncConfigured = false,
  onImport = null,
  onOpenStorageSyncSettings = null,
}) {
  const examplePath = testResultsImportExamplePath(repoSlug);
  const title =
    variant === "import"
      ? "Nothing found under test_results"
      : "Nothing found in this folder";
  const description =
    variant === "import"
      ? "Import looks for JUnit XML in a run folder under your workspace slug. CI must create that path — for example:"
      : "No JUnit XML here. For Import from Storage Sync, CI must upload under a run folder — for example:";

  const openHelp = () => {
    openExternalUrl(SUPPORT_URLS.testResultsCi).catch(() => {});
  };

  const actions = (
    <div className="flex flex-col items-center gap-3">
      <code className="max-w-full break-all rounded-ui border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-[11px] leading-snug text-slate-700 dark:border-slate-600 dark:bg-slate-900/60 dark:text-slate-200">
        {examplePath}
      </code>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          className={`${SECONDARY_BUTTON_CLASS} inline-flex items-center gap-1.5`}
          onClick={openHelp}
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden />
          Help
        </button>
        {storageSyncConfigured && typeof onImport === "function" ? (
          <button
            type="button"
            className={`${SECONDARY_BUTTON_CLASS} inline-flex items-center gap-1.5`}
            onClick={onImport}
          >
            <CloudDownload className="h-3.5 w-3.5" aria-hidden />
            Import again
          </button>
        ) : null}
        {!storageSyncConfigured && typeof onOpenStorageSyncSettings === "function" ? (
          <button
            type="button"
            className={`${SECONDARY_BUTTON_CLASS} inline-flex items-center gap-1.5`}
            onClick={onOpenStorageSyncSettings}
          >
            <Settings2 className="h-3.5 w-3.5" aria-hidden />
            Storage Sync
          </button>
        ) : null}
      </div>
    </div>
  );

  return (
    <DetailPanelEmpty title={title} description={description} action={actions} />
  );
}

export default JunitResultsEmptyGuide;
