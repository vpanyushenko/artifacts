<script lang="ts">
  import { merge } from "../../utils/css.js";

  type Props = {
    /** Default is `""` */
    class?: string;
  };

  let { class: classes = "" }: Props = $props();
</script>

<svg
  height="24"
  width="24"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.5"
  stroke-linecap="round"
  stroke-linejoin="round"
  class={merge("max-h-6 max-w-6 text-gray-900", classes)}
  ><rect width="7" height="9" x="3" y="3" rx="1" /><rect
    width="7"
    height="5"
    x="14"
    y="3"
    rx="1"
  /><rect width="7" height="9" x="14" y="12" rx="1" /><rect
    width="7"
    height="5"
    x="3"
    y="16"
    rx="1"
  /></svg
>
