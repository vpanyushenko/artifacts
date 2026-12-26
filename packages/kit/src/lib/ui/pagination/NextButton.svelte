<script lang="ts">
  import { goto } from "$app/navigation";
  import { navigating } from "$app/state";
  import { Button, hideLoading, showLoading } from "../../index.js";
  import { copyQueryUrl } from "../../utils/form.svelte.js";
  import { getContext } from "./context.svelte.js";
  import { createNextPageQuery } from "./controlled.js";

  type Props = { id?: string; class?: string };

  let { id, class: classes = "" }: Props = $props();

  const generated_id = $props.id();
  let component_id = $derived(id ?? generated_id);
  const context = getContext();

  let isDisabled = $derived(
    context.nextCursor === null ||
      (navigating && navigating?.to?.url?.href !== navigating?.from?.url?.href)
  );
</script>

<Button
  id={component_id}
  class={classes}
  label="Next"
  theme="outline"
  bind:isDisabled
  onclick={async () => {
    if (!context.nextCursor) return;
    if (context.onpage) {
      context.onpage(createNextPageQuery({ cursor: context.nextCursor, limit: context.limit }));
      return;
    }

    const loading_id = component_id;

    showLoading(loading_id);
    try {
      const url = copyQueryUrl();

      url.searchParams.set(context.after_key, context.nextCursor);
      url.searchParams.delete(context.before_key);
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
