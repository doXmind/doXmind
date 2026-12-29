import { icon } from "./icon";

export const Keyboard = icon(
  "Keyboard",
  <>
    <rect x="1.65" y="3.8" width="16.7" height="12.4" rx="3.4" />
    <path
      strokeWidth="1.8"
      d="M5 7.35h.05m3.25 0h.05m3.3 0h.05m3.25 0H15M5 10.15h.05m3.25 0h.05m3.3 0h.05m3.25 0H15"
    />
    <path strokeWidth="1.45" d="M7.25 13.05h5.5" />
  </>
);
export const Command = icon(
  "Command",
  <path d="M6.9 6.9H4.65a2.25 2.25 0 1 1 2.25-2.25v10.7a2.25 2.25 0 1 1-2.25-2.25h10.7a2.25 2.25 0 1 1-2.25 2.25V4.65a2.25 2.25 0 1 1 2.25 2.25Z" />
);
export const Settings = icon(
  "Settings",
  <>
    <path d="M9.4 2h1.2q1 0 1.3.95l.28.84q.14.46.63.73l.72.42q.45.26.96.14l.85-.18q.98-.22 1.48.65l.6 1.04q.5.87-.16 1.6l-.58.65q-.34.38-.34.93v.46q0 .55.34.93l.58.65q.66.73.16 1.6l-.6 1.04q-.5.87-1.48.65l-.85-.18q-.51-.12-.96.14l-.72.42q-.49.27-.63.73l-.28.84q-.3.95-1.3.95H9.4q-1 0-1.3-.95l-.28-.84q-.14-.46-.63-.73l-.72-.42q-.45-.26-.96-.14l-.85.18q-.98.22-1.48-.65l-.6-1.04q-.5-.87.16-1.6l.58-.65q.34-.38.34-.93v-.46q0-.55-.34-.93l-.58-.65q-.66-.73-.16-1.6l.6-1.04q.5-.87 1.48-.65l.85.18q.51.12.96-.14l.72-.42q.49-.27.63-.73l.28-.84Q8.4 2 9.4 2Z" />
    <circle cx="10" cy="10" r="2.78" />
  </>
);
export const Monitor = icon(
  "Monitor",
  <>
    <rect x="2.05" y="3" width="15.9" height="11" rx="3.2" />
    <path d="M10 14v3.2m-3.8 0h7.6" />
  </>
);
export const Sun = icon(
  "Sun",
  <>
    <circle cx="10" cy="10" r="3.7" />
    <path d="M10 1.8v1.55m0 13.3v1.55M1.8 10h1.55m13.3 0h1.55M4.2 4.2l1.1 1.1m9.4 9.4 1.1 1.1M4.2 15.8l1.1-1.1m9.4-9.4 1.1-1.1" />
  </>
);
export const Moon = icon(
  "Moon",
  <path d="M8.15 2.68a7.53 7.53 0 1 0 9.17 9.17A7.3 7.3 0 0 1 8.15 2.68Z" />
);
export const Palette = icon(
  "Palette",
  <>
    <path d="M2.6 4.9q0-2.15 2.15-2.15h2.1Q9 2.75 9 4.9v9.15a3.2 3.2 0 0 1-6.4 0ZM9 7.45l3.05-3.05q1.5-1.5 2.95 0l1.2 1.2q1.5 1.5 0 3L8.1 16.3M6 17.25h9.4q2.1 0 2.1-2.1v-2q0-1.95-1.65-2.1h-2.1" />
    <path d="M2.85 7.1h5.9" strokeWidth="1.4" />
    <circle cx="5.8" cy="14" r="1" stroke="none" fill="currentColor" />
  </>
);

const ring = <circle cx="10" cy="10" r="7.55" />;
export const Contrast = icon(
  "Contrast",
  <>
    {ring}
    <path d="M10 2.45a7.55 7.55 0 0 0 0 15.1Z" stroke="none" fill="currentColor" />
  </>
);
const attention = <path strokeWidth="1.85" d="M10 6.1v4.35m0 3.45v.05" />;
export const Info = icon(
  "Info",
  <>
    {ring}
    <path d="M9.1 9.4h1.15v4.4M10 6.05v.1" strokeWidth="1.85" />
  </>
);
export const AlertCircle = icon(
  "AlertCircle",
  <>
    {ring}
    {attention}
  </>
);
export const TriangleAlert = icon(
  "TriangleAlert",
  <>
    <path d="M8.5 3.8q1.5-2.6 3 0l6.3 10.9q1.25 2.25-1.4 2.25H3.6q-2.65 0-1.4-2.25Z" />
    <path d="M10 7.9v3.1m0 2.92v.04" strokeWidth="1.75" />
  </>
);
export const OctagonAlert = icon(
  "OctagonAlert",
  <>
    <path d="M6.85 2.35h6.3l4.5 4.5v6.3l-4.5 4.5h-6.3l-4.5-4.5v-6.3Z" />
    {attention}
  </>
);
export const MessageSquareWarning = icon(
  "MessageSquareWarning",
  <>
    <path d="M5.75 2.8h8.5q3.35 0 3.35 3.3v5.55Q17.6 15 14.25 15H8.1l-4.7 2.7v-3.6q-1-.85-1-2.55V6.1q0-3.3 3.35-3.3Z" />
    <path d="M10 5.95v3.2m0 2.65v.05" strokeWidth="1.75" />
  </>
);
export const Lightbulb = icon(
  "Lightbulb",
  <path d="M7.15 14c-.2-2.25-2.7-3-2.7-6.22a5.55 5.55 0 1 1 11.1 0c0 3.22-2.5 3.97-2.7 6.22Zm1.08 3.3h3.54M10 14v-4l-1.85-1.9M10 10l1.85-1.9" />
);
