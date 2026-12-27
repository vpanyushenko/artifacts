<script lang="ts">
  import { merge } from "../../utils/css.js";

  type Props = {
    label: string;
    checked?: boolean;
    isDisabled?: boolean;
    onchange?: (checked: boolean) => void;
    class?: string;
  };

  let {
    label,
    checked = $bindable(false),
    isDisabled = false,
    onchange = undefined,
    class: classes = ""
  }: Props = $props();

  function toggle() {
    if (isDisabled) return;

    checked = !checked;
    onchange?.(checked);
  }
</script>

<!-- The menu stays open when this flips, so the change shows while the menu is still up. A real
switch input inside a button is invalid, so the track is drawn here and the button carries the state. -->
<button
  type="button"
  role="menuitemcheckbox"
  aria-checked={checked}
  tabindex="-1"
  aria-disabled={isDisabled ? "true" : undefined}
  class={merge(
    "tg-touch-row flex h-9 w-full shrink-0 items-center justify-between gap-3 rounded-md px-3 text-left text-sm font-semibold text-gray-1000 transition-colors hover:bg-hover focus-visible:outline-hidden",
    // aria-disabled rather than disabled, so the keys still reach it, as they do a disabled MenuItem.
    isDisabled ? "cursor-not-allowed opacity-50" : "",
    classes
  )}
  onclick={toggle}
>
  <span class="min-w-0 truncate">{label}</span>
  <span
    aria-hidden="true"
    class={[
      "relative inline-flex h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)]",
      checked ? "bg-primary" : "bg-gray-400"
    ]}
  >
    <span
      class={[
        "inline-block h-5 w-5 rounded-full bg-white shadow-sm transition duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)] motion-reduce:transition-none",
        checked ? "translate-x-5" : "translate-x-0"
      ]}
    ></span>
  </span>
</button>
