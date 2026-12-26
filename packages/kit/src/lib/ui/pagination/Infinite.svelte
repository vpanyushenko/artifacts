<script lang="ts">
  import { onDestroy, tick, untrack } from "svelte";
  import type { Attachment } from "svelte/attachments";
  import { Button, IconChevronDown } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { getContext } from "./context.svelte.js";
  import {
    createInfiniteRequestState,
    getPrefetchDistance,
    hasInfiniteRequestError,
    rejectInfiniteRequest,
    resetInfiniteRequestState,
    resolveInfiniteRequest,
    startInfiniteRequest
  } from "./infinite.js";
  import type { InfinitePaginationLoadMore } from "./types.d.ts";

  type Props = {
    onloadmore?: InfinitePaginationLoadMore;
    scrollRoot?: HTMLElement | null;
    prefetchRatio?: number;
    isLoading?: boolean;
    feedKey?: unknown;
    class?: string;
  };

  let {
    onloadmore,
    scrollRoot = null,
    prefetchRatio = 0.5,
    isLoading = false,
    feedKey = undefined,
    class: classes = ""
  }: Props = $props();

  const context = getContext();

  let request_state = $state.raw(createInfiniteRequestState(untrack(() => feedKey)));
  let request_controller = null as AbortController | null;

  let has_error = $derived(hasInfiniteRequestError(request_state, context.nextCursor));
  let is_busy = $derived(Boolean(request_state.activeRequest) || isLoading);

  function synchronizeFeed(next_feed_key: unknown) {
    const current_state = untrack(() => request_state);
    const next_state = resetInfiniteRequestState(current_state, next_feed_key);

    if (next_state === current_state) return;

    request_controller?.abort();
    request_controller = null;
    request_state = next_state;
  }

  $effect(() => {
    synchronizeFeed(feedKey);
  });

  onDestroy(() => request_controller?.abort());

  function getRootHeight(root: HTMLElement | null) {
    if (root) return root.clientHeight;

    return window.innerHeight || document.documentElement.clientHeight;
  }

  /**
   * Every readiness input is an attachment-factory argument. Cursor, callback readiness, request
   * lock, feed generation, root, ratio, and external loading changes therefore disconnect the old
   * observer before creating a new one. Each automatic page requires this new post-layout observer
   * result; a cached `isIntersecting` value is never reused to waterfall requests.
   */
  function createSentinelObserver(
    root: HTMLElement | null,
    prefetch_ratio: number,
    cursor: string | null,
    callback_ready: boolean,
    request_is_busy: boolean,
    feed_generation: number
  ): Attachment<HTMLElement> {
    return (element) => {
      if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") return;

      let active = true;
      let observer_revision = 0;
      let intersection_observer = null as IntersectionObserver | null;
      let resize_observer = null as ResizeObserver | null;

      function createIntersectionObserver() {
        if (!active) return;

        const revision = ++observer_revision;

        intersection_observer?.disconnect();

        const prefetch_distance = getPrefetchDistance(getRootHeight(root), prefetch_ratio);

        intersection_observer = new IntersectionObserver(
          (entries) => {
            // One callback can carry several crossings, out and back in; the newest one is now.
            const entry = entries[entries.length - 1];

            if (
              !active ||
              revision !== observer_revision ||
              !entry?.isIntersecting ||
              !cursor ||
              !callback_ready ||
              request_is_busy ||
              feed_generation !== request_state.generation ||
              cursor !== context.nextCursor ||
              has_error
            ) {
              return;
            }

            void requestNextPage(false);
          },
          {
            root,
            rootMargin: `0px 0px ${prefetch_distance}px 0px`,
            threshold: 0
          }
        );

        intersection_observer.observe(element);
      }

      createIntersectionObserver();

      if (root && typeof ResizeObserver !== "undefined") {
        resize_observer = new ResizeObserver(createIntersectionObserver);
        resize_observer.observe(root);
      } else {
        window.addEventListener("resize", createIntersectionObserver);
      }

      return () => {
        active = false;
        observer_revision += 1;
        intersection_observer?.disconnect();
        resize_observer?.disconnect();
        window.removeEventListener("resize", createIntersectionObserver);
      };
    };
  }

  async function requestNextPage(allow_retry: boolean) {
    synchronizeFeed(feedKey);

    const cursor = context.nextCursor;
    const load_more = onloadmore;

    if (!cursor || !load_more || is_busy || (has_error && !allow_retry)) return;

    const started = startInfiniteRequest(request_state, cursor);

    if (!started.request) return;

    request_state = started.state;

    const request = started.request;
    const controller = new AbortController();

    request_controller = controller;

    try {
      await load_more(cursor, { signal: controller.signal, feedKey: request_state.feedKey });
      await tick();
      synchronizeFeed(feedKey);
      request_state = resolveInfiniteRequest(request_state, request, context.nextCursor).state;
    } catch {
      synchronizeFeed(feedKey);
      request_state = rejectInfiniteRequest(request_state, request).state;
    } finally {
      if (request_controller === controller) request_controller = null;
    }
  }
</script>

<div class={merge("flex w-full flex-col items-center gap-2", classes)}>
  {#if context.nextCursor}
    <Button
      label={has_error ? "Retry loading more" : "Load more"}
      icon={has_error ? "refresh" : IconChevronDown}
      theme="outline"
      isLoading={is_busy}
      isDisabled={!onloadmore}
      onclick={() => requestNextPage(true)}
    />
  {/if}

  <span class="sr-only" role="status" aria-live="polite">{request_state.statusMessage}</span>
  <span
    data-tg-pagination-infinite-sentinel
    class="pointer-events-none h-px w-full"
    aria-hidden="true"
    {@attach createSentinelObserver(
      scrollRoot,
      prefetchRatio,
      context.nextCursor,
      Boolean(onloadmore),
      is_busy,
      request_state.generation
    )}
  ></span>
</div>
