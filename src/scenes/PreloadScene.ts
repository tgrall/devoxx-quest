import Phaser from "phaser";
import sponsorsJson from "../data/sponsors.json";
import enQuizzes from "../i18n/locales/en-quiz.json";
import frQuizzes from "../i18n/locales/fr-quiz.json";
import enTalks from "../i18n/locales/en-talks.json";
import frTalks from "../i18n/locales/fr-talks.json";
import type { QuizBundle, Sponsor, Talk } from "../types";
import { currentLanguage, onLanguageChanged, offLanguageChanged } from "../i18n";
import { DemoMode } from "../systems/DemoMode";
import { createNewPlayer, PlayerStateStore } from "../systems/PlayerState";

const quizzesByLang: Record<string, QuizBundle[]> = {
  en: enQuizzes as QuizBundle[],
  fr: frQuizzes as QuizBundle[],
};

const talksByLang: Record<string, Talk[]> = {
  en: enTalks as Talk[],
  fr: frTalks as Talk[],
};

export default class PreloadScene extends Phaser.Scene {
  constructor() {
    super("PreloadScene");
  }

  create() {
    const sponsors = sponsorsJson as Sponsor[];
    const lang = currentLanguage();
    const quizzes = quizzesByLang[lang] || quizzesByLang.en;
    const talks = talksByLang[lang] || talksByLang.en;

    this.registry.set("sponsors", sponsors);
    this.registry.set("talks", talks);
    this.registry.set("quizzes", quizzes);

    // Update talks and quizzes when language changes; clean up on shutdown
    const langCb = (lng: string) => {
      this.registry.set("quizzes", quizzesByLang[lng] || quizzesByLang.en);
      this.registry.set("talks", talksByLang[lng] || talksByLang.en);
    };
    onLanguageChanged(langCb);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => offLanguageChanged(langCb));

    // Auto-start demo mode when the URL flag is present (kiosk deployment)
    if (DemoMode.shouldAutoStart()) {
      DemoMode.activate("url");
      const state = createNewPlayer(DemoMode.getConfig().playerName);
      this.registry.set("player", new PlayerStateStore(state));
      this.scene.start("VenueScene");
      return;
    }

    this.scene.start("MainMenuScene");
  }
}
