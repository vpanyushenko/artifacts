<script lang="ts">
  import { ChevronDown, X } from "@lucide/svelte";
  import type { Component, Snippet } from "svelte";
  import { untrack } from "svelte";
  import { prefersReducedMotion } from "svelte/motion";
  import { Button, Dock, DockSegment } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { motionFly, motionMorph, motionScale, readMotionTiming } from "../../utils/motion.js";
  import {
    findInnerScrollTaker,
    findInnerWheelTaker,
    watchReaderScrolls
  } from "../../utils/reader-scrolls.js";
  import { readPlace, restorePlace } from "../../utils/reading-place.js";
  import { noteNewest } from "./newest.js";
  import { createWheelGesture, shouldFollowChatScroll } from "./scroll.js";
  import { listenForSends, SEND_MOTION_TTL_MS } from "./send-motion.js";

  type Props = {
    isFollowing?: boolean;
    isAtBottom?: boolean;
    /**
     * Set by the thread: how tall a section must be to fill the view, in pixels. Bound and given to
     * the newest topic as its min-height, the topic starts at the top of the view once the thread is
     * at its end, like a terminal's clear.
     */
    topicHeight?: number;
    element?: HTMLDivElement;
    ariaLabel?: string;
    onreachtop?: () => void;
    /**
     * The catch-up button's label, icon and action in place of Scroll to end, such as "1 page you
     * haven't seen" going there. While set it shows at the end of the thread too, until the app
     * clears it. With `ondismiss` it carries a × at its right end, which calls ondismiss instead of
     * onclick, as Escape does while the button has focus; dismissed, the button goes until the
     * thread next reaches its end or a new jump is set.
     */
    jump?: {
      label: string;
      icon?: Component<{ class?: string }>;
      onclick: () => void;
      ondismiss?: () => void;
    } | null;
    /**
     * The app's own DockSegments for a Dock at the thread's foot. Scrolled up, the catch-up button
     * joins that Dock as its first segment instead of floating on its own, and leaves it at the
     * newest.
     */
    dock?: Snippet;
    class?: string;
    contentClass?: string;
    children: Snippet;
  };

  let {
    isFollowing = $bindable(true),
    isAtBottom = $bindable(true),
    topicHeight = $bindable(0),
    element = $bindable(),
    ariaLabel = "Conversation",
    onreachtop = undefined,
    jump = null,
    dock = undefined,
    class: classes = "",
    contentClass = "",
    children
  }: Props = $props();

  const CATCH_UP_PX = 40;
  const REACH_TOP_PX = 50;
  // How much of the catch-up label's end fades while the pill grows into it.
  const LABEL_FADE_PX = 28;

  let content: HTMLDivElement | undefined = $state();
  let distance_from_bottom = $state(0);
  let previous_scroll_top = 0;
  let previous_scroll_distance = 0;
  let previous_touch_y = 0;
  let is_scrollbar_pressed = false;
  let scroll_frame: number | null = null;
  let top_place: ReturnType<typeof readPlace> | null = null;
  // Set by glideToEnd until the content next grows, which starts the glide to the end.
  let is_glide_armed = $state(false);
  // Where the content stood when the person sent, for the next pin to glide from, and the glide to
  // the end that a send, a new topic and Scroll to end all run.
  let send_glide: { top: number; at: number } | null = null;
  let end_glide_frame: number | null = null;
  let is_end_gliding = false;
  // When the glide to the end now armed or running was asked for, and the wheel gestures over the
  // thread, so a gesture begun before it (a swipe's momentum) is told from a new one.
  let glide_began_at = -Infinity;
  const wheel_gesture = createWheelGesture();
  // Where the last press landed in the thread, or null when it landed outside it.
  let last_press: Element | null = null;

  // Scrolled away from the end it offers the way back; a glide to the end is the thread catching up
  // by itself, so it offers none meanwhile. An app's jump points at something unseen elsewhere (a
  // page posted while the person was away), so it shows at the end too, until the app clears it.
  let is_scrolled_away = $derived(
    !isFollowing && !is_glide_armed && distance_from_bottom > CATCH_UP_PX
  );
  // The catch-up is one chip, whose content the app's jump can change: dismissed, it goes, rather
  // than turning into Scroll to end. It comes back once the thread reaches its end and is scrolled
  // away again, or the app points it somewhere new.
  let is_catch_up_dismissed = $state(false);
  let is_catch_up_visible = $derived((Boolean(jump) || is_scrolled_away) && !is_catch_up_dismissed);

  // The jump's room under the newest message stays when the app clears the jump at the end, so
  // nothing moves in that frame: it goes once the thread next leaves its end, where losing it moves
  // nothing in view, or something next grows under the newest message, which takes its place. Older
  // messages loading above take none of it.
  let is_jump_room_held = $state(false);
  let has_jump_room = $derived((Boolean(jump) || is_jump_room_held) && !dock);
  let had_jump = false;
  let newest_at_hold: ReturnType<typeof noteNewest> | null = null;
  // The last jump, which a dismissed chip keeps showing while it fades out.
  let last_jump: Props["jump"] = null;

  $effect.pre(() => {
    const has_jump = Boolean(jump);

    untrack(() => {
      if (has_jump) {
        is_catch_up_dismissed = false;
        last_jump = jump;
      }

      if (has_jump) is_jump_room_held = false;
      else if (had_jump && distance_from_bottom <= CATCH_UP_PX) {
        is_jump_room_held = true;
        newest_at_hold = content ? noteNewest(content) : null;
      }
    });

    had_jump = has_jump;
  });

  function measureScrollDistance() {
    if (!element) return;

    distance_from_bottom = Math.max(
      0,
      element.scrollHeight - element.scrollTop - element.clientHeight
    );

    isAtBottom = distance_from_bottom <= CATCH_UP_PX;

    if (isAtBottom) is_catch_up_dismissed = false;
  }

  // The visible height less the content's bottom padding, which sits below the last section. Handed
  // to the host rather than set on the content as a CSS variable, which restyled every message in it
  // each time the thread's height changed.
  function measureTopicHeight(container: HTMLDivElement, observed_content: HTMLDivElement) {
    const bottom_padding = Number.parseFloat(getComputedStyle(observed_content).paddingBottom) || 0;

    topicHeight = Math.max(0, container.clientHeight - bottom_padding);
  }

  function pinToBottom(container: HTMLDivElement) {
    container.scrollTop = container.scrollHeight;
    previous_scroll_top = container.scrollTop;
    measureScrollDistance();
    previous_scroll_distance = distance_from_bottom;
  }

  // A control the pointer rests on in a message (a link, a chip, an issue showing its tooltip) holds
  // the view while new text arrives, so it is not scrolled out from under the pointer; moving off it
  // catches up to the end.
  const HOLD_SELECTOR =
    "a[href], button, [role='button'], [data-rich-chip], [aria-describedby], [title], summary";

  let held_by: Element | null = null;

  function readHoldControl(target: EventTarget | null) {
    const control = target instanceof Element ? target.closest(HOLD_SELECTOR) : null;

    return control && content?.contains(control) ? control : null;
  }

  function moveHold(control: Element | null) {
    const was_held = held_by !== null;

    held_by = control;

    if (was_held && !control && isFollowing && element) followToEnd(element);
  }

  function isHeld() {
    if (held_by && !held_by.isConnected) held_by = null;

    return held_by !== null;
  }

  // Taken on the pointer's own moves only: a link a reply scrolls under a pointer parked in the
  // thread fires pointerover without a move, and holding there would stall the reply out of sight.
  function handlePointerMove(event: PointerEvent) {
    if (event.pointerType !== "touch") moveHold(readHoldControl(event.target));
  }

  // Sliding from one control straight onto the next hands the hold over without catching up.
  function handlePointerOut(event: PointerEvent) {
    if (!held_by) return;
    if (event.relatedTarget instanceof Node && held_by.contains(event.relatedTarget)) return;

    moveHold(readHoldControl(event.relatedTarget));
  }

  function scrollToBottom() {
    const container = element;

    if (!container || !isFollowing || is_glide_armed || is_end_gliding || scroll_frame !== null) {
      return;
    }

    if (isHeld()) return;

    scroll_frame = requestAnimationFrame(() => {
      scroll_frame = null;

      if (!isFollowing || element !== container) return;

      pinToBottom(container);
    });
  }

  /**
   * Scrolls smoothly to the end the next time the content grows, instead of jumping there, then
   * follows again: a new topic's divider glides to the top of the view as the earlier topic leaves
   * it, like a terminal's clear. Call it just before adding what it should reveal.
   */
  export function glideToEnd() {
    isFollowing = false;
    is_glide_armed = true;
    glide_began_at = performance.now();
  }

  // Follows the end from now on and glides the gap there frame by frame, so a reply still streaming
  // only lengthens the glide; with no gap, or under reduced motion, it pins at once. A new topic's
  // glide and Scroll to end both start here.
  function followToEnd(container: HTMLDivElement) {
    is_glide_armed = false;
    isFollowing = true;
    measureScrollDistance();

    if (distance_from_bottom <= 1 || prefersReducedMotion.current) {
      pinToBottom(container);
      return;
    }

    glideToMovingEnd(container, distance_from_bottom);
  }

  // Leaves the scroll where it stands: no following, and no glide carrying it on.
  function stopFollowing() {
    is_glide_armed = false;
    stopEndGlide();
    isFollowing = false;
    measureScrollDistance();
    previous_scroll_distance = distance_from_bottom;
  }

  // A gesture up stops the next frame's pin, even when its passive wheel arrives after the scroll it
  // caused. One a scroller inside a message takes (a pasted log that can still scroll that way) is
  // that scroller's, never the thread's, until its scrollend: its momentum past the log's top stays
  // the log's. The tail of a swipe begun before a glide to the end (a trackpad's momentum, still
  // arriving) is not the reader turning back: the glide lands, and only a new gesture stops it. A
  // wheel up after wheels down is always a new one: momentum never turns around. A new one, a
  // finger dragging down or a key up stops the glide wherever it lands, a log there taking it too:
  // the reader turned back.
  function releaseFollow(event: Event) {
    const wheel_began_at =
      event instanceof WheelEvent ? wheel_gesture.note(performance.now(), event.deltaY) : 0;

    const is_gliding = isGliding();

    if (event instanceof WheelEvent && event.deltaY >= 0) return;
    if (event instanceof WheelEvent && is_gliding && wheel_began_at < glide_began_at) return;
    if (!element || element.scrollHeight <= element.clientHeight) return;
    if (event instanceof WheelEvent && !is_gliding && findInnerWheelTaker(event, element)) return;
    if (
      typeof TouchEvent !== "undefined" &&
      event instanceof TouchEvent &&
      !is_gliding &&
      findInnerScrollTaker(event.target, { deltaX: 0, deltaY: -1 }, element)
    ) {
      return;
    }

    stopFollowing();
  }

  function isGliding() {
    return is_end_gliding || is_glide_armed;
  }

  function handleTouchStart(event: TouchEvent) {
    previous_touch_y = event.touches[0]?.clientY ?? 0;
  }

  function handleTouchMove(event: TouchEvent) {
    const touch_y = event.touches[0]?.clientY ?? previous_touch_y;

    if (touch_y > previous_touch_y) releaseFollow(event);

    previous_touch_y = touch_y;
  }

  // The content fills the scroller, so a press on the scroller itself is on its scrollbar. A press
  // on the content never is: the scroll moving up under it is the end getting shorter.
  function handlePointerDown(event: PointerEvent) {
    if (event.button === 0 && event.target === element) is_scrollbar_pressed = true;
  }

  // Dragging the scrollbar up fires no wheel or touch event, only pointer events around it.
  function handlePointerUp() {
    if (is_scrollbar_pressed && element && element.scrollTop < previous_scroll_top) {
      isFollowing = false;
      measureScrollDistance();
      previous_scroll_distance = distance_from_bottom;
    }

    is_scrollbar_pressed = false;
  }

  // A key that scrolls up from `from` lets go, as a wheel up does: from what has focus, or with
  // focus on the page (a click on a message's words focuses nothing) from where the last press
  // landed, as Chromium scrolls. One a scroller inside a message takes (a focused pasted log that can
  // still scroll up) is that scroller's, but for a glide to the end, which it stops, and Space on a
  // button presses it and scrolls nothing.
  function releaseOnScrollKey(event: KeyboardEvent, from: EventTarget | null) {
    if (event.defaultPrevented) return;
    if (from instanceof Element && from.closest("input, textarea, select, [contenteditable=true]"))
      return;

    const is_up_key =
      ["ArrowUp", "PageUp", "Home"].includes(event.key) || (event.key === " " && event.shiftKey);

    if (!is_up_key) return;
    if (event.key === " " && from instanceof Element && from.closest("button, summary")) return;
    if (!isGliding() && element && findInnerScrollTaker(from, { deltaX: 0, deltaY: -1 }, element)) {
      return;
    }

    releaseFollow(event);
  }

  function handleKeyDown(event: KeyboardEvent) {
    releaseOnScrollKey(event, event.target);
  }

  function notePress(event: PointerEvent) {
    const target = event.target instanceof Element ? event.target : null;

    last_press = target && element?.contains(target) ? target : null;
  }

  // A key with focus on the page, which the thread's own listener never hears.
  function handlePageKeyDown(event: KeyboardEvent) {
    if (event.target !== document.body && event.target !== document.documentElement) return;
    if (last_press?.isConnected) releaseOnScrollKey(event, last_press);
  }

  // Opening anything in the thread (a tool call's details, a long message) leaves it where it was
  // opened, even while a send's scroll is still moving.
  function handleClick(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest("button[aria-expanded]")) {
      stopFollowing();
    }
  }

  function handleScroll() {
    if (!element) return;

    if (is_end_gliding) {
      previous_scroll_top = element.scrollTop;
      measureScrollDistance();
      return;
    }

    if (is_scrollbar_pressed && element.scrollTop < previous_scroll_top) {
      isFollowing = false;
    }

    isFollowing = shouldFollowChatScroll({
      isFollowing,
      previousScrollTop: previous_scroll_top,
      container: element,
      previousScrollDistance: previous_scroll_distance
    });

    measureScrollDistance();

    if (is_jump_room_held && distance_from_bottom > CATCH_UP_PX) is_jump_room_held = false;

    if (isFollowing || element.scrollTop < previous_scroll_top) {
      previous_scroll_distance = distance_from_bottom;
    }

    previous_scroll_top = element.scrollTop;

    if (element.scrollTop < REACH_TOP_PX && onreachtop) {
      captureTopPlace();
      onreachtop();
    } else {
      top_place = null;
    }
  }

  // Browsers skip their own scroll anchoring at the very top, where older messages arrive, so what
  // stands at the top of the view is held in place by hand until the reader leaves the top.
  function captureTopPlace() {
    if (element && content) top_place = readPlace(element, content);
  }

  function restoreTopPlace() {
    if (!element || !top_place || !restorePlace(element, top_place)) return;

    previous_scroll_top = element.scrollTop;
  }

  // A send settles the composer and adds its bubble in one layout, which the pin turns into a jump.
  // The scroll glides there from where the content stood at the send instead. It moves the scroll
  // rather than the content: a transform inside the scroller would add to its height.
  function glideFromSend(container: HTMLDivElement) {
    const glide = send_glide;

    if (!content || !glide) return;
    if (performance.now() - glide.at > SEND_MOTION_TTL_MS || prefersReducedMotion.current) {
      send_glide = null;
      return;
    }

    // A pin that moved nothing up (the composer settling first, or a topic with room to spare) keeps
    // the send for the pin that adds the bubble.
    const offset = glide.top - content.getBoundingClientRect().top;

    if (offset < 1) return;

    send_glide = null;
    glideToMovingEnd(container, offset);
  }

  // Closes a gap to the end on the smooth spring, one frame at a time, always aiming at the current
  // end: a reply growing meanwhile only lengthens the glide, where a smooth scrollTo restarted on each
  // growth would barely move. It ends pinned, so a thread following its end keeps following it.
  function glideToMovingEnd(container: HTMLDivElement, gap: number) {
    const timing = readMotionTiming(container, { spring: "smooth" });
    const started_at = performance.now();

    stopEndGlide();
    is_end_gliding = true;
    glide_began_at = performance.now();
    container.scrollTop = container.scrollHeight - container.clientHeight - gap;

    function step(now: number) {
      if (!is_end_gliding) return;

      const progress = Math.min(1, (now - started_at) / timing.duration);
      const end = container.scrollHeight - container.clientHeight;

      container.scrollTop = end - gap * (1 - timing.easing(progress));

      if (progress < 1) {
        end_glide_frame = requestAnimationFrame(step);
        return;
      }

      stopEndGlide();
      pinToBottom(container);
    }

    end_glide_frame = requestAnimationFrame(step);
  }

  function stopEndGlide() {
    if (end_glide_frame !== null) cancelAnimationFrame(end_glide_frame);

    end_glide_frame = null;
    is_end_gliding = false;
  }

  // Scroll to end follows the end from the press, so the button leaves at once.
  function catchUp() {
    if (element) followToEnd(element);
  }

  $effect(() => {
    const container = element;
    const observed_content = content;

    if (!container || !observed_content) return;

    watchReaderScrolls();
    container.addEventListener("scroll", handleScroll);
    container.addEventListener("wheel", releaseFollow, { passive: true });
    container.addEventListener("touchstart", handleTouchStart, { passive: true });
    container.addEventListener("touchmove", handleTouchMove, { passive: true });
    container.addEventListener("pointerdown", handlePointerDown);
    container.addEventListener("keydown", handleKeyDown);
    container.addEventListener("click", handleClick);
    container.addEventListener("pointermove", handlePointerMove, { passive: true });
    container.addEventListener("pointerout", handlePointerOut);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    window.addEventListener("pointerdown", notePress, { capture: true });
    window.addEventListener("keydown", handlePageKeyDown);

    const resize_observer = new ResizeObserver(() => {
      measureTopicHeight(container, observed_content);

      if (is_jump_room_held && newest_at_hold?.hasGrown()) is_jump_room_held = false;

      // A glide reads the end on every frame, so growth only lengthens it.
      if (is_end_gliding) return;

      if (is_glide_armed) {
        followToEnd(container);
        return;
      }

      // Pinned before this frame paints. A frame later, every line a streaming answer grows would
      // first push its bottom past the edge and then snap back, which reads as the text bouncing.
      // While the pointer rests on a control in a message, the view holds instead.
      if (isFollowing && isHeld()) {
        measureScrollDistance();
        return;
      }

      if (isFollowing) {
        pinToBottom(container);
        glideFromSend(container);
        return;
      }

      restoreTopPlace();
      measureScrollDistance();
      // Layout can change the gap without dispatching a scroll event.
      previous_scroll_distance = distance_from_bottom;
    });

    resize_observer.observe(observed_content);
    resize_observer.observe(container);

    untrack(() => {
      measureTopicHeight(container, observed_content);
      previous_scroll_top = container.scrollTop;
      measureScrollDistance();
    });

    return () => {
      resize_observer.disconnect();
      stopEndGlide();

      if (scroll_frame !== null) cancelAnimationFrame(scroll_frame);

      scroll_frame = null;
      container.removeEventListener("scroll", handleScroll);
      container.removeEventListener("wheel", releaseFollow);
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
      container.removeEventListener("pointerdown", handlePointerDown);
      container.removeEventListener("keydown", handleKeyDown);
      container.removeEventListener("click", handleClick);
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerout", handlePointerOut);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      window.removeEventListener("pointerdown", notePress, { capture: true });
      window.removeEventListener("keydown", handlePageKeyDown);
      is_scrollbar_pressed = false;
      last_press = null;
    };
  });

  $effect(() =>
    listenForSends((now) => {
      if (!content || !isFollowing) return;

      send_glide = { top: content.getBoundingClientRect().top, at: now };
    })
  );

  // The catch-up button morphs when the app points it at another control (a page not seen yet) or
  // back: its width springs from the old label's to the new one's as the new label fades in. In a
  // Dock its segment morphs it.
  let shown_jump = $derived(jump ?? (is_catch_up_dismissed ? last_jump : null));
  let catch_up_label = $derived(shown_jump?.label ?? "Scroll to end");
  let CatchUpIcon = $derived(shown_jump?.icon ?? ChevronDown);
  let dismissJump = $derived(shown_jump?.ondismiss);

  // At the end there is nothing left to hide: scrolled away later, Scroll to end shows as ever.
  function dismissCatchUp() {
    is_catch_up_dismissed = distance_from_bottom > CATCH_UP_PX;
    jump?.ondismiss?.();
  }
  let catch_up_element: HTMLDivElement | undefined = $state();
  let catch_up_width_before: number | null = null;
  let catch_up_spring: Animation | null = null;
  // In a pill with a ×, one tint covers the whole pill over its label and glides down to the ×
  // alone over the ×, as a menu's hover glides; shown from hidden, it appears where it lands.
  let pill_hover = $state({ left: 0, width: 0, is_visible: false, is_sliding: false });

  function tintPill(first: HTMLElement, last: HTMLElement) {
    pill_hover = {
      left: first.offsetLeft,
      width: last.offsetLeft + last.offsetWidth - first.offsetLeft,
      is_visible: true,
      is_sliding: pill_hover.is_visible
    };
  }

  function tintWholePill(label: HTMLElement) {
    const dismiss = label.parentElement?.lastElementChild;

    if (dismiss instanceof HTMLElement) tintPill(label, dismiss);
  }

  function hidePillTint() {
    pill_hover.is_visible = false;
    pill_hover.is_sliding = false;
  }

  // Kept from a dialog around the thread, which would close on the same Escape.
  function dismissOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !dismissJump) return;

    event.preventDefault();
    event.stopPropagation();
    dismissCatchUp();
  }

  // While the pill springs wider, the new label's end fades at the pill's edge instead of being cut
  // or ending in an ellipsis, so the pill only grows into it; the fade is never wider than what is
  // still hidden, so it is gone as the last letter fits. At rest, a thread too narrow still shortens
  // it with an ellipsis.
  function fadeLabelWhileGrowing(pill: Element, spring: Animation) {
    const spans = Array.from(pill.querySelectorAll("span"));
    let frame = 0;

    catch_up_spring = spring;

    for (const span of spans) span.style.textOverflow = "clip";

    function fadeEnds() {
      for (const span of spans) {
        const hidden = Math.min(LABEL_FADE_PX, span.scrollWidth - span.clientWidth);

        span.style.maskImage =
          hidden > 0 ? `linear-gradient(to left, transparent, black ${hidden}px)` : "";
      }

      frame = requestAnimationFrame(fadeEnds);
    }

    function restore() {
      cancelAnimationFrame(frame);

      // A newer morph cancelled this one and restores the label when it lands.
      if (catch_up_spring !== spring) return;

      catch_up_spring = null;

      for (const span of spans) {
        span.style.textOverflow = "";
        span.style.maskImage = "";
      }
    }

    fadeEnds();
    spring.finished.then(restore, restore);
  }

  $effect.pre(() => {
    void catch_up_label;

    catch_up_width_before = untrack(
      () => catch_up_element?.firstElementChild?.getBoundingClientRect().width ?? null
    );
  });

  // The pill is the wrapper's first child: the outline button, or the group holding a ×.
  $effect(() => {
    void catch_up_label;

    const pill = untrack(() => catch_up_element?.firstElementChild);

    if (!(pill instanceof HTMLElement) || catch_up_width_before === null) return;

    const spring = motionMorph(pill, catch_up_width_before);

    if (spring) fadeLabelWhileGrowing(pill, spring);
  });

  // Setting isFollowing from outside (a send, a new topic) returns the thread to its end.
  $effect(() => {
    if (!isFollowing || !element) return;

    untrack(() => scrollToBottom());
  });
</script>

<div class={merge("relative min-h-0", classes)}>
  <div
    bind:this={element}
    role="region"
    aria-label={ariaLabel}
    class={merge(
      "h-full overflow-y-auto overscroll-contain",
      // Off while following, as every glide to the end does, or armed for one: the browser would
      // otherwise hold the content in view still and skip straight past the glide.
      isFollowing || is_glide_armed ? "[overflow-anchor:none]" : ""
    )}
  >
    <div bind:this={content} class={merge("min-w-0 p-4", dock ? "pb-16" : "", contentClass)}>
      {@render children()}
      <!-- Room below the newest message for a jump's pill, which shows at the end too. An element
      rather than padding: the content's size grows, so a thread at its end follows it down. -->
      {#if has_jump_room}<div class="h-10" aria-hidden="true" data-chat-jump-room></div>{/if}
    </div>
  </div>

  {#if dock}
    <!-- The app's Dock, with the catch-up as its first segment while the newest is out of view. -->
    <Dock aria-label="Conversation controls">
      {#if is_catch_up_visible}
        <DockSegment key={catch_up_label}>
          <span data-chat-catch-up class="flex items-center">
            <Button
              class="shrink-0 rounded-full whitespace-nowrap"
              theme="ghost"
              size="small"
              icon={CatchUpIcon}
              label={catch_up_label}
              onclick={jump ? jump.onclick : catchUp}
              onkeydown={dismissOnEscape}
            />
            {#if dismissJump}
              <Button
                class="shrink-0 rounded-full"
                theme="ghost"
                size="small"
                icon={X}
                aria-label="Dismiss"
                onclick={dismissCatchUp}
                onkeydown={dismissOnEscape}
              />
            {/if}
          </span>
        </DockSegment>
      {/if}
      {@render dock()}
    </Dock>
  {:else if is_catch_up_visible}
    <!-- Outside the scroll container, so it stays put while the transcript moves under it. -->
    <div
      class={merge(
        "pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center pb-2",
        dismissJump ? "px-4" : ""
      )}
    >
      <!-- It rises in from the edge it sits on and drops away quickly once it is not needed. With a
      ×, a thread too narrow for the label shortens it with an ellipsis, so the × stays in view. -->
      <div
        bind:this={catch_up_element}
        data-chat-catch-up
        class={merge("relative origin-bottom", dismissJump ? "max-w-full min-w-0" : "")}
        in:motionScale={{ spring: "snappy", y: 12 }}
        out:motionFly={{ duration: "quick", y: 8 }}
      >
        {#if dismissJump}
          <!-- The pill's look on a group of two ghost buttons, the label's and the ×, inside its
          ring. Its tint covers the whole pill over the label and glides to the × alone over the ×;
          each button keeps its own focus ring. -->
          <div
            role="group"
            class="pointer-events-auto relative flex h-8 max-w-full min-w-0 items-center overflow-hidden rounded-full bg-background-100 p-px shadow-lg ring-1 ring-gray-alpha-400 ring-inset"
            onpointerleave={hidePillTint}
            {@attach () => hidePillTint}
          >
            <div
              aria-hidden="true"
              data-chat-catch-up-tint
              class={[
                "pointer-events-none absolute top-px bottom-px left-0 rounded-full bg-hover transition-opacity duration-[var(--motion-duration-quick)] ease-[var(--motion-ease-out)]",
                {
                  "opacity-0": !pill_hover.is_visible,
                  "pill-hover-sliding": pill_hover.is_sliding
                }
              ]}
              style:transform="translateX({pill_hover.left}px)"
              style:width="{pill_hover.width}px"
            ></div>
            <Button
              theme="ghost"
              size="small"
              icon={CatchUpIcon}
              label={catch_up_label}
              class="h-full min-w-0 overflow-hidden rounded-full pr-1 whitespace-nowrap hover:bg-transparent"
              onclick={jump ? jump.onclick : catchUp}
              onkeydown={dismissOnEscape}
              onpointerenter={(event) => tintWholePill(event.currentTarget)}
            />
            <Button
              theme="ghost"
              size="small"
              icon={X}
              aria-label="Dismiss"
              class="h-full w-[30px] min-w-[30px] shrink-0 rounded-full hover:bg-transparent"
              onclick={dismissCatchUp}
              onkeydown={dismissOnEscape}
              onpointerenter={(event) => tintPill(event.currentTarget, event.currentTarget)}
            />
          </div>
        {:else}
          <!-- The outline Button as a pill on the page's own solid color, following light and
          dark, with a Dock's ring and shadow, as both float over the transcript. Its hover is the
          usual tint mixed into that color, not laid over it: the outline
          theme's see-through hover would show the transcript under the pill. It keeps its size
          under the pointer, as the pill with a × does. -->
          <Button
            theme="outline"
            size="small"
            icon={CatchUpIcon}
            label={catch_up_label}
            class="pointer-events-auto h-8 shrink-0 overflow-hidden rounded-full bg-background-100 whitespace-nowrap shadow-lg ring-gray-alpha-400 [--tg-hover-scale:1] hover:bg-[color-mix(in_srgb,hsla(var(--gray-1000-hsla)/1)_6%,var(--background-100))]"
            onclick={jump ? jump.onclick : catchUp}
            onkeydown={dismissOnEscape}
          />
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  /* The pill's tint glides to the part under the pointer on the snappy spring, as a menu's hover
     does, and lands at once under reduced motion. */
  .pill-hover-sliding {
    transition-property: opacity, transform, width;
    transition-duration:
      var(--motion-duration-quick), var(--motion-glide-duration), var(--motion-glide-duration);
    transition-timing-function:
      var(--motion-ease-out), var(--motion-spring-snappy), var(--motion-spring-snappy);
  }
</style>
