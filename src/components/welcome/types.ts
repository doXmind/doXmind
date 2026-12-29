// Shared contract for the welcome screen.

import type { WorkspaceDocumentType } from "@/lib/storage/types";

// One row in the persisted "recently opened files" list. Records survive
// across workspace switches because they store the absolute path; the
// `workspacePath` field is the parent workspace root we should re-mount when
// the user clicks the row.
export interface WelcomeRecentFile {
  absolutePath: string;
  workspacePath: string;
  name: string;
  documentType: WorkspaceDocumentType;
  lastOpened: string; // ISO timestamp
  editCount: number; // bumps each time the file is saved
  wordCount: number; // last known
  preview: string; // first-line excerpt (may be empty)
}

// One row in the legacy recent-workspaces list (folder paths only). Already
// labeled (basename + parent dir) so variants can render without splitting
// paths themselves.
export interface WelcomeRecentWorkspace {
  path: string;
  name: string;
  parent: string;
  lastPage?: { path: string; line: number };
}

// Props every variant receives. Action handlers are wired by welcome-screen.tsx
// so variants stay presentational and testable.
//
// Action surface is intentionally minimal (mirrors VSCode/Typora's
// folder-scoped welcome): a window owns one folder, so there is no Import
// or Open File. The user opens a folder, or creates a new file inside the
// folder that's already open.
export interface WelcomeVariantProps {
  recentFiles: WelcomeRecentFile[];
  recentWorkspaces: WelcomeRecentWorkspace[];
  isDesktopShell: boolean;
  // True when a workspace folder is mounted; gates the "New" action because
  // a new file needs somewhere to live.
  hasWorkspace: boolean;
  onOpenFolder: () => void;
  onCreateNew: () => void;
  // Start an in-memory untitled buffer (VSCode-style). Available even
  // when no workspace is mounted; the editor will prompt for a save
  // location on first persist.
  onStartWriting: () => void;
  onOpenRecentFile: (file: WelcomeRecentFile) => void;
  onOpenRecentWorkspace: (path: string, resumePath?: string) => void;
  // Open OS-dropped items by path: a dropped folder mounts as a workspace, a
  // dropped file opens standalone. Desktop-shell only; a no-op in the browser.
  onDropFiles: (files: File[]) => void;
}
