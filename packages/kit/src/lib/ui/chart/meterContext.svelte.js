import { getContext as get, setContext } from "svelte";

const METER_GROUP_CONTEXT = Symbol("meter-group");

export function initContext() {
  return setContext(METER_GROUP_CONTEXT, true);
}

export function getContext() {
  return get(METER_GROUP_CONTEXT) === true;
}
