<script lang="ts">
  import { on } from "svelte/events";
  import { merge } from "../../utils/css.js";
  import { formatNumberLong } from "../../utils/formatters.js";
  import ChipTooltip from "../input/ChipTooltip.svelte";
  import { getShortcutHintWarmth } from "../shortcuts/shortcut-hint.svelte.js";
  import {
    Table,
    TableBody,
    TableCell,
    TableHeader,
    TableHeaderCell,
    TableRow
  } from "../table/index.js";
  import { parseCsv, readCsvColumnAligns } from "./csv.js";
  import type { CsvDelimiter } from "./csv.js";

  type Props = {
    /** The file's text. */
    text: string;
    /** Whether the first record names the columns; without one, every record is a row. */
    hasHeader?: boolean;
    /** The fields' separator; the one the file's first records split most evenly by if absent. */
    delimiter?: CsvDelimiter;
    /** The most rows shown, with how many there are in all below them. */
    limit?: number;
    class?: string;
  };

  let {
    text,
    hasHeader = true,
    delimiter = undefined,
    limit = 100,
    class: classes = ""
  }: Props = $props();

  const generated_id = $props.id();

  let table = $derived(parseCsv(text, { delimiter, limit: limit + (hasHeader ? 1 : 0) }));
  let header = $derived(hasHeader ? (table.rows[0] ?? null) : null);
  let rows = $derived(hasHeader ? table.rows.slice(1) : table.rows);
  let row_count = $derived(Math.max(0, table.record_count - (hasHeader ? 1 : 0)));
  let column_count = $derived(Math.max(header?.length ?? 0, ...rows.map((row) => row.length), 0));
  let aligns = $derived(readCsvColumnAligns(rows, column_count, table.delimiter));
  let columns = $derived(Array.from({ length: column_count }, (_, column) => column));

  let problem = $derived.by(() => {
    if (table.error?.reason === "unclosed_quote") {
      return `This file can't be shown as a table: the quoted value that opens on line ${table.error.line} never closes.`;
    }

    if (table.error) {
      return `This file can't be shown as a table: line ${table.error.line} has text after a closing quote.`;
    }

    return table.record_count === 0 ? "This file is empty." : null;
  });

  // The value under the pointer that its column cuts short shows whole in Kit's tooltip, one for
  // the whole table: after the wait every Kit tooltip shares on the first, then at once while the
  // pointer moves between values. A value shown whole never repeats itself.
  const tip_anchor_id = `${generated_id}-value-tip`;
  const hint_warmth = getShortcutHintWarmth();
  let value_tip = $state({ label: "", is_showing: false });
  let tip_value: HTMLElement | null = null;
  let tip_timer: ReturnType<typeof setTimeout> | undefined;

  function showValueTip(value: HTMLElement | null) {
    if (value === tip_value) return;

    hideValueTip();

    if (!value || value.scrollWidth - value.clientWidth <= 1) return;

    tip_value = value;
    tip_timer = setTimeout(() => {
      hint_warmth.markShown();
      value.id = tip_anchor_id;
      value_tip = { label: value.textContent ?? "", is_showing: true };
    }, hint_warmth.resolveDelayMs(performance.now()));
  }

  function hideValueTip() {
    clearTimeout(tip_timer);

    if (!tip_value) return;

    hint_warmth.markLeft(performance.now());

    if (tip_value.id === tip_anchor_id) tip_value.removeAttribute("id");

    tip_value = null;
    value_tip.is_showing = false;
  }

  function listenToValues(node: HTMLElement) {
    const stop_over = on(node, "pointerover", (event) => {
      if (event.pointerType === "touch") return;

      const value =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>("[data-csv-value]")
          : null;

      showValueTip(value && node.contains(value) ? value : null);
    });

    const stop_leave = on(node, "pointerleave", hideValueTip);

    return () => {
      stop_over();
      stop_leave();
      hideValueTip();
    };
  }
</script>

<div
  {@attach listenToValues}
  class={merge("overflow-hidden rounded-lg bg-background-100 ring-1 ring-gray-alpha-300", classes)}
  data-csv-viewer
>
  {#if problem}
    <p class="p-4 text-sm text-gray-900" data-csv-problem>{problem}</p>
  {:else}
    <!-- Another file is another table: its columns line up afresh, none kept from the last. -->
    {#key table}
      <Table>
        {#if header}
          <TableHeader>
            {#each columns as column (column)}
              <TableHeaderCell align={aligns[column]}>
                <span class="block max-w-[16rem] truncate font-medium" data-csv-value
                  >{header[column] ?? ""}</span
                >
              </TableHeaderCell>
            {/each}
          </TableHeader>
        {/if}
        <TableBody>
          {#each rows as row, row_index (row_index)}
            <TableRow>
              {#each columns as column (column)}
                <TableCell align={aligns[column]} class="py-2">
                  <span
                    class={[
                      "block max-w-[16rem] truncate",
                      aligns[column] === "right" && "tabular-nums"
                    ]}
                    data-csv-value>{row[column] ?? ""}</span
                  >
                </TableCell>
              {/each}
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    {/key}
    {#if rows.length === 0}
      <p class="border-t border-gray-alpha-300 px-4 py-3 text-sm text-gray-700" data-csv-count>
        No rows under the header.
      </p>
    {:else if row_count > rows.length}
      <p class="border-t border-gray-alpha-300 px-4 py-2 text-xs text-gray-700" data-csv-count>
        Showing {formatNumberLong(rows.length)} of {formatNumberLong(row_count)} rows
      </p>
    {/if}
  {/if}
  <ChipTooltip
    anchorId={tip_anchor_id}
    label={value_tip.label}
    isShowing={value_tip.is_showing}
    class="max-w-sm break-words whitespace-normal"
  />
</div>
