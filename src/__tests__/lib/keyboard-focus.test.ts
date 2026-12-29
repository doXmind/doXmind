import { afterEach, describe, expect, it } from "vitest";
import { selectedPageText } from "@/lib/keyboard-focus";

describe("selectedPageText", () => {
  afterEach(() => document.body.replaceChildren());

  it("only seeds a filter with a single-line selection from the current Page", () => {
    document.body.innerHTML =
      '<section data-native-markdown-document data-file-id="p"><textarea data-native-block-editor>  校色  \n交付</textarea></section>';
    const text = document.querySelector("textarea")!;
    text.focus();
    text.setSelectionRange(0, 6, "backward");
    expect(selectedPageText("p")).toBe("校色");
    expect(selectedPageText("other")).toBeUndefined();
    text.select();
    expect(selectedPageText("p")).toBeUndefined();
    text.setSelectionRange(2, 2);
    expect(selectedPageText("p")).toBeUndefined();
  });

  it("reads visible rich text and ignores selections outside the editor", () => {
    document.body.innerHTML =
      '<section data-native-markdown-document data-file-id="p"><div contenteditable="true" data-native-block-editor><b>发布</b>🙂范围</div><aside>其他</aside></section>';
    const field = document.querySelector("div")!;
    field.focus();
    const selection = document.getSelection()!;
    selection.setBaseAndExtent(field.lastChild!, 2, field.querySelector("b")!.firstChild!, 0);
    expect(selectedPageText("p")).toBe("发布🙂");
    selection.extend(document.querySelector("aside")!.firstChild!, 2);
    expect(selectedPageText("p")).toBeUndefined();
  });
});
