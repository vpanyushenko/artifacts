<script lang="ts">
  import { registerFilterField } from "./filter-fields.svelte.js";

  type Props = {
    /** The query parameter the field writes. */
    key: string;
    label: string;
    /**
     * The comparisons offered, from `contains`, `not_contains`, `equals`, `not_equals`,
     * `starts_with`, `not_starts_with`, `ends_with` and `not_ends_with`. Default is `["contains",
     * "equals", "starts_with"]`
     */
    operators?: readonly string[];
  };

  let { key, label, operators = ["contains", "equals", "starts_with"] }: Props = $props();

  registerFilterField(() => ({ key, label, type: "text", options: [], operators: [...operators] }));
</script>
