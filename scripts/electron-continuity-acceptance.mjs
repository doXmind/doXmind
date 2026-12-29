/** Run after the static frontend build. Only native path pickers are stubbed. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { _electron as electron, expect as playwrightExpect } from "@playwright/test";

const expect = playwrightExpect.configure({ timeout: 15_000 });

const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "doxmind-continuity-")));
const study = path.join(root, "Study");
const writing = path.join(root, "Writing");
const profile = path.join(root, "profile");
const pagePath = path.join(study, "Plan.md");
const targetPath = path.join(study, "Decision.md");
const source = "# Project\n\nBefore edits\n\nSee [[Decision#Release]] here.\n";
const target = "# Notes\n\nEarlier\n\n## Release\n\nShip on Monday.\n";
const saved = source.replace("Before edits", "Before edits saved");
const evidence = path.resolve("test-results", "continuity");
const legacy = path.join(study, ".Plan.doxmind");
const errors = [];
let app, page;

async function start() {
  const executablePath = process.env.DOXMIND_TEST_APP;
  app = await electron.launch({
    executablePath,
    args: [...(executablePath ? [] : ["."]), "--user-data-dir=" + profile],
    env: { ...process.env, HOME: root, DATA_DIR: path.join(root, "data") },
    timeout: 60_000,
  });
  page = await app.firstWindow({ timeout: 60_000 });
  page.setDefaultTimeout(20_000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), profile);
  await app.evaluate(
    ({ dialog }, folders) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folders.shift()] });
    },
    [study, writing, writing]
  );
}
async function stop() {
  const instance = app;
  app = null;
  const child = instance.process();
  const started = Date.now();
  let windowClosed = page.isClosed() ? started : null;
  page.once("close", () => {
    windowClosed = Date.now();
    console.log("Window closed after", windowClosed - started, "ms");
  });
  // Keep the save handshake distinct from the OS tearing down the test process.
  const timer = setTimeout(() => child.kill("SIGKILL"), 180_000);
  try {
    await instance.close();
    console.log("Process exited after", Date.now() - started, "ms");
    assert(windowClosed && windowClosed - started < 15_000, "The window failed to close promptly");
    assert.equal(child.signalCode, null, "App did not exit normally");
    assert.equal(child.exitCode, 0);
  } finally {
    clearTimeout(timer);
  }
}
const text = (label) => page.getByText(label, { exact: true }).first();
const button = (name) => page.getByRole("button", { name, exact: true });
const editor = () => page.getByTestId("markdown-block-runtime");
const snap = (name) => page.screenshot({ path: path.join(evidence, name + ".png"), scale: "css" });
const read = () => fs.readFile(pagePath, "utf8");
const preferences = async () =>
  JSON.parse(await fs.readFile(path.join(profile, "preferences.json"), "utf8"));
async function changeWorkspace() {
  await button("Switch workspace").click();
  await text("Open Folder…").click();
  await button("Open in Current Window").click();
  await page.getByRole("dialog", { name: "Save changes?" }).waitFor();
}
async function rename() {
  await page.locator(".sidebar-glass").getByText("Decision", { exact: true }).dblclick();
  const input = page.locator(".sidebar-glass input").first();
  await input.fill("Release notes");
  await input.press("Enter");
  await button("Show details").click();
  const dialog = page.getByRole("dialog", { name: "Review link changes" });
  await expect(dialog).toContainText("Plan.md");
  await expect(dialog).toContainText("Body line 5");
  await expect(dialog.locator("del")).toHaveText("Decision");
  await expect(dialog.locator("ins")).toHaveText("Release notes");
}
async function checkLongDocument() {
  const file = path.join(study, "Long document.md");
  const paragraph = "第一行\n中文😀继续";
  const filler = Array.from(
    { length: 200 },
    (_, i) => `段落 ${i} · ${"项目背景与时间安排。".repeat(12)}`
  );
  const body = ["# Long document", paragraph, ...filler].join("\n\n") + "\n";
  const committed = paragraph.replace("继续", "输入继续");
  const field = () => editor().locator("textarea[data-native-block-editor]:visible").first();
  const caret = () => field().evaluate((node) => [node.selectionStart, node.selectionEnd]);
  const position = "第一行\n中文😀".length;
  await fs.writeFile(file, body, { flag: "wx" });
  await page.locator(".sidebar-glass").getByText("Long document", { exact: true }).click();
  await editor()
    .getByText(/中文😀继续/)
    .last()
    .click();
  await expect(field()).toHaveValue(paragraph);
  await field().evaluate((node, p) => node.setSelectionRange(p, p), position);
  // Chromium IME events exercise the real controlled textarea without depending on
  // the host keyboard layout or installing a system input method.
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Input.imeSetComposition", {
      text: "shuru",
      selectionStart: 5,
      selectionEnd: 5,
    });
    await expect(field()).toHaveValue(paragraph.replace("继续", "shuru继续"));
    await cdp.send("Input.insertText", { text: "输入" });
  } finally {
    await cdp.detach();
  }
  await expect(field()).toHaveValue(committed);
  assert.equal(await fs.readFile(file, "utf8"), body);
  await field().evaluate((node, p) => node.setSelectionRange(p, p), position);
  await expect(field()).toBeFocused();
  await expect.poll(caret).toEqual([position, position]);
  await snap("long-document");
  await stop();
  const expected = body.replace(paragraph, committed);
  assert.equal(await fs.readFile(file, "utf8"), expected);
  const latest = (await preferences())["doxmind-recent-pages"].state.pages[0];
  assert.deepEqual(latest, { root: study, path: "Long document.md", line: 4, column: 4 });
  console.log("PASS long document, IME composition, exact save and caret capture on quit");

  await start();
  await text("Study").click();
  await page.getByRole("button", { name: /Long document.md.*Line 4/ }).click();
  await expect(field()).toHaveValue(committed);
  await expect(field()).toBeFocused();
  await expect.poll(caret).toEqual([position, position]);
  assert.equal(await fs.readFile(file, "utf8"), expected);
  await snap("resume-caret");
  console.log("PASS relaunch at the same caret after an emoji on a multiline paragraph");
  await app.evaluate(({ Menu, BrowserWindow }) => {
    const file = Menu.getApplicationMenu().items.find((item) => item.label === "File");
    const recent = file.submenu.items.find((item) => item.label === "Open Recent");
    const clear = recent.submenu.items.find((item) => item.label === "Clear Recents");
    if (!clear?.enabled) throw new Error("Clear Recents is unavailable");
    clear.click(clear, BrowserWindow.getAllWindows()[0], {});
  });
  await expect
    .poll(async () => (await preferences())["doxmind-recent-pages"].state.pages)
    .toEqual([]);
  await stop();
  const cleared = await preferences();
  assert.deepEqual(cleared["doxmind-recent-pages"].state.pages, []);
  assert.deepEqual(cleared["doxmind-files"].state.recents, []);
  assert.equal(await fs.readFile(file, "utf8"), expected);
  console.log("PASS Clear Recents followed by quit leaves history empty and Page intact");
}
try {
  for (const dir of [study, writing, evidence, profile]) await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(pagePath, source);
  await fs.writeFile(targetPath, target);
  await fs.writeFile(legacy, "untouched legacy data");
  await fs.writeFile(path.join(writing, "00.md"), Buffer.from([255, 254, 65, 0]));
  for (let i = 1; i <= 51; i++) await fs.writeFile(path.join(writing, i + ".md"), "税费\n");
  await start();
  await text("Open Folder").click();
  await text("Plan").click();
  await button("More actions").click();
  await text("Autosave").click();
  await text("Before edits").click();
  await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowRight" : "End");
  await page.keyboard.insertText(" saved");
  await expect(editor().locator("textarea:visible").first()).toHaveValue("Before edits saved");
  await changeWorkspace();
  await snap("guard");
  await page
    .getByRole("dialog", { name: "Save changes?" })
    .getByText("Cancel", { exact: true })
    .click();
  await expect(editor()).toContainText("Before edits saved");
  assert.equal(await read(), source);
  console.log("PASS cancel keeps body and leaves disk unchanged");
  await changeWorkspace();
  await button("Save").click();
  await text("This folder is ready.").waitFor();
  assert.equal(await read(), saved);
  console.log("PASS save before replacing workspace");
  await button("Search").click();
  const search = page.getByRole("textbox", { name: "Search", exact: true });
  await search.fill("税");
  await search.press("Enter");
  await text("Showing the first 50 matching Pages.").waitFor();
  await text("1 file could not be read.").waitFor();
  await snap("search");
  console.log("PASS single character, partial and truncated search");
  await button("Search").click();
  await button("Switch workspace").click();
  await text("Study").click();
  await page.getByRole("heading", { name: "Continue writing" }).waitFor();
  await snap("home");
  await page.getByRole("button", { name: /Plan.md.*Line 3/ }).click();
  await expect(editor().locator("textarea:visible").first()).toHaveValue("Before edits saved");
  await page.keyboard.insertText("discard me");
  await button("Switch workspace").click();
  await text("Writing").click();
  await button("Don't Save").click();
  await text("This folder is ready.").waitFor();
  assert.equal(await read(), saved);
  console.log("PASS return to body line and explicitly discard next edit");
  await expect
    .poll(async () => (await preferences())["doxmind-layout"]?.state.autosaveEnabled)
    .toBe(false);
  const origin = new URL(page.url()).origin;
  await stop();
  await start();
  await text("Study").click();
  await page.getByRole("button", { name: /Plan.md.*Line 3/ }).click();
  await expect(editor().locator("textarea:visible").first()).toHaveValue("Before edits saved");
  const prefs = await page.evaluate(() => window.__DOXMIND_DESKTOP__.preferences);
  assert.equal(prefs["doxmind-layout"].state.autosaveEnabled, false);
  assert(!JSON.stringify(prefs).includes("Before edits"));
  console.log("PASS same profile launch", origin, new URL(page.url()).origin);
  await button("Open Page: Decision#Release").click();
  await expect(editor().locator("textarea:visible").first()).toHaveValue(/Release/);
  await button("More actions").click();
  await text("View references").click();
  await text("See [[Decision#Release]] here.").waitFor();
  await snap("references");
  await text("See [[Decision#Release]] here.").click();
  const referringBlock = editor().getByRole("group", { name: "Text, block 3 of 3" });
  await expect(referringBlock.getByRole("textbox", { name: "Markdown block" })).toBeFocused();
  await expect(referringBlock).toContainText("Decision#Release");
  assert.equal(await read(), saved);
  assert.equal(await fs.readFile(targetPath, "utf8"), target);
  console.log("PASS fragment navigation and reference return without writes");
  await rename();
  await snap("relocation");
  await button("Cancel").click();
  assert.equal(await read(), saved);
  assert.equal(await fs.readFile(targetPath, "utf8"), target);
  await rename();
  await button("Apply changes").click();
  await expect.poll(read, { timeout: 15_000 }).toBe(saved.replace("Decision#", "Release notes#"));
  assert.equal(await fs.readFile(path.join(study, "Release notes.md"), "utf8"), target);
  assert.equal(await fs.readFile(legacy, "utf8"), "untouched legacy data");
  assert.deepEqual((await fs.readdir(study)).sort(), [
    ".Plan.doxmind",
    "Plan.md",
    "Release notes.md",
  ]);
  console.log("PASS rename cancellation, exact repair, file inventory and legacy bytes");
  const external = saved
    .replace("Decision#", "Release notes#")
    .replace("Before edits saved", "Changed on disk");
  const copy = path.join(root, "Local draft.md");
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
  }, copy);
  await page.locator(".sidebar-glass").getByText("Plan", { exact: true }).click();
  await text("Before edits saved").click();
  await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowRight" : "End");
  await page.keyboard.insertText(" locally");
  await fs.writeFile(pagePath, external);
  await button("Compare versions").click();
  await text("Changed on disk").waitFor();
  await text("Before edits saved locally").waitFor();
  await snap("conflict");
  await button("Save draft copy…").click();
  await page.getByText(/Draft body saved to Local draft/).waitFor();
  assert(
    (await fs.readFile(copy, "utf8")).endsWith(
      saved.replace("Decision#", "Release notes#").replace("saved", "saved locally")
    )
  );
  assert.equal(await read(), external);
  await button("Reload disk version").click();
  await editor().getByText("Changed on disk", { exact: true }).waitFor();
  assert.equal(await read(), external);
  assert.equal(await fs.readFile(legacy, "utf8"), "untouched legacy data");
  console.log("PASS external edit, body comparison and exclusive copy");
  await checkLongDocument();
  assert.deepEqual(errors, []);
  await fs.rm(path.join(evidence, "failure.png"), { force: true });
  await fs.rm(root, { recursive: true, force: true });
} catch (error) {
  console.error("Isolated files:", root, errors);
  if (page && !page.isClosed()) {
    await snap("failure").catch(() => {});
    console.error(
      (
        await page
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(0, 1100)
    );
  }
  throw error;
} finally {
  if (app) await stop();
}
