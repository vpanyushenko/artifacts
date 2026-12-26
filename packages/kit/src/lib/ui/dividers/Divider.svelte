<script lang="ts">
  import { merge } from "../../utils/css.js";

  type Props = { class?: string };

  let { class: classes = "" }: Props = $props();
</script>

<div
  data-tg-card-full-bleed
  data-tg-divider
  class={merge("w-full border-b-[1px] border-solid border-gray-400", classes)}
></div>
