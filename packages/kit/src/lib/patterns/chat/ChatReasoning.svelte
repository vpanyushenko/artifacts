<script lang="ts">
  import { merge } from "../../utils/css.js";

  type Props = {
    content: string;
    class?: string;
  };

  let { content, class: classes = "" }: Props = $props();
</script>

<div class={merge("border-l-2 border-gray-alpha-200 pl-3", classes)}>
  <p class="text-xs leading-relaxed whitespace-pre-wrap text-gray-900 italic">{content}</p>
</div>
