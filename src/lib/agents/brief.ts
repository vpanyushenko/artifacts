import { atName, listOf, stepName } from '../core/step.ts';
import type { At } from '../core/types.ts';
import type { Start } from '../core/work.ts';
import { recall, tellComments, tellGone } from './sent.ts';
import type { AgentId, Made, Turn } from './types.ts';

/** The most of an earlier conversation that's handed on, in characters. */
const most = 20_000;

/**
 * The turns `agent` may not have heard of: those since the last one it finished, or every one when
 * its own conversation is gone. One of its own that was cut short may never have reached it.
 */
function unheard(turns: Turn[], agent: AgentId, remembers: boolean): Turn[] {
	const last = remembers
		? turns.findLastIndex((one) => one.agent === agent && one.state === 'done')
		: -1;
	return turns.slice(last + 1).filter((turn) => turn.began);
}

/** What stands for the answer where a turn was cut short, whatever was said on the way. */
function cut({ state, made = [], left = [] }: Turn): string | undefined {
	const how = { stopped: 'They stopped this', failed: "This wasn't finished" }[String(state)];
	if (!how) return;
	const kept = made.length ? `only ${listOf(made.map(atName))}` : 'nothing of it';
	const still = made.length && left.length ? ` It wasn't done to ${listOf(left)}.` : '';
	return `(${how}, so ${kept} was kept.${still})`;
}

function missed(turn: Turn) {
	const { ask, comments, gone, on, said, state } = turn;
	return [
		`The person${on ? `, on ${atName(on)}` : ''}: ${ask || '(They sent comments alone.)'}`,
		comments?.length && `Their comments:\n${recall(comments)}`,
		state === 'done' && gone?.length && `Comments they deleted:\n${recall(gone)}`,
		`The answer: ${cut(turn) ?? said.at(-1) ?? '(None.)'}`,
	]
		.filter(Boolean)
		.join('\n');
}

/** That they asked the same before, and what came of it until it was cut short. */
const askedBefore = (had: At[]) =>
	`(They asked this before, and it was cut short once ${listOf(had.map(atName))} came of it. That's done, and stays as it is: do only what's left, and leave index.html alone when it isn't among that.)`;

/** Which step index.html is, what other versions there are, and the files of new ones. */
function pageNow({ on, newest, others, next }: Start) {
	const files = next.map((letter) => `${letter}.html`);
	const more = `A new version, if they ask for one, is ${files[0]}, and the ones after it ${files.slice(1, 3).join(', ')} and so on.`;
	if (!on) return `(They have no version yet: index.html is to be version A. ${more})`;
	const { version, step } = on;
	const page =
		step === newest
			? `index.html is version ${version} at ${stepName(step)}, as they see it now.`
			: `index.html is version ${version} at ${stepName(step)} again: the step they have open, and want changed. There are newer ones, up to ${stepName(newest ?? step)}, and they stay as they are. Nothing done after ${stepName(step)} is in this page. Don't bring any of it back unless they ask.`;
	const beside = others.map(
		(one) =>
			`version ${one.version} at ${stepName(one.step)}${one.is ? ` (${one.is})` : ''} as others/${one.version}.html`,
	);
	return `(${[page, beside.length && `Beside it, each a copy to read and not to write in: ${beside.join(', ')}.`, more].filter(Boolean).join(' ')})`;
}

/**
 * What an agent is sent: the person's words and comments, after what was said while it wasn't there,
 * and before which step its page is. `pictured` lists the comments whose pictures go with it.
 */
export function brief(
	turns: Turn[],
	turn: Turn,
	remembers: boolean,
	start: Start,
	pictured: string[],
): string {
	const earlier = unheard(turns.slice(0, turns.indexOf(turn)), turn.agent, remembers);
	const { gone = [], had = [] } = turn;
	const before = earlier.map(missed).join('\n\n').slice(-most);
	return [
		before &&
			`What was said here before, some of which you may not have heard:\n\n${before}\n\nNow:`,
		turn.ask,
		had.length > 0 && askedBefore(had),
		pageNow(start),
		gone.length > 0 && tellGone(gone),
		turn.comments?.length && tellComments(turn.comments, pictured),
	]
		.filter(Boolean)
		.join('\n\n');
}

/** What starts each message that has an agent go on to the next of several. */
function goOn(made: Made[]) {
	const ready = listOf(made.map(({ version }) => version));
	return [
		'This is from the app, not the person.',
		ready &&
			`They have ${ready} now: leave ${made.length > 1 ? 'those pages' : 'that page'} alone.`,
	];
}

/** What an agent that changes several versions is sent for each one after the first. */
export const nextChange = (letter: string, file: string, made: Made[]) =>
	[
		...goOn(made),
		`Now change version ${letter}: ${file} is its page, as they see it. Do there what they asked for in their message, in ${letter}'s own way. Its layout, its look and all else in it stay, and nothing of another version's page is copied over it. Where that's done already, or there's nothing in ${letter} to do it to, leave ${file} as it is.`,
		`Then end your turn, saying in one or two short, plain sentences what you changed in ${letter}, or why you left it. They read that.`,
	]
		.filter(Boolean)
		.join(' ');

/** What an agent that makes several is sent once one of them is ready: the next it said it makes. */
export function nextVersion(
	{ letter, is }: { letter: string; is?: string },
	file: string,
	made: Made[],
) {
	return [
		...goOn(made),
		`Now make version ${letter}${is ? `, “${is}”` : ''}: one whole page, in ${file}. Take what they asked for from their message, and a direction the others don't have.`,
		`Then end your turn, saying in one or two short, plain sentences what ${letter} is. They read that.`,
	]
		.filter(Boolean)
		.join(' ');
}
