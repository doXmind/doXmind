import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { openPreferences } from "../../electron/preferences.js";

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "doxmind-prefs-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("preferences survive a new launch and immediate quit with no workspace state", (t) => {
  const dir = fixture(t);
  const prefs = openPreferences(dir);
  assert.deepEqual(fs.readdirSync(dir), []);
  const values = {
    "doxmind-files": { recents: [{ kind: "folder", path: "/Projects" }], expandedFolderIds: ["a"] },
    "doxmind-layout": { autosaveEnabled: false, locale: "zh", themeId: "dark" },
    "doxmind-appearance": { uiFontSize: 11, codeFontSize: 15 },
    "doxmind-workspace-settings": { excludedScanDirs: ["Archive"] },
    "doxmind-hotkeys": { overrides: { open: null, find: "Mod+F" } },
    "doxmind-recent-pages": { pages: [{ root: "/Projects", path: "中文.md", line: 2 }] },
  };
  for (const [key, state] of Object.entries(values)) {
    prefs.set(key, { state, version: key === "doxmind-layout" ? 8 : 0 });
  }
  const expected = prefs.snapshot();
  assert.equal(Object.keys(expected).length, 6);
  assert.deepEqual(fs.readdirSync(dir), [], "changes are batched");
  prefs.flush();
  assert.deepEqual(fs.readdirSync(dir), ["preferences.json"]);
  assert.deepEqual(openPreferences(dir).snapshot(), expected);
  prefs.set("doxmind-files", null);
  prefs.flush();
  assert.equal(openPreferences(dir).snapshot()["doxmind-files"], undefined);
});

test("recent Pages retain a same-line caret change and reject text or invalid offsets", (t) => {
  const dir = fixture(t);
  const prefs = openPreferences(dir);
  const key = "doxmind-recent-pages";
  const window = {};
  const save = (extra) =>
    prefs.set(
      key,
      {
        state: { pages: [{ root: "/notes", path: "计划.md", line: 3, ...extra }] },
        version: 0,
      },
      window
    );
  save({});
  prefs.snapshot(window);
  save({ column: 0 });
  assert.equal(prefs.snapshot()[key].state.pages[0].column, 0);
  save({ column: 4 });
  for (const invalid of [
    { column: -1 },
    { column: 1.5 },
    { column: "text" },
    { selection: "text" },
    { column: 3, content: "text" },
  ]) {
    assert.throws(() => save(invalid), /Invalid preference/);
  }
  prefs.flush();
  assert.equal(openPreferences(dir).snapshot()[key].state.pages[0].column, 4);
});

test("renderer cannot choose paths or save arbitrary Page content or invalid shapes", (t) => {
  const dir = fixture(t);
  const prefs = openPreferences(dir);
  for (const [key, state] of [
    ["../notes.md", {}],
    ["__proto__", {}],
    ["doxmind-layout", { autosaveEnabled: "false" }],
    ["doxmind-files", { files: ["Page content"] }],
    ["doxmind-files", { recents: [{ path: "/file", kind: "file", content: "draft" }] }],
    ["doxmind-recent-pages", { pages: [{ root: "/", path: "a.md", line: -1 }] }],
  ]) {
    assert.throws(() => prefs.set(key, { state, version: 0 }), /Invalid preference/);
  }
  prefs.flush();
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("a broken preference file does not block startup or destroy valid siblings", (t) => {
  const dir = fixture(t);
  const file = path.join(dir, "preferences.json");
  fs.writeFileSync(file, "{");
  assert.deepEqual(openPreferences(dir).snapshot(), {});
  const layout = { state: { autosaveEnabled: false }, version: 8 };
  fs.writeFileSync(file, JSON.stringify({ "doxmind-layout": layout, "doxmind-files": null }));
  assert.deepEqual(openPreferences(dir).snapshot(), { "doxmind-layout": layout });
});

test("interleaved windows merge history without reviving old entries after a clear", (t) => {
  const dir = fixture(t);
  const prefs = openPreferences(dir);
  const a = {};
  const b = {};
  const files = (...paths) => ({
    state: { recents: paths.map((path) => ({ path, kind: "folder" })) },
    version: 0,
  });
  const pages = (...paths) => ({
    state: { pages: paths.map((path) => ({ root: "/notes", path, line: 1 })) },
    version: 0,
  });
  for (const [name, make] of [
    ["doxmind-files", files],
    ["doxmind-recent-pages", pages],
  ]) {
    prefs.set(name, make("old"));
    prefs.snapshot(a);
    prefs.snapshot(b);
    prefs.set(name, make("first", "old"), a);
    prefs.set(name, make("second", "old"), b);
    assert.deepEqual(prefs.snapshot()[name], make("second", "first", "old"));
    prefs.set(name, make("old", "first"), a);
    assert.deepEqual(prefs.snapshot()[name], make("old", "second", "first"));
    prefs.set(name, make());
    prefs.set(name, make("new", "second", "old"), b);
    assert.deepEqual(prefs.snapshot()[name], make("new"));
    prefs.set(name, make(), a);
    assert.deepEqual(prefs.snapshot()[name], make("new"));
  }
  prefs.flush();
  assert.deepEqual(openPreferences(dir).snapshot(), prefs.snapshot());
});

test("preference storage ignores symlinks and oversized files without replacing them", (t) => {
  const dir = fixture(t);
  const link = path.join(dir, "preferences.json");
  const victim = path.join(dir, "notes.md");
  const layout = { state: { autosaveEnabled: false }, version: 8 };
  const body = JSON.stringify({ "doxmind-layout": layout });
  fs.writeFileSync(victim, body);
  fs.symlinkSync(victim, link);
  const prefs = openPreferences(dir);
  assert.deepEqual(prefs.snapshot(), {});
  prefs.set("doxmind-layout", layout);
  prefs.flush();
  assert.ok(fs.lstatSync(link).isSymbolicLink());
  assert.equal(fs.readFileSync(victim, "utf8"), body);
  fs.unlinkSync(link);
  fs.writeFileSync(link, body + " ".repeat(1024 * 1024));
  const large = openPreferences(dir);
  assert.deepEqual(large.snapshot(), {});
  large.set("doxmind-layout", layout);
  large.flush();
  assert.ok(fs.statSync(link).size > 1024 * 1024);
});

test("a full window does not evict another window's newly promoted location", (t) => {
  const prefs = openPreferences(fixture(t));
  const a = {};
  const b = {};
  const pages = Array.from({ length: 60 }, (_, i) => ({ root: "/a", path: i + ".md", line: 1 }));
  const record = (pages) => ({ state: { pages }, version: 0 });
  prefs.set("doxmind-recent-pages", record(pages));
  prefs.snapshot(a);
  prefs.snapshot(b);
  const promoted = { ...pages.at(-1), line: 7 };
  const added = { root: "/b", path: "new.md", line: 2 };
  prefs.set("doxmind-recent-pages", record([promoted, ...pages.slice(0, -1)]), a);
  prefs.set("doxmind-recent-pages", record([added, ...pages.slice(0, -1)]), b);
  const actual = prefs.snapshot()["doxmind-recent-pages"].state.pages;
  assert.deepEqual(actual.slice(0, 2), [added, promoted]);
  assert.equal(actual.length, 60);
  prefs.flush();
});
