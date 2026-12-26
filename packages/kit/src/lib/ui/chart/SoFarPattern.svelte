<script lang="ts">
  type Props = { id: string; background?: boolean };

  let { id, background = false }: Props = $props();
</script>

<pattern {id} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
  {#if background}<rect width="5" height="5" class="fill-gray-200" />{/if}
  <line x1="0" y1="0" x2="0" y2="5" class="stroke-gray-800" stroke-width="1.2" opacity="0.6" />
</pattern>
