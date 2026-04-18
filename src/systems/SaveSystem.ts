import type { PlayerState } from "../types";

const KEY = "devoxx-quest:save";
const LEADERBOARD_KEY = "devoxx-quest:leaderboard";

export const SaveSystem = {
  load(): PlayerState | null {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as PlayerState) : null;
    } catch {
      return null;
    }
  },

  save(state: PlayerState): void {
    try {
      state.updatedAt = Date.now();
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (err) {
      console.warn("[save] failed", err);
    }
  },

  clear(): void {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* noop */
    }
  },

  leaderboardKey(): string {
    return LEADERBOARD_KEY;
  },
};
