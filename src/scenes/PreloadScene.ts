import Phaser from "phaser";
import sponsorsJson from "../data/sponsors.json";
import talksJson from "../data/talks.json";
import enQuizzes from "../i18n/locales/en-quiz.json";
import frQuizzes from "../i18n/locales/fr-quiz.json";
import type { QuizBundle, Sponsor, Talk } from "../types";
import { currentLanguage, onLanguageChanged } from "../i18n";

const quizzesByLang: Record<string, QuizBundle[]> = {
  en: enQuizzes as QuizBundle[],
  fr: frQuizzes as QuizBundle[],
};

export default class PreloadScene extends Phaser.Scene {
  constructor() {
    super("PreloadScene");
  }

  create() {
    const sponsors = sponsorsJson as Sponsor[];
    const talks = talksJson as Talk[];
    const lang = currentLanguage();
    const quizzes = quizzesByLang[lang] || quizzesByLang.en;

    this.registry.set("sponsors", sponsors);
    this.registry.set("talks", talks);
    this.registry.set("quizzes", quizzes);

    // Update quizzes when language changes
    onLanguageChanged((lng: string) => {
      this.registry.set("quizzes", quizzesByLang[lng] || quizzesByLang.en);
    });

    this.scene.start("MainMenuScene");
  }
}
