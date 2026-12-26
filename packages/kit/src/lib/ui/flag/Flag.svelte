<script lang="ts">
  import { Globe } from "@lucide/svelte";
  import { merge } from "../../utils/css.js";
  import { Tooltip } from "../tooltip/index.js";
  import { FLAG_URLS } from "./flag-urls.js";

  type Props = {
    /** Two-letter ISO 3166 country code. Null or an unknown code shows a muted globe. */
    country: string | null | undefined;
    /** Default is `"small"` */
    size?: "small" | "medium";
    class?: string;
  };

  let { country, size = "small", class: classes = "" }: Props = $props();

  const REGION_NAMES = new Intl.DisplayNames(["en"], { type: "region" });
  const SIZES = { small: "h-4 w-4", medium: "h-5 w-5" };

  let code = $derived(country?.toUpperCase() ?? "");
  let url = $derived(FLAG_URLS[code]);
  let label = $derived(url ? (REGION_NAMES.of(code) ?? code) : "Country unknown");
</script>

<!-- Always renders something the same size, so a column of flags stays aligned when one is unknown. -->
<span class={merge("inline-flex shrink-0", classes)}>
  <Tooltip {label}>
    {#if url}
      <img
        src={url}
        alt={label}
        class="block rounded-full ring-1 ring-gray-alpha-200 {SIZES[size]}"
      />
    {:else}
      <Globe class="text-gray-700 {SIZES[size]}" aria-label={label} />
    {/if}
  </Tooltip>
</span>
