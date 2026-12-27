<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { createTimeLeft } from "../../utils/time-left.svelte.js";
  import TimeLeftButton from "./TimeLeftButton.svelte";

  /**
   * Undo, for as long as it can be undone, with a ring that empties as the time goes. It stands
   * where the action was, in a table's row or a card, and the time waits while the pointer or
   * keyboard focus is on it (in a table's row or a list's item, anywhere on that) and while the
   * window is in the back.
   */
  type Props = {
    id?: string;
    durationMs?: number;
    /**
     * Undoes it. Return a promise when that can fail: the time waits for it, and if it's rejected,
     * Undo can be pressed again with its whole time. The kit doesn't say that it failed, so the app
     * does.
     */
    onundo: (() => void) | (() => Promise<unknown>);
    /**
     * Runs once the time is up; never while an undo is on its way, nor after one that worked, nor
     * once the button is off the page.
     */
    onend?: () => void;
    /**
     * What happened, such as "Warehouse scans deleted". A screen reader hears it once, and that it
     * can be undone.
     */
    announcement?: string;
  };

  let {
    id = undefined,
    durationMs = 5000,
    onundo,
    onend = undefined,
    announcement = ""
  }: Props = $props();

  // A live region arriving with its words in it goes unheard, so they follow it.
  const ANNOUNCE_DELAY_MS = 100;
  let said = $state("");

  // Undone or out of time, whichever comes first: an app may keep the button up while it restores.
  let is_over = false;
  let is_pending = $state(false);
  // A quick answer shows only the held ring, so the label never flickers.
  const SHIMMER_AFTER_MS = 300;
  let is_wait_shown = $state(false);

  const time = createTimeLeft({
    durationMs: untrack(() => durationMs),
    onend: () => {
      is_over = true;
      onend?.();
    }
  });

  function watchPlace(button: HTMLElement) {
    return time.watch(button.closest<HTMLElement>("tr, li") ?? button);
  }

  // It takes the place of the button that was just pressed, so neither that press's second click nor
  // its key, still held, is an Undo.
  function undo(event: MouseEvent) {
    if (is_over || event.detail > 1) return;

    is_over = true;
    time.hold("undone");

    const answer = onundo();

    if (answer instanceof Promise) waitForAnswer(answer);
  }

  async function waitForAnswer(answer: Promise<unknown>) {
    const shimmer_timer = setTimeout(() => (is_wait_shown = true), SHIMMER_AFTER_MS);

    is_pending = true;

    try {
      await answer;
    } catch {
      is_over = false;
      time.restart();
    } finally {
      clearTimeout(shimmer_timer);
      is_pending = false;
      is_wait_shown = false;
    }
  }

  function ignoreHeldKey(event: KeyboardEvent) {
    if (event.repeat) event.preventDefault();
  }

  onMount(() => {
    if (!announcement) return;

    const timeout = setTimeout(() => {
      said = `${announcement}. You can undo it.`;
    }, ANNOUNCE_DELAY_MS);

    return () => clearTimeout(timeout);
  });
</script>

<TimeLeftButton
  {id}
  {time}
  label="Undo"
  theme="outline"
  isShimmering={is_wait_shown}
  aria-busy={is_pending ? "true" : undefined}
  aria-disabled={is_pending ? "true" : undefined}
  onclick={undo}
  onkeydown={ignoreHeldKey}
  {@attach watchPlace}
/>
<span class="sr-only" role="status">{said}</span>
