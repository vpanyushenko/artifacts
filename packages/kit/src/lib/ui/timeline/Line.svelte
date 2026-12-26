<script lang="ts">
  import { merge } from "../../utils/css.js";

  type Props = { class?: string };

  let { class: classes = "" }: Props = $props();
</script>

<div class="absolute top-0 -bottom-6 left-0 flex w-5 justify-center">
  <div class={merge("w-[2px] border-r-[1.5px] border-l-[1.5px] border-gray-400", classes)}></div>
</div>
