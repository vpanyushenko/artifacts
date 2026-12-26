<script lang="ts">
  import type {
    InfinitePaginationLoadMore,
    Pagination as PaginationDetails,
    PaginationPageChange
  } from "#lib/ui/pagination/types.d.ts";
  import {
    HStack,
    PaginationInfinite,
    PaginationLabel,
    PaginationLimits,
    PaginationNext,
    PaginationPrev,
    PaginationWrapper
  } from "../../index.js";

  type Props = {
    pagination?: PaginationDetails | null;
    total?: number;
    isLoading?: boolean;
    depends?: `${string}:${string}`;
    limitOptions?: number[];
    mode?: "controls" | "infinite";
    onpage?: PaginationPageChange;
    onloadmore?: InfinitePaginationLoadMore;
    scrollRoot?: HTMLElement | null;
    prefetchRatio?: number;
    feedKey?: unknown;
  };

  let {
    pagination = null,
    total,
    isLoading = false,
    depends = "page:load",
    limitOptions = [25, 50, 100, 200],
    mode = "controls",
    onpage = undefined,
    onloadmore,
    scrollRoot = null,
    prefetchRatio = 0.5,
    feedKey = undefined
  }: Props = $props();

  // For pages that just want "Showing N total" (no API pagination object), we accept a `total`
  // shortcut and synthesize a static UI envelope locally for a fully-enumerated set.
  let effective = $derived(
    pagination ??
      (typeof total === "number"
        ? {
            object: "pagination" as const,
            limit: total,
            count: total,
            offset: 0,
            sort: "desc" as const,
            nextCursor: null,
            prevCursor: null,
            total
          }
        : null)
  );

  // Hide the buttons + limits picker when the response shape says there's nothing to navigate.
  let has_navigation = $derived(
    effective !== null && (effective.nextCursor !== null || effective.prevCursor !== null)
  );
</script>

<PaginationWrapper pagination={effective} {depends} {onpage}>
  {#if effective && mode === "infinite"}
    <PaginationInfinite {onloadmore} {scrollRoot} {prefetchRatio} {isLoading} {feedKey} />
  {:else if isLoading}
    <span class="font-medium text-gray-1000">Loading...</span>
  {:else if effective}
    {#if mode === "controls"}
      <div class="space-x-2 flex flex-row items-center">
        {#if has_navigation}
          <div>
            <PaginationLimits options={limitOptions}></PaginationLimits>
          </div>
        {/if}
        <PaginationLabel></PaginationLabel>
      </div>
      {#if has_navigation}
        <HStack>
          <PaginationPrev></PaginationPrev>
          <PaginationNext></PaginationNext>
        </HStack>
      {/if}
    {/if}
  {/if}
</PaginationWrapper>
