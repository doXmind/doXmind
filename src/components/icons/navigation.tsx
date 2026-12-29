import { icon } from "./icon";

// Keep the arrowhead just outside the shaft's optical centre.
const arrow = "M3 10h13.8m-5.65-5.6 4.93 4.83q.82.77 0 1.54l-4.93 4.83";
export const ArrowDown = icon("ArrowDown", <path d={arrow} transform="rotate(90 10 10)" />);
export const ArrowUp = icon("ArrowUp", <path d={arrow} transform="rotate(-90 10 10)" />);
export const ArrowLeft = icon("ArrowLeft", <path d={arrow} transform="rotate(180 10 10)" />);
export const ArrowRight = icon("ArrowRight", <path d={arrow} />);
export const ArrowUpRight = icon(
  "ArrowUpRight",
  <path d="M4.75 15.25 15 5M6.4 4.8h7.35q1.45 0 1.45 1.45v7.35" />
);

export const ChevronDown = icon(
  "ChevronDown",
  <path d="m5 7.75 4.28 4.18q.72.72 1.44 0L15 7.75" />
);
export const ChevronRight = icon(
  "ChevronRight",
  <path d="m7.75 5 4.18 4.28q.72.72 0 1.44L7.75 15" />
);
export const ChevronsDownUp = icon(
  "ChevronsDownUp",
  <path d="m5.7 3.85 3.6 3.48q.7.67 1.4 0l3.6-3.48m-8.6 12.3 3.6-3.48q.7-.67 1.4 0l3.6 3.48" />
);
export const ChevronsUpDown = icon(
  "ChevronsUpDown",
  <path d="m5.7 6.9 3.6-3.48q.7-.67 1.4 0l3.6 3.48m-8.6 6.2 3.6 3.48q.7.67 1.4 0l3.6-3.48" />
);
export const MoreHorizontal = icon(
  "MoreHorizontal",
  <g stroke="none" fill="currentColor">
    <circle cx="3.85" cy="10" r="1.43" />
    <circle cx="10" cy="10" r="1.43" />
    <circle cx="16.15" cy="10" r="1.43" />
  </g>
);
export const Check = icon(
  "Check",
  <path d="m3.5 10.55 3.4 3.55q.86.9 1.67-.02l7.93-8.72" strokeWidth="1.85" />
);
export const Plus = icon("Plus", <path d="M10 3.1v13.8M3.1 10h13.8" strokeWidth="1.8" />);
export const X = icon("X", <path d="m5.1 5.1 9.8 9.8m0-9.8-9.8 9.8" />);
const box = <rect x="2.85" y="2.85" width="14.3" height="14.3" rx="4.1" />;
export const Square = icon("Square", box);
export const CheckSquare = icon(
  "CheckSquare",
  <>
    {box}
    <path d="m6.45 10.05 2.4 2.56 4.85-5.2" />
  </>
);
export const Search = icon(
  "Search",
  <>
    <circle cx="8.75" cy="8.75" r="6.2" />
    <path d="m13.35 13.35 4.05 4.05" strokeWidth="2.05" />
  </>
);
export const PanelLeft = icon(
  "PanelLeft",
  <>
    <rect x="1.95" y="3.05" width="16.1" height="13.9" rx="3.85" />
    <rect x="4.25" y="5.4" width="3.5" height="9.2" rx="1.27" fill="currentColor" stroke="none" />
  </>
);
export const Focus = icon(
  "Focus",
  <>
    <path d="M7 2.9H5.85q-3 0-3 3V7m10.15-4.1h1.15q3 0 3 3V7M2.85 13v1.1q0 3 3 3H7m6 0h1.15q3 0 3-3V13" />
    <circle cx="10" cy="10" r="2.35" stroke="none" fill="currentColor" />
  </>
);
export const SwitchPages = icon(
  "SwitchPages",
  <>
    <path d="M2.25 11.7v-5q0-3.45 3.45-3.45h6.65" />
    <rect x="5.65" y="6.7" width="12.1" height="10.05" rx="3" />
    <path d="M9.05 10.4h4.65" />
  </>
);
export const Home = icon(
  "Home",
  <path d="M2.95 9q0-1.1.93-1.9l4.7-3.94q1.42-1.16 2.84 0l4.7 3.94q.93.8.93 1.9v5.6q0 2.65-2.65 2.65h-2.2V12.8a2.2 2.2 0 0 0-4.4 0v4.45H5.6q-2.65 0-2.65-2.65Z" />
);
export const ExternalLink = icon(
  "ExternalLink",
  <path d="M8 3.55H6q-3 0-3 3v7.4q0 3 3 3h7.45q3 0 3-3V12m-7.8-.65 8.3-8.3M11.1 3.05h5.85V8.9" />
);
export const Loader2 = icon(
  "Loader2",
  <path d="M10 2.55A7.45 7.45 0 1 1 2.55 10" strokeWidth="1.8" />
);
export const RefreshCw = icon(
  "RefreshCw",
  <path d="M3.35 7.5A7.1 7.1 0 0 1 15.15 5l1.7 1.9m0-4v4.25h-4.3m4.1 5.35A7.1 7.1 0 0 1 4.85 15l-1.7-1.9m0 4v-4.25h4.3" />
);
export const RotateCcw = icon(
  "RotateCcw",
  <path d="M3.05 3.65V8.4h4.7M3.3 8.1A7.02 7.02 0 1 1 4.6 14.5" />
);
