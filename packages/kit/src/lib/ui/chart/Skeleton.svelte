<script lang="ts">
  type Props = { type?: "chart" | "brush"; height?: string };

  let { type = "chart", height }: Props = $props();
</script>

<div
  data-tg-skeleton
  class="tg-skeleton w-full rounded-lg select-none {height ?? (type === 'brush' ? 'h-12' : 'h-96')}"
></div>
