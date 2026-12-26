<script lang="ts">
  import { TrendingUpDown } from "@lucide/svelte";
  import Button from "#lib/ui/button/Button.svelte";
  import Divider from "#lib/ui/dividers/Divider.svelte";
  import DropdownWrapper from "#lib/ui/dropdown/DropdownWrapper.svelte";
  import DropdownPopover from "#lib/ui/dropdown/Popover.svelte";
  import Input from "#lib/ui/input/Input.svelte";
  import VStack from "#lib/ui/stack/VStack.svelte";
  import Tooltip from "#lib/ui/tooltip/Tooltip.svelte";
  import { hideDropdown, toggleDropdown } from "#lib/utils/hooks.js";
  import { app } from "#lib/utils/signals.svelte.js";

  type Props = {
    presets: { label: string; until: Date }[];
    models: { label: string; value: string }[];
    until: Date;
    model: string;
    showTrends?: boolean;
    showForecast?: boolean;
    allowTrends?: boolean;
    allowForecast?: boolean;
    onreset?: () => void;
    ariaLabel?: string;
    class?: string;
  };

  let {
    presets,
    models,
    until = $bindable(),
    model = $bindable(),
    showTrends = $bindable(true),
    showForecast = $bindable(true),
    allowTrends = true,
    allowForecast = true,
    onreset = undefined,
    ariaLabel = "Chart overlays",
    class: classes = ""
  }: Props = $props();

  const component_id = $props.id();
  const dropdown_id = `forecast-control-${component_id}`;
  let is_open = $derived(app.dropdownId === dropdown_id);
  let horizon_options = $derived(
    presets.map((preset) => ({ label: preset.label, value: preset.until.toISOString() }))
  );
  let overlays_visible = $derived((allowTrends && showTrends) || (allowForecast && showForecast));
  // An off select stays in the Tab order, so it says which switch turns it on.
  let model_reason = $derived.by(() => {
    if (overlays_visible) return "";
    if (allowTrends && allowForecast) return "Turn on Trend lines or Forecast first";

    return allowTrends ? "Turn on Trend lines first" : "Turn on Forecast first";
  });

  function selectHorizon(value: string | number | undefined) {
    const preset = presets.find((option) => option.until.toISOString() === value);

    if (preset) until = preset.until;
  }

  function reset() {
    onreset?.();
    hideDropdown(dropdown_id);
  }
</script>

{#if allowTrends || allowForecast}
  <DropdownWrapper id={dropdown_id} class={classes}>
    <Button
      icon={TrendingUpDown}
      size="small"
      {ariaLabel}
      aria-haspopup="dialog"
      aria-expanded={is_open}
      onclick={() => toggleDropdown(dropdown_id)}
    />

    <DropdownPopover class="overflow-y-auto" role="dialog" aria-label="Chart overlays">
      <VStack class="w-[calc(100vw-2rem)] max-w-80 gap-0">
        <VStack class="gap-4 px-3 pt-2 pb-3.5">
          {#if allowTrends}
            <Input
              id={`${component_id}-trends`}
              type="switch"
              label="Trend lines"
              bind:checked={showTrends}
              isFocused
            />
          {/if}
          {#if allowForecast}
            <Input
              id={`${component_id}-forecast`}
              type="switch"
              label="Forecast"
              bind:checked={showForecast}
              isFocused={!allowTrends}
            />
          {/if}
        </VStack>

        <Divider class="my-2" />

        <!-- An off select's reason shows above its label: each label keeps room for it clear of the
             switch above Trend model and the caption above Forecast horizon, whether or not a reason
             shows, so nothing moves as Forecast goes off. -->
        <VStack class="gap-3 px-3 pt-3.5 pb-2">
          <Tooltip label={model_reason} fill>
            <Input
              id={`${component_id}-model`}
              type="select"
              label="Trend model"
              options={models}
              bind:value={model}
              isDisabled={!overlays_visible}
            />
          </Tooltip>
          <p class="text-xs text-gray-800">Used for both trend lines and forecasts.</p>
          {#if allowForecast}
            <Tooltip label={showForecast ? "" : "Turn on Forecast first"} fill class="mt-8">
              <Input
                id={`${component_id}-horizon`}
                type="select"
                label="Forecast horizon"
                options={horizon_options}
                bind:value={() => until.toISOString(), selectHorizon}
                isDisabled={!showForecast}
              />
            </Tooltip>
          {/if}
        </VStack>

        {#if onreset}
          <Divider class="my-2" />
          <Button
            theme="ghost"
            label="Use metric default"
            align="left"
            class="w-full"
            onclick={reset}
          />
        {/if}
      </VStack>
    </DropdownPopover>
  </DropdownWrapper>
{/if}
