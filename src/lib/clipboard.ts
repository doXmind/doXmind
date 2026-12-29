import { hasDesktopBridge, invokeDesktop, isElectronRenderer } from "@/lib/native-shell";

export async function writeClipboardText(text: string): Promise<void> {
  if (hasDesktopBridge() || isElectronRenderer()) {
    await invokeDesktop("clipboard_write_text", { text });
    return;
  }
  await navigator.clipboard.writeText(text);
}
