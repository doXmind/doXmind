/** Only the folder picker is stubbed. Use disposable Pages and an isolated profile. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { _electron as electron, expect as playwrightExpect } from "@playwright/test";

const expect = playwrightExpect.configure({ timeout: 8000 });
const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "doxmind-navigation-")));
const dir = path.join(root, "Project");
const profile = path.join(root, "profile");
const evidence = path.resolve("test-results", "navigation");
const mod = process.platform === "darwin" ? "Meta+" : "Control+";
const a = "中文🙂继续写发布说明";
const b = "下周讨论范围与时间";
const prefix = "周三🙂复盘依据 ";
const files = {
  "Decision.md": "# Decision\n\n" + a + "\n",
  "Agenda.md": "# Agenda\n\n" + b + "\n",
  "Context.md": "# Context\n\nSee [[Decision]] today.\n",
  "Review.md": [
    "---",
    "topic: 记录",
    "---",
    "# Review",
    "",
    "周一复盘 [[Decision]]",
    "",
    prefix + "[[Decision]]，保留这里。",
    "",
  ].join("\r\n"),
};
const executablePath = process.env.DOXMIND_TEST_APP;
const errors = [];
let app, page;
try {
  for (const folder of [profile, dir, evidence]) await fs.mkdir(folder, { recursive: true });
  for (const [name, body] of Object.entries(files))
    await fs.writeFile(path.join(dir, name), body, { flag: "wx" });
  app = await electron.launch({
    executablePath,
    args: [...(executablePath ? [] : ["."]), "--user-data-dir=" + profile],
    env: { ...process.env, HOME: root, DATA_DIR: path.join(root, "data") },
    timeout: 60_000,
  });
  page = await app.firstWindow({ timeout: 60_000 });
  page.setDefaultTimeout(15_000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), profile);
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
  }, dir);
  const shot = (name) =>
    page.screenshot({ path: path.join(evidence, name + ".png"), scale: "css" });
  const editor = page.getByTestId("markdown-block-runtime");
  const field = editor.locator("textarea[data-native-block-editor]:visible").first();
  const key = (k) => page.keyboard.press(k);
  const sidebar = page.locator(".sidebar-glass");
  const switcher = page.getByRole("combobox", { name: /Find or create/ });
  const filter = page.getByRole("combobox", { name: /Filter by file/ });
  const selected = page.getByRole("option", { selected: true });
  const caret = async (value, pos) => {
    await expect(field).toHaveValue(value);
    await expect(field).toBeFocused();
    await expect
      .poll(() => field.evaluate((el) => [el.selectionStart, el.selectionEnd]))
      .toEqual([pos, pos]);
  };
  async function edit(title, value, pos) {
    await sidebar.getByText(title, { exact: true }).click();
    await editor.getByText(value, { exact: true }).click();
    await field.evaluate((node, n) => node.setSelectionRange(n, n), pos);
    await caret(value, pos);
  }
  await page.getByText("Open Folder", { exact: true }).first().click();
  await edit("Agenda", b, 2);
  await edit("Decision", a, 4);
  // Cold opens must accept the first character without waiting for a chunk,
  // a focus assertion, or the disk scan. Otherwise it can be saved into the Page.
  const search = page.getByLabel("Search commands");
  for (const [chord, target] of [
    ["o", switcher],
    ["p", search],
    ["Shift+l", filter],
  ]) {
    await key(mod + chord);
    await page.keyboard.insertText("策");
    await expect(target).toBeFocused();
    await expect(field).toHaveValue(a);
    await expect(target).toHaveValue("策");
    await key("Escape");
    await caret(a, 4);
  }
  console.log("PASS First keystroke reaches each cold dialog and never the Page");
  await key(mod + "o");
  await expect(switcher).toBeFocused();
  await expect(selected).toContainText("Agenda");
  await expect(selected).toContainText("Line 3");
  await shot("quick-switch");
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Input.imeSetComposition", { text: "ce", selectionStart: 2, selectionEnd: 2 });
    await expect(switcher).toHaveValue("ce");
    await cdp.send("Input.insertText", { text: "测" });
    await expect(switcher).toHaveValue("测");
  } finally {
    await cdp.detach();
  }
  await key("Escape");
  await caret(a, 4);
  console.log(
    "PASS IME composition stays in the switcher and cancel restores the caret after emoji"
  );

  // Time the actual keyboard and focus events in Chromium, excluding Playwright polling.
  await page.evaluate(() => {
    window.timings = { switcher: [], editor: [], references: [] };
    let start, destination;
    window.addEventListener(
      "keydown",
      (e) => {
        if ((e.metaKey || e.ctrlKey) && e.code === "KeyO") destination = "switcher";
        else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.code === "KeyL")
          destination = "references";
        else if (e.key === "Enter" && window.timings.editor.length < window.timings.switcher.length)
          destination = "editor";
        else return;
        start = performance.now();
      },
      true
    );
    window.addEventListener(
      "focusin",
      (e) => {
        if (!destination) return;
        if (
          destination === "editor"
            ? !e.target.matches("textarea[data-native-block-editor]")
            : e.target.getAttribute("role") !== "combobox"
        )
          return;
        window.timings[destination].push(Number((performance.now() - start).toFixed(2)));
        destination = undefined;
      },
      true
    );
  });
  for (let i = 0; i < 20; i++) {
    await key(mod + "o");
    await expect(switcher).toBeFocused();
    await expect(selected).toContainText(i % 2 ? "Decision" : "Agenda");
    await key("Enter");
    if (i % 2) await caret(a, 4);
    else await caret(b, 2);
  }
  console.log("PASS 20 consecutive keyboard switches land at the expected character");
  await key(mod + "Shift+l");
  await expect(filter).toBeFocused();
  await expect(page.getByRole("option")).toHaveCount(3);
  await key(mod + "f");
  await expect(filter).toBeFocused();
  await page.keyboard.insertText("找不到");
  await expect(page.getByRole("option")).toHaveCount(0);
  await key("Enter");
  await expect(filter).toBeFocused();
  await key("Escape");
  await caret(a, 4);
  console.log("PASS No-match Enter and Escape leave the Page and caret intact");

  await key(mod + "p");
  await expect(search).toBeFocused();
  await page.keyboard.insertText("backlinks");
  await key("Enter");
  await expect(filter).toBeFocused();
  await key("Escape");
  await caret(a, 4);
  console.log("PASS Palette opens references and dismissal restores writing focus");

  await key("F11");
  await expect(page.getByRole("button", { name: "Exit Focus Mode (F11)" })).toBeAttached();
  await key(mod + "Shift+l");
  await expect(filter).toBeFocused();
  await page.keyboard.insertText("复盘");
  await expect(page.getByRole("option")).toHaveCount(2);
  await key("ArrowDown");
  await expect(selected).toContainText(prefix.trim());
  await shot("references");
  await key("Enter");
  const block = editor.getByRole("textbox", { name: "Markdown block" });
  await expect(block).toBeFocused();
  await expect(block).toContainText(prefix.trim());
  const before = await block.evaluate((node) => {
    const selection = window.getSelection();
    if (!selection.isCollapsed || !node.contains(selection.focusNode)) return null;
    const range = document.createRange();
    range.selectNodeContents(node);
    range.setEnd(selection.focusNode, selection.focusOffset);
    return range.toString();
  });
  assert.equal(before, prefix);
  await shot("source");
  console.log("PASS Filter and jump to the exact link after emoji, frontmatter and CRLF");
  const timings = await page.evaluate(() => window.timings);
  assert.equal(timings.switcher.length, 20);
  assert.equal(timings.editor.length, 20);
  assert.equal(timings.references.length, 2);
  await fs.writeFile(path.join(evidence, "timings.json"), JSON.stringify(timings));
  console.log("Keyboard to focus (ms)", JSON.stringify(timings));
  const child = app.process();
  await app.close();
  app = null;
  assert.equal(child.exitCode, 0);
  assert.deepEqual(errors, []);
  assert.deepEqual((await fs.readdir(dir)).sort(), Object.keys(files).sort());
  for (const [name, body] of Object.entries(files))
    assert.equal(await fs.readFile(path.join(dir, name), "utf8"), body);
  console.log("PASS No Page changed or sidecar created, no renderer errors");
} catch (error) {
  if (page && !page.isClosed())
    await page
      .screenshot({ path: path.join(evidence, "failure.png"), scale: "css" })
      .catch(() => {});
  throw error;
} finally {
  if (app) await app.close().catch(() => {});
  await fs.rm(root, { recursive: true, force: true });
}
