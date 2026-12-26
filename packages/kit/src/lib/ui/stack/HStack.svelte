<script lang="ts">
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";

  /**
   * A horizontal stack, sized by its content.
   *
   * The `data-tg-hstack` marker lets a CardFooter style the stack it renders directly as its action
   * row (see the footer rules in app.css). The stack itself stays a plain row wherever else it is
   * used, and carries no lifecycle of its own.
   */
  type Props = { class?: string; children?: Snippet };

  let { class: classes = "", children, ...props }: Props = $props();
</script>

<div data-tg-hstack class={merge("flex flex-row items-center gap-2", classes)} {...props}>
  {@render children?.()}
</div>
