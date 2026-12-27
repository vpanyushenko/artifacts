// What's said of comments that aren't sent yet: when they are, or why they aren't.
import { type Going, goesIn, type NotGone } from '../core/going.ts';

/** How they stand, with when they go, by `performance.now()` here. */
export type Waiting = Going & { until?: number };

/** Whether that's their own time running down, which a ring shows, or would but for what someone's doing. */
export const isRunning = (going?: Waiting) => going?.is === 'soon' || going?.is === 'busy';

/** Whether they'd stay as they are, until the person has them tried again. */
export const isStuck = (going?: Waiting) => going?.is === 'stuck' && !going.why?.ends;

/** `at 4:00 PM`, or on another day `on Tuesday at 4:00 PM`. */
function timeOf(at: number): string {
	const date = new Date(at);
	const time = date.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' });
	if (date.toDateString() === new Date().toDateString()) return `at ${time}`;
	return `on ${date.toLocaleDateString('en', { weekday: 'long' })} at ${time}`;
}

/** When those that couldn't be sent are. */
function whenOf({ ends }: NotGone): string {
	if (typeof ends === 'number') return timeOf(ends);
	return ends ? 'once that’s fixed' : 'with your next one';
}

/** The same, after why they weren't. */
export const nextOf = (why: NotGone) => `Your comments will be sent ${whenOf(why)}.`;

const doneOf = ({ to }: Going) => `when ${to ?? 'the agent'} is done`;

/** Said of one comment, in a few words, by how it stands. */
export function shortOf(going?: Going): string {
	if (!going) return 'Not sent yet';
	const { is } = going;
	if (is === 'soon' || is === 'busy') return 'Sends by itself';
	if (is === 'working') return `Sends ${doneOf(going)}`;
	return is === 'stuck' ? 'Not sent' : 'Waits for your OK';
}

/** The same, with why. */
export function wholeOf(going?: Going): string {
	const short = shortOf(going);
	return going?.why ? `${short}. ${going.why.says} It will be sent ${whenOf(going.why)}.` : short;
}

/** Said of all of them once to a screen reader: nothing while someone's in the middle of something. */
export function toldOf(going: Going): string | undefined {
	const { is, ids, why } = going;
	const many = ids.length === 1 ? '1 comment' : `${ids.length} comments`;
	if (is === 'soon') return `${many} will be sent in ${goesIn}.`;
	if (is === 'working') return `${many} will be sent ${doneOf(going)}.`;
	if (is === 'stuck' && why) return `${many} not sent. ${why.says} ${nextOf(why)}`;
}
