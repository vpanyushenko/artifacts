import { browser } from "$app/env";
import { goto, invalidate } from "$app/navigation";
import { navigating, page } from "$app/state";

/**
 * Merges a target object into a source object with special handling for Date objects
 *
 * @param {Record<string, any>} source - The object to merge into
 * @param {Record<string, any>} target - The new object to add into this one
 * @returns {Record<string, any>}
 */
export const deepMergeObjects = (source, target) => {
  if (!source) source = {};
  if (!target) target = {};

  // Handle the case where source is a Date
  if (source instanceof Date) {
    return new Date(source);
  }

  for (const [key, val] of Object.entries(source)) {
    if (val !== null && typeof val === "object") {
      // Special handling for Date objects
      if (val instanceof Date) {
        target[key] = new Date(val);
      } else {
        if (target[key] === undefined) {
          target[key] = Array.isArray(val) ? [] : {};
        }

        deepMergeObjects(val, target[key]);
      }
    } else {
      target[key] = val;
    }
  }

  return target;
};

/**
 * @template T
 * @param {import("./types.js").FormData<T>} form_data
 * @param {object} [options=undefined] - Options for configuring the function. Default is
 *   `undefined`
 * @param {boolean} [options.parseIntegers=true] - Whether to parse keys that are integer strings
 *   into array indices. Default is `true`
 * @returns {import("./types.js").FormData<T>}
 */
export const validate = (form_data) => {
  const keys = Object.keys(form_data);

  keys.forEach((key) => {
    const { value, schema } = /** @type {any} */ (form_data)[key];

    if (!schema) return;

    const result = schema.safeParse(value);
    const field = /** @type {any} */ (form_data)[key];

    // Set through empty, so a field given its error one way (error={form.name.error}) shows it
    // again: a Save started, or its 5 s ran out, hid it there without changing it here, and the
    // same message set again would change nothing it hears.
    field.error = "";

    if (!result.success) field.error = result.error.issues[0].message;
  });

  return form_data;
};

/**
 * @template T
 * @param {import("./types.js").FormData<T>} form
 * @param {object} [options=undefined] - Options for configuring the function. Default is
 *   `undefined`
 * @param {boolean} [options.parseIntegers=true] - Whether to parse keys that are integer strings
 *   into array indices. Default is `true`
 * @returns {import("./types.js").ExtractValues<T>}
 */
export const getJson = (form, options) => {
  const keys = Object.keys(form);

  const json = keys.reduce((acc, key) => {
    const path = key.split(".");
    const value = /** @type {any} */ (form)[key]?.value;

    // Special handling for Date objects
    const finalValue = value instanceof Date ? new Date(value) : value;

    const obj = path.reduceRight((obj, elem) => {
      // If we encounter an integer string, we'll create an array
      if (options?.parseIntegers !== false && parseInt(elem) >= 0) {
        const arr = [];

        arr[parseInt(elem)] = obj;
        return arr;
      }

      return { [elem]: obj };
    }, finalValue);

    return deepMergeObjects(acc, obj);
  }, {});

  return /** @type {import("./types.js").ExtractValues<T>} */ (json);
};

/**
 * @template T
 * @param {import("./types.js").FormData<T>} form
 * @param {{ logErrors: boolean }} [options] - Options for configuring the function.
 * @returns {import("./types.js").ExtractValues<T>}
 * @throws {Error} - Throws an error if the form data has errors.
 */
export const getValidatedJson = (form, options = { logErrors: false }) => {
  form = validate(form);

  const errors = Object.values(form)
    .map((obj) => obj.error)
    .filter((error) => error.length);

  if (errors.length) {
    if (options?.logErrors) console.error(errors);

    const err = new Error(
      errors.length === 1 ? "The form has 1 error" : `The form has ${errors.length} errors.`
    );

    /** @type {any} */ (err).inline = true;
    throw err;
  }

  return getJson(form);
};

/**
 * Sets a query parameter on `url`, or removes it when the value is empty. SvelteKit's `page.url` is
 * read-only, so callers edit a copy (`copyQueryUrl()`) and pass it to refreshQuery.
 *
 * @param {{ url: URL; key: string; value: string | string[] }} options
 */
export function setQueryParam({ url, key, value }) {
  if (!key) return;

  const joined = Array.isArray(value) ? value.join(",") : value;

  if (joined) url.searchParams.set(key, joined);
  else url.searchParams.delete(key);
}

/** @param {{ url: URL; key: string }} options */
export function deleteQueryParam({ url, key }) {
  if (key) url.searchParams.delete(key);
}

/**
 * The last query edit while its navigation is on its way. SvelteKit shows a navigation in
 * `navigating` only once it has matched its route, a tick or more after `goto`, so an edit made
 * meanwhile reads it here. It holds only while the page is still the one it was made on and no other
 * navigation (Back, a link, another control) has taken over since. `from` is that page's `page.url`
 * itself: SvelteKit gives each page it lands on a URL of its own, so once another navigation lands,
 * even Back then Forward to the same address, the edit never holds again.
 *
 * @type {{ from: typeof page.url; over: string | null; url: URL } | null}
 */
let pending_query = null;

/**
 * A copy of the address the next query edit starts from: where the page is already going when that
 * stays on this page, or else the page's own address. A control that edits the query starts from
 * this rather than `page.url`, which changes only once a navigation lands, so an edit made while
 * another is on its way builds on it instead of undoing it.
 *
 * @returns {URL}
 */
export function copyQueryUrl() {
  const going = navigating.to?.url ?? null;
  const going_href = going?.href ?? null;

  if (
    pending_query?.from === page.url &&
    (going_href === null ||
      going_href === pending_query.over ||
      going_href === pending_query.url.href)
  ) {
    return new URL(pending_query.url.href);
  }

  return new URL((going?.pathname === page.url.pathname ? going : page.url).href);
}

/**
 * Moves the current page to `url`'s query (the current one by default) in place: the history entry
 * is replaced, focus and scroll stay, and the loads depending on `depends` run again.
 *
 * @param {{ url?: URL; depends?: `${string}:${string}` }} [options]
 * @returns {Promise<void>}
 */
export async function refreshQuery({ url = copyQueryUrl(), depends } = {}) {
  const search = `?${url.searchParams.toString()}`;
  const target = new URL(search, page.url.href);
  const edit = { from: page.url, over: navigating.to?.url.href ?? null, url: target };

  pending_query = edit;

  try {
    return await goto(search, {
      replace: true,
      reset: false,
      invalidate: [depends || "page:load"]
    });
  } finally {
    if (pending_query === edit) pending_query = null;
  }
}

/**
 * @param {Record<string, string | null>[]} records
 * @param {{ depends: `${string}:${string}` }} [options] - Options
 */
export const setQueryAndRefresh = async (records, options = { depends: "page:load" }) => {
  const url = copyQueryUrl();

  for (const record of records) {
    const [key, value] = Object.entries(record)[0];

    setQueryParam({ url, key, value: value ?? "" });
  }

  return refreshQuery({ url, depends: options?.depends });
};

/**
 * @param {string} key - The key for the query parameter
 * @param {{ depends: `${string}:${string}` }} [options] - Options
 */
export const deleteAndRefreshQuery = async (key, options = { depends: "page:load" }) => {
  const url = copyQueryUrl();

  deleteQueryParam({ url, key });

  return refreshQuery({ url, depends: options?.depends });
};

/**
 * Drop the cursor + limit params from the URL. Call this after a filter/sort change so the stale
 * cursor doesn't get sent against the new filter set (which would 400 with a query_hash mismatch).
 * The `limit` is also dropped so the new view starts at the resource's default page size — a filter
 * change is conceptually a fresh navigation.
 *
 * @param {URL} url
 */
export function resetPaginationParams(url) {
  for (const key of ["after", "before", "limit"]) {
    if (url.searchParams.get(key)) url.searchParams.delete(key);
  }
}

/**
 * @param {string} key - The key for the query parameter
 * @param {string | string[]} value - The value for the query parameter
 * @param {{ depends?: `${string}:${string}` }} [options] - The keys to depend on
 */
export const refreshQueryAndPagination = async (key, value, options = { depends: "page:load" }) => {
  const url = copyQueryUrl();

  setQueryParam({ url, key, value });
  resetPaginationParams(url);

  return refreshQuery({ url, depends: options?.depends });
};

/**
 * @param {string | null} value - The value to parse
 * @returns {string[]}
 */
export const parseQueryArray = (value) => {
  if (!value || typeof value !== "string") return [];

  return value
    .split(",")
    .filter(Boolean)
    .map((val) => val.trim());
};

/**
 * Determines if the current request should await a response or if the response should be streamed
 *
 * @param {URL} url - The URL to check
 * @returns {boolean}
 */
export const shouldAwaitResponse = (url) => {
  if (!browser) return false;

  //If the pathname is the name, then only query params were updated so we should await the response
  //and just show a loading spinner
  if (page && page?.url?.pathname && page.url.pathname === url?.pathname) {
    return true;
  }

  if (navigating && navigating?.from?.url?.pathname === navigating?.to?.url?.pathname) {
    return true;
  }

  return false;
};

/**
 * @template T
 * @param {Record<string, { value: T | T[] | number | undefined; error: string | undefined }>} form
 */
export const clearForm = (form) => {
  const keys = Object.keys(form);

  keys.forEach((key) => {
    if (Array.isArray(form[key].value)) form[key].value = [];
    else if (typeof form[key].value === "number") form[key].value = 0;
    else form[key].value = undefined;

    form[key].error = "";
  });

  return form;
};
