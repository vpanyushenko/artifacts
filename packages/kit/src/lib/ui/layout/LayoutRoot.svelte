<script lang="ts">
  import { dev } from "$app/env";
  import { onMount } from "svelte";
  import type { Snippet } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { app } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { watchControlsWithoutReason } from "../tooltip/reason-guard.js";
  import { initContext } from "./context.svelte.js";

  type Props = { children: Snippet; class?: string };

  let { children, class: classes = "" }: Props = $props();

  let innerWidth = $state(1024);

  const context = initContext({ just_mounted: false });
  const touch_query = new MediaQuery("(hover: none), (pointer: coarse)", false);
  let is_mobile = $derived(innerWidth < 1024);

  let tw_width = $derived.by(() => {
    if (innerWidth < 640) return "sm";
    else if (innerWidth < 768) return "md";
    else if (innerWidth < 1024) return "lg";
    else if (innerWidth < 1280) return "xl";
    else if (innerWidth < 1536) return "2xl";
    else return "2xl";
  });

  $effect.pre(() => {
    // @ts-ignore
    app.width = tw_width;
  });

  $effect.pre(() => {
    app.isMobile = is_mobile;
  });

  $effect.pre(() => {
    app.isTouch = touch_query.current;
  });

  onMount(() => {
    app.hasSidebar = true;
    app.hasRightSidebar = true;
    context.just_mounted = true;

    setTimeout(() => {
      context.just_mounted = false;
    }, 500);
  });

  // While developing, a switched-off control reached with no reason says so on the console.
  onMount(() => (dev ? watchControlsWithoutReason(document) : undefined));
</script>

<svelte:window bind:innerWidth />

<div class={merge("", classes)}>
  {@render children?.()}
</div>
