"use client";

import { useEditorStore } from "@/stores/editor-store";
import { pendingEditorIds, useEditorRefStore } from "@/stores/editor-ref-store";
import { useFileStore } from "@/stores/file-store";
import { notify } from "@/lib/notifications";
import { getErrorMessage } from "@/lib/utils";
import type { WindowTarget } from "@/lib/window";

/** The chrome's dirty flag alone can be cleared by a save in the opposite pane. */
export function pendingWorkspacePages(): string[] {
  const pending = pendingEditorIds();
  if (pending.length) return pending;
  const { isDirty, isSaving } = useEditorStore.getState();
  return isDirty || isSaving ? [useFileStore.getState().currentFileId ?? ""] : [];
}

export async function saveWorkspaceChanges(): Promise<boolean> {
  if (!pendingWorkspacePages().length) return true;
  const { editors, saveAllEditors, requestSave } = useEditorRefStore.getState();
  if (Object.keys(editors).length) return saveAllEditors();
  return !!(await requestSave?.()) && !pendingWorkspacePages().length;
}

/** Settings replaces the editor route in the current window. */
export async function openSettings(router: { push: (path: string) => void }) {
  try {
    if (await saveWorkspaceChanges()) router.push("/settings");
  } catch (error) {
    const { title, description } = getErrorMessage(error);
    notify.error(title, { description });
  }
}

/** A null destination closes the workspace. Only an explicit Don't Save may discard. */
export async function switchWorkspace(
  target: WindowTarget | null,
  discard?: string[]
): Promise<boolean> {
  if (!discard && !(await saveWorkspaceChanges())) return false;

  // Opening a standalone file reads it asynchronously. Delay discard until the read succeeds
  // and recheck for late edits immediately before the old editor is replaced.
  const beforeReplace = () => {
    const pending = pendingWorkspacePages();
    if (!discard) return pending.length === 0;
    if (pending.some((id) => !discard.includes(id))) return false;
    const { editors, discardPendingChanges } = useEditorRefStore.getState();
    for (const editor of Object.values(editors)) editor.discardPendingChanges();
    if (!Object.keys(editors).length) discardPendingChanges?.();
    return true;
  };

  const store = useFileStore.getState();
  if (target?.kind === "file") {
    let accepted = true;
    await store.openFile(target.path, () => {
      accepted = beforeReplace();
      return accepted;
    });
    return accepted;
  }
  if (!beforeReplace()) return false;
  if (target) await store.openFolder(target.path);
  else store.closeOpened();
  return true;
}
