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
  ><line x1="4" x2="20" y1="12" y2="12" /><line x1="4" x2="20" y1="6" y2="6" /><line
    x1="4"
    x2="20"
    y1="18"
    y2="18"
  /></svg
>
