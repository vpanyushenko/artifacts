/** What the guide is judged on: one of each kind of thing people ask for, in the words they'd use. */
export const samples = {
	'phone-app': {
		name: 'Phone app',
		ask: 'A phone app to split a restaurant bill with friends: add people, put each dish on whoever had it, and see what everyone owes with the tip.',
	},
	dashboard: {
		name: 'Dashboard',
		ask: 'A desktop dashboard for a chain of four bakeries: sales by shop and by day, what sells out and when, and this week against last.',
	},
	presentation: {
		name: 'Presentation',
		ask: 'A presentation of six slides that pitches a community garden to the town council: why, where, what it costs, who runs it, and what we ask of them.',
	},
	form: {
		name: 'Form',
		ask: "A form to book a visit to the vet: which pet, what's wrong, a day and a time, and how to reach me. Show what's missing, and what I get once it's booked.",
	},
	'landing-page': {
		name: 'Landing page',
		ask: 'A landing page for a weekend pottery course: what you make, who teaches it, dates and prices, what people ask, and a way to sign up.',
	},
	sketch: {
		name: 'Sketch',
		ask: 'A rough sketch, boxes and labels only, of an app where neighbors lend each other tools. Three screens I can click through.',
	},
};

export type Sample = keyof typeof samples;

export const isSample = (name: string): name is Sample => Object.hasOwn(samples, name);
