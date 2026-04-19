import type { LeaderboardEntry, PlayerState } from "../types";
import { SaveSystem } from "./SaveSystem";

const MAX_ENTRIES = 10;

export const Leaderboard = {
  load(): LeaderboardEntry[] {
    try {
      const raw = localStorage.getItem(SaveSystem.leaderboardKey());
      return raw ? (JSON.parse(raw) as LeaderboardEntry[]) : [];
    } catch {
      return [];
    }
  },

  submit(state: PlayerState): LeaderboardEntry[] {
    const entries = Leaderboard.load();
    entries.push({
      name: state.name || "Anonymous",
      xp: state.xp,
      level: state.level,
      points: state.points,
      cards: state.cards.length,
      badges: state.badges.length,
      date: Date.now(),
    });
    entries.sort((a, b) => (b.xp + (b.points || 0)) - (a.xp + (a.points || 0)));
    const trimmed = entries.slice(0, MAX_ENTRIES);
    try {
      localStorage.setItem(SaveSystem.leaderboardKey(), JSON.stringify(trimmed));
    } catch {
      /* noop */
    }
    return trimmed;
  },

  clear(): void {
    try {
      localStorage.removeItem(SaveSystem.leaderboardKey());
    } catch {
      /* noop */
    }
  },
};
