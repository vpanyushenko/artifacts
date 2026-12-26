<script lang="ts">
  import { merge } from "../../utils/css.js";
  import CardBody from "../card/Body.svelte";
  import Card from "../card/Card.svelte";
  import VStack from "../stack/VStack.svelte";
  import TitleTooltip from "../tooltip/TitleTooltip.svelte";
  import type { ChartCoverageDetailsProps, ChartCoveragePeriod } from "./chart.d.ts";
  import CoverageIllustration from "./CoverageIllustration.svelte";

  let {
    title,
    message,
    kind,
    periods = [],
    timezone = "utc",
    caption = "",
    next = "",
    children,
    class: classes = ""
  }: ChartCoverageDetailsProps = $props();

  let time_zone = $derived.by(() => {
    let resolved_time_zone: string | undefined = timezone;

    if (timezone === "utc") resolved_time_zone = "UTC";
    else if (timezone === "local") resolved_time_zone = undefined;

    return resolved_time_zone;
  });
  let zone_label = $derived.by(() => {
    let label = timezone;

    if (timezone === "utc") label = "UTC";
    else if (timezone === "local") label = "Local time";

    return label;
  });
  let date_format = $derived(
    new Intl.DateTimeFormat("en-US", {
      timeZone: time_zone,
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    })
  );
  let edge_format = $derived(
    new Intl.DateTimeFormat("en-US", {
      timeZone: time_zone,
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    })
  );
  const labels = { complete: "Complete", partial: "Partial", so_far: "So far" };

  function getPeriodClass(state: ChartCoveragePeriod["state"]) {
    let period_class = "unfinished bg-gray-300";

    if (state === "complete") period_class = "bg-primary opacity-60";
    else if (state === "partial") period_class = "unfinished bg-primary opacity-30";

    return period_class;
  }
</script>

<div class={merge("space-y-5", classes)} data-coverage-details>
  <VStack class="items-center gap-5 py-6 text-center">
    <div class="h-[120px]" aria-hidden="true"><CoverageIllustration {kind} /></div>
    <VStack class="items-center gap-1.5">
      <h3 class="text-xl font-semibold text-gray-1000">{title}</h3>
      <p class="max-w-md text-sm leading-6 text-balance text-gray-800">{message}</p>
    </VStack>
  </VStack>

  {#if periods.length}
    <Card
      ><CardBody class="space-y-3">
        <div class="flex items-center justify-between gap-3 text-xs text-gray-800">
          <span class="font-semibold">Recent results</span><span>{zone_label}</span>
        </div>
        <div
          class="flex gap-1"
          role="list"
          aria-label="Recent result periods"
          data-coverage-periods
        >
          {#each periods as period (`${period.start.getTime()}-${period.end.getTime()}`)}
            {@const label = `${date_format.format(period.start)} to ${date_format.format(period.end)} · ${labels[period.state]}`}
            <TitleTooltip text={label}>
              {#snippet children(tooltip)}
                <div
                  role="listitem"
                  aria-label={label}
                  data-period-state={period.state}
                  class={["h-7 min-w-0 flex-1 rounded-xs", getPeriodClass(period.state)]}
                  {@attach tooltip}
                ></div>
              {/snippet}
            </TitleTooltip>
          {/each}
        </div>
        <div class="flex justify-between gap-3 font-mono text-xs text-gray-700">
          <span>{edge_format.format(periods[0].start)}</span><span class="text-right"
            >{edge_format.format(periods[periods.length - 1].end)}</span
          >
        </div>
        {#if caption}<p class="text-xs leading-5 text-gray-800">{caption}</p>{/if}
      </CardBody></Card
    >
  {:else if caption}
    <p class="text-xs leading-5 text-gray-800">{caption}</p>
  {/if}

  {@render children?.()}
  {#if next}<p class="text-sm leading-6 text-gray-800">{next}</p>{/if}
</div>

<style>
  .unfinished {
    background-image: repeating-linear-gradient(
      135deg,
      transparent 0 4px,
      var(--background-100) 4px 5px
    );
  }
</style>
