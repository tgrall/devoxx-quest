import Phaser from "phaser";
import { t, currentLanguage, changeLanguage, onLanguageChanged, offLanguageChanged } from "../i18n";
import { Sfx } from "../systems/Sfx";
import { SaveSystem } from "../systems/SaveSystem";
import { Leaderboard } from "../systems/Leaderboard";
import { DemoMode } from "../systems/DemoMode";
import type { PlayerStateStore } from "../systems/PlayerState";
import {
  KeyboardUiNavigator,
  createTextFocusStyler,
  type UiNavigationSnapshot,
} from "../ui/KeyboardUiNavigator";
import {
  loadMutedPref, saveMutedPref,
  loadDebugPref, saveDebugPref,
} from "../systems/prefs";

export { loadMutedPref, saveMutedPref, loadDebugPref, saveDebugPref };

const SETTINGS_NAV_KEYS = {
  languageEn: "settings-language-en",
  languageFr: "settings-language-fr",
  soundOn: "settings-sound-on",
  soundOff: "settings-sound-off",
  playerNameChange: "settings-player-name-change",
  reset: "settings-reset",
  debugOn: "settings-debug-on",
  debugOff: "settings-debug-off",
  demoExit: "settings-demo-exit",
  back: "settings-back",
} as const;

type SettingsNavKey = typeof SETTINGS_NAV_KEYS[keyof typeof SETTINGS_NAV_KEYS];

interface SettingsData {
  returnScene: string;
  onDone?: () => void;
}

export default class SettingsScene extends Phaser.Scene {
  private params: SettingsData = { returnScene: "MainMenuScene" };
  private langHandler!: (lng: string) => void;
  private navigator!: KeyboardUiNavigator;

  constructor() {
    super("SettingsScene");
  }

  init(data: SettingsData) {
    this.params = data || { returnScene: "MainMenuScene" };
  }

  create() {
    this.navigator = new KeyboardUiNavigator(this);
    this.langHandler = () => this.refreshUI();
    onLanguageChanged(this.langHandler);

    // Register ESC once; re-add after each use so it works after goBack→re-open
    const registerEsc = () => {
      const escKey = this.input.keyboard?.addKey("ESC");
      escKey?.once("down", () => { this.goBack(); });
    };
    registerEsc();
    this.events.on(Phaser.Scenes.Events.CREATE, registerEsc);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.navigator.destroy();
      offLanguageChanged(this.langHandler);
    });
    this.refreshUI();
  }

  private refreshUI() {
    const focusSnapshot = this.navigator.captureFocus();
    this.navigator.clear(false);
    this.children.removeAll(true);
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
    this.makeToggle(cx + 80, y, "English", lang === "en", async () => {
      await changeLanguage("en");
    }, {
      key: SETTINGS_NAV_KEYS.languageEn,
      row: 0,
      column: 0,
    });
    this.makeToggle(cx + 200, y, "Français", lang === "fr", async () => {
      await changeLanguage("fr");
    }, {
      key: SETTINGS_NAV_KEYS.languageFr,
      row: 0,
      column: 1,
    });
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
    }, {
      key: SETTINGS_NAV_KEYS.soundOn,
      row: 1,
      column: 0,
    });
    this.makeToggle(cx + 200, y, t("settings.soundOff"), isMuted, () => {
      Sfx.mute(true);
      saveMutedPref(true);
      this.refreshUI();
    }, {
      key: SETTINGS_NAV_KEYS.soundOff,
      row: 1,
      column: 1,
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
      }, {
        key: SETTINGS_NAV_KEYS.playerNameChange,
        row: 2,
        column: 0,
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
    }, {
      key: SETTINGS_NAV_KEYS.reset,
      row: 3,
      column: 0,
      bgColor: "#b91c1c",
    });
    y += 60;

    // --- Debug Mode ---
    this.add.text(cx - 200, y, t("settings.debugMode"), {
      fontFamily: "monospace", fontSize: "18px", color: "#e0e7ff",
    }).setOrigin(0, 0.5);

    const debug = loadDebugPref();
    this.makeToggle(cx + 80, y, t("settings.on"), debug, () => {
      saveDebugPref(true);
      this.refreshUI();
    }, {
      key: SETTINGS_NAV_KEYS.debugOn,
      row: 4,
      column: 0,
    });
    this.makeToggle(cx + 200, y, t("settings.off"), !debug, () => {
      saveDebugPref(false);
      this.refreshUI();
    }, {
      key: SETTINGS_NAV_KEYS.debugOff,
      row: 4,
      column: 1,
    });
    y += 60;

    // --- Demo Mode ---
    this.add.text(cx - 200, y, t("settings.demoModeLabel"), {
      fontFamily: "monospace", fontSize: "18px", color: "#e0e7ff",
    }).setOrigin(0, 0.5);

    const demoActive = DemoMode.isActive();
    const demoStatusColor = demoActive ? "#34d399" : "#6b7280";
    this.add.text(cx + 40, y, demoActive ? t("settings.demoModeActive") : t("settings.demoModeInactive"), {
      fontFamily: "monospace", fontSize: "16px", color: demoStatusColor,
    }).setOrigin(0, 0.5);

    if (demoActive) {
      this.makeButton(cx + 200, y, t("settings.exitDemoMode"), () => {
        if (window.confirm(t("settings.demoModeExitConfirm"))) {
          DemoMode.deactivate();
          this.registry.remove("player");
          this.scene.stop("HudScene");
          this.scene.start("MainMenuScene");
        }
      }, {
        key: SETTINGS_NAV_KEYS.demoExit,
        row: 5,
        column: 0,
        bgColor: "#7c3aed",
      });
    }
    y += 80;

    // --- Back ---
    this.makeButton(cx, height - 60, t("settings.back"), () => this.goBack(), {
      key: SETTINGS_NAV_KEYS.back,
      row: 6,
      column: 0,
    });

    this.add.text(cx, height - 28, t("settings.navigationHint"), {
      fontFamily: "monospace", fontSize: "11px", color: "#6b7280",
    }).setOrigin(0.5);

    this.add.text(cx, height - 16, `v${__APP_VERSION__}`, {
      fontFamily: "monospace", fontSize: "9px", color: "#374151",
    }).setOrigin(0.5);

    if (focusSnapshot) {
      if (!this.restoreFocus(focusSnapshot)) {
        this.navigator.focusByKey(SETTINGS_NAV_KEYS.back);
      }
    } else if (!this.navigator.focusByKey(lang === "fr" ? SETTINGS_NAV_KEYS.languageFr : SETTINGS_NAV_KEYS.languageEn)) {
      this.navigator.focusByKey(SETTINGS_NAV_KEYS.back);
    }
  }

  private goBack() {
    if (this.params.onDone) {
      this.params.onDone();
      this.scene.stop();
    } else {
      this.scene.start(this.params.returnScene);
    }
  }

  private restoreFocus(snapshot: UiNavigationSnapshot | null) {
    return this.navigator.restoreFocus(snapshot, { fallbackKey: SETTINGS_NAV_KEYS.back });
  }

  private makeToggle(
    x: number,
    y: number,
    label: string,
    active: boolean,
    onClick: () => void,
    navigation: { key: SettingsNavKey; row: number; column: number },
  ) {
    const bg = active ? "#4338ca" : "#1f2937";
    const color = active ? "#fef3c7" : "#6b7280";
    const txt = this.add.text(x, y, label, {
      fontFamily: "monospace", fontSize: "14px", color,
      backgroundColor: bg,
      padding: { left: 12, right: 12, top: 6, bottom: 6 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    return this.navigator.register({
      target: txt,
      onActivate: onClick,
      metadata: navigation,
      applyStyle: createTextFocusStyler({
        defaultBackground: bg,
        focusedBackground: active ? "#6366f1" : "#312e81",
        hoverBackground: active ? "#4f46e5" : "#312e81",
        focusedHoverBackground: active ? "#6366f1" : "#4338ca",
        defaultColor: color,
        focusedColor: active ? "#fef3c7" : "#e0e7ff",
        hoverColor: active ? "#fef3c7" : "#e0e7ff",
        focusedHoverColor: active ? "#fef3c7" : "#e0e7ff",
      }),
    });
  }

  private makeButton(
    x: number,
    y: number,
    label: string,
    onClick: () => void,
    navigation: { key: SettingsNavKey; row: number; column: number; bgColor?: string },
  ) {
    const bgColor = navigation.bgColor ?? "#312e81";
    const focusedBackground = bgColor === "#b91c1c" ? "#dc2626" : "#4338ca";
    const txt = this.add.text(x, y, label, {
      fontFamily: "monospace", fontSize: "16px", color: "#e0e7ff",
      backgroundColor: bgColor,
      padding: { left: 16, right: 16, top: 8, bottom: 8 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    return this.navigator.register({
      target: txt,
      onActivate: onClick,
      metadata: navigation,
      applyStyle: createTextFocusStyler({
        defaultBackground: bgColor,
        focusedBackground,
        hoverBackground: focusedBackground,
        focusedHoverBackground: focusedBackground,
        defaultColor: "#e0e7ff",
        focusedColor: "#fef3c7",
        hoverColor: "#fef3c7",
        focusedHoverColor: "#fef3c7",
      }),
    });
  }
}
