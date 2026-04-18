import Phaser from "phaser";
import "./i18n"; // initialize i18next before scenes
import BootScene from "./scenes/BootScene";
import PreloadScene from "./scenes/PreloadScene";
import MainMenuScene from "./scenes/MainMenuScene";
import VenueScene from "./scenes/VenueScene";
import HudScene from "./scenes/HudScene";
import QuizScene from "./scenes/QuizScene";
import TalkScene from "./scenes/TalkScene";
import InventoryScene from "./scenes/InventoryScene";
import GameOverScene from "./scenes/GameOverScene";
import SettingsScene from "./scenes/SettingsScene";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "game",
  backgroundColor: "#0b1021",
  pixelArt: true,
  width: 960,
  height: 640,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 960,
    height: 640,
  },
  physics: {
    default: "arcade",
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
    },
  },
  scene: [
    BootScene,
    PreloadScene,
    MainMenuScene,
    VenueScene,
    HudScene,
    QuizScene,
    TalkScene,
    InventoryScene,
    GameOverScene,
    SettingsScene,
  ],
};

const gameInstance = new Phaser.Game(config);
(window as any).phaserGame = gameInstance;
