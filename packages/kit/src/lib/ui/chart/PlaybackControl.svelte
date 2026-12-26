<script lang="ts">
  import { Pause, Play } from "@lucide/svelte";
  import Button from "#lib/ui/button/Button.svelte";
  import DropdownWrapper from "#lib/ui/dropdown/DropdownWrapper.svelte";
  import Menu from "#lib/ui/dropdown/Menu.svelte";
  import DropdownPopover from "#lib/ui/dropdown/Popover.svelte";
  import { hideDropdown, showDropdown, toggleDropdown } from "#lib/utils/hooks.js";
  import { app } from "#lib/utils/signals.svelte.js";
  import { onDestroy } from "svelte";

  type Props = {
    isPlaying?: boolean;
    playbackRate?: number;
    playbackRates?: number[];
    isDisabled?: boolean;
    onplayingchange?: (isPlaying: boolean) => void;
    onratechange?: (playbackRate: number) => void;
  };

  let {
    isPlaying = $bindable(false),
    playbackRate = $bindable(1),
    playbackRates = [1, 2, 4],
    isDisabled = false,
    onplayingchange,
    onratechange
  }: Props = $props();

  const component_id = $props.id();
  const menu_id = `playback-speed-${component_id}`;
  let hover_timer = undefined as ReturnType<typeof setTimeout> | undefined;
  let leave_timer = undefined as ReturnType<typeof setTimeout> | undefined;
  let menu_open_source: "pointer" | "keyboard" | "hover" = $state("keyboard");
  let menu_open = $derived(app.dropdownId === menu_id);

  function clearTimers() {
    if (hover_timer) clearTimeout(hover_timer);
    if (leave_timer) clearTimeout(leave_timer);

    hover_timer = undefined;
    leave_timer = undefined;
  }

  function handlePointerEnter(event: PointerEvent) {
    if (isDisabled || event.pointerType !== "mouse") return;

    clearTimers();

    if (menu_open) return;

    menu_open_source = "hover";
    hover_timer = setTimeout(() => showDropdown(menu_id), 350);
  }

  function handlePointerLeave(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;

    clearTimers();

    if (!menu_open) return;

    leave_timer = setTimeout(() => hideDropdown(menu_id), 180);
  }

  function selectRate(rate: number) {
    clearTimers();
    playbackRate = rate;
    onratechange?.(rate);
    hideDropdown(menu_id);
  }

  onDestroy(() => {
    clearTimers();
    hideDropdown(menu_id);
  });
</script>

<div
  data-playback-control
  role="group"
  aria-label="Playback controls"
  class="flex items-center gap-1"
  onpointerenter={handlePointerEnter}
  onpointerleave={handlePointerLeave}
>
  <Button
    icon={isPlaying ? Pause : Play}
    ariaLabel={isPlaying ? "Pause playback" : "Start playback"}
    size="small"
    {isDisabled}
    onclick={() => {
      isPlaying = !isPlaying;
      onplayingchange?.(isPlaying);
    }}
  />

  <DropdownWrapper id={menu_id} bind:openSource={menu_open_source}>
    <Button
      label={`${playbackRate}×`}
      ariaLabel={`Playback speed ${playbackRate} times`}
      aria-haspopup="menu"
      aria-expanded={menu_open}
      size="small"
      theme="ghost"
      class="px-2 font-mono text-[11px]"
      {isDisabled}
      onclick={() => {
        clearTimers();
        toggleDropdown(menu_id);
      }}
    />

    <DropdownPopover
      horizontalAlign="right"
      width="3.5rem"
      role="presentation"
      class="min-w-0 overflow-visible p-1"
    >
      <Menu aria-label="Playback speed" class="gap-1" onkeydown={clearTimers}>
        {#each playbackRates as rate (rate)}
          <Button
            label={`${rate}×`}
            ariaLabel={`Play at ${rate} times speed`}
            size="small"
            theme={rate === playbackRate ? "solid" : "ghost"}
            class="w-full px-2 font-mono text-xs"
            onclick={() => selectRate(rate)}
          />
        {/each}
      </Menu>
    </DropdownPopover>
  </DropdownWrapper>
</div>
