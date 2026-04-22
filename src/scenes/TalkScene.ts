import Phaser from "phaser";
import type { PlayerStateStore } from "../systems/PlayerState";
import { buildSkillCard } from "../systems/PlayerState";
import type { Talk } from "../types";
import { Sfx } from "../systems/Sfx";
import { t } from "../i18n";
import { DemoMode } from "../systems/DemoMode";

interface TalkSceneData { talks: Talk[]; onDone: () => void }

export default class TalkScene extends Phaser.Scene {
  constructor() { super("TalkScene"); }

  private params!: TalkSceneData;

  init(data: TalkSceneData) { this.params = data; }

  create() {
    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, 0x000000, 0.75).setOrigin(0).setInteractive();

    const player = this.registry.get("player") as PlayerStateStore;
    // Pick a random talk from this room that the player hasn't attended yet.
    const state = player.value;
    const pool = this.params.talks.filter((t) => !state.attendedTalks.includes(t.id));

    // If all talks in this room have been attended, inform the player and close.
    if (pool.length === 0) {
      this.showAllAttended();
      return;
    }

    const talk = pool[Math.floor(Math.random() * pool.length)];

    const cx = width / 2, cy = height / 2;

    this.add.text(cx, cy - 220, t("talk.attending"), {
      fontFamily: "monospace", fontSize: "20px", color: "#a5b4fc",
    }).setOrigin(0.5);

    this.add.text(cx, cy - 170, talk.title, {
      fontFamily: "monospace", fontSize: "20px", color: "#fef3c7",
      wordWrap: { width: 700 }, align: "center",
    }).setOrigin(0.5);

    const sub = `${talk.track} · ${talk.format || "Talk"} · ${talk.room} · ${talk.day}`;
    this.add.text(cx, cy - 110, sub, {
      fontFamily: "monospace", fontSize: "13px", color: "#818cf8",
    }).setOrigin(0.5);

    if (talk.speakers.length > 0) {
      this.add.text(cx, cy - 88, t("talk.with", { speakers: talk.speakers.join(", ") }), {
        fontFamily: "monospace", fontSize: "12px", color: "#c084fc",
        wordWrap: { width: 680 }, align: "center",
      }).setOrigin(0.5);
    }

    // "Capture bar" fills up, then the card is revealed
    const barBg = this.add.rectangle(cx, cy + 20, 320, 18, 0x1f2937).setStrokeStyle(2, 0xa5b4fc);
    const barFg = this.add.rectangle(cx - 160, cy + 20, 0, 16, 0x22d3ee).setOrigin(0, 0.5);

    const hint = this.add.text(cx, cy + 60, t("talk.absorbing"), {
      fontFamily: "monospace", fontSize: "13px", color: "#a5b4fc",
    }).setOrigin(0.5);
    hint;
    barBg;

    this.tweens.add({
      targets: barFg,
      width: 320,
      duration: 1600,
      ease: "Sine.easeInOut",
      onComplete: () => this.revealCard(talk),
    });
  }

  private showAllAttended() {
    const { width, height } = this.scale;
    const cx = width / 2, cy = height / 2;
    this.add.text(cx, cy, t("talk.allAttended"), {
      fontFamily: "monospace", fontSize: "20px", color: "#34d399",
      wordWrap: { width: 600 }, align: "center",
    }).setOrigin(0.5);
    let closed = false;
    const close = () => { if (closed) return; closed = true; this.params.onDone(); this.scene.stop(); };

    if (DemoMode.isActive()) {
      this.time.delayedCall(1500, close);
    } else {
      this.input.keyboard!.once("keydown-SPACE", close);
      this.input.keyboard!.once("keydown-ENTER", close);
      this.input.keyboard!.once("keydown-ESC", close);
      this.input.once("pointerdown", close);
      this.time.delayedCall(2500, close);
    }
  }

  private revealCard(talk: Talk) {
    const player = this.registry.get("player") as PlayerStateStore;
    const card = buildSkillCard(talk);
    player.addCard(card);
    Sfx.capture();

    this.children.removeAll();
    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, 0x000000, 0.85).setOrigin(0).setInteractive();

    const cx = width / 2, cy = height / 2;

    // Card visual
    const rarityColor: Record<string, number> = {
      common: 0x9ca3af, rare: 0x3b82f6, epic: 0xa855f7, legendary: 0xf59e0b,
    };
    const color = rarityColor[card.rarity];
    const cardBg = this.add.rectangle(cx, cy, 340, 440, 0x0b1021).setStrokeStyle(4, color);
    cardBg.setScale(0);
    this.tweens.add({ targets: cardBg, scale: 1, duration: 420, ease: "Back.easeOut" });

    this.add.text(cx, cy - 180, t("talk.skillCard"), { fontFamily: "monospace", fontSize: "14px", color: "#e5e7eb" }).setOrigin(0.5);
    this.add.text(cx, cy - 150, t(`rarity.${card.rarity}`).toUpperCase(), {
      fontFamily: "monospace", fontSize: "22px", color: colorHex(color), fontStyle: "bold",
    }).setOrigin(0.5);

    this.add.text(cx, cy - 60, card.name, {
      fontFamily: "monospace", fontSize: "18px", color: "#fef3c7",
      wordWrap: { width: 300 }, align: "center",
    }).setOrigin(0.5);

    this.add.text(cx, cy + 60, card.track, {
      fontFamily: "monospace", fontSize: "14px", color: "#a5b4fc",
      wordWrap: { width: 300 }, align: "center",
    }).setOrigin(0.5);

    this.add.text(cx, cy + 150, t("talk.xpAmount", { xp: card.xp }), {
      fontFamily: "monospace", fontSize: "28px", color: "#22d3ee", fontStyle: "bold",
    }).setOrigin(0.5);

    this.add.text(cx, cy + 230, t("talk.pressContinue"), {
      fontFamily: "monospace", fontSize: "13px", color: "#6b7280",
    }).setOrigin(0.5);

    let closed = false;
    const close = () => { if (closed) return; closed = true; this.params.onDone(); this.scene.stop(); };

    if (DemoMode.isActive()) {
      this.time.delayedCall(2000, close);
    } else {
      this.input.keyboard!.once("keydown-SPACE", close);
      this.input.keyboard!.once("keydown-ENTER", close);
      this.input.keyboard!.once("keydown-ESC", close);
      this.input.once("pointerdown", close);
      this.time.delayedCall(6000, close);
    }
  }
}

function colorHex(n: number) { return "#" + n.toString(16).padStart(6, "0"); }
