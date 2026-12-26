<script lang="ts">
  import { goto } from "$app/navigation";
  import { navigating } from "$app/state";
  import { Button, hideLoading, showLoading } from "../../index.js";
  import { copyQueryUrl } from "../../utils/form.svelte.js";
  import { getContext } from "./context.svelte.js";
  import { createPreviousPageQuery } from "./controlled.js";

  type Props = { id?: string; class?: string };

  let { id, class: classes = "" }: Props = $props();

  const generated_id = $props.id();
  let component_id = $derived(id ?? generated_id);
  const context = getContext();

  let isDisabled = $derived(
    context.prevCursor === null ||
      (navigating && navigating?.to?.url?.href !== navigating?.from?.url?.href)
  );
</script>

<Button
  id={component_id}
  class={classes}
  label="Previous"
  theme="outline"
  bind:isDisabled
  onclick={async () => {
    if (!context.prevCursor) return;
    if (context.onpage) {
      context.onpage(createPreviousPageQuery({ cursor: context.prevCursor, limit: context.limit }));
      return;
    }

    const loading_id = component_id;

    showLoading(loading_id);
    try {
      const url = copyQueryUrl();

      url.searchParams.set(context.before_key, context.prevCursor);
      url.searchParams.delete(context.after_key);
      await goto(`${url.pathname}${url.search}${url.hash}`, {
        reset: false,
        replace: false,
        invalidate: [context.depends]
      }).catch(() => {});
    } finally {
      hideLoading(loading_id);
    }
  }}
></Button>
