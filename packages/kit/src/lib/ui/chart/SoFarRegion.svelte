<script lang="ts">
  type Props = {
    id: string;
    ranges: { start: number; end: number }[];
    width: number;
    height: number;
  };

  let { id, ranges, width, height }: Props = $props();
</script>

<clipPath id="{id}-pending">
  {#each ranges as range, index (index)}
    <rect
      x={range.start}
      y="-8"
      width={Math.max(0, range.end - range.start)}
      height={height + 16}
    />
  {/each}
</clipPath>
<mask
  id="{id}-complete"
  maskUnits="userSpaceOnUse"
  x="-8"
  y="-8"
  width={width + 16}
  height={height + 16}
>
  <rect x="-8" y="-8" width={width + 16} height={height + 16} fill="white" />
  {#each ranges as range, index (index)}
    <rect
      x={range.start}
      y="-8"
      width={Math.max(0, range.end - range.start)}
      height={height + 16}
      fill="black"
    />
  {/each}
</mask>
