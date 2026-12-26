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
  ><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path
    d="M10.3 21a1.94 1.94 0 0 0 3.4 0"
  /></svg
>
