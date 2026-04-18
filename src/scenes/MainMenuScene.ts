import Phaser from "phaser";
import { SaveSystem } from "../systems/SaveSystem";
import { createNewPlayer, PlayerStateStore } from "../systems/PlayerState";

export default class MainMenuScene extends Phaser.Scene {
  constructor() {
    super("MainMenuScene");
  }

  create() {
    const { width, height } = this.scale;
    const cx = width / 2, cy = height / 2;

    this.add.rectangle(0, 0, width, height, 0x0b1021).setOrigin(0);

    this.add
      .text(cx, cy - 180, "DEVOXX QUEST", {
        fontFamily: "monospace",
        fontSize: "56px",
        color: "#a5b4fc",
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    this.add
      .text(cx, cy - 130, "Devoxx France 2026 — unofficial fan game", {
        fontFamily: "monospace",
        fontSize: "16px",
        color: "#818cf8",
      })
      .setOrigin(0.5);

    const existing = SaveSystem.load();

    const newBtn = this.makeButton(cx, cy - 20, existing ? "▶  New Game  (reset)" : "▶  New Game", () => {
      const name = window.prompt("Your developer name?", existing?.name || "Dev") || "Dev";
      const state = createNewPlayer(name.slice(0, 24));
      SaveSystem.save(state);
      this.registry.set("player", new PlayerStateStore(state));
      this.scene.start("VenueScene");
    });

    if (existing) {
      this.makeButton(cx, cy + 40, `⏵  Continue as ${existing.name}  (L${existing.level}, ${existing.xp} XP)`, () => {
        this.registry.set("player", new PlayerStateStore(existing));
        this.scene.start("VenueScene");
      });
    }

    this.makeButton(cx, cy + (existing ? 100 : 40), "🏆  Leaderboard", () => {
      this.scene.start("GameOverScene", { viewOnly: true });
    });

    this.add
      .text(cx, height - 40, "Controls: Arrows/WASD to move • SPACE to interact • I inventory • B badges • ESC menu", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: "#6b7280",
      })
      .setOrigin(0.5);

    this.add
      .text(cx, height - 20, "Data: devoxx.fr + devoxxfr2026.cfp.dev  •  Art: CC0 procedural  •  Fan project", {
        fontFamily: "monospace",
        fontSize: "10px",
        color: "#4b5563",
      })
      .setOrigin(0.5);
  }

  private makeButton(x: number, y: number, label: string, onClick: () => void) {
    const t = this.add
      .text(x, y, label, {
        fontFamily: "monospace",
        fontSize: "20px",
        color: "#e0e7ff",
        backgroundColor: "#312e81",
        padding: { left: 20, right: 20, top: 10, bottom: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    t.on("pointerover", () => t.setStyle({ backgroundColor: "#4338ca" }));
    t.on("pointerout", () => t.setStyle({ backgroundColor: "#312e81" }));
    t.on("pointerdown", onClick);
    return t;
  }
}
