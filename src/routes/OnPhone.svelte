<script lang="ts">
	import { QrCode } from '@lucide/svelte';
	import { DropdownPopover, Marker } from 'tglow-ui';
	import Button from '#lib/kit/Button.svelte';
	import { opened } from '#lib/kit/menus.ts';
	import Code from './Code.svelte';
	import type { Phones } from './phones.svelte.ts';

	type Props = {
		phones: Phones;
		/** Where a phone shows what's open here. */
		href?: string;
	};
	const { phones, href }: Props = $props();

	let button = $state<HTMLElement>();
	let open = $state(false);
	const close = () => {
		open = false;
	};
	$effect(() => (open ? opened(close) : undefined));
	let surface = $state<HTMLElement>();
	// It has the keyboard as it opens, or a key would still be for the prototype behind it.
	$effect(() => surface?.focus({ preventScroll: true }));
	const now = $derived(phones.now);
	const count = $derived(now.is === 'on' ? now.count : 0);
	const many = $derived(count === 1 ? '1 phone is on' : `${count} phones are on`);
	/** A browser never sends what's after the `#`, so nobody on the Wi-Fi reads it: see signing.svelte.ts. */
	const link = $derived(
		now.is === 'on' && href
			? `${now.origin}${href}${href.includes('?') ? '&' : '?'}key=${now.key}#${now.signing}`
			: undefined,
	);

	let failed = $state(false);
	/** Lets them in as it's pressed: the code is the first thing there is to see. */
	async function turnOn() {
		failed = false;
		failed = !(await phones.turn(true));
	}

	// Turned off, here or in another window, there's no code to show. Why it went off by itself is said.
	let wasOn = false;
	$effect(() => {
		if (wasOn && now.is === 'off' && !now.why) open = false;
		wasOn = now.is === 'on';
	});
</script>

<!-- The kit keeps a dialog open as the keyboard goes on from it, and a menu could open beside it. -->
<svelte:window
	onfocusin={({ target }) => {
		if (!open || !(target instanceof Node)) return;
		if (!surface?.contains(target) && !button?.contains(target)) open = false;
	}}
/>

<Button
	icon={QrCode}
	label={count ? String(count) : undefined}
	ariaLabel="Open on a phone{now.is === 'on' ? ` (on${count ? `, ${many}` : ''})` : ''}"
	aria-haspopup="dialog"
	aria-expanded={open}
	tip={count ? many : now.is === 'on' ? 'Phones on this Wi-Fi are let in' : 'Open on a phone'}
	placement="bottom"
	size="medium"
	class={[
		'tabular-nums aria-expanded:bg-hover',
		now.is === 'on' && 'px-2 font-medium text-blue-900 hover:text-blue-900 [&_svg]:text-blue-900',
	]
		.filter(Boolean)
		.join(' ')}
	onclick={() => {
		if (!open && now.is === 'off') turnOn();
		open = !open;
	}}
	{@attach (node: HTMLElement) => {
		button = node;
	}}
/>
<DropdownPopover
	anchor={button ?? null}
	bind:isOpen={open}
	closeOnPick={false}
	role="dialog"
	aria-label="Open on a phone"
	horizontalAlign="right"
	verticalAlign="bottom"
	width="17rem"
	class="cursor-auto overflow-y-auto focus-visible:ring-focus focus-visible:ring-primary"
	{@attach (node: HTMLElement) => {
		surface = node;
		return () => {
			surface = undefined;
		};
	}}
>
	<div class="grid gap-2 px-1.5 py-1 text-pretty">
		{#if now.is === 'off' && now.why === 'no network'}
			<strong class="font-semibold">This Mac isn’t on a Wi-Fi</strong>
			<p class="text-gray-900">Join the one your phone is on, then try again.</p>
		{:else if now.is === 'off' && now.why === 'moved'}
			<strong class="font-semibold">This Mac is on another network now</strong>
			<p class="text-gray-900">
				Its phones were cut off. Turn it on again to let in those on this one.
			</p>
		{:else if failed}
			<strong class="font-semibold">Phones couldn’t be let in</strong>
			<p class="text-gray-900">Try again, or quit artifacts and open it once more.</p>
		{:else if now.is === 'on' && !href}
			<strong class="font-semibold">Phones on this Wi-Fi are let in</strong>
			<p class="text-gray-900">Open a prototype here to get its code.</p>
		{:else}
			<strong class="flex items-center gap-2 font-semibold" role="status">
				{#if count}
					<Marker color="green" />{many}
				{:else}
					Scan it with your phone
				{/if}
			</strong>
			<!-- As big before there's a code as with it, so nothing under it moves. -->
			<div class={['mx-auto size-46 rounded-md p-3', link ? 'bg-white' : 'bg-gray-100']}>
				{#if link}
					<Code {link} label="A code for your phone’s camera" />
				{/if}
			</div>
			{#if now.is === 'on' && now.away}
				<p class="text-gray-900" role="status">
					This Mac is off the Wi-Fi. Phones are let in again once it’s back.
				</p>
			{:else if count}
				<p class="text-gray-900">
					Scan it with another one, or turn it off to cut off every phone.
				</p>
			{:else}
				<p class="text-gray-900">
					Your phone’s camera opens this prototype there. Whoever scans it on this Wi-Fi can see all
					your prototypes, and comment on them.
				</p>
				<p class="text-gray-900">
					<strong class="font-semibold text-gray-1000">Nothing opens?</strong> Put the phone on this
					Mac’s Wi-Fi, not a guest one. If the Mac’s firewall is on, let “bun” in: System Settings ›
					Network › Firewall.
				</p>
			{/if}
		{/if}
		{#if now.is === 'on'}
			<Button
				label="Turn off"
				theme="outline"
				onclick={() => {
					open = false;
					phones.turn(false);
				}}
			/>
		{:else if failed || (now.is === 'off' && now.why)}
			<Button
				label={now.is === 'off' && now.why === 'moved' ? 'Turn on' : 'Try again'}
				theme="outline"
				onclick={turnOn}
			/>
		{/if}
	</div>
</DropdownPopover>
