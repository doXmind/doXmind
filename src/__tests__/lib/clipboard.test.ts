import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { writeClipboardText } from "@/lib/clipboard";

describe("writeClipboardText", () => {
  const text = " 依据🙂\r\n[[决定#结论]] ";
  const writeText = vi.fn();
  const invoke = vi.fn();

  beforeEach(() => {
    writeText.mockReset();
    invoke.mockReset();
    vi.stubGlobal("navigator", { userAgent: "browser", clipboard: { writeText } });
  });

  afterEach(() => vi.unstubAllGlobals());

  it("uses the browser clipboard in browser development", async () => {
    await writeClipboardText(text);
    expect(writeText).toHaveBeenCalledExactlyOnceWith(text);
  });

  it("sends plain text to the desktop bridge and never retries through the browser", async () => {
    vi.stubGlobal("__DOXMIND_DESKTOP__", { invoke, listen: vi.fn(), getPathForFile: vi.fn() });
    invoke.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("clipboard unavailable"));
    await expect(writeClipboardText(text)).resolves.toBeUndefined();
    expect(invoke).toHaveBeenCalledExactlyOnceWith("clipboard_write_text", { text });
    await expect(writeClipboardText(text)).rejects.toThrow("clipboard unavailable");
    expect(writeText).not.toHaveBeenCalled();
  });

  it("fails closed when Electron preload is missing", async () => {
    vi.stubGlobal("navigator", { userAgent: "Electron/42.7.1", clipboard: { writeText } });
    await expect(writeClipboardText(text)).rejects.toThrow("desktop bridge unavailable");
    expect(writeText).not.toHaveBeenCalled();
  });
});
