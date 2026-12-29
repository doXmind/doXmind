import { afterEach, describe, expect, it, vi } from "vitest";
import { createJSONStorage } from "zustand/middleware";

import { preferenceStorage } from "@/lib/preference-storage";

const storage = createJSONStorage(() => preferenceStorage)!;

afterEach(() => {
  delete window.__DOXMIND_DESKTOP__;
  window.localStorage.clear();
});

describe("preferenceStorage", () => {
  it("continues using localStorage in browser development", () => {
    const item = { state: { autosaveEnabled: false }, version: 8 };
    storage.setItem("doxmind-layout", item);
    expect(storage.getItem("doxmind-layout")).toEqual(item);
    expect(JSON.parse(localStorage.getItem("doxmind-layout")!)).toEqual(item);
    storage.removeItem("doxmind-layout");
    expect(storage.getItem("doxmind-layout")).toBeNull();
  });

  it("hydrates from the desktop profile and transmits only changed fields", () => {
    const invoke = vi.fn().mockResolvedValue(null);
    const key = "doxmind-layout";
    const item = { state: { locale: "zh", autosaveEnabled: false }, version: 8 };
    localStorage.setItem(key, "stale");
    window.__DOXMIND_DESKTOP__ = {
      platform: "macos",
      preferences: { [key]: item },
      invoke,
      listen: () => () => {},
      getPathForFile: () => null,
    };
    expect(storage.getItem(key)).toEqual(item);
    storage.setItem(key, item);
    expect(invoke).not.toHaveBeenCalled();
    const next = { ...item, state: { ...item.state, locale: "en" } };
    storage.setItem(key, next);
    storage.setItem(key, next);
    expect(storage.getItem(key)).toEqual(next);
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("preferences_update", {
      name: key,
      value: { state: { locale: "en" }, version: 8 },
    });
    storage.removeItem(key);
    expect(storage.getItem(key)).toBeNull();
    expect(invoke).toHaveBeenLastCalledWith("preferences_update", { name: key, value: null });
  });
});
