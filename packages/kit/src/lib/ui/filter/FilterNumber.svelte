<script lang="ts">
  import { registerFilterField } from "./filter-fields.svelte.js";

  type Props = {
    /** The query parameter the field writes. */
    key: string;
    label: string;
    /**
     * The comparisons offered, from `equals`, `not_equals`, `gt`, `gte`, `lt`, `lte` and `between`.
     * Default is all of them
     */
    operators?: readonly string[];
  };

  let {
    key,
    label,
    operators = ["equals", "not_equals", "gt", "gte", "lt", "lte", "between"]
  }: Props = $props();

  registerFilterField(() => ({
    key,
    label,
    type: "number",
    options: [],
    operators: [...operators]
  }));
</script>
