import { describe, expect, it, beforeEach, afterEach } from "vitest";

function storageKey(repoSlug, entity) {
  return `savedSearches.${entity}.${repoSlug || "default"}`;
}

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

  it("round-trips named chip lists per repo and entity", () => {
    const key = storageKey("demo", "tickets");
    const payload = [{ id: "1", name: "Mine", chips: [{ key: "status", value: "open" }] }];
    localStorage.setItem(key, JSON.stringify(payload));
    expect(JSON.parse(localStorage.getItem(key))).toEqual(payload);
    expect(localStorage.getItem(storageKey("demo", "cases"))).toBeNull();
  });
});
