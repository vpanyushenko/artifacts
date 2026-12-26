<script lang="ts">
  import type { Snippet } from "svelte";
  import { Card, CardBody, Steps } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getAuthCardFlow } from "./auth-card-flow.js";

  type Props = {
    activeId: string;
    sizeToActiveStep?: boolean;
    logo?: Snippet;
    children: Snippet;
    class?: string;
  };

  let {
    activeId,
    sizeToActiveStep = false,
    logo = undefined,
    children,
    class: classes = ""
  }: Props = $props();

  const flow = getAuthCardFlow();
  const carried_height = flow?.height ?? 0;
  let rendered_height = $state(0);
  let logo_height = $state(0);

  $effect(() => {
    if (flow && rendered_height) flow.height = rendered_height;
  });
</script>

<div class={merge("flex w-[400px] max-w-full flex-col", classes)}>
  <Card class="flex flex-1 flex-col overflow-hidden rounded-lg bg-background-200 ring-primary">
    <div
      class="motion-safe:transition-[height] motion-safe:duration-300 motion-safe:ease-out"
      style:height={rendered_height ? `${rendered_height}px` : undefined}
    >
      <!-- Measure natural content separately so the animated height cannot feed back into itself. -->
      <div
        class="flex flex-col"
        class:size-to-active-step={sizeToActiveStep}
        style:min-height={`${Math.max(320, sizeToActiveStep ? 0 : carried_height)}px`}
        style:--auth-card-logo-height={`${logo_height}px`}
        bind:offsetHeight={rendered_height}
      >
        <CardBody class="flex flex-1 flex-col p-6 md:p-6">
          {#if logo}
            <div class="pb-5" bind:offsetHeight={logo_height}>{@render logo()}</div>
          {/if}
          <Steps {activeId} class="auth-card-steps relative flex-1">
            {@render children()}
          </Steps>
        </CardBody>
      </div>
    </div>
  </Card>
</div>

<style>
  .size-to-active-step :global(.auth-card-steps > [data-step][inert]) {
    position: absolute;
    inset: 0;
  }
</style>
