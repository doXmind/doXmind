import { icon } from "./icon";

// The turned lower corner leaves a wide writing edge at the top of a Page.
// The selected drawing cuts its two lines out of the ink so the row shows through.
const leaf =
  "M3.55 6.1c0-2.75 1.1-3.85 3.85-3.85h5.2c2.75 0 3.85 1.1 3.85 3.85v5.1q0 1.35-.95 2.3l-3.3 3.3q-.95.95-2.3.95H7.4c-2.75 0-3.85-1.1-3.85-3.85Z";
const corner = "M10.9 17.55v-2.9q0-2.45 2.45-2.45h2.9";
export const File = icon("File", <path d={leaf + corner} />);
export const FileText = icon("FileText", <path d={leaf + corner + "M6.95 6.35h6.1m-6.1 3.3H10"} />);
export const FileTextSelected = icon(
  "FileTextSelected",
  <path
    fillRule="evenodd"
    fill="currentColor"
    stroke="none"
    d="M2.75 6.1c0-3.2 1.45-4.65 4.65-4.65h5.2c3.2 0 4.65 1.45 4.65 4.65v4.85H13.4q-3.75 0-3.75 3.75v3.85H7.4c-3.2 0-4.65-1.45-4.65-4.65Z
       M6.95 5.5a.85.85 0 0 0 0 1.7h6.1a.85.85 0 0 0 0-1.7Z
       M6.95 8.8a.85.85 0 0 0 0 1.7H10a.85.85 0 0 0 0-1.7Z
       M11.35 18.3v-3.6q0-2.05 2.05-2.05H17q-.25.73-.92 1.4l-3.33 3.33q-.67.67-1.4.92Z"
  />
);

export const FilePlus = icon(
  "FilePlus",
  <path d="M16.1 8V6.05q0-3.8-3.8-3.8H7q-3.8 0-3.8 3.8v7.9q0 3.8 3.8 3.8h2M6.7 6.5h5.8m-5.8 3.3h2.1M14.5 11v6.9m-3.45-3.45h6.9" />
);
export const FindPage = icon(
  "FindPage",
  <>
    <path d="M16.1 7V6.05q0-3.8-3.8-3.8H7q-3.8 0-3.8 3.8v7.9q0 3.8 3.8 3.8h.9M6.7 6.5h5.8" />
    <circle cx="12.8" cy="12.6" r="3.25" />
    <path d="m15.25 15.05 2.35 2.4" strokeWidth="1.9" />
  </>
);
export const FileDown = icon(
  "FileDown",
  <path d="M16.1 8V6.05q0-3.8-3.8-3.8H7q-3.8 0-3.8 3.8v7.9q0 3.8 3.8 3.8h1.2M6.7 6.5h5.8m-5.8 3.3h2.1M14 10.7v7.05m-3.2-3.1L14 17.8l3.2-3.15" />
);

const folder =
  "M2 13.3V6.65C2 4.25 3 3.3 5.4 3.3h1.65q1.2 0 1.98.9l.67.75q.75.85 2 .85h2.9Q18 5.8 18 9";
export const Folder = icon(
  "Folder",
  <>
    <path d={folder + "v4.3q0 3.4-3.4 3.4H5.4Q2 16.7 2 13.3Z"} />
    <path d="M2.15 8.45h7.15q1.65 0 2.65-1.22L13.2 5.8" strokeWidth="1.4" />
  </>
);
export const FolderOpen = icon(
  "FolderOpen",
  <>
    <path d="M1.85 14.15V6.6q0-3.35 3.35-3.35h1.9q1.1 0 1.95 1l.55.65q.75.85 2 .85h2.3q2.8 0 2.8 2.9v.25" />
    <path
      d="m1.95 13.95 1.2-3.05q.7-1.95 3-1.95H16.3q2.6 0 1.85 2.35l-1.05 3.15q-.75 2.3-3.1 2.3H4.15q-2.9 0-2.2-2.8Z"
      fill="currentColor"
      fillOpacity=".12"
    />
  </>
);
export const FolderPlus = icon(
  "FolderPlus",
  <path d={folder + "M9 16.7H5.4Q2 16.7 2 13.3m9.5.5h6.6m-3.3-3.3v6.6"} />
);
export const FolderInput = icon(
  "FolderInput",
  <path d={folder + "M8 16.7H5.4Q2 16.7 2 13.3m16-.5h-7.6m3-3-3 3 3 3"} />
);
export const FolderTree = icon(
  "FolderTree",
  <>
    <rect x="2.5" y="2.7" width="6.5" height="5" rx="1.45" />
    <rect x="11" y="12.3" width="6.5" height="5" rx="1.45" />
    <path d="M5.65 7.9v4.7q0 2.2 2.2 2.2H11" />
  </>
);

export const Copy = icon(
  "Copy",
  <>
    <rect x="6.95" y="6.9" width="10.45" height="10.7" rx="2.65" />
    <path d="M3.8 12.25q-1.3-.57-1.3-2.35V5q0-2.6 2.65-2.6h4.8q1.78 0 2.38 1.35" />
  </>
);
const clip = <rect x="7" y="1.95" width="6" height="3.5" rx="1.3" />;
export const ClipboardCopy = icon(
  "ClipboardCopy",
  <>
    {clip}
    <path d="M6.9 3.7H5.75q-2.35 0-2.35 2.4v7.7q0 1.45 1.15 2.05M13.1 3.7h.65q2 0 2.3 1.9" />
    <rect x="7.6" y="8.55" width="9.1" height="9.4" rx="2.1" />
  </>
);
export const ClipboardList = icon(
  "ClipboardList",
  <>
    {clip}
    <path d="M6.8 3.7H5.9q-2.4 0-2.4 2.5v9q0 2.6 2.55 2.6h7.9q2.55 0 2.55-2.6v-9q0-2.5-2.4-2.5h-.9M7 9.45h6M7 13.1h4.15" />
  </>
);
export const CalendarDays = icon(
  "CalendarDays",
  <>
    <rect x="2.6" y="4.1" width="14.8" height="13.4" rx="2.8" />
    <path d="M2.9 8.55h14.2M6.6 2.25v3.6m6.8-3.6v3.6M6.6 12.25h.15m3.2 0h.15m3.2 0h.15" />
  </>
);
export const BookOpen = icon(
  "BookOpen",
  <path d="M10 5.45Q7.2 3.1 2.1 4v11.65q4.6-.8 7.9 1.3 3.3-2.1 7.9-1.3V4Q12.8 3.1 10 5.45Zm0 0v11.3" />
);
export const GraduationCap = icon(
  "GraduationCap",
  <path d="M1.65 7.35 10 3l8.35 4.35L10 11.7Zm3.1 1.8v5.2q5.25 4.1 10.5 0v-5.2m3.1-1.75v6.1" />
);
export const LayoutTemplate = icon(
  "LayoutTemplate",
  <>
    <rect x="2.55" y="2.95" width="14.9" height="14.1" rx="2.65" />
    <path d="M2.8 8h14.4M8.4 8.1v8.65" />
  </>
);
export const Download = icon(
  "Download",
  <path d="M10 2.35v10.1m-4-3.8 4 4.05 4-4.05M2.9 13v1.5q0 2.65 2.8 2.65h8.6q2.8 0 2.8-2.65V13" />
);
export const Save = icon(
  "Save",
  <path d="M2.8 5.2q0-2.4 2.4-2.4h7.16q1.07 0 1.86.8l2.18 2.18q.8.79.8 1.86v7.16q0 2.4-2.4 2.4H5.2q-2.4 0-2.4-2.4ZM6.75 3v3.7q0 .8.8.8h4.3q.8 0 .8-.8V3.1M6 17v-4.15q0-1.5 1.5-1.5h5q1.5 0 1.5 1.5V17" />
);
export const Trash2 = icon(
  "Trash2",
  <path d="M2.6 5.25h14.8M7 5.15V4.1q0-1.9 2-1.9h2q2 0 2 1.9v1.05M4.35 5.5l.72 9.6q.2 2.45 2.6 2.45h4.66q2.4 0 2.6-2.45l.72-9.6M8.25 9l.2 4.9m3.3-4.9-.2 4.9" />
);

// Attachment details must survive at 14 px without miniature text.
const page = (
  <path d="M3.55 6q0-3.7 3.7-3.7H10q1.45 0 2.45.95l3.05 2.95q.95.95.95 2.4V14q0 3.7-3.7 3.7h-5.5q-3.7 0-3.7-3.7ZM10.9 2.5v2.8q0 2.15 2.15 2.15h3" />
);
export const PdfGlyph = icon(
  "PdfGlyph",
  <>
    {page}
    <path
      className="text-rose-700 dark:text-rose-400"
      d="M6.35 14.6c1.8-1.3 2.85-3.7 3.2-5.4.4 2.45 1.95 4.15 4.1 4.7-2.25-.7-5-.45-7.3.7Z"
      strokeWidth="1.25"
    />
  </>
);
export const SpreadsheetGlyph = icon(
  "SpreadsheetGlyph",
  <>
    {page}
    <path
      className="text-emerald-700 dark:text-emerald-400"
      d="M6.75 10h6.5v4.9h-6.5Zm3.25 0v4.9m-3.25-2.45h6.5"
      strokeWidth="1.2"
    />
  </>
);
export const CsvGlyph = icon(
  "CsvGlyph",
  <>
    {page}
    <path
      className="text-cyan-700 dark:text-cyan-400"
      d="M6.75 10.65h2m2.5 0h2m-6.5 3.6h2m2.5 0h2"
    />
  </>
);
