<script lang="ts">
  import { onDestroy } from "svelte";
  import { Button, Tooltip } from "../../index.js";

  type Props = {
    text: string;
    size?: "small" | "medium" | "large";
    confirmationText?: string;
    /**
     * Its name and tooltip, for what it copies where several sit together: "Copy command". Default
     * is `"Copy"`
     */
    label?: string;
    /** Nothing to copy yet, such as a code block still waiting for its first line. */
    isDisabled?: boolean;
  };

  let {
    text = "",
    size = "medium",
    confirmationText = "Copied",
    label = "Copy",
    isDisabled = false
  }: Props = $props();
  let copy_state = $state<"idle" | "copied" | "failed">("idle");
  let reset_timeout: ReturnType<typeof setTimeout> | undefined;

  let copy_label = $derived.by(() => {
    let shown_label = label;

    if (copy_state === "copied") shown_label = confirmationText;
    else if (copy_state === "failed") shown_label = "Copy failed";

    return shown_label;
  });
  let copy_announcement = $derived.by(() => {
    let announcement = "";

    if (copy_state === "copied") announcement = confirmationText;
    else if (copy_state === "failed") announcement = "Copy failed";

    return announcement;
  });

  async function onclick(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    if (reset_timeout) clearTimeout(reset_timeout);

    try {
      await navigator.clipboard.writeText(text);
      copy_state = "copied";
    } catch {
      copy_state = "failed";
    }

    reset_timeout = setTimeout(() => {
      copy_state = "idle";
      reset_timeout = undefined;
    }, 3000);
  }

  onDestroy(() => {
    if (reset_timeout) clearTimeout(reset_timeout);
  });
</script>

<!-- js-tg-nohide-dropdown: copying acts in place, so a popover it sits in, such as an opened paste,
     stays open to show Copied. -->
<Tooltip label={copy_label}>
  <Button
    {size}
    icon={copy_state === "copied" ? "check" : "copy"}
    ariaLabel={copy_label}
    class={`js-tg-nohide-dropdown ${copy_state === "copied" ? "text-green-900 ring-green-600 hover:bg-transparent" : ""}`}
    theme="outline"
    {isDisabled}
    data-tg-copy-state={copy_state}
    {onclick}
  />
</Tooltip>

<span class="sr-only" aria-live="polite">
  {copy_announcement}
</span>

<style>
  /* The tick is a new icon each time the copy lands, so it pops in; the first render never does.
     The lively spring lands at once under reduced motion. */
  :global([data-tg-copy-state="copied"] svg) {
    animation: tg-copy-tick-pop var(--motion-spring-lively-duration) var(--motion-spring-lively)
      backwards;
  }

  @keyframes -global-tg-copy-tick-pop {
    from {
      opacity: 0;
      transform: scale(0.4) rotate(-25deg);
    }
  }
</style>
