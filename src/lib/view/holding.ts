/** The key that has a mouse draw while it's held, by the name it has here. */
export const drawKey =
	typeof navigator !== 'undefined' && !/Mac|iPhone|iPad/.test(navigator.platform)
		? 'Alt'
		: 'Option';

type Keys = { altKey: boolean; ctrlKey: boolean };

/** Whether it's held, as any event of the mouse or the keyboard says. With Control it's AltGr, which types. */
export const isHeld = ({ altKey, ctrlKey }: Keys) => altKey && !ctrlKey;
