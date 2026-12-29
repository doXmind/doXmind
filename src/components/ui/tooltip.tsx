"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

interface TooltipProps {
  children: React.ReactNode;
  content: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  delayDuration?: number;
}

// A menu trigger may add a wrapper between a button and its toolbar.
function group(trigger: HTMLElement) {
  return (
    trigger.closest('[role="toolbar"], [role="group"], header') ?? trigger.parentElement ?? trigger
  );
}

const skipDelayUntil = new WeakMap<Element, number>();
let dismissActive: (() => void) | undefined;

function place(rect: DOMRect, tip: HTMLElement, side: TooltipProps["side"]) {
  const width = tip.offsetWidth;
  const height = tip.offsetHeight;
  const gap = 8;
  const clamp = (value: number, limit: number) => Math.max(gap, Math.min(value, limit - gap));
  let left = rect.left + (rect.width - width) / 2;
  let top = rect.top + (rect.height - height) / 2;

  if (side === "top" || side === "bottom") {
    const above = rect.top;
    const below = window.innerHeight - rect.bottom;
    const fits = height + 2 * gap;
    const useTop = side === "top" ? above >= fits || above >= below : below < fits && above > below;
    top = useTop ? rect.top - height - gap : rect.bottom + gap;
  } else {
    const before = rect.left;
    const after = window.innerWidth - rect.right;
    const fits = width + 2 * gap;
    const useLeft =
      side === "left" ? before >= fits || before >= after : after < fits && before > after;
    left = useLeft ? rect.left - width - gap : rect.right + gap;
  }
  tip.style.left = clamp(left, window.innerWidth - width) + "px";
  tip.style.top = clamp(top, window.innerHeight - height) + "px";
  tip.style.visibility = "visible";
}

type Phase = "waiting" | "hover" | "handoff" | "focus" | null;

export function Tooltip({ children, content, side = "top", delayDuration = 200 }: TooltipProps) {
  const id = React.useId();
  const [phase, setPhase] = React.useState<Phase>(null);
  const triggerRef = React.useRef<HTMLDivElement>(null);
  const tooltipRef = React.useRef<HTMLDivElement>(null);
  const timer = React.useRef<number | undefined>(undefined);
  const touch = React.useRef(false);
  const pressed = React.useRef(false);
  const active = phase !== null;
  const visible = active && phase !== "waiting";

  const dismiss = React.useCallback(() => {
    window.clearTimeout(timer.current);
    setPhase(null);
  }, []);

  // Long Pages have two triggers per Block. Only the current one listens globally.
  React.useLayoutEffect(() => {
    if (!active) return;
    dismissActive?.();
    dismissActive = dismiss;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", dismiss, true);
    window.addEventListener("blur", dismiss);
    return () => {
      window.clearTimeout(timer.current);
      if (dismissActive === dismiss) dismissActive = undefined;
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", dismiss, true);
      window.removeEventListener("blur", dismiss);
    };
  }, [active, dismiss]);

  React.useLayoutEffect(() => {
    const trigger = triggerRef.current;
    const tip = tooltipRef.current;
    if (!visible || !trigger || !tip) return;
    const position = () => {
      const rect = trigger.getBoundingClientRect();
      if (
        (rect.height > 0 && (rect.bottom <= 0 || rect.top >= window.innerHeight)) ||
        (rect.width > 0 && (rect.right <= 0 || rect.left >= window.innerWidth))
      ) {
        dismiss();
        return;
      }
      place(rect, tip, side);
    };
    position();
    const control = trigger.querySelector("button, a, input, [tabindex]");
    const description = control?.getAttribute("aria-describedby");
    const describedBy = description ? description + " " + id : id;
    control?.setAttribute("aria-describedby", describedBy);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      if (control?.getAttribute("aria-describedby") === describedBy) {
        if (description) control.setAttribute("aria-describedby", description);
        else control.removeAttribute("aria-describedby");
      }
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [visible, content, id, side, dismiss]);

  const wait = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPhase("hover"), delayDuration);
  };

  const enter = (event: React.MouseEvent<HTMLDivElement>) => {
    if (touch.current || event.buttons || active) return;
    if ((skipDelayUntil.get(group(event.currentTarget)) ?? 0) > Date.now()) {
      setPhase("handoff");
    } else {
      setPhase("waiting");
      wait();
    }
  };

  const leave = (event: React.MouseEvent<HTMLDivElement>) => {
    pressed.current = false;
    if (phase === "focus") return;
    if (visible) skipDelayUntil.set(group(event.currentTarget), Date.now() + 250);
    dismiss();
  };

  return (
    <div
      ref={triggerRef}
      className="relative inline-block"
      onPointerEnter={(event) => {
        touch.current = event.pointerType === "touch";
        enter(event);
      }}
      onPointerLeave={leave}
      onMouseEnter={enter}
      onMouseMove={() => {
        if (phase === "waiting") wait();
      }}
      onMouseLeave={leave}
      onPointerDownCapture={(event) => {
        touch.current = event.pointerType === "touch";
        pressed.current = true;
        dismiss();
      }}
      onMouseDownCapture={() => {
        pressed.current = true;
        dismiss();
      }}
      onClickCapture={() => {
        pressed.current = false;
        dismiss();
      }}
      onKeyDownCapture={(event) => {
        if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") dismiss();
      }}
      onFocus={(event) => {
        if (pressed.current || !event.target.matches(":focus-visible")) return;
        window.clearTimeout(timer.current);
        setPhase("focus");
      }}
      onBlur={() => {
        pressed.current = false;
        dismiss();
      }}
    >
      {children}
      {visible &&
        createPortal(
          <div
            ref={tooltipRef}
            id={id}
            role="tooltip"
            style={{
              position: "fixed",
              visibility: "hidden",
              width: "max-content",
              maxWidth: "min(20rem, calc(100vw - 16px))",
              maxHeight: "calc(100vh - 16px)",
            }}
            className={cn(
              "pointer-events-none z-[9999] overflow-hidden whitespace-normal break-words rounded-md bg-primary px-2.5 py-1.5 text-xs leading-4 text-primary-foreground shadow-md",
              phase === "hover" && "motion-safe:animate-in motion-safe:fade-in-0"
            )}
          >
            {content}
          </div>,
          document.body
        )}
    </div>
  );
}
