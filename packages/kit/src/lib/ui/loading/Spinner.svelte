<script module lang="ts">
  // One observer for every spinner on the page. A spinner with nothing in view (scrolled off the
  // page or out of its scroll area) stops turning until it comes back, so a Button or an input left
  // loading off screen costs no frames.
  let out_of_view_observer: IntersectionObserver | null = null;

  // On its own rather than written where the observer is made: the observer outlives every spinner,
  // and a callback made there would keep the first one, and the page it was on, with it.
  function markOutOfView(entries: IntersectionObserverEntry[]) {
    for (const entry of entries) {
      entry.target.toggleAttribute("data-out-of-view", !entry.isIntersecting);
    }
  }

  function pauseWhileOutOfView(spinner: SVGSVGElement) {
    out_of_view_observer ??= new IntersectionObserver(markOutOfView);

    const observer = out_of_view_observer;

    observer.observe(spinner);
    return () => observer.unobserve(spinner);
  }
</script>

<script lang="ts">
  import { merge } from "../../utils/css.js";

  type Props = { class?: string };

  let { class: classes = "" }: Props = $props();
</script>

<svg
  {@attach pauseWhileOutOfView}
  class={merge("spinner h-full w-full", classes)}
  viewBox="0 0 24 24"
  fill="currentColor"
  xmlns="http://www.w3.org/2000/svg"
>
  {#each Array(12) as _, i}
    <rect
      x="11"
      y="0"
      width="2"
      height="7"
      rx="1"
      transform="rotate({i * 30} 12 12)"
      opacity={(i + 1) / 12}
    />
  {/each}
</svg>

<style>
  @keyframes spinner-rotate {
    100% {
      transform: rotate(360deg);
    }
  }
  .spinner {
    animation: spinner-rotate 1s steps(12) infinite;
    transform-origin: center;
  }

  /* Under reduced motion it stops turning and pulses, still reading as loading: a fade, as Kit's
     other fades keep running when travel stops. */
  @keyframes spinner-pulse {
    from {
      opacity: 1;
    }
    to {
      opacity: 0.4;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .spinner {
      animation: spinner-pulse 1s ease-in-out infinite alternate;
    }
  }

  /* Set by the observer above, which Svelte cannot see. */
  .spinner:global([data-out-of-view]) {
    animation-play-state: paused;
  }
</style>
