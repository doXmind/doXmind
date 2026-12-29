import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import * as icons from "@/components/icons";
import { DocumentGlyph } from "@/components/icons/document-glyphs";
import type { FileItem } from "@/types";
import { SlashCommandIcon } from "@/editor/markdown-block/slash-command-icon";
import { searchMarkdownSlashCommands } from "@/editor/markdown-block/slash-commands";

describe("workspace glyphs", () => {
  it("uses consistent vector geometry, inherited ink and decorative defaults", () => {
    const { container } = render(
      <>
        {Object.entries(icons).map(([name, Glyph]) => (
          <Glyph key={name} className="h-4 w-4" />
        ))}
      </>
    );
    const drawings = container.querySelectorAll("svg");
    expect(drawings.length).toBe(Object.keys(icons).length);
    expect(new Set(Array.from(drawings, (svg) => svg.innerHTML)).size).toBe(drawings.length);
    for (const svg of drawings) {
      expect(svg).toHaveAttribute("viewBox", "0 0 20 20");
      expect(svg).toHaveAttribute("stroke", "currentColor");
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(svg.querySelector("text, image, use")).toBeNull();
      expect(svg.querySelector("path, circle, rect")).not.toBeNull();
    }
  });

  it("switches the Page silhouette without changing the outline or attachment identity", () => {
    const file = { name: "Plan.md" } as FileItem;
    const draw = (file: FileItem, active: boolean) => (
      <DocumentGlyph file={file} className="h-4 w-4" active={active} />
    );
    const { container, rerender } = render(draw(file, false));
    const glyph = () => container.querySelector("svg")?.dataset.glyph;
    expect(glyph()).toBe("FileText");
    rerender(draw(file, true));
    expect(glyph()).toBe("FileTextSelected");
    for (const [name, id] of [
      ["a.pdf", "PdfGlyph"],
      ["b.xlsx", "SpreadsheetGlyph"],
      ["c.csv", "CsvGlyph"],
      ["d.html", "File"],
    ]) {
      rerender(
        draw(
          { name, ...(name.endsWith(".html") ? { documentType: "html" } : {}) } as FileItem,
          true
        )
      );
      expect(glyph()).toBe(id);
    }
  });

  it("can name a standalone glyph without announcing adjacent decorative ones", () => {
    render(
      <>
        <icons.Search aria-label="Search files" />
        <icons.X />
      </>
    );
    expect(screen.getByRole("img", { name: "Search files" })).toHaveAttribute(
      "data-glyph",
      "Search"
    );
  });

  it("provides a distinct local glyph for every slash command, with a safe fallback", () => {
    const commands = searchMarkdownSlashCommands("");
    expect(commands.length).toBeGreaterThan(0);
    const { container } = render(
      <>
        {commands.map(({ id, icon }) => (
          <SlashCommandIcon key={id} name={icon} />
        ))}
        <SlashCommandIcon name="constructor" />
      </>
    );
    expect(Array.from(container.querySelectorAll("svg"), (el) => el.dataset.glyph)).toEqual([
      ...commands.map(({ icon }) => icon),
      "Pilcrow",
    ]);
  });
});
