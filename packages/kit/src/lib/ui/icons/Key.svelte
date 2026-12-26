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
  ><path d="M2 18v3c0 .6.4 1 1 1h4v-3h3v-3h2l1.4-1.4a6.5 6.5 0 1 0-4-4Z" /><circle
    cx="16.5"
    cy="7.5"
    r=".5"
    fill="currentColor"
  /></svg
>
