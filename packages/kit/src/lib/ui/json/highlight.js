const TOKEN_PATTERN =
  /("(?:\\.|[^"\\])*")\s*:|("(?:\\.|[^"\\])*")|(\b(?:true|false|null)\b)|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

/** @typedef {"plain" | "key" | "string" | "keyword" | "number"} JsonTokenType */

/** @typedef {{ type: JsonTokenType; value: string }} JsonToken */

/**
 * @param {JsonToken[]} tokens
 * @param {JsonTokenType} type
 * @param {string} value
 */
function appendToken(tokens, type, value) {
  if (!value) return;

  const previous = tokens[tokens.length - 1];

  if (previous?.type === type) {
    previous.value += value;
  } else {
    tokens.push({ type, value });
  }
}

/**
 * Tokenize JSON-like text without creating an HTML string. Svelte owns escaping when it renders
 * each token as text.
 *
 * @param {string} json
 * @returns {JsonToken[]}
 */
export function tokenizeJson(json) {
  /** @type {JsonToken[]} */
  const tokens = [];
  let last_index = 0;

  for (const match of json.matchAll(TOKEN_PATTERN)) {
    const index = match.index ?? last_index;
    const [token, key, string, keyword, number] = match;

    appendToken(tokens, "plain", json.slice(last_index, index));

    if (key) {
      appendToken(tokens, "key", key);
      appendToken(tokens, "plain", token.slice(key.length));
    } else if (string) {
      appendToken(tokens, "string", string);
    } else if (keyword) {
      appendToken(tokens, "keyword", keyword);
    } else if (number) {
      appendToken(tokens, "number", number);
    } else {
      appendToken(tokens, "plain", token);
    }

    last_index = index + token.length;
  }

  appendToken(tokens, "plain", json.slice(last_index));
  return tokens;
}
