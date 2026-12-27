<script lang="ts">
  import type { BannerColor } from "#lib/utils/types.d.ts";
  import type { Snippet } from "svelte";
  import type { DOMAttributes } from "svelte/elements";
  import {
    BANNER_BUTTON_COLORS,
    BANNER_COLORS,
    BANNER_ICON_COLORS,
    Button,
    Card
  } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { motionFade } from "../../utils/motion.js";

  type Props = {
    color?: BannerColor;
    class?: string;
    isDismissible?: boolean;
    isShowing?: boolean;
    children?: Snippet;
    actions?: Snippet;
  } & DOMAttributes<HTMLButtonElement>;

  let {
    color = "gray",
    class: classes = "",
    isDismissible = true,
    isShowing = $bindable(true),
    children,
    actions,
    ...props
  }: Props = $props();

  let banner_role = $derived.by(() => {
    let role: "alert" | "status" | undefined = undefined;

    if (color === "red") role = "alert";
    else if (color === "green" || color === "amber" || color === "blue") role = "status";

    return role;
  });
</script>

{#if isShowing}
  <div
    transition:motionFade={{ duration: "quick" }}
    class="banner col-span-full w-full"
    role={banner_role}
  >
    <Card class={merge("p-4", BANNER_COLORS[color], classes)}>
      <div class="banner-row grid w-full text-sm">
        <span class="banner-message min-w-0">
          {@render children?.()}
        </span>

        {#if actions}
          <span class="banner-actions flex flex-wrap items-center justify-end gap-2">
            {@render actions()}
          </span>
        {/if}

        {#if isDismissible}
          <span class="banner-dismiss ml-3 flex">
            <Button
              icon="close"
              size="small"
              ariaLabel="Dismiss banner"
              theme="outline"
              class={merge("tg-touch-banner-close", BANNER_BUTTON_COLORS[color])}
              iconClass={BANNER_ICON_COLORS[color]}
              {...props}
              onclick={(event) => {
                isShowing = false;

                if (props.onclick) {
                  props.onclick(event);
                }
              }}
            ></Button>
          </span>
        {/if}
      </div>
    </Card>
  </div>
{/if}

<style>
  /* The banner's own width decides, not the screen's: in a drawer or a narrow column the actions go
     below the message instead of squeezing it into a column. The close button stays beside it. */
  .banner {
    container-type: inline-size;
  }
  .banner-row {
    grid-template:
      "message dismiss" auto
      "actions actions" auto
      / minmax(0, 1fr) auto;
  }
  .banner-message {
    grid-area: message;
  }
  .banner-actions {
    grid-area: actions;
    margin-top: 0.75rem;
  }
  /* Level with the message's first line: its 1.5rem counts as the line's own 1.25rem, so it never
     makes a banner of one line taller either. */
  .banner-dismiss {
    grid-area: dismiss;
    align-self: start;
    margin-block: -0.125rem;
  }
  @container (width >= 40rem) {
    /* Actions taller than the message share what's left above and below it, so the close button
       stays on the message's first line with the message in their middle. */
    .banner-row {
      grid-template:
        ". actions ." 1fr
        "message actions dismiss" auto
        ". actions ." 1fr
        / minmax(0, 1fr) auto auto;
    }
    .banner-actions {
      margin-top: 0;
      margin-left: 0.75rem;
    }
  }
</style>
