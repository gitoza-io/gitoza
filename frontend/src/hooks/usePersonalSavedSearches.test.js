import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  personalSavedSearchStorageKey,
  readPersonalSavedSearches,
  upsertPersonalSavedSearch,
} from "./usePersonalSavedSearches.js";

describe("personal saved search storage", () => {
  /** @type {Map<string, string>} */
  let store;

  beforeEach(() => {
    store = new Map();
    globalThis.localStorage = {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => {
        store.set(key, String(value));
      },
      removeItem: (key) => {
        store.delete(key);
      },
    };
  });

  afterEach(() => {
    store?.clear();
  });

  it("loads old named rows and unnamed chip lists per repo and entity", () => {
    const key = personalSavedSearchStorageKey("demo", "tickets");
    const payload = [{ id: "1", name: "Mine", chips: [{ key: "status", value: "open" }] }];
    localStorage.setItem(key, JSON.stringify(payload));
    expect(readPersonalSavedSearches(key)).toEqual([
      { id: "1", chips: [{ key: "status", value: "open" }] },
    ]);
    expect(readPersonalSavedSearches(personalSavedSearchStorageKey("demo", "cases"))).toEqual([]);
  });

  it("saves chips without a name", () => {
    const next = upsertPersonalSavedSearch([], [{ key: "status", value: "open" }]);
    expect(next).toHaveLength(1);
    expect(next[0].chips).toEqual([{ key: "status", value: "open" }]);
    expect(next[0].name).toBeUndefined();
  });

  it("moves an identical chip set to the top instead of duplicating it", () => {
    const first = upsertPersonalSavedSearch([], [
      { key: "status", value: "open" },
      { key: "tag", value: "smoke" },
    ]);
    const second = upsertPersonalSavedSearch(first, [{ key: "priority", value: "high" }]);
    const again = upsertPersonalSavedSearch(second, [
      { key: "tag", value: "smoke" },
      { key: "status", value: "open" },
    ]);
    expect(again).toHaveLength(2);
    expect(again[0].chips).toEqual([
      { key: "tag", value: "smoke" },
      { key: "status", value: "open" },
    ]);
  });
});
