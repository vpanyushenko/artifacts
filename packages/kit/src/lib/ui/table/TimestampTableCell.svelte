<script lang="ts">
  import { DateTime } from "luxon";
  import { TableCell } from "../../index.js";

  type Props = {
    createdAt: Date | null;
    timezone?: "local" | "utc";
  };

  let { createdAt, timezone = "local" }: Props = $props();

  /** Get IANA timezone string */
  function getTimezoneIANA(type: "local" | "utc") {
    if (type === "utc") return "UTC";

    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  }

  let date = $derived.by(() => {
    if (!createdAt) return "--";

    const offset = getTimezoneIANA(timezone);

    return DateTime.fromJSDate(new Date(createdAt))
      .setZone(offset)
      .toLocaleString(DateTime.DATE_SHORT);
  });

  let time = $derived.by(() => {
    if (!createdAt) return null;

    const offset = getTimezoneIANA(timezone);

    return DateTime.fromJSDate(new Date(createdAt))
      .setZone(offset)
      .toLocaleString(DateTime.TIME_SIMPLE);
  });
</script>

<TableCell class="w-16 max-w-20 min-w-16 py-1">
  <div class="relative w-min flex-col">
    <p class="text-xs text-gray-900">{date}</p>
    {#if time}
      <p class="text-xs text-gray-900">{time}</p>
    {/if}
  </div>
</TableCell>
