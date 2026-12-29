import { icon } from "./icon";

export const ArrowDown = icon("ArrowDown", <path d="M10 3.2v13.3m-5.3-5.2 5.3 5.3 5.3-5.3" />);
export const ArrowUp = icon("ArrowUp", <path d="M10 16.8V3.5m-5.3 5.2L10 3.4l5.3 5.3" />);
export const ArrowLeft = icon("ArrowLeft", <path d="M16.8 10H3.5m5.2-5.3L3.4 10l5.3 5.3" />);
export const ArrowRight = icon("ArrowRight", <path d="M3.2 10h13.3m-5.2-5.3 5.3 5.3-5.3 5.3" />);
export const ArrowUpRight = icon("ArrowUpRight", <path d="M4.9 15.1 15 5M6.5 5H15v8.5" />);

export const ChevronDown = icon("ChevronDown", <path d="m5.3 7.9 4.7 4.6 4.7-4.6" />);
export const ChevronRight = icon("ChevronRight", <path d="m7.9 5.3 4.6 4.7-4.6 4.7" />);
export const ChevronsDownUp = icon(
  "ChevronsDownUp",
  <path d="m5.8 3.6 4.2 4 4.2-4m-8.4 12.8 4.2-4 4.2 4" />
);
export const ChevronsUpDown = icon(
  "ChevronsUpDown",
  <path d="m5.8 7 4.2-4 4.2 4m-8.4 6 4.2 4 4.2-4" />
);
export const MoreHorizontal = icon(
  "MoreHorizontal",
  <g stroke="none" fill="currentColor">
    <circle cx="4" cy="10" r="1.32" />
    <circle cx="10" cy="10" r="1.32" />
    <circle cx="16" cy="10" r="1.32" />
  </g>
);
export const Check = icon("Check", <path d="m3.7 10.6 4.1 4.1 8.6-9.4" strokeWidth="1.8" />);
export const Plus = icon("Plus", <path d="M10 3.5v13M3.5 10h13" />);
export const X = icon("X", <path d="m4.8 4.8 10.4 10.4m0-10.4L4.8 15.2" />);
const box = <rect x="3.1" y="3.1" width="13.8" height="13.8" rx="3.5" />;
export const Square = icon("Square", box);
export const CheckSquare = icon(
  "CheckSquare",
  <>
    {box}
    <path d="m6.6 10.1 2.3 2.4 4.6-5" />
  </>
);
export const Search = icon(
  "Search",
  <>
    <circle cx="8.6" cy="8.6" r="5.95" />
    <path d="m13 13 4.25 4.25" strokeWidth="1.85" />
  </>
);
export const PanelLeft = icon(
  "PanelLeft",
  <>
    <rect x="2.05" y="3.3" width="15.9" height="13.4" rx="3.3" />
    <path d="M7.65 3.55v12.9" />
    <path
      fill="currentColor"
      stroke="none"
      opacity=".15"
      d="M7.5 3.5v13H5.6q-3.4 0-3.4-3.5V7q0-3.5 3.4-3.5Z"
    />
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
  <path d="M10 2.65A7.35 7.35 0 1 1 3.34 6.9" strokeWidth="1.8" />
);
export const RefreshCw = icon(
  "RefreshCw",
  <path d="M3.35 7.5A7.1 7.1 0 0 1 15.15 5l1.7 1.9m0-4v4.25h-4.3m4.1 5.35A7.1 7.1 0 0 1 4.85 15l-1.7-1.9m0 4v-4.25h4.3" />
);
export const RotateCcw = icon(
  "RotateCcw",
  <path d="M3.05 3.65V8.4h4.7M3.3 8.1A7.02 7.02 0 1 1 4.6 14.5" />
);
