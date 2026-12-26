<!-- <script lang="ts">
  import { Accordion } from "../../index.js";
  import type { Snippet } from "svelte";

  type Props = { isOpen?: boolean; title?: string; children?: Snippet };

  let { title = "", children, isOpen = $bindable(false) }: Props = $props();
</script>

<Accordion.Root bind:isOpen>
  <Accordion.Header>
    <h5>{title}</h5>
  </Accordion.Header>
  <Accordion.Body>
    {@render children?.()}
  </Accordion.Body>
</Accordion.Root> -->
