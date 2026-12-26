<script lang="ts">
  import { merge } from "../../utils/css.js";

  type Props = { class?: string };

  let { class: classes = "" }: Props = $props();
</script>

<div data-tg-skeleton class={merge("tg-skeleton h-12 w-12 rounded-md", classes)}></div>
