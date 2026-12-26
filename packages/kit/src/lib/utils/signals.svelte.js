export function createStore() {
  /** @type {string} */
  let title = $state("");
  /** @type {string | null} */
  let dropdown_id = $state("");
  /** @type {string | null} */
  let modal_id = $state("");
  /** @type {string[]} */
  let loading = $state([]);
  /**
   * @type {{
   *   id: string;
   *   text: string;
   *   caption: string | null;
   *   durationMs: number;
   *   type: string;
   *   layout: string;
   * }[]}
   */
  let toasts = $state([]);
  /** @type {string} */
  let drawer_id = $state("");
  /** @type {boolean} */
  let is_mobile = $state(false);
  /** @type {boolean} */
  let is_touch = $state(false);
  /** @type {"sm" | "md" | "lg" | "xl" | "2xl"} */
  let width = $state("lg");
  /** @type {boolean} */
  let show_sidebar = $state(false);
  /** @type {boolean} */
  let has_sidebar = $state(false);
  /** @type {boolean} */
  let show_right_sidebar = $state(false);
  /** @type {boolean} */
  let has_right_sidebar = $state(false);
  /** @type {boolean} */
  let is_header_hidden = $state(false);
  /** @type {boolean} */
  let dark_mode = $state(false);
  /** @type {string} */
  let theme = $state("dim");
  /** @type {boolean} */
  let show_command_palette = $state(false);
  /** @type {string} */
  let chart_time_iso_sync = $state("");

  return {
    get title() {
      return title;
    },
    set title(value) {
      title = value;
    },
    get dropdownId() {
      return dropdown_id;
    },
    set dropdownId(value) {
      dropdown_id = value;
    },
    get modalId() {
      return modal_id;
    },
    set modalId(value) {
      modal_id = value;
    },
    get loading() {
      return loading;
    },
    set loading(value) {
      loading = value;
    },
    get toasts() {
      return toasts;
    },
    set toasts(value) {
      toasts = value;
    },
    get drawerId() {
      return drawer_id;
    },
    set drawerId(value) {
      drawer_id = value;
    },
    get isMobile() {
      return is_mobile;
    },
    set isMobile(value) {
      is_mobile = value;
    },
    get isTouch() {
      return is_touch;
    },
    set isTouch(value) {
      is_touch = value;
    },
    get width() {
      return width;
    },
    set width(value) {
      width = value;
    },
    get showSidebar() {
      return show_sidebar;
    },
    set showSidebar(value) {
      show_sidebar = value;
    },
    get hasSidebar() {
      return has_sidebar;
    },
    set hasSidebar(value) {
      has_sidebar = value;
    },
    get showRightSidebar() {
      return show_right_sidebar;
    },
    set showRightSidebar(value) {
      show_right_sidebar = value;
    },
    get hasRightSidebar() {
      return has_right_sidebar;
    },
    set hasRightSidebar(value) {
      has_right_sidebar = value;
    },
    get isHeaderHidden() {
      return is_header_hidden;
    },
    set isHeaderHidden(value) {
      is_header_hidden = value;
    },
    get darkMode() {
      return dark_mode;
    },
    set darkMode(value) {
      dark_mode = value;
    },
    get theme() {
      return theme;
    },
    set theme(value) {
      theme = value;
    },
    get showCommandPalette() {
      return show_command_palette;
    },
    set showCommandPalette(value) {
      show_command_palette = value;
    },
    get chartTimeIsoSync() {
      return chart_time_iso_sync;
    },
    set chartTimeIsoSync(value) {
      chart_time_iso_sync = value;
    }
  };
}

export const app = createStore();
