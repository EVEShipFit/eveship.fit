import type { Rack, State } from "../types.js";

const states: readonly State[] = ["offline", "online", "active", "overload"];

/** The racks whose fitted modules can be switched between states; subsystems cannot. */
export const switchedRacks: readonly Rack[] = ["high", "medium", "low", "rig", "service"];

/** The state after `state` among those up to `max`, going round to offline after the last; before it with `back`. */
export function nextState(state: State, max: State, back = false): State {
  const allowed = states.slice(0, states.indexOf(max) + 1);
  const step = back ? allowed.length - 1 : 1;
  return allowed[(allowed.indexOf(state) + step) % allowed.length]!;
}
