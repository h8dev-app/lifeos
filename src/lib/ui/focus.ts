/**
 * Focus an element when it appears. Svelte's `autofocus` only focuses when
 * nothing else has the focus, and the command bar always has it.
 * Usage: <input use:focusOnMount /> (or use:focusOnMount={"select"}).
 */
export function focusOnMount(node: HTMLElement, mode?: "select") {
  queueMicrotask(() => {
    node.focus({ preventScroll: false });
    if (mode === "select" && (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement)) node.select();
  });
}
