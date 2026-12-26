<script lang="ts">
  import { registerFilterField } from "./filter-fields.svelte.js";
  import type { FilterOption } from "./filter-values.js";

  type Props = {
    /** The query parameter the field writes. */
    key: string;
    label: string;
    options: FilterOption[];
    /**
     * Ticks several values, with is / is not (`in:a,b`). Without it the field picks one option and
     * writes its value as it is, so an option can carry any value the API reads, such as `null`.
     * Default is `true`
     */
    multiple?: boolean;
    /**
     * The field has options this list doesn't hold, as while it loads or when it is paged, so its
     * chip never says all, all but or none. Default is `false`
     */
    hasMoreOptions?: boolean;
  };

  let { key, label, options, multiple = true, hasMoreOptions = false }: Props = $props();

  registerFilterField(() => ({
    key,
    label,
    type: "choice",
    options,
    operators: multiple ? ["in", "not_in"] : [],
    isMultiple: multiple,
    hasMoreOptions
  }));
</script>
