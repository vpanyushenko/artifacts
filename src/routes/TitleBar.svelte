<script lang="ts">
	const { title }: { title: string } = $props();
</script>

<header>
	<span {title}>{title}</span>
</header>

<style>
	/* In the desktop app this is the window's own bar: it holds the window's buttons and moves it.
	   app/main.ts centers the buttons in its height. */
	header {
		display: grid;
		place-items: center;
		height: 38px;
		padding-inline: max(1rem, env(titlebar-area-x, 0px));
		border-bottom: 1px solid var(--line);
		background: var(--surface);
		color: var(--muted);
		font-size: 0.78125rem;
		-webkit-app-region: drag;
	}

	span {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
