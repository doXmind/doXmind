import type { ReactNode, SVGProps } from "react";

export type IconProps = Omit<SVGProps<SVGSVGElement>, "children" | "viewBox">;

// A 20-unit master gives a 1.32 px stroke at the 16 px workspace size.
// Inline artwork inherits ink, including hover, active and high-contrast colors.
export function icon(name: string, drawing: ReactNode) {
  function Glyph({ "aria-label": label, "aria-labelledby": labelledBy, ...props }: IconProps) {
    const named = label || labelledBy;
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.65}
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
        data-glyph={name}
        role={named ? "img" : undefined}
        aria-label={label}
        aria-labelledby={labelledBy}
        aria-hidden={named ? undefined : true}
        {...props}
      >
        {drawing}
      </svg>
    );
  }
  Glyph.displayName = name;
  return Glyph;
}

export type WorkspaceIcon = ReturnType<typeof icon>;
