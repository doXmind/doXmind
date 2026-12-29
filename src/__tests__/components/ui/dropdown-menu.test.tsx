import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";

describe("DropdownMenu placement", () => {
  const OriginalObserver = window.ResizeObserver;
  afterEach(() => {
    window.ResizeObserver = OriginalObserver;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("fits before paint and tracks content and viewport sizes without measuring on every arrow", () => {
    let resize = () => {};
    const disconnect = vi.fn();
    window.ResizeObserver = class extends OriginalObserver {
      constructor(callback: ResizeObserverCallback) {
        super(callback);
        resize = () => callback([], this);
      }
      override disconnect = disconnect;
    };
    vi.stubGlobal("innerHeight", 600);
    vi.stubGlobal("innerWidth", 900);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(240);
    const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(100);
    const { unmount } = render(
      <DropdownMenu>
        <DropdownMenuTrigger>Open</DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem>First</DropdownMenuItem>
          <DropdownMenuItem>Second</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
    const trigger = screen.getByRole("button", { name: "Open" });
    const rect = vi
      .spyOn(trigger, "getBoundingClientRect")
      .mockReturnValue(new DOMRect(820, 390, 32, 32));
    fireEvent.click(trigger);
    const menu = screen.getByRole("menu");
    expect(menu).toHaveStyle({ left: "652px", top: "426px" });
    rect.mockClear();
    fireEvent.keyDown(document, { key: "ArrowDown" });
    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(rect).not.toHaveBeenCalled();
    height.mockReturnValue(320);
    resize();
    expect(menu.style.top).toBe("66px");
    vi.stubGlobal("innerHeight", 900);
    vi.stubGlobal("innerWidth", 1200);
    fireEvent.resize(window);
    expect(menu).toHaveStyle({ top: "426px", left: "820px" });
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it("opens a submenu on the available side and keeps both panels on screen", () => {
    vi.stubGlobal("innerWidth", 900);
    vi.stubGlobal("innerHeight", 600);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(180);
    render(
      <DropdownMenu open anchorPoint={{ x: 880, y: 500 }}>
        <DropdownMenuContent aria-label="Options">
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
            <DropdownMenuSubContent side="right" aria-label="More">
              <DropdownMenuItem>Nested</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
    );
    const menu = screen.getByRole("menu", { name: "Options" });
    expect(menu).toHaveStyle({ left: "692px", top: "412px" });
    vi.spyOn(menu, "getBoundingClientRect").mockReturnValue(new DOMRect(692, 412, 200, 180));
    const row = screen.getByRole("menuitem", { name: "More" });
    vi.spyOn(row, "getBoundingClientRect").mockReturnValue(new DOMRect(698, 450, 188, 28));
    fireEvent.click(row);
    expect(screen.getByRole("menu", { name: "More" })).toHaveStyle({
      left: "488px",
      top: "412px",
      transformOrigin: "right top",
    });
  });
});

/**
 * The block gutter menu mounts its "Turn into" group only once the user types a query, and renders
 * it *above* the action rows that were already on screen. Registration order therefore stops
 * matching reading order, which is what arrow keys must follow.
 */
function FilterableMenu() {
  const [filtered, setFiltered] = useState(false);

  return (
    <>
      <button onClick={() => setFiltered(true)}>Filter</button>
      <DropdownMenu open anchorPoint={{ x: 0, y: 0 }}>
        <DropdownMenuContent>
          {filtered && <DropdownMenuItem>Text</DropdownMenuItem>}
          {filtered && <DropdownMenuItem>Heading 1</DropdownMenuItem>}
          <DropdownMenuItem>Copy Markdown</DropdownMenuItem>
          <DropdownMenuItem>Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

describe("DropdownMenuContent keyboard navigation", () => {
  it("follows DOM order after rows mount above the already-registered ones", async () => {
    const user = userEvent.setup();
    render(<FilterableMenu />);

    await user.click(screen.getByRole("button", { name: "Filter" }));

    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(document.activeElement).toHaveTextContent("Text");

    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(document.activeElement).toHaveTextContent("Heading 1");
  });

  it("walks backwards to the visually last row", async () => {
    const user = userEvent.setup();
    render(<FilterableMenu />);

    await user.click(screen.getByRole("button", { name: "Filter" }));

    fireEvent.keyDown(document, { key: "ArrowUp" });
    expect(document.activeElement).toHaveTextContent("Delete");
  });

  it("sends Home and End to the first and last visible rows", async () => {
    const user = userEvent.setup();
    render(<FilterableMenu />);

    await user.click(screen.getByRole("button", { name: "Filter" }));

    fireEvent.keyDown(document, { key: "End" });
    expect(document.activeElement).toHaveTextContent("Delete");

    fireEvent.keyDown(document, { key: "Home" });
    expect(document.activeElement).toHaveTextContent("Text");
  });

  it("walks past a disabled row instead of spending a keypress on it", () => {
    render(
      <DropdownMenu open anchorPoint={{ x: 0, y: 0 }}>
        <DropdownMenuContent>
          <DropdownMenuItem>Duplicate</DropdownMenuItem>
          <DropdownMenuItem disabled>Move up</DropdownMenuItem>
          <DropdownMenuItem>Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );

    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(document.activeElement).toHaveTextContent("Duplicate");

    // A disabled button cannot take DOM focus, so landing the roving ring on one dropped focus out
    // of the menu entirely and the press did nothing the user could see.
    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(document.activeElement).toHaveTextContent("Delete");

    fireEvent.keyDown(document, { key: "ArrowUp" });
    expect(document.activeElement).toHaveTextContent("Duplicate");
  });

  it("skips a disabled row at the end of the walk", () => {
    render(
      <DropdownMenu open anchorPoint={{ x: 0, y: 0 }}>
        <DropdownMenuContent>
          <DropdownMenuItem>Duplicate</DropdownMenuItem>
          <DropdownMenuItem disabled>Move down</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );

    fireEvent.keyDown(document, { key: "End" });
    expect(document.activeElement).toHaveTextContent("Duplicate");
  });

  it("still closes on Escape when every row is disabled", () => {
    function AllDisabled() {
      const [open, setOpen] = useState(true);
      return (
        <DropdownMenu open={open} onOpenChange={setOpen} anchorPoint={{ x: 0, y: 0 }}>
          <DropdownMenuContent>
            <DropdownMenuItem disabled>Move up</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    }

    render(<AllDisabled />);
    expect(screen.getByRole("menu")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("still cycles a menu whose rows all mounted together", () => {
    render(
      <DropdownMenu open anchorPoint={{ x: 0, y: 0 }}>
        <DropdownMenuContent>
          <DropdownMenuItem>One</DropdownMenuItem>
          <DropdownMenuItem>Two</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );

    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(document.activeElement).toHaveTextContent("One");

    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(document.activeElement).toHaveTextContent("Two");

    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(document.activeElement).toHaveTextContent("One");
  });
});
