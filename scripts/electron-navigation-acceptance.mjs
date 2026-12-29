/** Use disposable Pages, an isolated profile and an in-memory clipboard. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { _electron as electron, expect as playwrightExpect } from "@playwright/test";
import { closeTestApp } from "./electron-acceptance-close.mjs";

const expect = playwrightExpect.configure({ timeout: 8000 });
const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "doxmind-navigation-")));
const dir = path.join(root, "Project");
const profile = path.join(root, "profile");
const evidence = path.resolve("test-results", "navigation");
const mod = process.platform === "darwin" ? "Meta+" : "Control+";
const a = "中文🙂继续写发布说明";
const b = "下周讨论范围与时间";
const prefix = "周三🙂复盘依据 ";
const original = "# 标题\r\n甲😀\r\n\r\n乙\r\n \t\r\n保留\r\n";
const files = {
  "Typesetting.md": Array.from({ length: 200 }, (_, i) => "校对第 " + (i + 1) + " 段。").join(
    "\n\n"
  ),
  "Reorder.md": "# Order\r\n前段\r\n\r\n末段",
  "Rich.md": "# Rich\r\n\r\n第一行\r\n前面 **中文🙂继续**，回到这里\r\n",
  "Replace.md": original,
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
  if (process.platform === "darwin") {
    const { disabled, skippedTasks } = await app.evaluate(({ app }) => ({
      disabled: app.commandLine.getSwitchValue("disable-features").split(","),
      skippedTasks: app.commandLine.hasSwitch("disable-best-effort-tasks"),
    }));
    assert(disabled.includes("BrowsingTopics"));
    assert.equal(skippedTasks, false, "Background work must run during the quit check");
    console.log("PASS Topics storage disabled on macOS with background tasks enabled");
  }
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
  // Exercise the real preload and main-process checks. Intercept only the final
  // OS call so that running the suite never overwrites a person's clipboard.
  const intercepted = await app.evaluate(({ clipboard }) => {
    globalThis.copies = [];
    const capture = (text) => globalThis.copies.push(text);
    clipboard.writeText = capture;
    return clipboard.writeText === capture;
  });
  assert(intercepted);
  const copies = () => app.evaluate(() => globalThis.copies);
  await key(mod + "Enter");
  await expect(page.getByText("Copied with source", { exact: true })).toBeVisible();
  const copied = prefix + "[[Decision]]，保留这里。\n\n[[/Review]]";
  assert.deepEqual(await copies(), [copied]);
  await expect(filter).toBeFocused();
  await shot("copied");
  console.log("PASS Copy the source line and a verified return link without leaving the filter");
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
  await key("F11");
  await sidebar.getByText("Rich", { exact: true }).click();
  await editor.getByText("中文🙂继续", { exact: true }).click();
  const rich = editor.locator("[data-native-semantic-editor]");
  await rich.locator("strong").evaluate((el) => window.getSelection().collapse(el.firstChild, 4));
  const checkRich = async () => {
    await expect(rich).toBeFocused();
    await expect
      .poll(() =>
        rich.evaluate((el) => {
          const s = window.getSelection();
          return [s.isCollapsed, el.contains(s.focusNode), s.focusNode?.textContent, s.focusOffset];
        })
      )
      .toEqual([true, true, "中文🙂继续", 4]);
  };
  for (const [chord, target] of [
    ["o", switcher],
    ["p", search],
    ["Shift+l", filter],
  ]) {
    await key(mod + chord);
    await expect(target).toBeFocused();
    await key("Escape");
    await checkRich();
  }
  await key(mod + "o");
  await expect(selected).toContainText("Review");
  await key("Enter");
  await expect(block).toContainText(prefix.trim());
  await key(mod + "o");
  await expect(selected).toContainText("Rich");
  await expect(selected).toContainText("Line 4");
  await key("Enter");
  await checkRich();
  console.log("PASS Resume inside bold text after emoji, three dialogs and a round trip");

  const chosen = editor.locator('[data-block-selected="true"]');
  const paste = async (text) => {
    const handled = await page.evaluate((text) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", text);
      return !document.activeElement.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData,
          bubbles: true,
          cancelable: true,
        })
      );
    }, text);
    assert(handled);
  };
  const save = async (expected) => {
    await key(mod + "s");
    await expect.poll(() => fs.readFile(path.join(dir, "Replace.md"), "utf8")).toBe(expected);
  };
  await edit("Replace", "甲😀", 3);
  await key("Shift+ArrowDown");
  await expect(chosen).toHaveCount(2);
  await expect(chosen.last()).toBeFocused();
  await shot("selection");
  await page.getByRole("button", { name: "Copy", exact: true }).click();
  await expect.poll(copies).toEqual([copied, "甲😀\r\n\r\n乙\r\n \t\r\n"]);
  const replace = (text) => original.replace("甲😀\r\n\r\n乙", text.replaceAll("\n", "\r\n"));
  const longer = "一\n\n二\n\n三\n\n四😀";
  await paste(longer);
  await caret("四😀", 3);
  await save(replace(longer));
  await key(mod + "z");
  await expect(chosen).toHaveCount(2);
  await expect(chosen.last()).toBeFocused();
  await save(original);
  await key(mod + "Shift+z");
  await caret("四😀", 3);
  await save(replace(longer));
  await key(mod + "z");
  await expect(chosen).toHaveCount(2);
  await save(original);
  console.log("PASS Replace two Blocks with four, undo the selection and redo with CRLF intact");
  await paste("新一\n\n**粗体**尾巴");
  await expect(rich).toBeFocused();
  await key(mod + "z");
  await expect(chosen).toHaveCount(2);
  await key(mod + "Shift+z");
  await expect(rich).toBeFocused();
  await page.keyboard.insertText("续");
  await expect(rich).toHaveText("粗体尾巴续");
  await save(replace("新一\n\n**粗体**尾巴续"));
  await key(mod + "z");
  await expect(rich).toHaveText("粗体尾巴");
  await key(mod + "z");
  await expect(chosen).toHaveCount(2);
  await save(original);
  console.log("PASS Continue typing at the end of a formatted replacement after redo");
  await paste(copied);
  files["Replace.md"] = replace(copied);
  await save(files["Replace.md"]);
  await expect(rich).toBeFocused();
  await expect(rich).toContainText("Review");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await key(mod + "Enter");
  await expect(editor).toContainText("周一复盘");
  await expect(editor.locator('[data-block-kind="heading"]').first()).toContainText("Review");
  console.log("PASS Paste the copied evidence and follow its return link");
  await sidebar.getByText("Reorder", { exact: true }).click();
  const row = editor.locator("[data-native-block-row]").filter({ hasText: "前段" });
  await row.hover();
  const grip = row.getByRole("button", { name: "Block actions", exact: true });
  await grip.dragTo(editor.locator("[data-native-block-drop-end]"), {
    steps: 20,
    targetPosition: { x: 100, y: 12 },
  });
  await expect(row).toBeFocused();
  await key(mod + "s");
  const readOrder = () => fs.readFile(path.join(dir, "Reorder.md"), "utf8");
  await expect.poll(readOrder).toBe("# Order\r\n末段\r\n\r\n前段");
  await key(mod + "z");
  await key(mod + "s");
  await expect.poll(readOrder).toBe(files["Reorder.md"]);
  console.log("PASS Drag a paragraph to the end and undo without adding a final newline");

  // Inspect commits, not just the final state. The outgoing Page used to stay
  // editable under the new tab while its exit animation ran.
  await page.evaluate(() => {
    const oldPage = document.querySelector("[data-native-markdown-document]");
    const mismatches = [];
    const watch = new MutationObserver(() => {
      const current = document.querySelector('[data-sidebar-page][aria-current="page"]');
      if (current && oldPage.isConnected && current.dataset.sidebarPage !== oldPage.dataset.fileId)
        mismatches.push(current.textContent);
    });
    watch.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-current"],
    });
    window.finishSwitchCheck = () => {
      watch.disconnect();
      return mismatches;
    };
  });
  await sidebar.getByText("Typesetting", { exact: true }).click();
  await expect(editor).toContainText("校对第 200 段。");
  assert.deepEqual(await page.evaluate(() => window.finishSwitchCheck()), []);
  console.log("PASS A cold long Page never exposes the previous editor under its tab");

  await page.getByRole("button", { name: "More actions", exact: true }).click();
  await page.getByText("Appearance", { exact: true }).focus();
  await key("ArrowRight");
  const menus = page.locator("[data-dropdown-portal]");
  await expect(menus).toHaveCount(2);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(900, 600));
  await page.waitForFunction(() => window.innerWidth <= 900);
  await expect
    .poll(() =>
      menus.evaluateAll(
        (panels) =>
          panels.length === 2 &&
          panels.every((panel) => {
            const rect = panel.getBoundingClientRect();
            return (
              rect.left >= 0 &&
              rect.top >= 0 &&
              rect.right <= innerWidth &&
              rect.bottom <= innerHeight
            );
          })
      )
    )
    .toBe(true);
  await shot("narrow-menu");
  const appearance = page.getByRole("menu", { name: "Appearance" });
  const dark = appearance.getByRole("menuitemradio", { name: "doXmind Dark" });
  await key("Home");
  await key("ArrowDown");
  await expect(dark).toBeFocused();
  await key("Enter");
  await expect(dark).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "doxmind-dark");
  await key("Home");
  await key("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "doxmind");
  console.log("PASS Compare light and dark themes by keyboard without reopening the menu");
  await key("Escape");
  await key("Escape");
  await expect(menus).toHaveCount(0);
  console.log("PASS Both menu levels stay in view when the window shrinks");

  const instance = app;
  app = null;
  await closeTestApp(instance, page);
  assert.deepEqual(errors, []);
  assert.deepEqual((await fs.readdir(dir)).sort(), Object.keys(files).sort());
  for (const [name, body] of Object.entries(files))
    assert.equal(await fs.readFile(path.join(dir, name), "utf8"), body);
  console.log("PASS Only the intended Page changed, no new files or renderer errors");
} catch (error) {
  if (page && !page.isClosed())
    await page
      .screenshot({ path: path.join(evidence, "failure.png"), scale: "css" })
      .catch(() => {});
  throw error;
} finally {
  if (app) await closeTestApp(app, page).catch(() => {});
  await fs.rm(root, { recursive: true, force: true });
}
