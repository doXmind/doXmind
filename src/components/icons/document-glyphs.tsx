import type { FileItem } from "@/types";
import { isExcelFile, isPdfFile } from "@/lib/document-types";
import { CsvGlyph, File, FileText, FileTextSelected, PdfGlyph, SpreadsheetGlyph } from "./files";

export { FileText as MarkdownGlyph };

export function DocumentGlyph({
  file,
  className,
  active,
}: {
  file: Pick<FileItem, "name" | "documentType" | "isAsset" | "storageHandle">;
  className: string;
  active?: boolean;
}) {
  // A workspace label can omit the extension. CSV also shares Excel's document type.
  if (file.isAsset || file.documentType === "html") return <File className={className} />;
  if (isPdfFile(file)) return <PdfGlyph className={className} />;
  if (/\.csv$/i.test(file.storageHandle?.relPath ?? file.name))
    return <CsvGlyph className={className} />;
  if (isExcelFile(file)) return <SpreadsheetGlyph className={className} />;
  const Page = active ? FileTextSelected : FileText;
  return <Page className={className} />;
}
