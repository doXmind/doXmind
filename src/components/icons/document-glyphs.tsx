import type { FileItem } from "@/types";
import { isExcelFile, isPdfFile } from "@/lib/document-types";
import { CsvGlyph, File, FileText, PdfGlyph, SpreadsheetGlyph } from "./files";

export { FileText as MarkdownGlyph };

export function DocumentGlyph({ file, className }: { file: FileItem; className: string }) {
  // A workspace label can omit the extension. CSV also shares Excel's document type.
  if (file.isAsset || file.documentType === "html") return <File className={className} />;
  if (isPdfFile(file)) return <PdfGlyph className={className} />;
  if (/\.csv$/i.test(file.storageHandle?.relPath ?? file.name))
    return <CsvGlyph className={className} />;
  if (isExcelFile(file)) return <SpreadsheetGlyph className={className} />;
  return <FileText className={className} />;
}
