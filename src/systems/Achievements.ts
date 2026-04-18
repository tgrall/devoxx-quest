import type { PlayerStateStore } from "./PlayerState";
import type { Sponsor, Talk } from "../types";
import { t } from "../i18n";

export const ACHIEVEMENTS = {
  FIRST_STEPS: { id: "first-steps" },
  FIRST_CARD:  { id: "first-card" },
  SPONSOR_5:   { id: "sponsor-5" },
  SPONSOR_ALL: { id: "sponsor-all" },
  CARDS_10:    { id: "cards-10" },
  LEGENDARY:   { id: "legendary" },
  LEVEL_5:     { id: "level-5" },
  LEVEL_10:    { id: "level-10" },
  POLYGLOT:    { id: "polyglot" },
};

export function achievementLabel(id: string): string {
  return t(`achievements.${id}.label`);
}

export function achievementDescription(id: string): string {
  return t(`achievements.${id}.description`);
}

export function evaluateAchievements(
  player: PlayerStateStore,
  opts: { sponsors: Sponsor[]; talks: Talk[] },
): void {
  const s = player.value;

  if (s.visitedSponsors.length >= 1) player.unlockAchievement(ACHIEVEMENTS.FIRST_STEPS);
  if (s.cards.length >= 1) player.unlockAchievement(ACHIEVEMENTS.FIRST_CARD);
  if (s.visitedSponsors.length >= 5) player.unlockAchievement(ACHIEVEMENTS.SPONSOR_5);
  if (opts.sponsors.length > 0 && s.visitedSponsors.length >= opts.sponsors.length) {
    player.unlockAchievement(ACHIEVEMENTS.SPONSOR_ALL);
  }
  if (s.cards.length >= 10) player.unlockAchievement(ACHIEVEMENTS.CARDS_10);
  if (s.cards.some((c) => c.rarity === "legendary")) player.unlockAchievement(ACHIEVEMENTS.LEGENDARY);
  if (s.level >= 5) player.unlockAchievement(ACHIEVEMENTS.LEVEL_5);
  if (s.level >= 10) player.unlockAchievement(ACHIEVEMENTS.LEVEL_10);

  const tracks = new Set(s.cards.map((c) => c.track));
  if (tracks.size >= 5) player.unlockAchievement(ACHIEVEMENTS.POLYGLOT);
}
