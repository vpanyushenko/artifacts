const isMac = typeof navigator === 'undefined' || /Mac|iPhone|iPad/.test(navigator.platform);

/** The key that has a mouse draw while it's held, as its keyboard has it. */
export const drawKey = isMac ? '⌥' : 'Alt';
/** What takes the last line back. */
export const undoKey = isMac ? '⌘Z' : 'Ctrl+Z';

type Keys = { altKey: boolean; ctrlKey: boolean };

/** Whether the key that draws is held, as any event of the mouse or the keyboard says. With Control it's AltGr, which types. */
export const drawsWith = ({ altKey, ctrlKey }: Keys) => altKey && !ctrlKey;
