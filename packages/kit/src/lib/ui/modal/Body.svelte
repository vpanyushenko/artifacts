<script lang="ts">
  import type { Snippet } from "svelte";
  import { CardBody } from "../../index.js";
  import { merge } from "../../utils/css.js";

  type Props = {
    children?: Snippet;
    class?: string;
    tableLayout?: "auto" | "inset";
  };

  let { children, class: classes = "", tableLayout = "auto" }: Props = $props();
</script>

<CardBody {tableLayout} class={merge("data-tg-is-modal", classes)}>
  {@render children?.()}
</CardBody>
