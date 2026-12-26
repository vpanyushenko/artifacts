<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import {
    Button,
    Card,
    CardHeader,
    Drawer,
    DrawerBody,
    DrawerFooter,
    DrawerHeader,
    findShortcutConflict,
    formatShortcut,
    isBrowserReserved,
    KeyboardShortcut,
    listShortcuts,
    resetShortcutKeys,
    setShortcutKeys,
    showToast,
    subscribeToShortcuts,
    Table,
    TableBody,
    TableCell,
    TableHeader,
    TableHeaderCell,
    TableRow
  } from "../../index.js";
  import { merge } from "../../utils/css.js";

  type Props = {
    class?: string;
  };

  let { class: classes = "" }: Props = $props();

  type ShortcutRow = ReturnType<typeof listShortcuts>[number];

  // How long the first of two plain keys waits for the second.
  const SEQUENCE_WAIT_MS = 1000;

  let shortcuts: ShortcutRow[] = $state(listShortcuts());
  let is_drawer_open = $state(false);
  let editing = $state<ShortcutRow | null>(null);
  let recorded_keys = $state("");
  let pending_key = $state("");
  let refusal = $state("");
  let pending_timer: ReturnType<typeof setTimeout> | undefined;

  const groups = $derived([...new Set(shortcuts.map((shortcut) => shortcut.group))]);
  // Read again whenever the registry changes, as when another tab takes the keys.
  const conflict = $derived.by(() => {
    shortcuts;

    return editing && recorded_keys
      ? findShortcutConflict(editing.defaultKeys, recorded_keys)
      : null;
  });
  const is_save_disabled = $derived(
    Boolean(conflict) || Boolean(refusal) || Boolean(pending_key) || !recorded_keys
  );

  onMount(() =>
    subscribeToShortcuts(() => {
      shortcuts = listShortcuts();
    })
  );

  onDestroy(clearPendingKey);

  // A key waiting for its second never lands after the drawer closes.
  $effect(() => {
    if (!is_drawer_open) clearPendingKey();
  });

  function clearPendingKey() {
    clearTimeout(pending_timer);
    pending_key = "";
  }

  function openEditor(shortcut: ShortcutRow) {
    clearPendingKey();
    editing = shortcut;
    recorded_keys = shortcut.keys;
    refusal = "";
    is_drawer_open = true;
  }

  function readKey(event: KeyboardEvent) {
    if (event.key === " ") return "space";

    return event.key.toLowerCase();
  }

  function record(event: KeyboardEvent) {
    if (["Tab", "Shift", "Control", "Alt", "Meta"].includes(event.key)) return;

    event.preventDefault();
    event.stopPropagation();
    clearTimeout(pending_timer);
    refusal = "";

    const key = readKey(event);

    if (event.metaKey || event.ctrlKey) {
      // The keys pressed, as pressed: kept in this browser, so they never mean another platform's.
      const modifiers = [
        event.ctrlKey ? "ctrl" : "",
        event.metaKey ? "meta" : "",
        event.altKey ? "alt" : "",
        event.shiftKey ? "shift" : ""
      ].filter(Boolean);

      const keys = [...modifiers, key].join("+");

      pending_key = "";

      if (isBrowserReserved({ keys })) {
        refusal = `Your browser keeps ${formatShortcut(keys)} for itself.`;
        return;
      }

      recorded_keys = keys;
      return;
    }

    // Held down, a shortcut takes one press, so never a key on its own or a sequence.
    if (editing?.isHeld) {
      pending_key = "";
      refusal = "This shortcut is held down, so hold ⌘ or ⌃ with a key.";
      return;
    }

    if (pending_key) {
      recorded_keys = `${pending_key} ${key}`;
      pending_key = "";
      return;
    }

    pending_key = key;
    pending_timer = setTimeout(() => {
      pending_key = "";
      refusal = "Add a second key, or hold ⌘ or ⌃ with it.";
    }, SEQUENCE_WAIT_MS);
  }

  function save() {
    if (!editing || is_save_disabled) return;

    clearPendingKey();

    if (recorded_keys === editing.defaultKeys) {
      resetShortcutKeys(editing.defaultKeys);
    } else if (!setShortcutKeys(editing.defaultKeys, recorded_keys)) {
      refusal = "This shortcut is held down, so hold ⌘ or ⌃ with a key.";
      return;
    }

    showToast(`${editing.description} saved`);
    is_drawer_open = false;
  }
</script>

<div class={merge("flex flex-col gap-6", classes)}>
  {#each groups as group (group)}
    <Card>
      <CardHeader title={group} />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell width="fill"><p>Action</p></TableHeaderCell>
            <TableHeaderCell align="right" width="content"><p>Shortcut</p></TableHeaderCell>
            <TableHeaderCell align="right" width="content" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each shortcuts.filter((shortcut) => shortcut.group === group) as shortcut (shortcut.defaultKeys)}
            <TableRow>
              <TableCell>
                <p>{shortcut.description}</p>
                {#if shortcut.isChanged}
                  <p class="caption flex items-center gap-1">
                    Default
                    <KeyboardShortcut
                      keys={shortcut.defaultKeys}
                      size="small"
                      hideOnTouch={false}
                    />
                  </p>
                {/if}
              </TableCell>
              <TableCell align="right" width="content">
                <KeyboardShortcut keys={shortcut.keys} hideOnTouch={false} />
              </TableCell>
              <TableCell align="right" width="content">
                <Button
                  label="Change"
                  size="small"
                  theme="outline"
                  onclick={() => openEditor(shortcut)}
                />
              </TableCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </Card>
  {/each}
</div>

<Drawer bind:isOpen={is_drawer_open} ariaLabel="Change shortcut">
  <DrawerHeader>
    <div class="flex w-full items-center justify-between">
      <h4>Change shortcut</h4>
      <Button
        icon="close"
        theme="outline"
        aria-label="Close"
        onclick={() => (is_drawer_open = false)}
      />
    </div>
  </DrawerHeader>

  <DrawerBody>
    {#if editing}
      <div class="space-y-4">
        <div>
          <p class="text-sm font-medium text-gray-1000">{editing.description}</p>
          <p class="caption">Hold ⌘ or ⌃ with a key, or press two keys one after the other.</p>
        </div>

        <button
          type="button"
          class={[
            "flex h-16 w-full items-center justify-center rounded-md border bg-background-100 text-sm",
            conflict || refusal ? "border-red-700" : "border-gray-alpha-400"
          ]}
          onkeydown={record}
          aria-label="Press the new keys"
        >
          {#if pending_key}
            <span class="flex items-center gap-1.5 text-gray-900">
              <KeyboardShortcut keys={pending_key} hideOnTouch={false} />
              then…
            </span>
          {:else if recorded_keys}
            <KeyboardShortcut keys={recorded_keys} hideOnTouch={false} />
          {:else}
            <span class="text-gray-700">Press the new keys</span>
          {/if}
        </button>

        {#if conflict}
          <p class="text-sm text-red-900">Already used by {conflict}</p>
        {:else if refusal}
          <p class="text-sm text-red-900">{refusal}</p>
        {/if}

        {#if recorded_keys !== editing.defaultKeys}
          <Button
            label="Reset to default"
            size="small"
            theme="outline"
            onclick={() => {
              clearPendingKey();
              refusal = "";

              if (editing) recorded_keys = editing.defaultKeys;
            }}
          />
        {/if}
      </div>
    {/if}
  </DrawerBody>

  <DrawerFooter>
    <Button label="Save shortcut" class="w-full" isDisabled={is_save_disabled} onclick={save} />
  </DrawerFooter>
</Drawer>
