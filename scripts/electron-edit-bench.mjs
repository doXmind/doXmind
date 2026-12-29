/**
 * Isolated typing benchmark on the actual renderer. Pass the packaged executable
 * as DOXMIND_TEST_APP or run against the current static build with Electron.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { _electron as electron, expect } from "@playwright/test";

const length = Number(process.argv[2] ?? 300);
assert(Number.isSafeInteger(length) && length > 0, "Pass a positive paragraph count");
const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "doxmind-typing-")));
const profile = path.join(root, "profile");
const target = path.join(root, "Typing.md");
const phrase = "当天的安排已确认，下一步需要收集意见。";
const paragraphs = Array.from({ length }, (_, i) => "记录 " + i + " · " + phrase.repeat(6));
const startText = "在此输入🙂";
const body = ["# Typing", startText, ...paragraphs].join("\n\n") + "\n";
const warmup = 5;
const characters = Array.from("练习输入法" + "确认安排继续记录本周项目重要决定与依据。".repeat(2));
const executablePath = process.env.DOXMIND_TEST_APP;
const errors = [];
let app;
try {
  await fs.mkdir(profile);
  await fs.writeFile(target, body, { flag: "wx" });
  app = await electron.launch({
    executablePath,
    args: [...(executablePath ? [] : ["."]), "--user-data-dir=" + profile, target],
    env: { ...process.env, HOME: root, DATA_DIR: path.join(root, "data") },
    timeout: 60000,
  });
  const page = await app.firstWindow({ timeout: 60000 });
  assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), profile);
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (event) => {
    if (event.type() === "error") errors.push(event.text());
  });
  await page.getByText(startText, { exact: true }).click();
  const field = page.locator("textarea[data-native-block-editor]:visible").first();
  await expect(field).toHaveValue(startText);
  await field.press(process.platform === "darwin" ? "Meta+ArrowRight" : "End");
  // The first rAF is before paint. Queue a task from that callback to include the
  // browser's rendering opportunity. This is not a hardware display timestamp.
  await page.evaluate(() => {
    window.addEventListener(
      "beforeinput",
      ({ target }) => {
        if (!target.matches?.("textarea[data-native-block-editor]")) return;
        const t = performance.now();
        window.__typingFrame = new Promise((resolve) => {
          requestAnimationFrame(() => {
            const raf = performance.now() - t;
            setTimeout(() => resolve({ raf, frame: performance.now() - t }), 0);
          });
        });
      },
      true
    );
  });
  const samples = [];
  for (const char of characters) {
    await page.keyboard.insertText(char);
    const result = await page.evaluate(() => {
      const pending = window.__typingFrame;
      window.__typingFrame = undefined;
      return pending;
    });
    assert(result && Number.isFinite(result.frame));
    samples.push(result);
  }
  const finalText = startText + characters.join("");
  await expect(field).toHaveValue(finalText);
  await field.press(process.platform === "darwin" ? "Meta+s" : "Control+s");
  const expected = body.replace(startText, finalText);
  await expect
    .poll(async () => (await fs.readFile(target, "utf8")) === expected, { timeout: 15000 })
    .toBe(true);
  const summary = (metric) => {
    const times = samples
      .slice(warmup)
      .map((s) => s[metric])
      .sort((a, b) => a - b);
    const pct = (q) => Number(times[Math.ceil(times.length * q) - 1].toFixed(2));
    return {
      n: times.length,
      p50: pct(0.5),
      p95: pct(0.95),
      max: pct(1),
      above50: times.filter((x) => x > 50).length,
    };
  };
  // After the timed section, check the scroll port still exposes the last row
  // when narrowed. Print must expand to include it without a scroll container.
  await page.setViewportSize({ width: 920, height: 640 });
  const last = page.locator("[data-native-block-row]").last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  await expect(last).toContainText(paragraphs.at(-1));
  await page.emulateMedia({ media: "print" });
  const port = page.locator("[data-native-markdown-scroll]").first();
  assert(
    await port.evaluate((el) => el.clientHeight > 0 && el.scrollHeight <= el.clientHeight + 1)
  );
  await page.emulateMedia({ media: "screen" });
  const child = app.process();
  await app.close();
  app = null;
  assert.equal(child.exitCode, 0);
  assert.deepEqual(errors, []);
  const saved = await fs.readFile(target, "utf8");
  if (saved !== expected) {
    let offset = 0;
    while (saved[offset] === expected[offset]) offset++;
    const excerpt = (text) => JSON.stringify(text.slice(Math.max(0, offset - 30), offset + 30));
    assert.fail(
      `Page changed after saving at offset ${offset}. Expected ${excerpt(expected)}, read ${excerpt(saved)} after exit`
    );
  }
  console.log(
    JSON.stringify({
      paragraphs: paragraphs.length,
      characters: Array.from(body).length,
      warmup,
      frame: summary("frame"),
      raf: summary("raf"),
      samples,
    })
  );
} finally {
  if (app) await app.close().catch(() => {});
  await fs.rm(root, { recursive: true, force: true });
}
