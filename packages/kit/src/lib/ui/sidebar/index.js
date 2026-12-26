export { default as Sidebar } from "./SidebarWrapper.svelte";
export { default as SidebarSection } from "./Section.svelte";
export { default as SidebarItem } from "./Item.svelte";
// The rule SidebarItem highlights by, exported so consumers that need to resolve the same "which
// section is this path in" question answer it identically instead of reimplementing the match.
export { computeActiveHref } from "./context.svelte.js";
