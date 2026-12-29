import { create } from "zustand";
import type { WikiEmbedFragment } from "@/editor/markdown-block/wiki-embed";

export interface PageOutlineItem {
  id: string;
  level: number;
  text: string;
  pos: number;
}

export interface PageOutlineSession {
  pageId: string;
  headings: PageOutlineItem[];
  activeId: string | null;
  navigateTo: (heading: PageOutlineItem, options?: { skipFocus?: boolean }) => void;
}

/** A request to put the caret on one line of a Page, raised by a surface outside the editor. */
export type PageRevealRequest = {
  pageId: string;
  /** Distinguishes two clicks on the same line, so the second one still scrolls. */
  token: number;
} & (
  { line: number; column?: number; expectedRevision?: string } | { fragment: WikiEmbedFragment }
);

interface PageSessionState {
  outlineSession: PageOutlineSession | null;
  publishOutline: (session: PageOutlineSession) => void;
  clearOutline: (pageId: string) => void;

  revealRequest: PageRevealRequest | null;
  requestReveal: (pageId: string, line: number, column?: number, expectedRevision?: string) => void;
  requestFragment: (pageId: string, fragment: WikiEmbedFragment) => void;
  clearReveal: () => void;
}

let revealToken = 0;

export const usePageSessionStore = create<PageSessionState>()((set) => ({
  outlineSession: null,
  publishOutline: (outlineSession) => set({ outlineSession }),
  clearOutline: (pageId) =>
    set((state) => (state.outlineSession?.pageId === pageId ? { outlineSession: null } : state)),

  revealRequest: null,
  requestReveal: (pageId, line, column, expectedRevision) => {
    revealToken += 1;
    set({ revealRequest: { pageId, line, column, expectedRevision, token: revealToken } });
  },
  requestFragment: (pageId, fragment) => {
    set({ revealRequest: { pageId, fragment, token: ++revealToken } });
  },
  clearReveal: () => set({ revealRequest: null }),
}));
