export type SponsorTier = "platinum" | "gold" | "silver" | "bronze" | "other";

export interface Sponsor {
  id: string;
  name: string;
  tier: SponsorTier;
  url?: string;
}

export interface Talk {
  id: string;
  title: string;
  track: string;
  format?: string;
  speakers: string[];
  room: string;
  day: string;
  start?: string;
  end?: string;
}

export interface QuizQuestion {
  q: string;
  choices: string[];
  answer: number;
  xp: number;
}

export interface QuizBundle {
  sponsorId?: string;
  category?: string;
  questions: QuizQuestion[];
}

export type Rarity = "common" | "rare" | "epic" | "legendary";

export interface SkillCard {
  id: string;
  talkId: string;
  name: string;
  track: string;
  rarity: Rarity;
  xp: number;
}

export interface Badge {
  id: string;
  label: string;
  sponsorId?: string;
  icon: string;
}

export interface Achievement {
  id: string;
  label: string;
  description: string;
  unlocked: boolean;
  unlockedAt?: number;
}

export interface PlayerState {
  name: string;
  xp: number;
  level: number;
  points: number;
  cards: SkillCard[];
  badges: Badge[];
  visitedSponsors: string[];
  attendedTalks: string[];
  answeredQuestions: string[];
  achievements: Record<string, Achievement>;
  createdAt: number;
  updatedAt: number;
}

export interface LeaderboardEntry {
  name: string;
  xp: number;
  level: number;
  points: number;
  cards: number;
  badges: number;
  talks?: number;
  date: number;
}
