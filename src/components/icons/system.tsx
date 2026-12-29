import { icon } from "./icon";

export const Keyboard = icon(
  "Keyboard",
  <>
    <rect x="1.6" y="3.95" width="16.8" height="12.1" rx="2.7" />
    <path
      strokeWidth="1.8"
      d="M4.9 7.5H5m3.25 0h.1m3.3 0h.1m3.25 0h.1m-10.2 3H5m3.25 0h.1m3.3 0h.1m3.25 0h.1"
    />
    <path d="M7.1 13.1h5.8" />
  </>
);
export const Settings = icon(
  "Settings",
  <>
    <path d="m8.52 2.15 2.96 0 .75 1.9 1.66.95 2.03-.33 1.5 2.6-1.28 1.58v2.3l1.28 1.58-1.5 2.6-2.03-.33-1.66.95-.75 1.9H8.52l-.75-1.9L6.11 15l-2.03.33-1.5-2.6 1.28-1.58v-2.3L2.58 7.27l1.5-2.6L6.11 5l1.66-.95Z" />
    <circle cx="10" cy="10" r="2.9" />
  </>
);
export const Monitor = icon(
  "Monitor",
  <>
    <rect x="2.05" y="3" width="15.9" height="11" rx="2.7" />
    <path d="M10 14v3.3m-3.5 0h7" />
  </>
);
export const Sun = icon(
  "Sun",
  <>
    <circle cx="10" cy="10" r="3.85" />
    <path d="M10 1.8v1.55m0 13.3v1.55M1.8 10h1.55m13.3 0h1.55M4.2 4.2l1.1 1.1m9.4 9.4 1.1 1.1M4.2 15.8l1.1-1.1m9.4-9.4 1.1-1.1" />
  </>
);
export const Moon = icon(
  "Moon",
  <path d="M8.55 2.65a7.47 7.47 0 1 0 8.8 8.8 6.95 6.95 0 0 1-8.8-8.8Z" />
);
export const Palette = icon(
  "Palette",
  <>
    <path d="M10.2 2.4c4.35 0 7.45 2.97 7.45 6.35 0 2.4-1.75 3.65-4.05 3.65h-1.1c-1.55 0-2.05 1.25-1.32 2.56.87 1.54-.04 2.64-1.95 2.64C5.4 17.6 2.35 14.28 2.35 10c0-4.1 3.4-7.6 7.85-7.6Z" />
    <path strokeWidth="2" d="M5.95 10.12h.04m1.78-3.48h.04m3.85-.43h.04m2.62 2.7h.04" />
  </>
);

const ring = <circle cx="10" cy="10" r="7.55" />;
const attention = <path strokeWidth="1.85" d="M10 6.5v4.1m0 3.05v.05" />;
export const Info = icon(
  "Info",
  <>
    {ring}
    <path d="M9.2 9.4h.92v4.15M10 6.3v.05" strokeWidth="1.85" />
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
    <path d="M10 8.2v3.4m0 2.54v.04" strokeWidth="1.75" />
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
