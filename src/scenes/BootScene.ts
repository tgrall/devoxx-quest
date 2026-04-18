import Phaser from "phaser";

/**
 * Generates all the placeholder textures procedurally so the game ships
 * with zero binary art assets. Replace later with CC0 tilesets if desired.
 */
export default class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  preload() {}

  create() {
    this.makeTile("tile-floor", 0x2e1a47, 0x3b2359, "dot");
    this.makeTile("tile-floor2", 0x1e1433, 0x2a1b47, "dot");
    this.makeTile("tile-carpet", 0x6b21a8, 0x7c2ac2, "stripe");
    this.makeTile("tile-wall", 0x111827, 0x1f2937, "block");
    this.makeTile("tile-door", 0xf59e0b, 0xd97706, "stripe");
    this.makeTile("tile-stage", 0x10b981, 0x059669, "block");

    // Player sprite (4 directions x 3 frames) — simple pixel avatar
    this.makePlayerSheet();

    // NPC sprite (sponsor = little robot-ish figure)
    this.makeNpcSprite("npc-sponsor", 0xf472b6, 0xec4899);
    this.makeNpcSprite("npc-talk", 0x60a5fa, 0x3b82f6);

    // UI assets
    this.makeDialogBox();

    this.scene.start("PreloadScene");
  }

  // ------- helpers -------

  private makeTile(key: string, base: number, accent: number, pattern: "dot" | "stripe" | "block") {
    const size = 32;
    const g = this.add.graphics();
    g.fillStyle(base, 1).fillRect(0, 0, size, size);
    g.fillStyle(accent, 1);
    if (pattern === "dot") {
      for (let x = 4; x < size; x += 8) for (let y = 4; y < size; y += 8) g.fillRect(x, y, 2, 2);
    } else if (pattern === "stripe") {
      for (let y = 0; y < size; y += 6) g.fillRect(0, y, size, 2);
    } else {
      g.fillRect(2, 2, size - 4, size - 4);
      g.fillStyle(base, 1).fillRect(6, 6, size - 12, size - 12);
    }
    // subtle border
    g.lineStyle(1, 0x000000, 0.25).strokeRect(0, 0, size, size);
    g.generateTexture(key, size, size);
    g.destroy();
  }

  private makePlayerSheet() {
    // 4 rows (down, left, right, up) x 3 frames
    const fw = 32, fh = 32;
    const cols = 3, rows = 4;
    const rt = this.make.renderTexture({ width: fw * cols, height: fh * rows }, false);
    const g = this.add.graphics();

    const bodyColors = [0x2563eb, 0x1d4ed8, 0x3b82f6];
    const hair = 0x1f2937;
    const skin = 0xfcd5b5;

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        g.clear();
        const bob = col === 1 ? 0 : col === 0 ? 1 : -1;
        // shadow
        g.fillStyle(0x000000, 0.3).fillEllipse(16, 28, 18, 5);
        // body
        g.fillStyle(bodyColors[col], 1).fillRect(9, 14 + bob, 14, 12);
        // laptop / badge (small yellow strip)
        g.fillStyle(0xfbbf24, 1).fillRect(11, 17 + bob, 10, 2);
        // head
        g.fillStyle(skin, 1).fillRect(10, 5 + bob, 12, 10);
        // hair
        g.fillStyle(hair, 1).fillRect(10, 5 + bob, 12, 3);
        // eyes - direction
        g.fillStyle(0x000000, 1);
        if (row === 0) { g.fillRect(13, 10 + bob, 2, 2); g.fillRect(18, 10 + bob, 2, 2); }       // down
        else if (row === 1) { g.fillRect(12, 10 + bob, 2, 2); }                                    // left
        else if (row === 2) { g.fillRect(18, 10 + bob, 2, 2); }                                    // right
        // up: no eyes visible
        g.generateTexture(`__player_frame_${row}_${col}`, fw, fh);
        rt.drawFrame(`__player_frame_${row}_${col}`, undefined, col * fw, row * fh);
      }
    }
    rt.saveTexture("player");
    // split into frames
    this.textures.get("player").add("down-0", 0, 0, 0, fw, fh);
    this.textures.get("player").add("down-1", 0, fw, 0, fw, fh);
    this.textures.get("player").add("down-2", 0, fw * 2, 0, fw, fh);
    this.textures.get("player").add("left-0", 0, 0, fh, fw, fh);
    this.textures.get("player").add("left-1", 0, fw, fh, fw, fh);
    this.textures.get("player").add("left-2", 0, fw * 2, fh, fw, fh);
    this.textures.get("player").add("right-0", 0, 0, fh * 2, fw, fh);
    this.textures.get("player").add("right-1", 0, fw, fh * 2, fw, fh);
    this.textures.get("player").add("right-2", 0, fw * 2, fh * 2, fw, fh);
    this.textures.get("player").add("up-0", 0, 0, fh * 3, fw, fh);
    this.textures.get("player").add("up-1", 0, fw, fh * 3, fw, fh);
    this.textures.get("player").add("up-2", 0, fw * 2, fh * 3, fw, fh);

    // animations
    this.anims.create({ key: "walk-down", frames: [{ key: "player", frame: "down-0" }, { key: "player", frame: "down-1" }, { key: "player", frame: "down-0" }, { key: "player", frame: "down-2" }], frameRate: 8, repeat: -1 });
    this.anims.create({ key: "walk-left", frames: [{ key: "player", frame: "left-0" }, { key: "player", frame: "left-1" }, { key: "player", frame: "left-0" }, { key: "player", frame: "left-2" }], frameRate: 8, repeat: -1 });
    this.anims.create({ key: "walk-right", frames: [{ key: "player", frame: "right-0" }, { key: "player", frame: "right-1" }, { key: "player", frame: "right-0" }, { key: "player", frame: "right-2" }], frameRate: 8, repeat: -1 });
    this.anims.create({ key: "walk-up", frames: [{ key: "player", frame: "up-0" }, { key: "player", frame: "up-1" }, { key: "player", frame: "up-0" }, { key: "player", frame: "up-2" }], frameRate: 8, repeat: -1 });
    this.anims.create({ key: "idle-down", frames: [{ key: "player", frame: "down-0" }], frameRate: 1 });

    g.destroy();
    rt.destroy();
  }

  private makeNpcSprite(key: string, base: number, accent: number) {
    const size = 32;
    const g = this.add.graphics();
    // shadow
    g.fillStyle(0x000000, 0.3).fillEllipse(16, 29, 20, 5);
    // body (rounded rect with accent border)
    g.fillStyle(accent, 1).fillRoundedRect(6, 8, 20, 20, 4);
    g.fillStyle(base, 1).fillRoundedRect(8, 10, 16, 16, 3);
    // "screen" face
    g.fillStyle(0x0b1021, 1).fillRect(11, 13, 10, 6);
    // eyes
    g.fillStyle(0xfef3c7, 1).fillRect(13, 15, 2, 2).fillRect(17, 15, 2, 2);
    // antenna
    g.fillStyle(accent, 1).fillRect(15, 3, 2, 5);
    g.fillStyle(0xfef3c7, 1).fillCircle(16, 3, 2);
    g.generateTexture(key, size, size);
    g.destroy();
  }

  private makeDialogBox() {
    const w = 720, h = 160;
    const g = this.add.graphics();
    g.fillStyle(0x0b1021, 0.92).fillRoundedRect(0, 0, w, h, 12);
    g.lineStyle(3, 0xa5b4fc, 1).strokeRoundedRect(0, 0, w, h, 12);
    g.generateTexture("dialog-box", w, h);
    g.destroy();
  }
}
