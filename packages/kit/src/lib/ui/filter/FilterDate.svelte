<script lang="ts">
  import { registerFilterField } from "./filter-fields.svelte.js";
  import type { FilterOption } from "./filter-values.js";
  import { DATE_FILTER_PRESETS } from "./filter-values.js";

  type Props = {
    /** The query parameter the field writes. */
    key: string;
    label: string;
    /**
     * Values the API resolves itself, written with the timezone (`THIS_MONTH:Europe/Paris`).
     * Default is Today, Yesterday, This month and Last month
     */
    presets?: FilterOption[];
    /** The zone a preset is resolved in. Default is the viewer's */
    timezone?: string;
  };

  let {
    key,
    label,
    presets = DATE_FILTER_PRESETS,
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  }: Props = $props();

  registerFilterField(() => ({
    key,
    label,
    type: "date",
    options: presets,
    operators: ["preset", "lt", "gt", "between"],
    timezone
  }));
</script>
