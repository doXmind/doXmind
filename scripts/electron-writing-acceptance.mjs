/** A writing session across restarts, using isolated Pages and no system clipboard. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { _electron as electron, expect as playwrightExpect } from "@playwright/test";
import { closeTestApp } from "./electron-acceptance-close.mjs";

const expect = playwrightExpect.configure({ timeout: 8000 });
const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "doxmind-writing-")));
const dir = path.join(root, "Study");
const profile = path.join(root, "profile");
const evidence = path.resolve("test-results", "writing");
const mod = process.platform === "darwin" ? "Meta+" : "Control+";
const original = "春风🌱正好";
const review = [
  "# 复盘",
  "",
  "## 筹备",
  "请查看 [[Plan]]。",
  "还没定稿。",
  "",
  "## 校色",
  "🙂 依据 [[Plan]] 交付。",
  "需保留两天复核。",
  "",
].join("\r\n");
const files = {
  "Plan.md": "# Plan\r\n\r\n" + original + "\r\n\r\n确认校色时间\r\n\r\n依据 **校色** 结果更新\r\n",
  "Review.md": review,
  "Draft.md": "# 草稿\n\n第一行\n正在🙂续写\n",
  "Format.md": "**春风**正好\r\n",
};
let app, page;
const errors = [];
const editor = () => page.getByTestId("markdown-block-runtime");
const field = () => editor().locator("textarea[data-native-block-editor]:visible").first();
const key = (chord) => page.keyboard.press(chord);
const shot = (name) => page.screenshot({ path: path.join(evidence, name + ".png"), scale: "css" });
const read = (name) => fs.readFile(path.join(dir, name), "utf8");
const open = (title) => page.locator(".sidebar-glass").getByText(title, { exact: true }).click();
const filter = () => page.getByRole("combobox", { name: /Filter by file/ });
const selected = () => page.getByRole("option", { selected: true });
const resume = () => page.getByRole("button", { name: /Continue writing.*Draft\.md.*Line 4/ });

async function start() {
  const executablePath = process.env.DOXMIND_TEST_APP;
  app = await electron.launch({
    executablePath,
    args: [...(executablePath ? [] : ["."]), "--user-data-dir=" + profile],
    env: { ...process.env, HOME: root, DATA_DIR: path.join(root, "data") },
    timeout: 60_000,
  });
  page = await app.firstWindow({ timeout: 60000 });
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), profile);
  assert(
    await app.evaluate(({ dialog, clipboard }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      globalThis.copies = [];
      const capture = (text) => globalThis.copies.push(text);
      clipboard.writeText = capture;
      return clipboard.writeText === capture;
    }, dir)
  );
}
async function stop() {
  const instance = app;
  app = null;
  await closeTestApp(instance, page);
  assert.deepEqual(errors, []);
  assert.deepEqual((await fs.readdir(dir)).sort(), Object.keys(files).sort());
  for (const [name, body] of Object.entries(files)) assert.equal(await read(name), body);
}
async function caret(text, start, end = start) {
  await expect(field()).toHaveValue(text);
  await expect(field()).toBeFocused();
  await expect
    .poll(() => field().evaluate((el) => [el.selectionStart, el.selectionEnd]))
    .toEqual([start, end]);
}
async function select(start, end = start) {
  await field().evaluate(
    (el, [start, end]) => el.setSelectionRange(start, end, "backward"),
    [start, end]
  );
}
async function checkEdits() {
  await editor().getByText(original, { exact: true }).click();
  await select(4);
  await key("Enter");
  await caret("正好", 0);
  await key(mod + "z");
  await caret(original, 4);
  await key(mod + "Shift+z");
  await caret("正好", 0);
  await key("Backspace");
  await caret(original, 4);
  await key(mod + "z");
  await caret("正好", 0);
  await key(mod + "Shift+z");
  await caret(original, 4);
  await page.keyboard.insertText("又");
  await page.keyboard.insertText("来");
  await caret("春风🌱又来正好", 6);
  await key(mod + "s");
  await expect
    .poll(() => read("Plan.md"))
    .toBe(files["Plan.md"].replace(original, "春风🌱又来正好"));
  await key(mod + "z");
  await caret(original, 4);
  await key(mod + "s");
  await expect.poll(() => read("Plan.md")).toBe(files["Plan.md"]);
  console.log(
    "PASS split, merge, two history round trips and continued typing at the emoji boundary"
  );
}
async function checkFormat() {
  await open("Format");
  await editor().getByText("春风", { exact: true }).click();
  const rich = editor().locator("[data-native-semantic-editor]");
  await rich.locator("strong").evaluate((el) => window.getSelection().collapse(el.firstChild, 2));
  await key("Enter");
  await caret("正好", 0);
  await key(mod + "s");
  await expect.poll(() => read("Format.md")).toBe("**春风**\r\n\r\n正好\r\n");
  await key("Backspace");
  await expect(rich).toBeFocused();
  await key(mod + "z");
  await caret("正好", 0);
  await key(mod + "Shift+z");
  await expect(rich).toBeFocused();
  await page.keyboard.insertText("呀");
  await expect(rich).toHaveText("春风呀正好");
  await expect(rich.locator("strong")).toHaveText("春风");
  await key(mod + "z");
  await expect(rich).toHaveText("春风正好");
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Input.imeSetComposition", { text: "ya", selectionStart: 2, selectionEnd: 2 });
    await expect(rich).toHaveText("春风ya正好");
    await cdp.send("Input.insertText", { text: "呀" });
  } finally {
    await cdp.detach();
  }
  await expect(rich).toHaveText("春风呀正好");
  await expect(rich.locator("strong")).toHaveText("春风");
  files["Format.md"] = "**春风**呀正好\r\n";
  await key(mod + "s");
  await expect.poll(() => read("Format.md")).toBe(files["Format.md"]);
  console.log(
    "PASS split and merge at the end of bold text, type and compose outside the mark after undo and redo"
  );
}
async function checkReuse() {
  await editor().getByText("确认校色时间", { exact: true }).click();
  await select(2, 4);
  const action = page.getByRole("button", { name: "View references", exact: true });
  await expect(action).toBeVisible();
  await shot("entry");
  await action.click();
  await expect(filter()).toHaveValue("校色");
  await expect(page.getByRole("option")).toHaveCount(1);
  await expect(selected()).toContainText("🙂 依据");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("需保留两天复核");
  await expect(dialog).not.toContainText("还没定稿");
  await shot("context");
  await key(mod + "Enter");
  await expect(dialog.getByText("Copied with source", { exact: true })).toBeVisible();
  assert.deepEqual(await app.evaluate(() => globalThis.copies), [
    "🙂 依据 [[Plan]] 交付。\n\n[[/Review]]",
  ]);
  await page.getByRole("button", { name: "Clear reference filter" }).click();
  await expect(filter()).toBeFocused();
  await expect(page.getByRole("option")).toHaveCount(2);
  await page.keyboard.insertText("复核");
  await expect(page.getByRole("option")).toHaveCount(1);
  await expect(selected()).toContainText("🙂 依据");
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await caret("确认校色时间", 2, 4);
  assert.equal(await field().evaluate((el) => el.selectionDirection), "backward");
  console.log(
    "PASS select text, find a section and its reason, copy only the source line, restore selection"
  );
  await editor().getByText("校色", { exact: true }).click();
  const rich = editor().locator("[data-native-semantic-editor]");
  await rich
    .locator("strong")
    .evaluate((el) => window.getSelection().setBaseAndExtent(el.firstChild, 2, el.firstChild, 0));
  await key(mod + "Shift+l");
  await expect(filter()).toHaveValue("校色");
  await expect(selected()).toContainText("🙂 依据");
  await key("Escape");
  await expect(rich).toBeFocused();
  assert.deepEqual(
    await rich.evaluate(() => {
      const s = window.getSelection();
      return [s.toString(), s.anchorOffset, s.focusOffset];
    }),
    ["校色", 2, 0]
  );
  await key(mod + "Shift+l");
  await expect(selected()).toContainText("🙂 依据");
  await key("Enter");
  await expect(editor()).toContainText("需保留两天复核");
  await expect(rich).toBeFocused();
  await expect(rich).toContainText("🙂 依据");
  console.log("PASS backward selection in bold text, keyboard handoff and exact jump");
}
async function checkReturn() {
  await open("Draft");
  await editor()
    .getByText(/正在🙂/)
    .last()
    .click();
  const paragraph = "第一行\n正在🙂续写";
  await select(8);
  await caret(paragraph, 8);
  await stop();
  await start();
  await expect(resume()).toBeVisible();
  await shot("return");
  await resume().press("Enter");
  await caret(paragraph, 8);
  await page.keyboard.insertText("接着");
  await caret(paragraph.replace("续写", "接着续写"), 10);
  files["Draft.md"] = files["Draft.md"].replace("续写", "接着续写");
  await key(mod + "s");
  await expect.poll(() => read("Draft.md")).toBe(files["Draft.md"]);
  await stop();
  console.log(
    "PASS resume from Welcome with one action after restart and save at the exact column"
  );
  await fs.rename(path.join(dir, "Draft.md"), path.join(dir, "Moved.md"));
  files["Moved.md"] = files["Draft.md"];
  delete files["Draft.md"];
  await start();
  await resume().click();
  await page.locator(".sidebar-glass").getByText("Moved", { exact: true }).waitFor();
  await expect(editor()).toHaveCount(0);
  await shot("missing");
  await stop();
  console.log(
    "PASS missing Page opens the correct workspace without guessing a replacement or writing files"
  );
}
try {
  for (const folder of [dir, profile, evidence]) await fs.mkdir(folder, { recursive: true });
  for (const [name, body] of Object.entries(files))
    await fs.writeFile(path.join(dir, name), body, { flag: "wx" });
  await start();
  await page.getByText("Open Folder", { exact: true }).first().click();
  await open("Plan");
  await checkEdits();
  await checkFormat();
  await open("Plan");
  await checkReuse();
  await checkReturn();
} catch (error) {
  if (page && !page.isClosed()) await shot("failure").catch(() => {});
  throw error;
} finally {
  if (app) await closeTestApp(app, page).catch(() => {});
  await fs.rm(root, { recursive: true, force: true });
}
