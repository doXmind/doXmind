import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { preferenceStorage } from "@/lib/preference-storage";

interface RecentPage {
  root: string;
  path: string;
  /** One-based line in the Markdown body, independent of transient Block ids. */
  line: number;
  /** Zero-based UTF-16 offset in this source line, absent on older records. */
  column?: number;
}

interface RecentPages {
  pages: RecentPage[];
  remember: (root: string, path: string, line?: number, column?: number) => void;
  clear: () => void;
}

export const useRecentPages = create<RecentPages>()(
  persist(
    (set, get) => ({
      pages: [],
      remember(root, path, line, column) {
        const { pages } = get();
        const prior = pages.find((page) => page.root === root && page.path === path);
        const location: RecentPage =
          line === undefined && prior ? prior : { root, path, line: line ?? 1, column };
        if (
          prior &&
          prior === pages[0] &&
          prior.line === location.line &&
          prior.column === location.column
        )
          return;
        set({ pages: [location, ...pages.filter((page) => page !== prior)].slice(0, 60) });
      },
      clear: () => set({ pages: [] }),
    }),
    { name: "doxmind-recent-pages", storage: createJSONStorage(() => preferenceStorage) }
  )
);
