/** Inputs where no text is typed: a letter there is still a shortcut. */
const NON_TEXT_INPUTS = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'range',
  'color',
  'file',
]);

/** Letter shortcuts must not fire while someone is typing. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(target.type);
  return (
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}

export type ShortcutAction = 'approve' | 'reject' | 'next' | 'escape' | null;

/** A, R, N and Esc; any key with a modifier is left to the browser. */
export function shortcutFor(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  target: EventTarget | null;
}): ShortcutAction {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.key === 'Escape') return 'escape';
  if (isTypingTarget(event.target)) return null;
  switch (event.key.toLowerCase()) {
    case 'a':
      return 'approve';
    case 'r':
      return 'reject';
    case 'n':
      return 'next';
    default:
      return null;
  }
}
