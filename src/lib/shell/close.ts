"use client";

import { hasDesktopBridge, invokeDesktop, listenDesktop } from "@/lib/native-shell";

async function waitForSaveDecision(
  flush: () => Promise<boolean> | boolean,
  timeoutMs: number
): Promise<boolean | "timeout"> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (saved: boolean | "timeout") => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      resolve(saved);
    };
    const timeout = window.setTimeout(() => finish("timeout"), timeoutMs);
    Promise.resolve()
      .then(flush)
      .then((saved) => finish(saved === true))
      .catch((error) => {
        console.error("[shell/close] failed to save before close", error);
        finish(false);
      });
  });
}

/** Register Electron's flush-before-close handshake. No-op in browser dev. */
export async function onShellCloseRequested(
  flush: () => Promise<boolean> | boolean,
  timeoutMs = 1500,
  onTimeout?: () => void
): Promise<() => void> {
  if (!hasDesktopBridge()) return () => {};

  const unlisten = listenDesktop("shell://close-requested", () => {
    void (async () => {
      try {
        const decision = await waitForSaveDecision(flush, timeoutMs);
        if (decision === true) {
          await invokeDesktop("shell_close_window");
        } else {
          await invokeDesktop("shell_cancel_close");
          if (decision === "timeout") onTimeout?.();
        }
      } catch (error) {
        console.error("[shell/close] failed to finish close handshake", error);
        await invokeDesktop("shell_cancel_close");
      }
    })();
  });
  // Register first. Main may have a queued Quit from before the first paint.
  void invokeDesktop("shell_close_ready").catch((error) => {
    console.error("[shell/close] failed to register close listener", error);
  });
  return unlisten;
}
