import Phaser from "phaser";
import { t, currentLanguage, changeLanguage, onLanguageChanged, offLanguageChanged } from "../i18n";
import { Sfx } from "../systems/Sfx";
import { SaveSystem } from "../systems/SaveSystem";
import { Leaderboard } from "../systems/Leaderboard";
import type { PlayerStateStore } from "../systems/PlayerState";

const MUTED_KEY = "devoxx-quest:muted";
const DEBUG_KEY = "devoxx-quest:debug";

export function loadMutedPref(): boolean {
  try { return localStorage.getItem(MUTED_KEY) === "1"; } catch { return false; }
}
export function saveMutedPref(v: boolean): void {
  try { localStorage.setItem(MUTED_KEY, v ? "1" : "0"); } catch { /* noop */ }
}
export function loadDebugPref(): boolean {
  try { return localStorage.getItem(DEBUG_KEY) === "1"; } catch { return false; }
}
export function saveDebugPref(v: boolean): void {
  try { localStorage.setItem(DEBUG_KEY, v ? "1" : "0"); } catch { /* noop */ }
}

interface SettingsData {
  returnScene: string;
  onDone?: () => void;
}

export default class SettingsScene extends Phaser.Scene {
  private params: SettingsData = { returnScene: "MainMenuScene" };
  private langHandler!: (lng: string) => void;

  constructor() {
    super("SettingsScene");
  }

  init(data: SettingsData) {
    this.params = data || { returnScene: "MainMenuScene" };
  }

  create() {
    this.langHandler = () => this.refreshUI();
    onLanguageChanged(this.langHandler);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offLanguageChanged(this.langHandler);
    });
    this.refreshUI();
  }

  private refreshUI() {
    this.children.removeAll();
    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, 0x0b1021).setOrigin(0);

    const cx = width / 2;
    let y = 60;

    // Title
    this.add.text(cx, y, t("settings.title"), {
      fontFamily: "monospace", fontSize: "32px", color: "#a5b4fc", fontStyle: "bold",
    }).setOrigin(0.5);
    y += 80;

    // --- Language ---
    this.add.text(cx - 200, y, t("settings.language"), {
      fontFamily: "monospace", fontSize: "18px", color: "#e0e7ff",
    }).setOrigin(0, 0.5);

    const lang = currentLanguage();
    const enBtn = this.makeToggle(cx + 80, y, "English", lang === "en", async () => {
      await changeLanguage("en");
    });
    const frBtn = this.makeToggle(cx + 200, y, "Français", lang === "fr", async () => {
      await changeLanguage("fr");
    });
    enBtn; frBtn;
    y += 60;

    // --- Sound ---
    this.add.text(cx - 200, y, t("settings.sound"), {
      fontFamily: "monospace", fontSize: "18px", color: "#e0e7ff",
    }).setOrigin(0, 0.5);

    const isMuted = Sfx.isMuted();
    this.makeToggle(cx + 80, y, t("settings.soundOn"), !isMuted, () => {
      Sfx.mute(false);
      saveMutedPref(false);
      Sfx.click();
      this.refreshUI();
    });
    this.makeToggle(cx + 200, y, t("settings.soundOff"), isMuted, () => {
      Sfx.mute(true);
      saveMutedPref(true);
      this.refreshUI();
    });
    y += 60;

    // --- Player Name ---
    const player = this.registry.get("player") as PlayerStateStore | undefined;
    this.add.text(cx - 200, y, t("settings.playerName"), {
      fontFamily: "monospace", fontSize: "18px", color: "#e0e7ff",
    }).setOrigin(0, 0.5);

    if (player) {
      this.add.text(cx + 40, y, player.value.name, {
        fontFamily: "monospace", fontSize: "16px", color: "#fef3c7",
      }).setOrigin(0, 0.5);

      this.makeButton(cx + 220, y, t("settings.changeName"), () => {
        const newName = window.prompt(t("mainMenu.promptName"), player.value.name);
        if (newName && newName.trim()) {
          player.setName(newName.trim().slice(0, 24));
          this.refreshUI();
        }
      });
    } else {
      this.add.text(cx + 40, y, "—", {
        fontFamily: "monospace", fontSize: "16px", color: "#6b7280",
      }).setOrigin(0, 0.5);
    }
    y += 60;

    // --- Reset Save Data ---
    this.add.text(cx - 200, y, t("settings.resetData"), {
      fontFamily: "monospace", fontSize: "18px", color: "#e0e7ff",
    }).setOrigin(0, 0.5);

    this.makeButton(cx + 140, y, "🗑", () => {
      if (window.confirm(t("settings.resetConfirm"))) {
        SaveSystem.clear();
        Leaderboard.clear();
        this.registry.remove("player");
        this.goBack();
      }
    }, "#b91c1c");
    y += 60;

    // --- Debug Mode ---
    this.add.text(cx - 200, y, t("settings.debugMode"), {
      fontFamily: "monospace", fontSize: "18px", color: "#e0e7ff",
    }).setOrigin(0, 0.5);

    const debug = loadDebugPref();
    this.makeToggle(cx + 80, y, t("settings.on"), debug, () => {
      saveDebugPref(true);
      this.refreshUI();
    });
    this.makeToggle(cx + 200, y, t("settings.off"), !debug, () => {
      saveDebugPref(false);
      this.refreshUI();
    });
    y += 80;

    // --- Back ---
    this.makeButton(cx, height - 60, t("settings.back"), () => this.goBack());

    // ESC to close
    const escKey = this.input.keyboard?.addKey("ESC");
    escKey?.once("down", () => this.goBack());
  }

  private goBack() {
    if (this.params.onDone) {
      this.params.onDone();
      this.scene.stop();
    } else {
      this.scene.start(this.params.returnScene);
    }
  }

  private makeToggle(x: number, y: number, label: string, active: boolean, onClick: () => void) {
    const bg = active ? "#4338ca" : "#1f2937";
    const color = active ? "#fef3c7" : "#6b7280";
    const txt = this.add.text(x, y, label, {
      fontFamily: "monospace", fontSize: "14px", color,
      backgroundColor: bg,
      padding: { left: 12, right: 12, top: 6, bottom: 6 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    txt.on("pointerover", () => { if (!active) txt.setStyle({ backgroundColor: "#312e81" }); });
    txt.on("pointerout", () => { if (!active) txt.setStyle({ backgroundColor: bg }); });
    txt.on("pointerdown", onClick);
    return txt;
  }

  private makeButton(x: number, y: number, label: string, onClick: () => void, bgColor = "#312e81") {
    const txt = this.add.text(x, y, label, {
      fontFamily: "monospace", fontSize: "16px", color: "#e0e7ff",
      backgroundColor: bgColor,
      padding: { left: 16, right: 16, top: 8, bottom: 8 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    txt.on("pointerover", () => txt.setStyle({ backgroundColor: "#4338ca" }));
    txt.on("pointerout", () => txt.setStyle({ backgroundColor: bgColor }));
    txt.on("pointerdown", onClick);
    return txt;
  }
}
