<script lang="ts">
  /**
   * Hatch for a bucket nothing ever reported on.
   *
   * Deliberately the MIRROR of SoFarPattern rather than a reuse of it. The two mean opposite things
   * and would otherwise be the same mark:
   *
   * - SoFar (45 degrees) is optimistic and transient: the bucket is filling and will complete.
   * - Uncovered (-45 degrees) is terminal: nothing observed this window and nothing will.
   *
   * Opposite hatch angles is the cartographic convention for exactly this, and it reads without
   * relying on color, which matters because both marks are gray.
   */
  type Props = { id: string; background?: boolean };

  let { id, background = false }: Props = $props();
</script>

<pattern {id} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
  {#if background}<rect width="5" height="5" class="fill-gray-100" />{/if}
  <line x1="0" y1="0" x2="0" y2="5" class="stroke-gray-600" stroke-width="1.6" />
</pattern>
