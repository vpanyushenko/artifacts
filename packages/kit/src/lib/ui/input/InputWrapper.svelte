<script lang="ts">
  import { untrack } from "svelte";
  import { merge } from "../../utils/css.js";
  import { initContext } from "./context.svelte.js";
  import type { RootInputComponentProps } from "./types.d.ts";

  const generated_id = $props.id();

  let {
    id = `input-${generated_id}`,
    children,
    class: classes = "",
    width = undefined
  }: RootInputComponentProps = $props();

  initContext({
    id: untrack(() => id),
    value: "",
    error: "",
    disabled: false,
    loading: false,
    placeholder: ""
  });
</script>

<!-- `data-width` is what turns the enclosing Form into a grid; see the form rules in app.css. -->
<div class={merge("w-full", classes)} data-width={width}>
  {@render children?.()}
</div>
