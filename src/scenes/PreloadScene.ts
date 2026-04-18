import Phaser from "phaser";
import sponsorsJson from "../data/sponsors.json";
import talksJson from "../data/talks.json";
import quizzesJson from "../data/quizzes.json";
import type { QuizBundle, Sponsor, Talk } from "../types";

export default class PreloadScene extends Phaser.Scene {
  constructor() {
    super("PreloadScene");
  }

  create() {
    const sponsors = sponsorsJson as Sponsor[];
    const talks = talksJson as Talk[];
    const quizzes = quizzesJson as QuizBundle[];

    this.registry.set("sponsors", sponsors);
    this.registry.set("talks", talks);
    this.registry.set("quizzes", quizzes);

    this.scene.start("MainMenuScene");
  }
}
