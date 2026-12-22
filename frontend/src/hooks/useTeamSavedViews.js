import { useCallback, useEffect, useState } from "react";
import {
  createSavedView,
  deleteSavedView,
  listSavedViews,
  updateSavedView,
} from "../services/api";
import { subscribeRefresh } from "../services/wsRefresh";

export function useTeamSavedViews(repoSlug) {
  const [views, setViews] = useState([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!repoSlug) {
      setViews([]);
      return [];
    }
    setLoading(true);
    try {
      const res = await listSavedViews(repoSlug);
      const items = Array.isArray(res?.items) ? res.items : [];
      setViews(items);
      return items;
    } catch {
      setViews([]);
      return [];
    } finally {
      setLoading(false);
    }
  }, [repoSlug]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => subscribeRefresh(() => {
    void reload();
  }), [reload]);

  const createView = useCallback(
    async (payload) => {
      const created = await createSavedView(payload, repoSlug);
      await reload();
      return created;
    },
    [reload, repoSlug],
  );

  const updateView = useCallback(
    async (filePath, payload) => {
      const updated = await updateSavedView(filePath, payload, repoSlug);
      await reload();
      return updated;
    },
    [reload, repoSlug],
  );

  const removeView = useCallback(
    async (filePath) => {
      await deleteSavedView(filePath, repoSlug);
      await reload();
    },
    [reload, repoSlug],
  );

  return { views, loading, reload, createView, updateView, removeView };
}
