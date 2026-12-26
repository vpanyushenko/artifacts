<script lang="ts">
  import { registerFilterField } from "./filter-fields.svelte.js";

  type Props = {
    /** The query parameter the field writes. */
    key: string;
    label: string;
    /** Default is `"Yes"` */
    trueLabel?: string;
    /** Default is `"No"` */
    falseLabel?: string;
  };

  let { key, label, trueLabel = "Yes", falseLabel = "No" }: Props = $props();

  registerFilterField(() => ({
    key,
    label,
    type: "boolean",
    options: [
      { value: "true", label: trueLabel },
      { value: "false", label: falseLabel }
    ],
    operators: ["equals"]
  }));
</script>
