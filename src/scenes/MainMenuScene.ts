import Phaser from "phaser";
import { offLanguageChanged, onLanguageChanged, t } from "../i18n";
import { SaveSystem } from "../systems/SaveSystem";
import { createNewPlayer, PlayerStateStore } from "../systems/PlayerState";
import { createTextFocusStyler, KeyboardUiNavigator } from "../ui/KeyboardUiNavigator";
import { DemoMode } from "../systems/DemoMode";

const menuButtonStyler = createTextFocusStyler({
  defaultBackground: "#312e81",
  focusedBackground: "#4338ca",
  hoverBackground: "#4338ca",
  focusedHoverBackground: "#4338ca",
  defaultColor: "#e0e7ff",
  focusedColor: "#e0e7ff",
});

export default class MainMenuScene extends Phaser.Scene {
  private langHandler!: (lng: string) => void;
  private navigator!: KeyboardUiNavigator;

  constructor() {
    super("MainMenuScene");
  }

  create() {
    this.navigator = new KeyboardUiNavigator(this, {
      autoFocus: true,
      allowHorizontalNavigation: false,
    });
    this.langHandler = () => this.refreshUI();
    onLanguageChanged(this.langHandler);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offLanguageChanged(this.langHandler);
    });
    this.refreshUI();
  }

  private refreshUI() {
    this.navigator.clear(false);
    this.children.removeAll(true);

    const { width, height } = this.scale;
    const cx = width / 2, cy = height / 2;

    this.add.rectangle(0, 0, width, height, 0x0b1021).setOrigin(0);

    this.add
      .text(cx, cy - 180, t("mainMenu.title"), {
        fontFamily: "monospace",
        fontSize: "56px",
        color: "#a5b4fc",
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    this.add
      .text(cx, cy - 130, t("mainMenu.subtitle"), {
        fontFamily: "monospace",
        fontSize: "16px",
        color: "#818cf8",
      })
      .setOrigin(0.5);

    const existing = SaveSystem.load();

    this.makeButton("new-game", cx, cy - 20, t(existing ? "mainMenu.newGameReset" : "mainMenu.newGame"), () => {
      const defaultName = existing?.name || t("mainMenu.defaultName");
      const name = window.prompt(t("mainMenu.promptName"), defaultName) || t("mainMenu.defaultName");
      const state = createNewPlayer(name.slice(0, 24));
      SaveSystem.save(state);
      this.registry.set("player", new PlayerStateStore(state));
      this.scene.start("VenueScene");
    });

    if (existing) {
      this.makeButton(
        "continue",
        cx,
        cy + 40,
        t("mainMenu.continueAs", { name: existing.name, level: existing.level, xp: existing.xp }),
        () => {
          this.registry.set("player", new PlayerStateStore(existing));
          this.scene.start("VenueScene");
        },
      );
    }

    this.makeButton("leaderboard", cx, cy + (existing ? 100 : 40), t("mainMenu.leaderboard"), () => {
      this.scene.start("GameOverScene", { viewOnly: true });
    });

    this.makeButton("settings", cx, cy + (existing ? 160 : 100), t("mainMenu.settings"), () => {
      this.scene.start("SettingsScene", { returnScene: "MainMenuScene" });
    });

    this.makeButton("demo-mode", cx, cy + (existing ? 220 : 160), t("mainMenu.demoMode"), () => {
      this.startDemoMode();
    });

    this.add
      .text(cx, height - 40, t("mainMenu.controls"), {
        fontFamily: "monospace",
        fontSize: "12px",
        color: "#6b7280",
      })
      .setOrigin(0.5);

    this.add
      .text(cx, height - 20, t("mainMenu.attribution"), {
        fontFamily: "monospace",
        fontSize: "10px",
        color: "#4b5563",
      })
      .setOrigin(0.5);

    this.add
      .text(cx, height - 6, `v${__APP_VERSION__}`, {
        fontFamily: "monospace",
        fontSize: "9px",
        color: "#374151",
      })
      .setOrigin(0.5);
  }

  /**
   * In-game entrypoint for demo/kiosk mode.
   * Activates isolated save state and jumps straight into the venue.
   */
  private startDemoMode() {
    DemoMode.activate("menu");
    const state = createNewPlayer(DemoMode.getConfig().playerName);
    this.registry.set("player", new PlayerStateStore(state));
    this.scene.start("VenueScene");
  }

  private makeButton(key: string, x: number, y: number, label: string, onClick: () => void) {
    const btn = this.add
      .text(x, y, label, {
        fontFamily: "monospace",
        fontSize: "20px",
        color: "#e0e7ff",
        backgroundColor: "#312e81",
        padding: { left: 20, right: 20, top: 10, bottom: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.navigator.register({
      target: btn,
      onActivate: onClick,
      metadata: { key },
      applyStyle: menuButtonStyler,
    });
    return btn;
  }
}
