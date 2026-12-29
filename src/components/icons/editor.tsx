import { icon } from "./icon";

export const Bold = icon(
  "Bold",
  <path
    fill="currentColor"
    stroke="none"
    fillRule="evenodd"
    d="M5 3.25h5.35c2.85 0 4.5 1.25 4.5 3.45 0 1.4-.75 2.4-2 2.9 1.65.4 2.65 1.55 2.65 3.25 0 2.45-1.9 3.9-4.95 3.9H5Z
       M7.65 5.45V8.8h2.5c1.4 0 2.1-.6 2.1-1.7 0-1.05-.7-1.65-2.1-1.65Z
       M7.65 10.9v3.65h2.8c1.55 0 2.35-.65 2.35-1.85s-.85-1.8-2.4-1.8Z"
  />
);

export const Italic = icon("Italic", <path d="M9 4h6M5 16h6M12 4 8 16" />);

export const Strikethrough = icon(
  "Strikethrough",
  <path d="M13.85 5.45C12.1 2.8 5.9 3.2 5.9 6.55c0 4.35 8.2 2.2 8.2 6.7 0 3.7-6.9 4.15-8.45 1.15M3.4 10h13.2" />
);

export const Type = icon("Type", <path d="M4 6.35V4h12v2.35M10 4v12M7.6 16h4.8" />);

export const Pilcrow = icon(
  "Pilcrow",
  <path d="M15.6 4H8a3.55 3.55 0 0 0 0 7.1h1.3M9.3 4v12M13.35 4v12" />
);

export const TextQuote = icon(
  "TextQuote",
  <path d="M3.6 3.75v12.5M7.6 5.6h8.8M7.6 10h8.8M7.6 14.4h5.6" />
);

function heading(name: string, numeral: string) {
  return icon(name, <path d={`M3.4 4.5v11M9 4.5v11M3.4 10H9 ${numeral}`} />);
}

export const Heading1 = heading("Heading1", "M12.85 9.95 15.1 8.4v7.1M13.35 15.5h3.3");
export const Heading2 = heading(
  "Heading2",
  "M12.3 10.1c.45-2.7 4.3-2.35 4.3.15 0 1.4-1.3 2.3-4.3 5.25h4.4"
);
export const Heading3 = heading(
  "Heading3",
  "M12.6 8.45h3.85l-2.6 3h.65c2.9 0 2.85 4.15-.1 4.15-.95 0-1.65-.35-2.15-1"
);
export const Heading4 = heading("Heading4", "M15.1 8.4 12 13.15h4.75M15.55 11.2v4.3");
export const Heading5 = heading(
  "Heading5",
  "M16.3 8.45h-3.5l-.4 3.1c2.15-1.15 4.2-.4 4.2 1.75 0 2.3-2.7 3.15-4.35 1.35"
);
export const Heading6 = heading(
  "Heading6",
  "M15.85 8.35c-2.1.35-3.65 2.4-3.65 4.9a2.2 2.2 0 1 0 4.4 0 2.2 2.2 0 0 0-4.4 0"
);

export const List = icon(
  "List",
  <>
    <g fill="currentColor" stroke="none">
      <circle cx="4" cy="5.2" r="1.2" />
      <circle cx="4" cy="10" r="1.2" />
      <circle cx="4" cy="14.8" r="1.2" />
    </g>
    <path d="M7.65 5.2h8.9M7.65 10h8.9M7.65 14.8h8.9" />
  </>
);

export const ListChecks = icon(
  "ListChecks",
  <path d="m3.35 6.1 1.5 1.55 2.8-3.2M10.4 6.1h6.15m-13.2 7.8 1.5 1.55 2.8-3.2M10.4 13.9h6.15" />
);

export const ListOrdered = icon(
  "ListOrdered",
  <path d="M3.7 4.8 5.3 3.65v4.6M3.35 12.65c.55-1.95 4.3-1.15 2.55 1.15l-2.55 2.55h3.2M9.7 6.1h6.85M9.7 13.9h6.85" />
);

export const Minus = icon("Minus", <path d="M3.7 10h12.6" />);

export const Code = icon("Code", <path d="m7.65 5.3-4.3 4.7 4.3 4.7M12.35 5.3l4.3 4.7-4.3 4.7" />);

export const Code2 = icon(
  "Code2",
  <path d="M6.25 6.55 3.3 10l2.95 3.45M13.75 6.55 16.7 10l-2.95 3.45M11.55 3.8l-3.1 12.4" />
);

const frame = <rect x="3.4" y="3.95" width="13.2" height="12.1" rx="1.85" />;

export const Table = icon(
  "Table",
  <>
    {frame}
    <path d="M3.4 7.9h13.2M3.4 12h13.2M8.45 7.9v8.15" />
  </>
);

export const Image = icon(
  "Image",
  <>
    {frame}
    <circle cx="7.15" cy="7.65" r="1.25" fill="currentColor" stroke="none" />
    <path d="m3.4 13.8 3.35-3.1 2.15 1.8 3.85-4.15 3.85 4.05" />
  </>
);

export const Sigma = icon("Sigma", <path d="M15.45 6.1V4H4.55l5.3 6-5.3 6h10.9v-2.1" />);

export const GitBranch = icon(
  "GitBranch",
  <>
    <circle cx="5.4" cy="5.3" r="2" />
    <circle cx="5.4" cy="14.7" r="2" />
    <circle cx="14.6" cy="5.3" r="2" />
    <path d="M5.4 7.3v5.4c1.5-3.55 9.2-1.1 9.2-5.4" />
  </>
);

const grip = (
  <g fill="currentColor" stroke="none">
    <circle cx="7.65" cy="5.25" r="1.25" />
    <circle cx="12.35" cy="5.25" r="1.25" />
    <circle cx="7.65" cy="10" r="1.25" />
    <circle cx="12.35" cy="10" r="1.25" />
    <circle cx="7.65" cy="14.75" r="1.25" />
    <circle cx="12.35" cy="14.75" r="1.25" />
  </g>
);

export const GripVertical = icon("GripVertical", grip);
export const GripHorizontal = icon("GripHorizontal", <g transform="rotate(90 10 10)">{grip}</g>);

export const Pencil = icon(
  "Pencil",
  <path d="m3.45 16.55 .8-3.85 8.8-8.8a1.45 1.45 0 0 1 2.05 0l1 1a1.45 1.45 0 0 1 0 2.05l-8.8 8.8-3.85 .8ZM11.45 5.5l3.05 3.05" />
);

export const PenLine = icon(
  "PenLine",
  <path d="m4.1 13.1 .6-3.3 6.05-6.05a1.4 1.4 0 0 1 2 0l.7 .7a1.4 1.4 0 0 1 0 2L7.4 12.5l-3.3 .6ZM3.4 16.45h13.2" />
);

export const Link = icon(
  "Link",
  <path d="m8.9 6.5 2.2-2.2a3.25 3.25 0 1 1 4.6 4.6l-2.2 2.2m-2.4 2.4-2.2 2.2a3.25 3.25 0 1 1-4.6-4.6l2.2-2.2M7.65 12.35l4.7-4.7" />
);

export const Link2 = icon(
  "Link2",
  <path d="M7.75 6.6H6.8a3.4 3.4 0 1 0 0 6.8h.95M12.25 6.6h.95a3.4 3.4 0 1 1 0 6.8h-.95M7.2 10h5.6" />
);
