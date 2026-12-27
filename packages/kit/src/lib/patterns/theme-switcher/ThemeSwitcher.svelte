<script lang="ts">
  import { Check, Monitor, Moon, Sun } from "@lucide/svelte";
  import {
    app,
    Button,
    DropdownPopover,
    DropdownWrapper,
    hideDropdown,
    Menu,
    readThemeFamily,
    setTheme,
    showDropdown,
    TabsActive,
    TabsButton,
    TabsWrapper
  } from "../../index.js";

  /**
   * `menu` is an icon button showing the current choice, with the three choices in its dropdown.
   * `segmented` shows the three side by side, for a panel with room such as a mobile drawer.
   */
  type Props = {
    variant?: "menu" | "segmented";
    class?: string;
  };

  let { variant = "menu", class: classes = "" }: Props = $props();

  const componentId = $props.id();
  const dropdownId = `${componentId}-theme`;

  // Dark selects Dim, the theme a dark system setting already resolves to, so choosing Dark looks
  // the same as following the system on a dark device.
  const CHOICES = [
    { id: "system", label: "System", icon: Monitor, theme: "system" },
    { id: "light", label: "Light", icon: Sun, theme: "light" },
    { id: "dark", label: "Dark", icon: Moon, theme: "dim" }
  ];

  let choice = $state("system");
  let current = $derived(CHOICES.find((option) => option.id === choice) ?? CHOICES[0]);

  // The app's theme script applies the saved theme before paint; this only reflects it. Reading
  // app.theme re-runs it when the theme changes elsewhere, such as the ⇧⌘D shortcut.
  $effect(() => {
    void app.theme;
    choice = readThemeFamily();
  });

  function choose(option: (typeof CHOICES)[number]) {
    setTheme(option.theme);
    choice = option.id;
  }
</script>

{#if variant === "segmented"}
  <TabsWrapper
    activeId={`${componentId}-${choice}`}
    size="medium"
    class={classes}
    ariaLabel="Theme"
  >
    {#each CHOICES as option (option.id)}
      <TabsButton
        id={`${componentId}-${option.id}`}
        useIdAsLabel={false}
        aria-label={option.label}
        onclick={() => choose(option)}
      >
        <option.icon size={16} aria-hidden="true" />
      </TabsButton>
    {/each}
    <TabsActive />
  </TabsWrapper>
{:else}
  <DropdownWrapper id={dropdownId}>
    <Button
      icon={current.icon}
      theme="outline"
      class={classes}
      ariaLabel="Theme: {current.label}"
      aria-haspopup="menu"
      aria-expanded={app.dropdownId === dropdownId}
      onclick={() => {
        if (app.dropdownId) {
          hideDropdown();
        } else {
          showDropdown(dropdownId);
        }
      }}
    />
    <DropdownPopover role="presentation" horizontalAlign="right">
      <Menu aria-label="Theme">
        {#each CHOICES as option (option.id)}
          <Button
            align="left"
            theme="ghost"
            class="w-full"
            label={option.label}
            icon={option.icon}
            onclick={() => choose(option)}
          >
            {#if option.id === choice}
              <Check size={16} aria-hidden="true" /><span class="sr-only">(selected)</span>
            {/if}
          </Button>
        {/each}
      </Menu>
    </DropdownPopover>
  </DropdownWrapper>
{/if}
