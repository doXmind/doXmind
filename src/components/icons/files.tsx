import { icon } from "./icon";

const page = (
  <path d="M4 5q0-2.65 2.7-2.65H11q1 0 1.75.75l2.53 2.55Q16 6.4 16 7.5V15q0 2.65-2.7 2.65H6.7Q4 17.65 4 15ZM11.45 2.55v3.1q0 1.33 1.35 1.33h3" />
);

export const File = icon("File", page);
export const FileText = icon(
  "FileText",
  <>
    {page}
    <path d="M7.2 10.3h5.6m-5.6 3.2h3.4" />
  </>
);
export const FilePlus = icon(
  "FilePlus",
  <>
    {page}
    <path d="M7.45 11.9h5.1M10 9.35v5.1" />
  </>
);
export const FileDown = icon(
  "FileDown",
  <>
    {page}
    <path d="M10 9.1v5.3m-2.4-2.25L10 14.6l2.4-2.45" />
  </>
);

const folder = "M2 14V6.1q0-2.65 2.65-2.65h2.5q.99 0 1.66.75l1.45 1.6h5.09Q18 5.8 18 8.45";
export const Folder = icon("Folder", <path d={folder + "V14q0 2.6-2.65 2.6H4.65Q2 16.6 2 14Z"} />);
export const FolderOpen = icon(
  "FolderOpen",
  <path d="M2 14V5.95q0-2.6 2.6-2.6h2.3q1 0 1.7.75l1.35 1.5h4.6q2 0 2 1.9v1.2M2 14.4l1.45-4Q4 8.7 5.85 8.7h10.5q2.5 0 1.7 2.35l-1.25 3.6q-.64 1.95-2.7 1.95H4q-2.05 0-2-2.2Z" />
);
export const FolderPlus = icon(
  "FolderPlus",
  <path d={folder + "M9.1 16.6H4.65Q2 16.6 2 14m9.35-.25h6.5M14.6 10.5V17"} />
);
export const FolderInput = icon(
  "FolderInput",
  <path d={folder + "M10 16.6H4.65Q2 16.6 2 14m15.9-1.8H9.3m3.15-3L9.3 12.2l3.15 3"} />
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
export const PdfGlyph = icon(
  "PdfGlyph",
  <>
    {page}
    <path
      className="text-rose-700 dark:text-rose-400"
      d="M6.6 14c2.05-1.64 2.9-3.6 3.1-5.16.4 2.42 2.2 4.24 3.75 4.8-2.82-.88-4.88-.46-6.85.36Z"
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
      d="M7 9.7h6v4.85H7Zm3 0v4.85m-3-2.42h6"
      strokeWidth="1.2"
    />
  </>
);
export const CsvGlyph = icon(
  "CsvGlyph",
  <>
    {page}
    <path className="text-cyan-700 dark:text-cyan-400" d="M7 10.4h1.5m3 0H13m-6 3.3h1.5m3 0H13" />
  </>
);
