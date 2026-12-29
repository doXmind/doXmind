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
