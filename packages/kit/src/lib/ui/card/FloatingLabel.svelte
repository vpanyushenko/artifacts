<script lang="ts">
  import { merge } from "../../utils/css.js";

  const component_id = $props.id();

  type Props = {
    label: string;
    class?: string;
  };

  let { label = component_id, class: classes = "" }: Props = $props();
</script>

<span class={merge("absolute -top-3 left-3 bg-background-100 px-1 text-sm text-gray-600", classes)}>
  {label}
</span>
