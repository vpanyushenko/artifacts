<script lang="ts">
  import { goto } from "$app/navigation";
  import { hideLoading, Select, showLoading } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { copyQueryUrl } from "../../utils/form.svelte.js";
  import { getContext } from "./context.svelte.js";
  import { createPageSizeQuery } from "./controlled.js";

  type Props = { id?: string; class?: string; options?: number[] };

  let { id, class: classes = "", options = [10, 25, 50, 100] }: Props = $props();

  const generated_id = $props.id();
  let component_id = $derived(id ?? generated_id);
  const context = getContext();

  // Local state mirrors `context.limit` so the Select binds to a settable value. When the user
  // picks a new limit we push it to the URL (or hand it to `onpage`) and drop both cursors — a
  // fresh limit invalidates any pre-existing cursor (different rows-per-page would land on a
  // different boundary).
  let value = $state(context.limit);
  $effect(() => {
    value = context.limit;
  });

  // Always include the active limit in the dropdown, even when it isn't one of the standard
  // page sizes, so the Select shows the current value instead of rendering blank.
  const select_options = $derived(
    options.includes(context.limit) ? options : [...options, context.limit].sort((a, b) => a - b)
  );
</script>

<Select
  id={component_id}
  aria-label="Rows per page"
  class={merge("w-fit", classes)}
  bind:value
  onchange={async () => {
    if (context.onpage) {
      context.onpage(createPageSizeQuery(value));
      return;
    }

    const loading_id = component_id;

    showLoading(loading_id);
    try {
      const url = copyQueryUrl();

      url.searchParams.set(context.limit_key, String(value));
      url.searchParams.delete(context.after_key);
      url.searchParams.delete(context.before_key);
      await goto(`${url.pathname}${url.search}${url.hash}`, {
        reset: false,
        invalidate: [context.depends]
      }).catch(() => {});
    } finally {
      hideLoading(loading_id);
    }
  }}
  options={select_options}
></Select>
