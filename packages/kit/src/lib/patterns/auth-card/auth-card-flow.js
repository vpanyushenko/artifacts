import { createContext } from "svelte";

/** @typedef {{ height: number }} AuthCardFlow */

/** @type {[() => AuthCardFlow, (flow: AuthCardFlow) => AuthCardFlow, () => boolean]} */
const [getFlow, setFlow, hasFlow] = createContext();

/**
 * Lets every AuthCard under the calling component open at the height of the card before it, so
 * moving between auth pages (sign-in, then MFA) does not resize the card. Call it once in the
 * layout that holds those pages; the remembered height lasts as long as that layout does.
 */
export function createAuthCardFlow() {
  const flow = { height: 0 };

  setFlow(flow);
  return flow;
}

/** @returns {AuthCardFlow | undefined} */
export function getAuthCardFlow() {
  return hasFlow() ? getFlow() : undefined;
}
