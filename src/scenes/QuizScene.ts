import Phaser from "phaser";
import type { PlayerStateStore } from "../systems/PlayerState";
import { buildSponsorBadge } from "../systems/PlayerState";
import type { QuizBundle, QuizQuestion, Sponsor } from "../types";
import { Sfx } from "../systems/Sfx";
import { t } from "../i18n";
import { DemoMode } from "../systems/DemoMode";

interface QuizSceneData {
  sponsor: Sponsor;
  quizzes: QuizBundle[];
  onDone: () => void;
}

interface TrackedQuizQuestion extends QuizQuestion {
  id: string;
}

export default class QuizScene extends Phaser.Scene {
  constructor() {
    super("QuizScene");
  }

  private params!: QuizSceneData;
  private questions: TrackedQuizQuestion[] = [];
  private idx = 0;
  private answering = false;
  private earnedXp = 0;
  private correctCount = 0;

  init(data: QuizSceneData) {
    this.params = data;
  }

  create() {
    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, 0x000000, 0.65).setOrigin(0).setInteractive();

    this.questions = this.pickQuestions(this.params.sponsor, this.params.quizzes, 3);
    this.idx = 0;
    this.answering = false;
    this.earnedXp = 0;
    this.correctCount = 0;
    this.renderQuestion();
  }

  private pickQuestions(sponsor: Sponsor, quizzes: QuizBundle[], n: number): TrackedQuizQuestion[] {
    const player = this.registry.get("player") as PlayerStateStore;
    const alreadyCorrect = new Set(player.value.answeredQuestions);

    const bespoke = (quizzes.find((b) => b.sponsorId === sponsor.id)?.questions || []).map((q, idx) => ({
      ...q,
      id: `sponsor:${sponsor.id}:${idx}`,
    }));
    const generic = (quizzes.find((b) => b.category === "generic")?.questions || []).map((q, idx) => ({
      ...q,
      id: `generic:${idx}`,
    }));
    const pool = [...bespoke, ...shuffle([...generic])];
    const unique: TrackedQuizQuestion[] = [];
    const seen = new Set<string>();
    for (const q of pool) {
      if (alreadyCorrect.has(q.id)) continue;
      if (!seen.has(q.id)) { seen.add(q.id); unique.push(q); }
      if (unique.length >= n) break;
    }
    return unique;
  }

  private renderQuestion() {
    this.answering = false;
    this.children.removeAll();
    this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.65).setOrigin(0).setInteractive();

    const { width, height } = this.scale;
    const cx = width / 2, cy = height / 2;

    const tier = this.params.sponsor.tier.toUpperCase();
    this.add.text(cx, cy - 220, t("quiz.sponsorHeader", { name: this.params.sponsor.name }), {
      fontFamily: "monospace", fontSize: "28px", color: "#fef3c7", fontStyle: "bold",
    }).setOrigin(0.5);
    this.add.text(cx, cy - 190, t("quiz.progress", { tier, current: this.idx + 1, total: this.questions.length }), {
      fontFamily: "monospace", fontSize: "13px", color: "#a5b4fc",
    }).setOrigin(0.5);

    if (this.questions.length === 0) {
      this.add.text(cx, cy, t("quiz.noQuiz"), { fontFamily: "monospace", fontSize: "20px", color: "#fff" }).setOrigin(0.5);
      this.time.delayedCall(1000, () => this.finish());
      return;
    }

    const q = this.questions[this.idx];

    const qBox = this.add.rectangle(cx, cy - 100, 720, 90, 0x0b1021, 0.95).setStrokeStyle(2, 0xa5b4fc);
    qBox;
    this.add.text(cx, cy - 100, q.q, {
      fontFamily: "monospace", fontSize: "18px", color: "#e0e7ff",
      wordWrap: { width: 680 }, align: "center",
    }).setOrigin(0.5);

    const btnRefs: Phaser.GameObjects.Rectangle[] = [];

    q.choices.forEach((choice, i) => {
      const y = cy + i * 56;
      const btn = this.add.rectangle(cx, y, 640, 46, 0x312e81).setStrokeStyle(2, 0x4338ca).setInteractive({ useHandCursor: true });
      const label = this.add.text(cx, y, `${String.fromCharCode(65 + i)}.  ${choice}`, {
        fontFamily: "monospace", fontSize: "16px", color: "#e0e7ff",
      }).setOrigin(0.5);

      btnRefs.push(btn);
      btn.on("pointerover", () => btn.setFillStyle(0x4338ca));
      btn.on("pointerout", () => btn.setFillStyle(0x312e81));
      btn.on("pointerdown", () => this.onAnswer(i, q, btn, label));
    });

    this.add.text(cx, cy + 270, t("quiz.instructions"), {
      fontFamily: "monospace", fontSize: "11px", color: "#6b7280",
    }).setOrigin(0.5);

    const keyHandler = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") { this.finish(); return; }
      // Support A/B/C/D (case-insensitive) and 1/2/3/4
      const letter = ev.key.toUpperCase();
      const letterIdx = ["A", "B", "C", "D"].indexOf(letter);
      const numIdx = parseInt(ev.key, 10) - 1;
      const idx = letterIdx >= 0 ? letterIdx : (numIdx >= 0 && numIdx < q.choices.length ? numIdx : -1);
      if (idx >= 0 && idx < q.choices.length) {
        this.input.keyboard!.off("keydown", keyHandler);
        this.onAnswer(idx, q, btnRefs[idx] ?? null, null);
      }
    };
    this.input.keyboard!.on("keydown", keyHandler);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.input.keyboard?.off("keydown", keyHandler));

    // Demo mode: auto-answer with the correct choice after a brief pause
    if (DemoMode.isActive()) {
      this.time.delayedCall(800, () => {
        if (!this.answering) {
          this.onAnswer(q.answer, q, btnRefs[q.answer] ?? null, null);
        }
      });
    }
  }

  private onAnswer(
    pick: number,
    q: TrackedQuizQuestion,
    btn: Phaser.GameObjects.Rectangle | null,
    _label: Phaser.GameObjects.Text | null,
  ) {
    if (this.answering) return;
    this.answering = true;

    const correct = pick === q.answer;
    if (correct) {
      this.earnedXp += q.xp;
      this.correctCount++;
      if (btn) btn.setFillStyle(0x059669);
      Sfx.correct();
      const player = this.registry.get("player") as PlayerStateStore;
      player.markQuestionCorrect(q.id);
    } else {
      if (btn) btn.setFillStyle(0xb91c1c);
      Sfx.wrong();
    }

    this.time.delayedCall(600, () => {
      this.idx++;
      if (this.idx < this.questions.length) this.renderQuestion();
      else this.finish();
    });
  }

  private finish() {
    const player = this.registry.get("player") as PlayerStateStore;
    const sponsor = this.params.sponsor;

    player.visitSponsor(sponsor);
    if (this.earnedXp > 0) player.addXp(this.earnedXp, `${sponsor.name} quiz`);

    const pts = this.correctCount * 10;
    if (pts > 0) player.addPoints(pts);

    if (this.correctCount === this.questions.length && this.questions.length > 0) {
      player.addBadge(buildSponsorBadge(sponsor));
    }

    this.children.removeAll();
    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, 0x000000, 0.75).setOrigin(0).setInteractive();
    this.add.text(width / 2, height / 2 - 40, t("quiz.complete"), {
      fontFamily: "monospace", fontSize: "28px", color: "#fef3c7", fontStyle: "bold",
    }).setOrigin(0.5);
    this.add.text(width / 2, height / 2,
      t("quiz.results", { correct: this.correctCount, total: this.questions.length, xp: this.earnedXp, pts }),
      { fontFamily: "monospace", fontSize: "18px", color: "#e0e7ff" }).setOrigin(0.5);
    this.add.text(width / 2, height / 2 + 60, t("quiz.pressContinue"), {
      fontFamily: "monospace", fontSize: "14px", color: "#a5b4fc",
    }).setOrigin(0.5);

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      this.params.onDone();
      this.scene.stop();
    };

    if (DemoMode.isActive()) {
      this.time.delayedCall(1200, close);
    } else {
      this.input.keyboard!.once("keydown-SPACE", close);
      this.input.keyboard!.once("keydown-ENTER", close);
      this.input.keyboard!.once("keydown-ESC", close);
      this.time.delayedCall(3500, close);
    }
  }
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
