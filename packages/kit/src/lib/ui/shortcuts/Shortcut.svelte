<script lang="ts">
  import { getShortcutLayer } from "./shortcut-layer.js";
  import { registerShortcut } from "./shortcuts.svelte.js";

  /**
   * Declarative escape hatch: registers a keybinding for its whole mount lifetime and unregisters on
   * destroy, for shortcuts that are not tied to a visible SidebarItem/Button/Filter. Without `keys`
   * it registers a command the palette lists and runs, such as a dialog's Duplicate. Placed inside a
   * Modal, a Drawer or a layout sidebar it belongs to that layer, acting while it is on top, as a
   * narrow window's sheet is. Renders nothing.
   *
   * Loop-safety: registration is write-only. The effect reads only its own props (never reactive
   * registry state) and returns the disposer, so `registerShortcut` -> `notify()` cannot
   * re-invalidate this effect. See CommandPalette for the mirrored subscribe-side pattern.
   */
  type Props = {
    keys?: string;
    action?: () => void;
    description?: string;
    group?: string;
    href?: string;
    enabled?: boolean;
    isGlobal?: boolean;
  };

  let {
    keys = undefined,
    action = undefined,
    description = undefined,
    group = undefined,
    href = undefined,
    enabled = true,
    isGlobal = false
  }: Props = $props();

  const getLayerElement = getShortcutLayer();

  // Stable wrapper so a fresh inline `action` identity on each render does not re-register.
  function run() {
    action?.();
  }

  // Read by the registry each time it decides, so turning off and on keeps the command's place in
  // the palette instead of registering it again at the end.
  function isEnabled() {
    return enabled;
  }

  $effect(() => {
    if (keys) {
      return registerShortcut({
        keys,
        description,
        group,
        href,
        isGlobal,
        enabled: isEnabled,
        getElement: getLayerElement,
        action: run
      });
    }

    // A command without keys needs a name to be listed by.
    if (!description) return;

    return registerShortcut({
      description,
      group,
      href,
      isGlobal,
      enabled: isEnabled,
      getElement: getLayerElement,
      action: run
    });
  });
</script>
