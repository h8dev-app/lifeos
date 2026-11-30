/**
 * `use:portal`: move an element to <body>. For dialogs opened from inside a
 * panel: a panel with backdrop-filter traps `position: fixed` children.
 */
export function portal(node: HTMLElement) {
  document.body.appendChild(node);
  return { destroy: () => node.remove() };
}
