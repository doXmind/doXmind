import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Tooltip } from "@/components/ui/tooltip";

function tools() {
  const view = render(
    <>
      <div role="toolbar">
        <Tooltip content="First hint" delayDuration={320}>
          <button aria-describedby="existing">First</button>
        </Tooltip>
        <div>
          <Tooltip content="Second hint">
            <button>Second</button>
          </Tooltip>
        </div>
      </div>
      <div role="toolbar">
        <Tooltip content="Other hint">
          <button>Other</button>
        </Tooltip>
      </div>
    </>
  );
  return {
    ...view,
    first: screen.getByText("First"),
    second: screen.getByText("Second"),
    other: screen.getByText("Other"),
  };
}

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const tip = () => screen.queryByRole("tooltip");

describe("Tooltip", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("waits for a settled pointer, then hands off immediately within the same toolbar", () => {
    const { first, second, other } = tools();
    fireEvent.mouseEnter(first);
    advance(180);
    fireEvent.mouseMove(first, { clientX: 15 });
    advance(319);
    expect(tip()).toBeNull();
    advance(1);
    expect(tip()).toHaveTextContent("First hint");
    fireEvent.mouseLeave(first);
    advance(240);
    fireEvent.mouseEnter(second);
    expect(tip()).toHaveTextContent("Second hint");
    expect(tip()).not.toHaveClass("motion-safe:animate-in");
    fireEvent.mouseLeave(second);
    fireEvent.mouseEnter(other);
    advance(199);
    expect(tip()).toBeNull();
    advance(1);
    expect(tip()).toHaveTextContent("Other hint");
    fireEvent.mouseLeave(other);
    advance(51);
    fireEvent.mouseEnter(first);
    expect(tip()).toBeNull();
  });

  it("opens immediately on keyboard focus, preserves existing descriptions and obeys Escape", () => {
    const { first, second } = tools();
    act(() => first.focus());
    const label = screen.getByRole("tooltip");
    expect(label).toHaveTextContent("First hint");
    expect(first).toHaveAttribute("aria-describedby", "existing " + label.id);
    fireEvent.keyDown(first, { key: "Escape" });
    expect(tip()).toBeNull();
    expect(first).toHaveFocus();
    expect(first).toHaveAttribute("aria-describedby", "existing");
    act(() => second.focus());
    expect(tip()).toHaveTextContent("Second hint");
    act(() => second.blur());
    expect(tip()).toBeNull();
  });

  it("cancels on press or Escape before the delay and never revives a pressed button on focus", () => {
    const { first, second } = tools();
    fireEvent.mouseEnter(first);
    fireEvent.keyDown(document, { key: "Escape" });
    advance(350);
    expect(tip()).toBeNull();
    fireEvent.mouseLeave(first);
    fireEvent.mouseEnter(second);
    fireEvent.pointerDown(second);
    fireEvent.mouseDown(second);
    act(() => second.focus());
    advance(350);
    expect(tip()).toBeNull();
    fireEvent.mouseLeave(second);
    fireEvent.mouseEnter(first);
    advance(320);
    expect(tip()).toBeVisible();
    fireEvent.pointerDown(first);
    expect(tip()).toBeNull();
  });

  it("ignores the compatibility mouse events after a touch", () => {
    const { first } = tools();
    const touch = createEvent.pointerDown(first);
    Object.defineProperty(touch, "pointerType", { value: "touch" });
    fireEvent(first, touch);
    fireEvent.mouseEnter(first);
    fireEvent.mouseMove(first);
    advance(400);
    expect(tip()).toBeNull();
  });

  it("clears delayed work on unmount", () => {
    const { first, unmount } = tools();
    fireEvent.mouseEnter(first);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("dismisses immediately on keyboard activation without swallowing the press", () => {
    const { first } = tools();
    act(() => first.focus());
    expect(tip()).toHaveTextContent("First hint");
    expect(fireEvent.keyDown(first, { key: "Enter" })).toBe(true);
    expect(tip()).toBeNull();
  });

  it("tracks a focused button until it scrolls fully out of view without moving focus", () => {
    const { first } = tools();
    const scroller = first.closest('[role="toolbar"]')!;
    const anchor = vi.spyOn(first.parentElement!, "getBoundingClientRect");
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(28);
    anchor.mockReturnValue(new DOMRect(120, 200, 24, 24));
    act(() => first.focus());
    expect(tip()).toHaveStyle({ top: "164px" });
    anchor.mockReturnValue(new DOMRect(120, -20, 24, 24));
    fireEvent.scroll(scroller);
    expect(tip()).toHaveStyle({ top: "12px" });
    anchor.mockReturnValue(new DOMRect(120, -24, 24, 24));
    fireEvent.scroll(scroller);
    expect(tip()).toBeNull();
    expect(first).toHaveFocus();
    expect(first).toHaveAttribute("aria-describedby", "existing");
  });

  it("uses the measured size on the first frame and flips away from the viewport edge", () => {
    const { first } = tools();
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(148);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(28);
    const anchor = vi.spyOn(first.parentElement!, "getBoundingClientRect");
    anchor.mockReturnValue(new DOMRect(0, 3, 24, 24));
    fireEvent.mouseEnter(first);
    advance(320);
    expect(tip()).toHaveStyle({ position: "fixed", left: "8px", top: "35px" });
    expect(tip()).toHaveClass("motion-safe:animate-in");
    anchor.mockReturnValue(new DOMRect(window.innerWidth - 26, 130, 24, 24));
    fireEvent.resize(window);
    expect(tip()).toHaveStyle({ left: window.innerWidth - 156 + "px", top: "94px" });
  });
});
