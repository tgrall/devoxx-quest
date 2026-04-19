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
    const entry: LeaderboardEntry = {
      name: state.name || "Anonymous",
      xp: state.xp,
      level: state.level,
      points: state.points,
      cards: state.cards.length,
      badges: state.badges.length,
      talks: state.attendedTalks.length,
      date: Date.now(),
    };
    const idx = entries.findIndex((e) => e.name === entry.name);
    if (idx >= 0) {
      entries[idx] = entry;
    } else {
      entries.push(entry);
    }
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
