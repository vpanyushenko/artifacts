<script lang="ts">
  import type { BannerColor } from "#lib/utils/types.d.ts";
  import type { Component, Snippet } from "svelte";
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
    /** Stands before the message, level with its first line; a screen reader never hears it. */
    icon?: Component<{ class?: string }>;
    /** Classes for its card. Past a max height given here, the message alone scrolls. */
    class?: string;
    isDismissible?: boolean;
    /** The close button's name, for a screen reader. Default is `"Dismiss banner"` */
    dismissLabel?: string;
    isShowing?: boolean;
    children?: Snippet;
    actions?: Snippet;
  } & DOMAttributes<HTMLButtonElement>;

  let {
    color = "gray",
    icon: Icon = undefined,
    class: classes = "",
    isDismissible = true,
    dismissLabel = "Dismiss banner",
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

  const EDGE_FADE_REM = 1.5;
  const ACTIONS_GAP_PX = 12;

  let has_more_above = $state(false);
  let has_more_below = $state(false);
  let is_scrolling = $derived(has_more_above || has_more_below);

  // A mask, so it fades on every color, over nothing but the message itself.
  let fade = $derived(
    is_scrolling
      ? `linear-gradient(to bottom, ${has_more_above ? "transparent" : "black"}, black ${EDGE_FADE_REM}rem, black calc(100% - ${EDGE_FADE_REM}rem), ${has_more_below ? "transparent" : "black"})`
      : undefined
  );

  function measureEnds(message: HTMLElement) {
    has_more_above = message.scrollTop > 1;
    has_more_below = message.scrollTop + message.clientHeight < message.scrollHeight - 1;
  }

  // The words are watched beside the room they have: either changes whether there is more to scroll.
  function watchEnds(message: HTMLElement) {
    const observer = new ResizeObserver(() => measureEnds(message));

    observer.observe(message);

    if (message.firstElementChild) observer.observe(message.firstElementChild);

    return () => observer.disconnect();
  }

  // As a server draws it, before anything is measured.
  let fits_beside = $state(true);

  // Beside a message only when that is one line with room left for the actions. It reads the same
  // wherever the actions are now, so they never move back and forth.
  function measureActionsRoom({
    row,
    words,
    actions_box
  }: Record<"row" | "words" | "actions_box", Element>) {
    const dismiss = row.querySelector(":scope > .banner-dismiss");
    const { left, width, height } = words.getBoundingClientRect();
    const actions_width = actions_box.getBoundingClientRect().width;
    const is_one_line = height < 2 * parseFloat(getComputedStyle(words).lineHeight);
    const end = dismiss
      ? dismiss.getBoundingClientRect().left - ACTIONS_GAP_PX
      : row.getBoundingClientRect().right;

    fits_beside = is_one_line && left + width + ACTIONS_GAP_PX + actions_width <= end;
  }

  function watchActionsRoom(actions_box: HTMLElement) {
    const row = actions_box.parentElement;
    const words = row?.querySelector(":scope > .banner-message [data-banner-words]");

    if (!row || !words) return;

    const boxes = { row, words, actions_box };
    let frame = 0;

    // Moving the actions resizes what is watched, which a browser reports to the page as an error
    // when it's done while sizes are being read, so it waits for the next frame.
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => measureActionsRoom(boxes));
    });

    measureActionsRoom(boxes);

    for (const box of Object.values(boxes)) observer.observe(box);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }
</script>

{#if isShowing}
  <div
    transition:motionFade={{ duration: "quick" }}
    class="banner col-span-full w-full"
    role={banner_role}
  >
    <Card class={merge("p-4", BANNER_COLORS[color], classes)}>
      <div class="banner-row grid min-h-0 w-full text-sm" class:fits-beside={fits_beside}>
        {#if Icon}
          <span class="banner-icon mr-2.5 flex h-5 items-center" aria-hidden="true">
            <Icon class={merge("h-4 w-4", BANNER_ICON_COLORS[color])} />
          </span>
        {/if}

        <!-- The focus ring is on the frame around what scrolls, so the fade leaves it whole. -->
        <span
          class="banner-message -m-1 flex min-h-0 min-w-0 flex-col rounded-sm has-[>:focus-visible]:ring-focus has-[>:focus-visible]:ring-primary has-[>:focus-visible]:ring-inset"
        >
          <!-- A keyboard stop only while there is more to scroll to. -->
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <span
            class="block min-h-0 scroll-py-6 overflow-y-auto p-1 break-words outline-hidden"
            role={is_scrolling ? "group" : undefined}
            aria-label={is_scrolling ? "Message" : undefined}
            tabindex={is_scrolling ? 0 : undefined}
            style:mask-image={fade}
            onscroll={(event) => measureEnds(event.currentTarget)}
            data-banner-scroll
            {@attach watchEnds}
          >
            <!-- With actions, as wide as its words, which says whether they leave room for them. -->
            <span class={merge("block", actions ? "w-max max-w-full" : "")} data-banner-words>
              {@render children?.()}
            </span>
          </span>
        </span>

        {#if actions}
          <span
            class="banner-actions flex flex-wrap items-center justify-end gap-2"
            {@attach watchActionsRoom}
          >
            {@render actions()}
          </span>
        {/if}

        {#if isDismissible}
          <span class="banner-dismiss ml-3 flex">
            <Button
              icon="close"
              size="small"
              ariaLabel={dismissLabel}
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
  /* The actions stand beside a message of one line that leaves them room, and below any other. The
     banner's own width decides, not the screen's, and under 40rem (in a drawer, say) they are always
     below. The close button stays beside the message's first line. With a max height on the card,
     the message's row alone gives way, so the message scrolls. */
  .banner {
    container-type: inline-size;
  }
  .banner-row {
    grid-template:
      "icon message dismiss" minmax(0, auto)
      "actions actions actions" auto
      / auto minmax(0, 1fr) auto;
  }
  .banner-icon {
    grid-area: icon;
  }
  .banner-message {
    grid-area: message;
  }
  .banner-actions {
    grid-area: actions;
    justify-self: end;
    margin-top: 0.75rem;
  }
  /* An app's actions may draw nothing, for a role that has none: no row is left for them. */
  .banner-actions:empty {
    display: none;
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
    .banner-row.fits-beside {
      grid-template:
        ". . actions ." minmax(0, 1fr)
        "icon message actions dismiss" minmax(0, auto)
        ". . actions ." minmax(0, 1fr)
        / auto minmax(0, 1fr) auto auto;
    }
    .fits-beside .banner-actions {
      margin-top: 0;
      margin-left: 0.75rem;
    }
  }
</style>
