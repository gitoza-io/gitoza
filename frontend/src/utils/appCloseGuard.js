/**
 * Whether closing the app should warn about local work not on the remote.
 *
 * @param {{ workplaceMode?: string | null, pushFailed?: boolean, workspaceKind?: string | null }} opts
 * @returns {boolean}
 */
export function shouldWarnOnAppClose({ workplaceMode, pushFailed, workspaceKind } = {}) {
  if (workspaceKind === "playground") return false;
  if (pushFailed === true) return true;
  return workplaceMode === "editing";
}

/**
 * Serializes close-guard attempts so parallel `onCloseRequested` handlers cannot
 * reopen the Stay modal after dismiss.
 *
 * @returns {{
 *   tryBegin: () => boolean,
 *   markModalOpen: () => void,
 *   clearModal: () => void,
 *   releaseIfNotModal: () => void,
 * }}
 */
export function createCloseGuardLock() {
  let inFlight = false;
  let modalOpen = false;

  return {
    /** @returns {boolean} true if this attempt should run flush/status */
    tryBegin() {
      if (inFlight || modalOpen) return false;
      inFlight = true;
      return true;
    },
    /** Stay modal shown; further closes stay blocked until clearModal */
    markModalOpen() {
      modalOpen = true;
      inFlight = false;
    },
    /** Stay / Go to Confirm / Close anyway after modal */
    clearModal() {
      modalOpen = false;
      inFlight = false;
    },
    /** Clears inFlight only when modal is not open (destroy / error path) */
    releaseIfNotModal() {
      if (!modalOpen) inFlight = false;
    },
  };
}
