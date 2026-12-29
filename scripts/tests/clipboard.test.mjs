import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { runInNewContext } from "node:vm";

// Exercise the real shell dispatcher without starting Electron or using the system clipboard.
function mockShell(writeText, platform = process.platform, switches = new Map()) {
  const main = new URL("../../electron/main.js", import.meta.url);
  const require = createRequire(main);
  const electron = {
    app: {
      on() {},
      requestSingleInstanceLock: () => false,
      quit() {},
      commandLine: {
        getSwitchValue: (name) => switches.get(name) ?? "",
        appendSwitch: (name, value) => switches.set(name, value),
      },
    },
    BrowserWindow: { fromWebContents: () => null },
    clipboard: { writeText },
  };
  return runInNewContext(
    readFileSync(main, "utf8") + '\nrendererServer = { url: "http://127.0.0.1:43127" }; dispatch;',
    {
      __dirname: fileURLToPath(new URL(".", main)),
      process: { platform },
      require(name) {
        if (name === "electron") return electron;
        if (name === "./menus" || name === "./updater") return {};
        return require(name);
      },
    }
  );
}

test("only macOS opts out of Topics storage without replacing other startup switches", () => {
  for (const [platform, existing, expected] of [
    ["darwin", "", "BrowsingTopics"],
    ["darwin", "First,Second", "First,Second,BrowsingTopics"],
    ["darwin", "First,BrowsingTopics", "First,BrowsingTopics"],
    ["win32", "", ""],
    ["linux", "First", "First"],
  ]) {
    const switches = new Map([["disable-features", existing]]);
    mockShell(undefined, platform, switches);
    assert.deepEqual([...switches], [["disable-features", expected]]);
  }
});

test("only a trusted main frame can write plain text through the shell", async () => {
  const writes = [];
  const dispatch = mockShell((...args) => writes.push(args));
  const mainFrame = { url: "http://127.0.0.1:43127/editor" };
  const event = { sender: { mainFrame }, senderFrame: mainFrame };
  const cmd = "clipboard_write_text";
  const text = "中文🙂\r\n[[Page]]";
  await dispatch(event, cmd, { text });
  for (const args of [null, {}, { text: 42 }, { text: { html: "bad" } }]) {
    await assert.rejects(dispatch(event, cmd, args), /string/);
  }
  await assert.rejects(
    dispatch({ ...event, senderFrame: { ...mainFrame } }, cmd, { text }),
    /main frame/
  );
  await assert.rejects(
    dispatch({ sender: { mainFrame, getURL: () => mainFrame.url } }, cmd, { text }),
    /main frame/
  );
  const foreign = { url: "http://127.0.0.1:43128/editor" };
  await assert.rejects(
    dispatch({ sender: { mainFrame: foreign }, senderFrame: foreign }, cmd, { text }),
    /untrusted/
  );
  await assert.rejects(dispatch(event, "clipboard_read_text"), /unhandled/);
  assert.deepEqual(writes, [[text]]);
});
