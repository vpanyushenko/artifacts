/**
 * Resolve the Button loading lifecycle for one navigation-state change.
 *
 * @param {{
 *   is_navigating: boolean;
 *   is_loading: boolean;
 *   was_loading_before_nav: boolean;
 * }} state
 */
export function resolveNavigationLoading({ is_navigating, is_loading, was_loading_before_nav }) {
  if (is_navigating) {
    return {
      was_loading_before_nav: was_loading_before_nav || is_loading,
      clear_loading: false
    };
  }

  if (was_loading_before_nav) {
    return {
      was_loading_before_nav: false,
      clear_loading: is_loading
    };
  }

  return {
    was_loading_before_nav: false,
    clear_loading: false
  };
}
