import Phaser from "phaser";
import { offLanguageChanged, onLanguageChanged, t } from "../i18n";
import { saveMutedPref } from "../systems/prefs";
import type { PlayerStateStore } from "../systems/PlayerState";
import { PLAYER_EVENTS, xpProgressToNextLevel } from "../systems/PlayerState";
import { Sfx } from "../systems/Sfx";
import { DemoMode } from "../systems/DemoMode";
import type VenueScene from "./VenueScene";

export default class HudScene extends Phaser.Scene {
  private levelText!: Phaser.GameObjects.Text;
  private xpBarBg!: Phaser.GameObjects.Rectangle;
  private xpBarFg!: Phaser.GameObjects.Rectangle;
  private pointsText!: Phaser.GameObjects.Text;
  private cardsText!: Phaser.GameObjects.Text;
  private badgesText!: Phaser.GameObjects.Text;
  private talksText!: Phaser.GameObjects.Text;
  private hintsText!: Phaser.GameObjects.Text;
  private demoIndicator!: Phaser.GameObjects.Text | null;
  private toastContainer!: Phaser.GameObjects.Container;

  constructor() {
    super("HudScene");
  }

  create() {
    const player = this.registry.get("player") as PlayerStateStore;

    const bar = this.add.rectangle(0, 0, this.scale.width, 44, 0x0b1021, 0.85).setOrigin(0, 0);
    bar.setStrokeStyle(1, 0x4338ca, 0.8);

    this.levelText = this.add.text(12, 10, "", {
      fontFamily: "monospace",
      fontSize: "14px",
      color: "#a5b4fc",
    });

    this.xpBarBg = this.add.rectangle(120, 18, 240, 12, 0x1f2937).setOrigin(0, 0.5);
    this.xpBarFg = this.add.rectangle(120, 18, 0, 10, 0x22d3ee).setOrigin(0, 0.5);

    this.pointsText = this.add.text(380, 10, "", { fontFamily: "monospace", fontSize: "14px", color: "#fde68a" });
    this.cardsText = this.add.text(460, 10, "", { fontFamily: "monospace", fontSize: "14px", color: "#c084fc" });
    this.badgesText = this.add.text(540, 10, "", { fontFamily: "monospace", fontSize: "14px", color: "#34d399" });
    this.talksText = this.add.text(630, 10, "", { fontFamily: "monospace", fontSize: "14px", color: "#6ee7b7" });

    const gearBtn = this.add.text(this.scale.width - 220, 10, "⚙", {
      fontFamily: "monospace", fontSize: "16px", color: "#6b7280",
    }).setInteractive({ useHandCursor: true });
    gearBtn.on("pointerover", () => gearBtn.setColor("#a5b4fc"));
    gearBtn.on("pointerout", () => gearBtn.setColor("#6b7280"));
    gearBtn.on("pointerdown", () => {
      const venueScene = this.scene.get("VenueScene") as VenueScene | null;
      if (venueScene && venueScene.scene.isActive()) {
        venueScene.pauseGameplay();
        venueScene.scene.pause();
      }
      this.scene.launch("SettingsScene", {
        returnScene: "MainMenuScene",
        onDone: () => {
          const vs = this.scene.get("VenueScene") as VenueScene | null;
          if (vs && vs.scene.isPaused()) {
            vs.resumeGameplay();
            vs.scene.resume();
          }
        }
      });
    });

    // Demo mode indicator (persistent badge when kiosk/demo is active)
    if (DemoMode.isActive()) {
      this.demoIndicator = this.add.text(this.scale.width - 190, 10, t("hud.demoIndicator"), {
        fontFamily: "monospace",
        fontSize: "12px",
        color: "#fde68a",
        backgroundColor: "#7c3aed",
        padding: { left: 6, right: 6, top: 2, bottom: 2 },
      });
    } else {
      this.demoIndicator = null;
    }

    this.hintsText = this.add.text(this.scale.width - 8, 10, t("hud.controlHints"), {
      fontFamily: "monospace",
      fontSize: "11px",
      color: "#6b7280",
    }).setOrigin(1, 0);

    this.toastContainer = this.add.container(this.scale.width / 2, 80);

    const muteKey = this.input.keyboard?.addKey("M");
    muteKey?.on("down", () => {
      Sfx.mute(!Sfx.isMuted());
      saveMutedPref(Sfx.isMuted());
      this.showToast(Sfx.isMuted() ? t("hud.muted") : t("hud.soundOn"));
      if (!Sfx.isMuted()) Sfx.click();
    });

    this.refresh();

    const langCb = () => {
      this.hintsText.setText(t("hud.controlHints"));
      if (this.demoIndicator) this.demoIndicator.setText(t("hud.demoIndicator"));
      this.refresh();
    };
    onLanguageChanged(langCb);

    player.events.on(PLAYER_EVENTS.CHANGE, () => this.refresh(), this);
    player.events.on(PLAYER_EVENTS.TOAST, (msg: string) => this.showToast(msg), this);
    player.events.on(PLAYER_EVENTS.LEVEL_UP, () => Sfx.levelUp(), this);

    this.events.on(Phaser.Scenes.Events.SHUTDOWN, () => {
      offLanguageChanged(langCb);
      player.events.off(PLAYER_EVENTS.CHANGE, undefined, this);
      player.events.off(PLAYER_EVENTS.TOAST, undefined, this);
      player.events.off(PLAYER_EVENTS.LEVEL_UP, undefined, this);
    });
  }

  private refresh() {
    const player = this.registry.get("player") as PlayerStateStore;
    const talks = this.registry.get("talks") as { id: string }[] | undefined;
    const totalTalks = talks?.length ?? 0;
    const s = player.value;
    const prog = xpProgressToNextLevel(s);
    this.levelText.setText(t("hud.level", { name: s.name, level: s.level }));
    this.xpBarFg.width = Math.max(0, Math.min(1, prog.ratio)) * 240;
    this.pointsText.setText(t("hud.points", { points: s.points }));
    this.cardsText.setText(t("hud.cards", { count: s.cards.length }));
    this.badgesText.setText(t("hud.badges", { count: s.badges.length }));
    this.talksText.setText(t("hud.talks", { count: s.attendedTalks.length, total: totalTalks }));
  }

  private showToast(msg: string) {
    const bg = this.add.rectangle(0, 0, 0, 30, 0x1e1b4b, 0.95).setStrokeStyle(1, 0x818cf8, 0.8);
    const txt = this.add.text(0, 0, msg, {
      fontFamily: "monospace",
      fontSize: "13px",
      color: "#e0e7ff",
    }).setOrigin(0.5);
    bg.width = txt.width + 24;
    const container = this.add.container(0, 0, [bg, txt]);
    this.toastContainer.add(container);
    // Stack: move existing siblings up
    const siblings = this.toastContainer.list as Phaser.GameObjects.Container[];
    siblings.forEach((c, i) => {
      this.tweens.add({ targets: c, y: (siblings.length - 1 - i) * -36, duration: 150 });
    });
    this.tweens.add({
      targets: container,
      alpha: { from: 1, to: 0 },
      delay: 2400,
      duration: 600,
      onComplete: () => container.destroy(),
    });
  }
}
