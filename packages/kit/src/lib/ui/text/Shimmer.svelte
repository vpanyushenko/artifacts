<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";

  type Props = {
    shimmerWidth?: number;
    durationMs?: number;
    class?: string;
    children?: Snippet;
    loaded?: boolean;
  };

  let {
    shimmerWidth = 100,
    durationMs = 800,
    class: classes = "",
    children,
    loaded = false
  }: Props = $props();
</script>

<p
  style:--shimmer-width="{shimmerWidth}px"
  style:--shimmer-duration="{durationMs}ms"
  class={merge(
    "relative inline-block rounded-md px-4 py-2 text-transparent",
    loaded ? "shimmer-loaded" : "shimmer-animation",
    classes
  )}
>
  {@render children?.()}
</p>

<style>
  @reference "../../app.css";

  .shimmer-animation {
    background-image: linear-gradient(
      90deg,
      theme("colors.gray.1000") 0%,
      theme("colors.gray.400") 50%,
      theme("colors.gray.1000") 100%
    );
    background-size: 300% 100%; /* wider gradient range = faster motion feel */
    background-clip: text;
    -webkit-background-clip: text;
    color: transparent;
    animation: shimmer-reverse var(--shimmer-duration, 800ms) infinite linear;
    transition: opacity 0.3s ease-in;
    opacity: 0.9;
  }

  @keyframes shimmer-reverse {
    0% {
      background-position: 300% 50%;
    }
    100% {
      background-position: 0% 50%;
    }
  }

  .shimmer-loaded {
    animation: none;
    background: none;
    color: inherit;
    opacity: 1;
  }
</style>
