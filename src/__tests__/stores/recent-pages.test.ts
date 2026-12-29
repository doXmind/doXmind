import { beforeEach, describe, expect, it } from "vitest";
import { useRecentPages } from "@/stores/recent-pages";

describe("recent Page locations", () => {
  beforeEach(() => useRecentPages.setState({ pages: [] }));

  it("retains the last active line across reads and isolates identical paths in two folders", () => {
    const { remember } = useRecentPages.getState();
    remember("/work", "notes/Plan.md", 7);
    remember("/personal", "notes/Plan.md", 3);
    remember("/work", "notes/Plan.md");
    expect(useRecentPages.getState().pages).toEqual([
      { root: "/work", path: "notes/Plan.md", line: 7 },
      { root: "/personal", path: "notes/Plan.md", line: 3 },
    ]);
    remember("/work", "notes/Plan.md", 2);
    expect(useRecentPages.getState().pages[0].line).toBe(2);
  });

  it("keeps the source column on a revisit, updates it on the same line and drops stale columns", () => {
    const { remember } = useRecentPages.getState();
    remember("/work", "Plan.md", 7, 5);
    remember("/other", "Plan.md", 7, 0);
    remember("/work", "Plan.md");
    expect(useRecentPages.getState().pages).toEqual([
      { root: "/work", path: "Plan.md", line: 7, column: 5 },
      { root: "/other", path: "Plan.md", line: 7, column: 0 },
    ]);
    remember("/work", "Plan.md", 7, 3);
    expect(useRecentPages.getState().pages[0].column).toBe(3);
    remember("/work", "Plan.md", 2);
    expect(useRecentPages.getState().pages[0]).toEqual({ root: "/work", path: "Plan.md", line: 2 });
  });

  it("bounds history and clears every workspace when recents are cleared", () => {
    const { remember, clear } = useRecentPages.getState();
    for (let i = 0; i < 70; i++) remember("/work", i + ".md");
    const { pages } = useRecentPages.getState();
    expect(pages).toHaveLength(60);
    expect(pages[0]).toEqual({ root: "/work", path: "69.md", line: 1 });
    clear();
    expect(useRecentPages.getState().pages).toEqual([]);
  });
});
