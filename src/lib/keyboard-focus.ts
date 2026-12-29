/** Read the current writing selection before a keyboard dialog takes focus. */
export function selectedPageText(pageId: string): string | undefined {
  const field = document.activeElement;
  if (
    !field?.hasAttribute("data-native-block-editor") ||
    field.closest<HTMLElement>("[data-native-markdown-document]")?.dataset.fileId !== pageId
  )
    return;
  let text: string;
  if (field instanceof HTMLTextAreaElement) {
    text = field.value.slice(field.selectionStart, field.selectionEnd);
  } else {
    const selection = document.getSelection();
    if (!selection?.rangeCount || !field.contains(selection.getRangeAt(0).commonAncestorContainer))
      return;
    text = selection.toString();
  }
  text = text.trim();
  if (text && text.length <= 90 && !/[\r\n]/.test(text)) return text;
}

/** A contenteditable loses its DOM selection when a dialog's input takes focus.
 * Keep the direction as well as the range so Shift+Arrow continues at the same end. */
export function captureKeyboardFocus(): () => void {
  const origin = document.activeElement;
  const selection = origin?.hasAttribute("contenteditable") ? document.getSelection() : null;
  const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
  const backwards =
    range &&
    selection?.focusNode === range.startContainer &&
    selection.focusOffset === range.startOffset;

  return () => {
    if (!(origin instanceof HTMLElement) || !origin.isConnected) return;
    origin.focus({ preventScroll: true });
    if (!range || !selection || !origin.contains(range.commonAncestorContainer)) return;
    const { startContainer, startOffset, endContainer, endOffset } = range;
    if (backwards) selection.setBaseAndExtent(endContainer, endOffset, startContainer, startOffset);
    else selection.setBaseAndExtent(startContainer, startOffset, endContainer, endOffset);
  };
}
