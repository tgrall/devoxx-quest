import type { PlayerState } from "../types";
import { DemoMode } from "./DemoMode";

const KEY = "devoxx-quest:save";
const LEADERBOARD_KEY = "devoxx-quest:leaderboard";

/** Returns the active save key — isolated when demo mode is on. */
function resolveKey(): string {
  return DemoMode.isActive() ? DemoMode.getConfig().saveKey : KEY;
}

export const SaveSystem = {
  load(): PlayerState | null {
    try {
      const raw = localStorage.getItem(resolveKey());
      return raw ? (JSON.parse(raw) as PlayerState) : null;
    } catch {
      return null;
    }
  },

  save(state: PlayerState): void {
    try {
      state.updatedAt = Date.now();
      localStorage.setItem(resolveKey(), JSON.stringify(state));
    } catch (err) {
      console.warn("[save] failed", err);
    }
  },

  clear(): void {
    try {
      localStorage.removeItem(resolveKey());
    } catch {
      /* noop */
    }
  },

  leaderboardKey(): string {
    return DemoMode.isActive() ? "devoxx-quest:demo-leaderboard" : LEADERBOARD_KEY;
  },
};
