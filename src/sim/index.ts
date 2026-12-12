export * from "./types";
export * from "./economy";
export * from "./world";
export * from "./tick";
export * from "./actions";
export * from "./schemes";
export * from "./personas";
export * from "./market";
export * from "./city";
export * from "./history";
export * from "./industry";
export { TRAIT_LABEL } from "./tenants";

import type { World } from "./types";
import { SAVE_VERSION } from "./world";

export function serialize(w: World): string {
  return JSON.stringify(w);
}

export function deserialize(s: string): World | null {
  try {
    const w = JSON.parse(s) as World;
    return w && w.version === SAVE_VERSION ? w : null;
  } catch {
    return null;
  }
}

/** FNV-1a hash of the full state, for determinism checks. */
export function stateHash(w: World): string {
  const s = serialize(w);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
