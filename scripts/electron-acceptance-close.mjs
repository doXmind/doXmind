import assert from "node:assert/strict";

// These suites launch one disposable profile each. Report a stuck save separately
// from a closed window whose native process is still running.
export async function closeTestApp(instance, page) {
  const child = instance.process();
  const start = performance.now();
  let closed = page?.isClosed() ? 0 : null;
  page?.once("close", () => {
    closed = performance.now() - start;
    console.log("Window closed after", Math.round(closed), "ms");
  });
  const running = () => child.exitCode === null && child.signalCode === null;
  let timer;
  const failure = new Promise((_, reject) => {
    child.once("exit", (code, signal) => {
      console.log(
        "Native process exit after",
        Math.round(performance.now() - start),
        "ms",
        code,
        signal
      );
      if (signal || code !== 0) {
        reject(new Error("Unexpected Electron exit code " + code + ", signal " + signal));
      }
    });
    timer = setTimeout(() => {
      const stage = !running() ? "test driver" : closed === null ? "window close" : "native exit";
      reject(new Error("Electron timed out after 180s waiting for " + stage));
    }, 180_000);
  });
  try {
    await Promise.race([instance.close(), failure]);
    assert(performance.now() - start < 180_000, "Electron exceeded the 180s deadline");
    assert(closed !== null && closed < 15_000, "The window failed to close promptly");
    assert.equal(child.signalCode, null, "App did not exit normally");
    assert.equal(child.exitCode, 0);
  } finally {
    clearTimeout(timer);
    if (running()) child.kill("SIGKILL");
  }
}
