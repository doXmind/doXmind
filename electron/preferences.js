"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const text = (v) => typeof v === "string";
const bool = (v) => typeof v === "boolean";
const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const strings = (v) => Array.isArray(v) && v.every(text);
const fields = (value, schema) =>
  object(value) &&
  Object.entries(value).every(([k, v]) => Object.hasOwn(schema, k) && schema[k](v));

// Only portable preferences and navigation addresses. No window target, file bodies or drafts.
const schemas = {
  "doxmind-files": {
    expandedFolderIds: strings,
    recents: (v) =>
      Array.isArray(v) &&
      v.length <= 28 &&
      v.every(
        (r) =>
          object(r) &&
          Object.keys(r).length === 2 &&
          ["file", "folder"].includes(r.kind) &&
          text(r.path)
      ),
  },
  "doxmind-layout": {
    isFilesSidebarOpen: bool,
    themeId: text,
    preferredLightTheme: text,
    preferredDarkTheme: text,
    systemThemeEnabled: bool,
    isHighContrast: bool,
    fontFamily: text,
    fontSize: (v) => ["small", "normal", "large"].includes(v),
    lineHeight: (v) => ["compact", "normal", "relaxed"].includes(v),
    autosaveEnabled: bool,
    filesSidebarWidth: Number.isFinite,
    locale: (v) => ["en", "zh"].includes(v),
  },
  "doxmind-recent-pages": {
    pages: (v) =>
      Array.isArray(v) &&
      v.length <= 60 &&
      v.every(
        (r) =>
          object(r) &&
          (Object.keys(r).length === 3 ||
            (Object.keys(r).length === 4 && Number.isSafeInteger(r.column) && r.column >= 0)) &&
          text(r.root) &&
          text(r.path) &&
          Number.isSafeInteger(r.line) &&
          r.line >= 0
      ),
  },
  "doxmind-appearance": { uiFontSize: Number.isFinite, codeFontSize: Number.isFinite },
  "doxmind-workspace-settings": { excludedScanDirs: strings },
  "doxmind-hotkeys": {
    overrides: (v) => object(v) && Object.values(v).every((value) => value === null || text(value)),
  },
};

function valid(name, value) {
  return (
    Object.hasOwn(schemas, name) &&
    object(value) &&
    Object.keys(value).length === 2 &&
    Number.isSafeInteger(value.version) &&
    fields(value.state, schemas[name])
  );
}

// Each window only knows its own previous MRU. Replay changes against the profile's current
// list, never the stale tail of the window's list (especially after Clear Recents).
function mergeHistory(current, before, next) {
  const same = (a, b) => a.kind === b.kind && a.path === b.path && a.root === b.root;
  const additions = next.filter((entry) => !before.some((old) => same(entry, old)));
  if (
    !additions.length &&
    next.length &&
    next.length === before.length &&
    (!same(next[0], before[0]) ||
      next[0].line !== before[0].line ||
      next[0].column !== before[0].column)
  ) {
    additions.push(next[0]);
  }
  // An insertion may have clipped the old tail in this window. Apply limits only after
  // merging, since a different window may have just promoted that item.
  const limit = (kind) => (kind === "file" ? 16 : kind === "folder" ? 12 : 60);
  const kind = next[0]?.kind;
  const clipped =
    additions.length && next.filter((item) => item.kind === kind).length === limit(kind)
      ? before.filter((item) => item.kind === kind).at(-1)
      : null;
  const removed = before.filter(
    (item) => item !== clipped && !next.some((entry) => same(item, entry))
  );
  const replaced = [...removed, ...additions];
  const kept = current.filter((entry) => !replaced.some((item) => same(item, entry)));
  const counts = new Map();
  return [...additions, ...kept].filter(({ kind }) => {
    const count = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, count);
    return count <= limit(kind);
  });
}

const MAX_BYTES = 1024 * 1024;
function regularFile(file) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (stat && (!stat.isFile() || stat.size > MAX_BYTES))
    throw new Error("Unexpected preference file");
  return stat;
}

function readPreferences(file) {
  const stat = regularFile(file);
  if (!stat) return {};
  const fd = fs.openSync(
    file,
    fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK
  );
  try {
    const data = Buffer.alloc(stat.size);
    const size = fs.readSync(fd, data);
    return JSON.parse(data.toString("utf8", 0, size));
  } finally {
    fs.closeSync(fd);
  }
}

function openPreferences(userData) {
  const file = path.join(userData, "preferences.json");
  const entries = {};
  const histories = new WeakMap();
  let timer;
  try {
    const parsed = readPreferences(file);
    for (const [name, value] of Object.entries(parsed)) {
      if (valid(name, value)) entries[name] = value;
    }
  } catch (error) {
    if (error.code !== "ENOENT")
      console.warn("[doxmind] Could not load preferences", error.message);
  }

  function flush() {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    const temporary = file + "." + randomUUID() + ".tmp";
    try {
      regularFile(file);
      fs.writeFileSync(temporary, JSON.stringify(entries), { flag: "wx", mode: 0o600 });
      fs.renameSync(temporary, file);
    } catch (error) {
      console.warn("[doxmind] Could not write preferences", error.message);
      try {
        fs.rmSync(temporary, { force: true });
      } catch {
        // An inaccessible profile should not prevent closing the app.
      }
    }
  }

  return {
    snapshot(sender) {
      if (sender) {
        histories.set(sender, {
          recents: entries["doxmind-files"]?.state.recents ?? [],
          pages: entries["doxmind-recent-pages"]?.state.pages ?? [],
        });
      }
      return { ...entries };
    },
    set(name, value, sender) {
      if (
        typeof name !== "string" ||
        !Object.hasOwn(schemas, name) ||
        (value !== null && !valid(name, value))
      ) {
        throw new Error("Invalid preference");
      }
      if (value === null) {
        delete entries[name];
      } else {
        // Renderer sends just the fields changed in that window. Preserve other windows' changes.
        const previous = entries[name];
        const current = previous?.version === value.version ? previous.state : {};
        const state = { ...current, ...value.state };
        const history = histories.get(sender);
        const field = name === "doxmind-files" ? "recents" : "pages";
        if (history && value.state[field]) {
          state[field] = mergeHistory(current[field] ?? [], history[field], value.state[field]);
        }
        const record = { state, version: value.version };
        if (Buffer.byteLength(JSON.stringify({ ...entries, [name]: record })) > MAX_BYTES) {
          throw new Error("Invalid preference size");
        }
        if (history && value.state[field]) history[field] = value.state[field];
        entries[name] = record;
      }
      if (!timer) timer = setTimeout(flush, 200);
    },
    flush,
  };
}

module.exports = { openPreferences };
