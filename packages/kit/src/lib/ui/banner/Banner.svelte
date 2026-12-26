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
      <div class="flex w-full flex-wrap items-center gap-3 text-sm">
        <span class="banner-message min-w-0 flex-1 basis-0">
          {@render children?.()}
        </span>

        {#if actions}
          <!-- ml-auto so a wrapped action group sits right, matching how footers align. -->
          <span class="ml-auto flex shrink-0 items-center gap-2">
            {@render actions()}
          </span>
        {/if}

        {#if isDismissible}
          <Button
            icon="close"
            ariaLabel="Dismiss banner"
            theme="outline"
            class={merge("shrink-0", BANNER_BUTTON_COLORS[color])}
            iconClass={BANNER_ICON_COLORS[color]}
            {...props}
            onclick={(event) => {
              isShowing = false;

              if (props.onclick) {
                props.onclick(event);
              }
            }}
          ></Button>
        {/if}
      </div>
    </Card>
  </div>
{/if}

<style>
  /* The banner's own width decides, not the screen's: in a drawer or a narrow column the message
     takes the whole line and the actions wrap below it instead of squeezing it into a column. */
  .banner {
    container-type: inline-size;
  }
  @container (width < 40rem) {
    .banner-message {
      flex-basis: 100%;
    }
  }
</style>
