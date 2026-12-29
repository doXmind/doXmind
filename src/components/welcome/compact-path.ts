export function workspaceLabel(absolutePath: string) {
  const path = absolutePath.replaceAll("\\", "/").replace(/\/+$/, "");
  const split = path.lastIndexOf("/");
  if (split < 0) return { name: absolutePath, parent: "" };
  return { name: path.slice(split + 1), parent: path.slice(0, split) || "/" };
}

/**
 * Compact an absolute path for display: abbreviate the home directory to `~`
 * and middle-ellipsize deep paths so the meaningful tail (the segments nearest
 * the file) stays visible instead of being clipped by CSS `truncate`. The full
 * path remains available via the row's `title` tooltip.
 */
export function compactPath(rawPath: string): string {
  const normalized = rawPath.replaceAll("\\", "/").replace(/\/+$/, "");
  if (!normalized) return rawPath;
  const home = normalized
    .replace(/^\/Users\/[^/]+(?=\/|$)/, "~")
    .replace(/^[A-Za-z]:\/Users\/[^/]+(?=\/|$)/, "~")
    .replace(/^\/home\/[^/]+(?=\/|$)/, "~");
  const hasRoot = home.startsWith("/");
  const parts = home.split("/").filter(Boolean);
  if (parts.length <= 5) return home || "/";
  const compact = [...parts.slice(0, 2), "…", ...parts.slice(-2)].join("/");
  return hasRoot ? `/${compact}` : compact;
}
