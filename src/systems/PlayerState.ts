import Phaser from "phaser";
import type { Badge, PlayerState, SkillCard, Sponsor, Talk } from "../types";
import { t } from "../i18n";
import { Leaderboard } from "./Leaderboard";
import { SaveSystem } from "./SaveSystem";

export const PLAYER_EVENTS = {
  CHANGE: "player:change",
  LEVEL_UP: "player:level-up",
  ACHIEVEMENT: "player:achievement",
  TOAST: "player:toast",
} as const;

// XP required to reach level N from 0: 50 * N^1.6 (cumulative). Simple curve.
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return Math.floor(50 * Math.pow(level - 1, 1.6));
}

export function levelForXp(xp: number): number {
  let lvl = 1;
  while (xpForLevel(lvl + 1) <= xp) lvl++;
  return lvl;
}

export function createNewPlayer(name: string): PlayerState {
  const now = Date.now();
  return {
    name,
    xp: 0,
    level: 1,
    points: 0,
    cards: [],
    badges: [],
    visitedSponsors: [],
    attendedTalks: [],
    answeredQuestions: [],
    achievements: {},
    createdAt: now,
    updatedAt: now,
  };
}

export class PlayerStateStore {
  private state: PlayerState;
  readonly events = new Phaser.Events.EventEmitter();

  constructor(state: PlayerState) {
    this.state = state;
    // Defensive init for saves created before answeredQuestions was added
    if (!this.state.answeredQuestions) this.state.answeredQuestions = [];
  }

  get value(): Readonly<PlayerState> {
    return this.state;
  }

  private commit(opts: { toast?: string } = {}) {
    const prevLevel = this.state.level;
    this.state.level = levelForXp(this.state.xp);
    SaveSystem.save(this.state);
    Leaderboard.submit(this.state);
    this.events.emit(PLAYER_EVENTS.CHANGE, this.state);
    if (this.state.level > prevLevel) {
      this.events.emit(PLAYER_EVENTS.LEVEL_UP, this.state.level);
      this.emitToast(t("toasts.levelUp", { level: this.state.level }));
    }
    if (opts.toast) this.emitToast(opts.toast);
  }

  emitToast(msg: string) {
    this.events.emit(PLAYER_EVENTS.TOAST, msg);
  }

  addXp(amount: number, reason?: string) {
    this.state.xp += amount;
    this.commit({ toast: reason ? t("toasts.xpWithReason", { amount, reason }) : t("toasts.xpOnly", { amount }) });
  }

  addPoints(amount: number) {
    this.state.points += amount;
    this.commit();
  }

  visitSponsor(sponsor: Sponsor) {
    if (!this.state.visitedSponsors.includes(sponsor.id)) {
      this.state.visitedSponsors.push(sponsor.id);
    }
    this.commit();
  }

  addBadge(badge: Badge) {
    if (this.state.badges.some((b) => b.id === badge.id)) return;
    this.state.badges.push(badge);
    this.commit({ toast: t("toasts.badgeEarned", { label: badge.label }) });
  }

  addCard(card: SkillCard) {
    if (this.state.cards.some((c) => c.id === card.id)) return;
    this.state.cards.push(card);
    if (!this.state.attendedTalks.includes(card.talkId)) {
      this.state.attendedTalks.push(card.talkId);
    }
    this.state.xp += card.xp;
    const rarityEmoji: Record<string, string> = {
      common: "⚪",
      rare: "🔵",
      epic: "🟣",
      legendary: "🟡",
    };
    this.commit({ toast: t("toasts.cardAcquired", { emoji: rarityEmoji[card.rarity], name: card.name, xp: card.xp }) });
  }

  markQuestionCorrect(questionText: string) {
    if (!this.state.answeredQuestions.includes(questionText)) {
      this.state.answeredQuestions.push(questionText);
      this.commit();
    }
  }

  unlockAchievement(a: { id: string }) {
    const existing = this.state.achievements[a.id];
    if (existing?.unlocked) return;
    this.state.achievements[a.id] = {
      id: a.id,
      label: t(`achievements.${a.id}.label`),
      description: t(`achievements.${a.id}.description`),
      unlocked: true,
      unlockedAt: Date.now(),
    };
    this.events.emit(PLAYER_EVENTS.ACHIEVEMENT, this.state.achievements[a.id]);
    this.emitToast(t("toasts.achievementUnlocked", { label: t(`achievements.${a.id}.label`) }));
    this.commit();
  }

  setName(name: string) {
    this.state.name = name;
    this.commit();
  }

  /** Reset to a fresh state (keeps the name). */
  reset(): void {
    this.state = createNewPlayer(this.state.name);
    SaveSystem.save(this.state);
    this.events.emit(PLAYER_EVENTS.CHANGE, this.state);
  }
}

export function xpProgressToNextLevel(state: PlayerState): { current: number; needed: number; ratio: number } {
  const floor = xpForLevel(state.level);
  const ceil = xpForLevel(state.level + 1);
  const current = state.xp - floor;
  const needed = ceil - floor;
  return { current, needed, ratio: needed > 0 ? current / needed : 1 };
}

// Factories used by scenes:

export function buildSponsorBadge(sponsor: Sponsor): Badge {
  return {
    id: `badge-${sponsor.id}`,
    label: sponsor.name,
    sponsorId: sponsor.id,
    icon: "🏅",
  };
}

export function buildSkillCard(talk: Talk): SkillCard {
  const rarity = rarityForTalk(talk);
  const xpMap: Record<string, number> = { common: 15, rare: 30, epic: 55, legendary: 90 };
  return {
    id: `card-${talk.id}`,
    talkId: talk.id,
    name: talk.title.slice(0, 60),
    track: talk.track,
    rarity,
    xp: xpMap[rarity],
  };
}

function rarityForTalk(talk: Talk): SkillCard["rarity"] {
  const fmt = (talk.format || "").toLowerCase();
  if (/keynote/.test(fmt)) return "legendary";
  if (/deep ?dive|lab|university|workshop/.test(fmt)) return "epic";
  if (/conference|conférence|talk/.test(fmt)) return "rare";
  return "common";
}
