import Phaser from "phaser";
import { t } from "../i18n";
import type { PlayerStateStore } from "../systems/PlayerState";
import type { QuizBundle, Sponsor, Talk } from "../types";
import { evaluateAchievements } from "../systems/Achievements";
import { Sfx } from "../systems/Sfx";
import { DemoDirector } from "../systems/DemoDirector";
import type { DemoNavTarget } from "../systems/DemoDirector";
import { DemoMode } from "../systems/DemoMode";

const TILE = 32;
const MAP_W = 40; // tiles
const MAP_H = 28; // tiles
const SPAWN_TILE = { x: Math.floor(MAP_W / 2), y: MAP_H - 3 };
const TALK_ROOMS = [
  { x0: 5, x1: 12, y0: 2, y1: 9 },
  { x0: 18, x1: 25, y0: 2, y1: 9 },
  { x0: 31, x1: 38, y0: 2, y1: 9 },
] as const;
const SPONSOR_SPOTS = [
  { x: 4, y: 14 },
  { x: 8, y: 16 },
  { x: 12, y: 14 },
  { x: 16, y: 16 },
  { x: 22, y: 14 },
  { x: 26, y: 16 },
  { x: 30, y: 14 },
  { x: 34, y: 16 },
] as const;

type MapCell = "floor" | "wall" | "carpet" | "stage" | "door";

export default class VenueScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<"W" | "A" | "S" | "D", Phaser.Input.Keyboard.Key>;
  private interactKey!: Phaser.Input.Keyboard.Key;
  private invKey!: Phaser.Input.Keyboard.Key;
  private badgeKey!: Phaser.Input.Keyboard.Key;
  private escKey!: Phaser.Input.Keyboard.Key;

  private sponsorNpcs: {
    sponsor: Sponsor;
    sprite: Phaser.Physics.Arcade.Sprite;
    label: Phaser.GameObjects.Text;
    interactZone: Phaser.GameObjects.Zone;
  }[] = [];

  private talkZones: {
    talks: Talk[];
    roomName: string;
    zone: Phaser.GameObjects.Zone;
    label: Phaser.GameObjects.Text;
  }[] = [];

  private walls!: Phaser.Physics.Arcade.StaticGroup;

  private hint!: Phaser.GameObjects.Text;
  private playerStore!: PlayerStateStore;

  private paused = false;
  private demoDirector: DemoDirector | null = null;

  constructor() {
    super("VenueScene");
  }

  create() {
    this.playerStore = this.registry.get("player") as PlayerStateStore;
    const sponsors = this.registry.get("sponsors") as Sponsor[];
    const talks = this.registry.get("talks") as Talk[];

    // Build map
    const map = buildMap();
    validatePlayableSpace(map, SPAWN_TILE, SPONSOR_SPOTS);
    this.drawMap(map);
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);

    // Walls for physics
    this.walls = this.physics.add.staticGroup();
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (map[y][x] === "wall") {
          const w = this.walls.create(x * TILE + TILE / 2, y * TILE + TILE / 2, "tile-wall");
          w.refreshBody();
        }
      }
    }

    // Player — spawn at entrance bottom
    this.player = this.physics.add.sprite(tileToWorld(SPAWN_TILE.x), tileToWorld(SPAWN_TILE.y), "player", "down-0");
    this.player.setCollideWorldBounds(true);
    this.player.body!.setSize(18, 14).setOffset(7, 16);
    this.physics.add.collider(this.player, this.walls);

    // NPCs: spread sponsors in a zig-zag so the player always has a clean lane through the hall.
    const picks = pickSponsors(sponsors, 8);
    picks.forEach((s, i) => {
      const spot = SPONSOR_SPOTS[i];
      this.spawnSponsorNpc(s, tileToWorld(spot.x), tileToWorld(spot.y));
    });

    // Talk zones: 3 "rooms" along top, filled with talks grouped by room name
    const talksByRoom = groupTalksByRoom(talks);
    const rooms = Array.from(talksByRoom.keys()).slice(0, 3);
    rooms.forEach((roomName, i) => {
      this.spawnTalkZone(roomName, talksByRoom.get(roomName)!, TALK_ROOMS[i]);
    });

    // Cameras
    this.cameras.main.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
    this.cameras.main.setZoom(1);

    // Input
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = this.input.keyboard!.addKeys("W,A,S,D") as any;
    this.interactKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.invKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.I);
    this.badgeKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.B);
    this.escKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);

    this.hint = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "14px",
        color: "#fef3c7",
        backgroundColor: "#0b1021",
        padding: { left: 8, right: 8, top: 4, bottom: 4 },
      })
      .setDepth(1000)
      .setVisible(false);

    // HUD overlay
    this.scene.launch("HudScene");

    // Welcome toast
    this.playerStore.emitToast(t("venue.welcome", { name: this.playerStore.value.name }));

    // Demo autopilot
    if (DemoMode.isActive()) {
      DemoMode.startRun();
      this.demoDirector = new DemoDirector(this.player, () => this.buildDemoTargets());
    }
  }

  update() {
    // Demo autopilot: director handles movement, targeting, and interactions
    if (this.demoDirector?.update(this.paused)) {
      // When the run timer expires, transition to the game-over intermission
      if (!this.paused && DemoMode.isRunExpired()) {
        this.endDemoRun();
      }
      return;
    }

    if (this.paused) {
      this.player.setVelocity(0);
      this.player.anims.stop();
      return;
    }

    const speed = 180;
    let vx = 0, vy = 0;
    const left = this.cursors.left.isDown || this.wasd.A.isDown;
    const right = this.cursors.right.isDown || this.wasd.D.isDown;
    const up = this.cursors.up.isDown || this.wasd.W.isDown;
    const down = this.cursors.down.isDown || this.wasd.S.isDown;

    if (left) vx = -speed;
    else if (right) vx = speed;
    if (up) vy = -speed;
    else if (down) vy = speed;
    if (vx !== 0 && vy !== 0) { vx *= 0.707; vy *= 0.707; }

    this.player.setVelocity(vx, vy);

    if (vx < 0) this.player.anims.play("walk-left", true);
    else if (vx > 0) this.player.anims.play("walk-right", true);
    else if (vy < 0) this.player.anims.play("walk-up", true);
    else if (vy > 0) this.player.anims.play("walk-down", true);
    else { this.player.anims.stop(); this.player.setFrame("down-0"); }

    // Proximity / interaction
    const nearSponsor = this.nearestSponsor();
    const nearTalk = this.nearestTalkZone();

    if (nearSponsor) {
      this.showHint(t("venue.talkToSponsor", { name: nearSponsor.sponsor.name }), nearSponsor.sprite.x, nearSponsor.sprite.y - 28);
    } else if (nearTalk) {
      this.showHint(t("venue.attendTalk", { name: nearTalk.roomName }), nearTalk.zone.x, nearTalk.zone.y - 40);
    } else {
      this.hint.setVisible(false);
    }

    if (Phaser.Input.Keyboard.JustDown(this.interactKey)) {
      if (nearSponsor) this.openSponsorQuiz(nearSponsor.sponsor);
      else if (nearTalk) this.openTalk(nearTalk.talks);
    }

    if (Phaser.Input.Keyboard.JustDown(this.invKey)) this.openInventory("cards");
    if (Phaser.Input.Keyboard.JustDown(this.badgeKey)) this.openInventory("badges");
    if (Phaser.Input.Keyboard.JustDown(this.escKey)) this.openMenu();
  }

  private showHint(text: string, x: number, y: number) {
    this.hint.setText(text).setPosition(x, y).setOrigin(0.5).setVisible(true);
  }

  private nearestSponsor() {
    const px = this.player.x, py = this.player.y;
    for (const n of this.sponsorNpcs) {
      if (Phaser.Math.Distance.Between(px, py, n.sprite.x, n.sprite.y) < 40) return n;
    }
    return null;
  }

  private nearestTalkZone() {
    const px = this.player.x, py = this.player.y;
    for (const t of this.talkZones) {
      const dx = Math.abs(px - t.zone.x), dy = Math.abs(py - t.zone.y);
      if (dx < (t.zone.width / 2 + 16) && dy < (t.zone.height / 2 + 16)) return t;
    }
    return null;
  }

  private openSponsorQuiz(sponsor: Sponsor) {
    const quizzes = this.registry.get("quizzes") as QuizBundle[];
    this.paused = true;
    Sfx.interact();
    this.scene.launch("QuizScene", { sponsor, quizzes, onDone: () => this.resume() });
    this.scene.pause();
  }

  private openTalk(talks: Talk[]) {
    this.paused = true;
    Sfx.interact();
    this.scene.launch("TalkScene", { talks, onDone: () => this.resume() });
    this.scene.pause();
  }

  private openInventory(tab: "cards" | "badges") {
    this.paused = true;
    Sfx.click();
    this.scene.launch("InventoryScene", { tab, onDone: () => this.resume() });
    this.scene.pause();
  }

  /** Pause gameplay from an external scene (e.g., HudScene opening Settings). */
  pauseGameplay() {
    this.paused = true;
  }

  /** Resume gameplay from an external scene after settings are closed. */
  resumeGameplay() {
    this.paused = false;
  }

  private openMenu() {
    // ESC returns to main menu but keeps save.
    this.scene.stop("HudScene");
    this.scene.start("MainMenuScene");
  }

  /** Transition to the game-over intermission when a demo run expires. */
  private endDemoRun() {
    this.scene.stop("HudScene");
    this.scene.start("GameOverScene");
  }

  private resume() {
    this.paused = false;
    this.scene.resume();
    evaluateAchievements(this.playerStore, {
      sponsors: this.registry.get("sponsors") as Sponsor[],
      talks: this.registry.get("talks") as Talk[],
    });
    this.demoDirector?.onInteractionDone();
  }

  // ---- demo autopilot target factory ----

  private buildDemoTargets(): DemoNavTarget[] {
    const targets: DemoNavTarget[] = [];

    for (const npc of this.sponsorNpcs) {
      targets.push({
        id: `sponsor:${npc.sponsor.id}`,
        destination: { x: npc.sprite.x, y: npc.sprite.y },
        interact: () => this.openSponsorQuiz(npc.sponsor),
        isComplete: () =>
          this.playerStore.value.visitedSponsors.includes(npc.sponsor.id),
      });
    }

    this.talkZones.forEach((tz, i) => {
      const room = TALK_ROOMS[i];
      if (!room) return;
      const doorX = tileToWorld((room.x0 + room.x1) >> 1);
      const doorY = tileToWorld(room.y1);
      targets.push({
        id: `talk:${tz.roomName}`,
        // Waypoint just south of the door so the player approaches head-on
        waypoint: { x: doorX, y: doorY + TILE },
        // Destination inside the room where nearestTalkZone() triggers
        destination: { x: doorX, y: doorY - TILE },
        interact: () => this.openTalk(tz.talks),
        isComplete: () =>
          tz.talks.every((talk) =>
            this.playerStore.value.attendedTalks.includes(talk.id),
          ),
      });
    });

    return targets;
  }

  // ---- map drawing ----
  private drawMap(map: MapCell[][]) {
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const cell = map[y][x];
        const key =
          cell === "wall"   ? "tile-wall" :
          cell === "carpet" ? "tile-carpet" :
          cell === "stage"  ? "tile-stage" :
          cell === "door"   ? "tile-door" :
          ((x + y) % 2 === 0 ? "tile-floor" : "tile-floor2");
        this.add.image(x * TILE + TILE / 2, y * TILE + TILE / 2, key);
      }
    }
  }

  private spawnSponsorNpc(sponsor: Sponsor, x: number, y: number) {
    const tint = tierColor(sponsor.tier);
    const sprite = this.physics.add.staticSprite(x, y, "npc-sponsor");
    sprite.setTint(tint);
    const label = this.add
      .text(x, y - 26, sponsor.name, {
        fontFamily: "monospace",
        fontSize: "11px",
        color: "#f9fafb",
        backgroundColor: "#1f2937",
        padding: { left: 4, right: 4, top: 2, bottom: 2 },
      })
      .setOrigin(0.5);

    const tierTag = this.add
      .text(x, y + 22, sponsor.tier.toUpperCase(), {
        fontFamily: "monospace",
        fontSize: "9px",
        color: "#111827",
        backgroundColor: colorHex(tint),
        padding: { left: 3, right: 3, top: 1, bottom: 1 },
      })
      .setOrigin(0.5);
    tierTag.setAlpha(0.9);

    const zone = this.add.zone(x, y, 36, 36);
    this.physics.add.existing(zone, true);

    this.physics.add.collider(this.player, sprite);
    this.sponsorNpcs.push({ sponsor, sprite, label, interactZone: zone });
  }

  private spawnTalkZone(roomName: string, talks: Talk[], room: { x0: number; x1: number; y0: number; y1: number }) {
    // Draw the playable room interior so the visual bounds match where the player can walk.
    const x = (room.x0 + 1) * TILE;
    const y = (room.y0 + 1) * TILE;
    const w = (room.x1 - room.x0 - 1) * TILE;
    const h = (room.y1 - room.y0 - 1) * TILE;
    const rect = this.add.rectangle(x + w / 2, y + h / 2, w, h, 0x10b981, 0.15);
    rect.setStrokeStyle(2, 0x10b981, 0.8);

    const label = this.add
      .text(x + w / 2, y - 8, t("venue.talkRoomLabel", { room: roomName, count: talks.length }), {
        fontFamily: "monospace",
        fontSize: "13px",
        color: "#d1fae5",
        backgroundColor: "#064e3b",
        padding: { left: 6, right: 6, top: 3, bottom: 3 },
      })
      .setOrigin(0.5, 1);

    const zone = this.add.zone(x + w / 2, y + h / 2, w, h);
    this.physics.add.existing(zone, true);

    // NPC stage marker
    this.add.image(x + w / 2, y + TILE / 2, "npc-talk");

    this.talkZones.push({ roomName, talks, zone, label });
  }
}

// ---- map + helpers ----

function buildMap(): MapCell[][] {
  const map: MapCell[][] = [];
  for (let y = 0; y < MAP_H; y++) {
    const row: MapCell[] = [];
    for (let x = 0; x < MAP_W; x++) {
      if (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1) row.push("wall");
      else row.push("floor");
    }
    map.push(row);
  }

  // Talk rooms along the top (y 2-9), three rooms
  TALK_ROOMS.forEach(({ x0, x1, y0, y1 }) => {
    for (let x = x0; x <= x1; x++) {
      map[y0][x] = "wall";
      map[y1][x] = "wall";
    }
    for (let y = y0; y <= y1; y++) {
      map[y][x0] = "wall";
      map[y][x1] = "wall";
    }
    // stage tiles along inside top
    for (let x = x0 + 1; x < x1; x++) map[y0 + 1][x] = "stage";
    // door at bottom of room
    map[y1][(x0 + x1) >> 1] = "door";
  });

  // Carpet hall across middle (rows 14, 15, 16) — the sponsor alley
  for (let x = 2; x < MAP_W - 2; x++) {
    map[14][x] = "carpet";
    map[15][x] = "carpet";
    map[16][x] = "carpet";
  }

  // Entrance door at bottom middle
  map[MAP_H - 1][Math.floor(MAP_W / 2)] = "door";
  return map;
}

function pickSponsors(sponsors: Sponsor[], n: number): Sponsor[] {
  // Prioritize platinum > gold > silver > bronze > other
  const tierOrder: Record<string, number> = { platinum: 0, gold: 1, silver: 2, bronze: 3, other: 4 };
  const sorted = [...sponsors].sort((a, b) => tierOrder[a.tier] - tierOrder[b.tier]);
  return sorted.slice(0, n);
}

function groupTalksByRoom(talks: Talk[]): Map<string, Talk[]> {
  const m = new Map<string, Talk[]>();
  for (const t of talks) {
    if (!m.has(t.room)) m.set(t.room, []);
    m.get(t.room)!.push(t);
  }
  return m;
}

function tierColor(tier: string): number {
  switch (tier) {
    case "platinum": return 0xe5e7eb;
    case "gold":     return 0xfbbf24;
    case "silver":   return 0xd1d5db;
    case "bronze":   return 0xd97706;
    default:         return 0xa78bfa;
  }
}
function colorHex(n: number): string {
  return "#" + n.toString(16).padStart(6, "0");
}

function tileToWorld(tile: number): number {
  return tile * TILE + TILE / 2;
}

function validatePlayableSpace(
  map: MapCell[][],
  spawn: { x: number; y: number },
  blockedTiles: readonly { x: number; y: number }[],
) {
  const blocked = new Set(blockedTiles.map(({ x, y }) => `${x},${y}`));
  const visited = new Set<string>();
  const queue: Array<{ x: number; y: number }> = [];

  if (!isWalkable(map, spawn.x, spawn.y, blocked)) {
    throw new Error(`Spawn tile ${spawn.x},${spawn.y} is not walkable.`);
  }

  queue.push(spawn);
  visited.add(`${spawn.x},${spawn.y}`);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const neighbours = [
      { x: current.x - 1, y: current.y },
      { x: current.x + 1, y: current.y },
      { x: current.x, y: current.y - 1 },
      { x: current.x, y: current.y + 1 },
    ];

    for (const next of neighbours) {
      const key = `${next.x},${next.y}`;
      if (visited.has(key) || !isWalkable(map, next.x, next.y, blocked)) continue;
      visited.add(key);
      queue.push(next);
    }
  }

  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (!isWalkable(map, x, y, blocked)) continue;
      if (!visited.has(`${x},${y}`)) {
        throw new Error(`Unreachable playable tile at ${x},${y}.`);
      }
    }
  }
}

function isWalkable(map: MapCell[][], x: number, y: number, blocked: Set<string>): boolean {
  if (x < 0 || x >= MAP_W || y < 0 || y >= MAP_H) return false;
  if (map[y][x] === "wall") return false;
  return !blocked.has(`${x},${y}`);
}
