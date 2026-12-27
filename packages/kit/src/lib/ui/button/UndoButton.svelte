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
    onundo: () => void;
    /** Runs once the time is up; never after Undo, nor once the button is off the page. */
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
    onundo();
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
  onclick={undo}
  onkeydown={ignoreHeldKey}
  {@attach watchPlace}
/>
<span class="sr-only" role="status">{said}</span>
