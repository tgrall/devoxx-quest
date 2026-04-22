import Phaser from "phaser";
import { t } from "../i18n";
import { Leaderboard } from "../systems/Leaderboard";
import { createNewPlayer, PlayerStateStore } from "../systems/PlayerState";
import { Sfx } from "../systems/Sfx";
import { createTextFocusStyler, KeyboardUiNavigator } from "../ui/KeyboardUiNavigator";
import { DemoMode } from "../systems/DemoMode";

interface Data { viewOnly?: boolean }

export default class GameOverScene extends Phaser.Scene {
  constructor() { super("GameOverScene"); }

  private params: Data = {};
  init(data: Data) { this.params = data || {}; }

  create() {
    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, 0x0b1021).setOrigin(0);
    let navigated = false;
    const goToMainMenu = () => {
      if (navigated) return;
      navigated = true;
      this.scene.start("MainMenuScene");
    };

    const player = this.registry.get("player") as PlayerStateStore | undefined;

    if (!this.params.viewOnly && player) {
      Leaderboard.submit(player.value);
      Sfx.gameOver();
    }
    const entries = Leaderboard.load();
    const cx = width / 2;

    this.add.text(cx, 50, this.params.viewOnly ? t("gameOver.leaderboardTitle") : t("gameOver.runComplete"), {
      fontFamily: "monospace", fontSize: "32px", color: "#fef3c7", fontStyle: "bold",
    }).setOrigin(0.5);

    if (!this.params.viewOnly && player) {
      const s = player.value;
      this.add.text(cx, 110, t("gameOver.finalStats", {
        name: s.name,
        level: s.level,
        xp: s.xp,
        points: s.points,
        cards: s.cards.length,
        badges: s.badges.length,
      }), {
        fontFamily: "monospace", fontSize: "16px", color: "#a5b4fc",
      }).setOrigin(0.5);
    }

    this.add.text(cx, 170, t("gameOver.top10"), {
      fontFamily: "monospace", fontSize: "18px", color: "#a5b4fc",
    }).setOrigin(0.5);

    this.add.text(cx - 320, 210, t("gameOver.columnHeaders"), {
      fontFamily: "monospace", fontSize: "12px", color: "#6b7280",
    });

    if (entries.length === 0) {
      this.add.text(cx, 260, t("gameOver.noRuns"), {
        fontFamily: "monospace", fontSize: "16px", color: "#9ca3af",
      }).setOrigin(0.5);
    } else {
      entries.forEach((e, i) => {
        const pts = e.points || 0;
        const score = e.xp + pts;
        const talks = e.talks ?? 0;
        const line = `${String(i + 1).padStart(2, " ")}.   ${e.name.padEnd(18).slice(0, 18)}  ${String(e.level).padEnd(6)}  ${String(e.xp).padEnd(6)}  ${String(pts).padEnd(6)}  ${String(score).padEnd(6)}  ${String(e.cards).padEnd(6)}  ${String(e.badges).padEnd(6)}  ${talks}`;
        this.add.text(cx - 320, 240 + i * 22, line, {
          fontFamily: "monospace", fontSize: "14px", color: i === 0 ? "#fde68a" : "#e0e7ff",
        });
      });
    }

    this.add.text(cx, 240 + Math.max(entries.length, 1) * 22 + 16, t("gameOver.scoringExplanation"), {
      fontFamily: "monospace", fontSize: "11px", color: "#6b7280",
    }).setOrigin(0.5);

    const btn = this.add.text(cx, height - 60, t("gameOver.mainMenu"), {
      fontFamily: "monospace", fontSize: "18px", color: "#e0e7ff",
      backgroundColor: "#312e81",
      padding: { left: 20, right: 20, top: 10, bottom: 10 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    if (this.params.viewOnly) {
      // Demo mode: auto-progress after briefly showing the leaderboard
      if (DemoMode.isActive()) {
        this.events.emit("demo:gameover-shown");
        this.time.delayedCall(DemoMode.getConfig().intermissionDurationMs, goToMainMenu);
        return;
      }

      this.add.text(cx, height - 24, t("gameOver.navigationHint"), {
        fontFamily: "monospace", fontSize: "11px", color: "#6b7280",
      }).setOrigin(0.5);

      const navigator = new KeyboardUiNavigator(this, {
        autoFocus: true,
        allowSpaceActivation: true,
      });

      navigator.register({
        target: btn,
        onActivate: goToMainMenu,
        metadata: { key: "main-menu", row: 0, column: 0 },
        applyStyle: createTextFocusStyler({
          defaultBackground: "#312e81",
          focusedBackground: "#4338ca",
          hoverBackground: "#4338ca",
          focusedHoverBackground: "#4338ca",
          defaultColor: "#e0e7ff",
          focusedColor: "#fef3c7",
          hoverColor: "#e0e7ff",
          focusedHoverColor: "#fef3c7",
        }),
      });

      this.input.keyboard?.once("keydown-ESC", goToMainMenu);
      return;
    }

    // Demo mode: auto-progress after showing run results
    if (DemoMode.isActive()) {
      this.events.emit("demo:gameover-shown");
      const cfg = DemoMode.getConfig();
      if (cfg.autoRestart) {
        // Kiosk loop: intermission then restart with a fresh player
        this.time.delayedCall(cfg.intermissionDurationMs, () => {
          if (navigated) return;
          navigated = true;
          DemoMode.incrementLoop();
          const freshState = createNewPlayer(cfg.playerName);
          this.registry.set("player", new PlayerStateStore(freshState));
          this.scene.start("VenueScene");
        });
      } else {
        this.time.delayedCall(cfg.intermissionDurationMs, goToMainMenu);
      }
      return;
    }

    btn.on("pointerdown", goToMainMenu);
    this.input.keyboard!.once("keydown-SPACE", goToMainMenu);
    this.input.keyboard!.once("keydown-ENTER", goToMainMenu);
    this.input.keyboard!.once("keydown-ESC", goToMainMenu);
  }
}
