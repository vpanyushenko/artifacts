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
  ><path d="M8 2v4" /><path d="M16 2v4" /><rect width="18" height="18" x="3" y="4" rx="2" /><path
    d="M3 10h18"
  /></svg
>
