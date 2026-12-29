import { getDesktopBridge } from "@/lib/native-shell";

// The desktop origin changes on every launch. Hydrate synchronously from preload so that
// autosave and excluded directories are in effect before the first document opens.
const values = new Map<string, string | null>();

function getItem(name: string): string | null {
  if (typeof window === "undefined") return null;
  const prefs = getDesktopBridge()?.preferences;
  if (!prefs) return window.localStorage.getItem(name);
  if (!values.has(name)) values.set(name, JSON.stringify(prefs[name]) ?? null);
  return values.get(name) ?? null;
}

function write(name: string, raw: string | null) {
  if (typeof window === "undefined") return;
  const bridge = getDesktopBridge();
  if (!bridge?.preferences) {
    if (raw === null) window.localStorage.removeItem(name);
    else window.localStorage.setItem(name, raw);
    return;
  }
  // Zustand calls setItem even for transient editor changes. Skip equal projections, then
  // send only changed fields so a sidebar resize cannot undo another window's settings.
  const previous = getItem(name);
  if (previous === raw) return;
  const value = raw === null ? null : JSON.parse(raw);
  if (previous && value) {
    const old = JSON.parse(previous);
    if (old.version === value.version) {
      for (const [key, next] of Object.entries(value.state)) {
        if (JSON.stringify(next) === JSON.stringify(old.state[key])) delete value.state[key];
      }
      if (!Object.keys(value.state).length) return;
    }
  }
  values.set(name, raw);
  void bridge.invoke("preferences_update", { name, value }).catch((error) => {
    if (values.get(name) === raw) values.delete(name);
    console.error("Unable to persist application preferences", error);
  });
}

export const preferenceStorage = {
  getItem,
  setItem: write,
  removeItem: (name: string) => write(name, null),
};
