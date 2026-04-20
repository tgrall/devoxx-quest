import Phaser from "phaser";
import { t } from "../i18n";
import type { PlayerStateStore } from "../systems/PlayerState";
import { ACHIEVEMENTS } from "../systems/Achievements";
import type { Sponsor } from "../types";
import { KeyboardUiNavigator, createTextFocusStyler } from "../ui/KeyboardUiNavigator";

interface InventorySceneData { tab: "cards" | "badges" | "stats"; onDone: () => void }

const INVENTORY_TAB_NAV_KEYS = {
  cards: "inventory-tab-cards",
  badges: "inventory-tab-badges",
  stats: "inventory-tab-stats",
} as const;

export default class InventoryScene extends Phaser.Scene {
  constructor() { super("InventoryScene"); }
  private params!: InventorySceneData;
  private activeTab: InventorySceneData["tab"] = "cards";
  private navigator!: KeyboardUiNavigator;
  private readonly close = () => { this.params.onDone(); this.scene.stop(); };

  init(data: InventorySceneData) { this.params = data; this.activeTab = data.tab; }

  create() {
    this.navigator = new KeyboardUiNavigator(this);
    this.render();

    this.input.keyboard!.on("keydown-ESC", this.close);
    this.input.keyboard!.on("keydown-I", this.close);
    this.input.keyboard!.on("keydown-B", this.close);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.navigator.destroy();
      this.input.keyboard?.off("keydown-ESC", this.close);
      this.input.keyboard?.off("keydown-I", this.close);
      this.input.keyboard?.off("keydown-B", this.close);
    });
  }

  private render() {
    this.navigator.clear(false);
    this.children.removeAll(true);
    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, 0x000000, 0.9).setOrigin(0).setInteractive();
    const cx = width / 2;

    this.add.text(cx, 30, t("inventory.title"), {
      fontFamily: "monospace", fontSize: "26px", color: "#a5b4fc", fontStyle: "bold",
    }).setOrigin(0.5, 0);

    const tabs: { key: InventorySceneData["tab"]; label: string }[] = [
      { key: "cards", label: t("inventory.tabCards") },
      { key: "badges", label: t("inventory.tabBadges") },
      { key: "stats", label: t("inventory.tabStats") },
    ];
    tabs.forEach((tab, i) => {
      const x = cx + (i - 1) * 200;
      const active = this.activeTab === tab.key;
      const bg = active ? "#4338ca" : "#1f2937";
      const color = active ? "#fef3c7" : "#9ca3af";
      const btn = this.add.text(x, 90, tab.label, {
        fontFamily: "monospace", fontSize: "16px",
        color,
        backgroundColor: bg,
        padding: { left: 14, right: 14, top: 8, bottom: 8 },
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      this.navigator.register({
        target: btn,
        onActivate: () => this.switchTab(tab.key),
        metadata: {
          key: INVENTORY_TAB_NAV_KEYS[tab.key],
          row: 0,
          column: i,
        },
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
    });

    if (this.activeTab === "cards") this.renderCards();
    else if (this.activeTab === "badges") this.renderBadges();
    else this.renderStats();

    this.add.text(cx, height - 24, t("inventory.closeHint"), {
      fontFamily: "monospace", fontSize: "12px", color: "#6b7280",
    }).setOrigin(0.5);

    this.navigator.focusByKey(INVENTORY_TAB_NAV_KEYS[this.activeTab]);
  }

  private switchTab(tab: InventorySceneData["tab"]) {
    if (this.activeTab === tab) {
      return;
    }

    this.activeTab = tab;
    this.render();
  }

  private renderCards() {
    const player = this.registry.get("player") as PlayerStateStore;
    const cards = player.value.cards;
    const cx = this.scale.width / 2;

    if (cards.length === 0) {
      this.add.text(cx, 200, t("inventory.noCards"), {
        fontFamily: "monospace", fontSize: "16px", color: "#9ca3af",
      }).setOrigin(0.5);
      return;
    }

    const perRow = 3;
    const cardW = 260, cardH = 120, gap = 16;
    const startX = cx - (perRow * cardW + (perRow - 1) * gap) / 2 + cardW / 2;
    const startY = 170;
    const rarityColor: Record<string, number> = { common: 0x9ca3af, rare: 0x3b82f6, epic: 0xa855f7, legendary: 0xf59e0b };

    cards.slice(0, 21).forEach((c, i) => {
      const col = i % perRow, row = Math.floor(i / perRow);
      const x = startX + col * (cardW + gap);
      const y = startY + row * (cardH + gap);
      this.add.rectangle(x, y, cardW, cardH, 0x0b1021).setStrokeStyle(2, rarityColor[c.rarity]);
      this.add.text(x, y - 40, t(`rarity.${c.rarity}`).toUpperCase(), {
        fontFamily: "monospace", fontSize: "10px", color: "#" + rarityColor[c.rarity].toString(16).padStart(6, "0"),
      }).setOrigin(0.5);
      this.add.text(x, y - 10, c.name, {
        fontFamily: "monospace", fontSize: "11px", color: "#e0e7ff", wordWrap: { width: cardW - 16 }, align: "center",
      }).setOrigin(0.5);
      this.add.text(x, y + 40, `${c.track}  ·  +${c.xp} XP`, {
        fontFamily: "monospace", fontSize: "10px", color: "#a5b4fc",
      }).setOrigin(0.5);
    });

    if (cards.length > 21) {
       this.add.text(cx, this.scale.height - 60, t("inventory.andMore", { count: cards.length - 21 }), {
         fontFamily: "monospace", fontSize: "12px", color: "#9ca3af",
       }).setOrigin(0.5);
    }
  }

  private renderBadges() {
    const player = this.registry.get("player") as PlayerStateStore;
    const badges = player.value.badges;
    const cx = this.scale.width / 2;
    const sponsors = this.registry.get("sponsors") as Sponsor[];

    if (badges.length === 0) {
      this.add.text(cx, 200, t("inventory.noBadges"), {
        fontFamily: "monospace", fontSize: "16px", color: "#9ca3af",
      }).setOrigin(0.5);
    } else {
      const perRow = 6;
      const startX = cx - ((perRow - 1) * 110) / 2;
      badges.forEach((b, i) => {
        const col = i % perRow, row = Math.floor(i / perRow);
        const x = startX + col * 110;
        const y = 180 + row * 110;
        this.add.circle(x, y, 36, 0xfde68a).setStrokeStyle(3, 0xb45309);
        this.add.text(x, y, b.icon, { fontSize: "28px" }).setOrigin(0.5);
        this.add.text(x, y + 50, b.label, {
          fontFamily: "monospace", fontSize: "10px", color: "#e0e7ff",
          wordWrap: { width: 100 }, align: "center",
        }).setOrigin(0.5);
      });
    }

    // Achievements panel
    const yStart = 180 + Math.ceil(Math.max(badges.length, 1) / 6) * 110 + 20;
    this.add.text(cx, yStart, t("inventory.achievementsTitle"), {
      fontFamily: "monospace", fontSize: "16px", color: "#fef3c7",
    }).setOrigin(0.5);
    Object.values(ACHIEVEMENTS).forEach((a, i) => {
      const unlocked = !!player.value.achievements[a.id]?.unlocked;
      const col = i % 3, row = Math.floor(i / 3);
      const x = cx - 300 + col * 300;
      const y = yStart + 30 + row * 24;
      this.add.text(x, y, `${unlocked ? "✔" : "·"} ${t(`achievements.${a.id}.label`)}`, {
        fontFamily: "monospace", fontSize: "12px", color: unlocked ? "#34d399" : "#4b5563",
      });
    });

    sponsors; // referenced for typing; could expand to show un-earned sponsor badges
  }

  private renderStats() {
    const player = this.registry.get("player") as PlayerStateStore;
    const s = player.value;
    const cx = this.scale.width / 2;
    const lines = [
      `${t("inventory.statsName")}${" ".repeat(Math.max(1, 17 - t("inventory.statsName").length))}${s.name}`,
      `${t("inventory.statsLevel")}${" ".repeat(Math.max(1, 17 - t("inventory.statsLevel").length))}${s.level}`,
      `${t("inventory.statsXp")}${" ".repeat(Math.max(1, 17 - t("inventory.statsXp").length))}${s.xp}`,
      `${t("inventory.statsPoints")}${" ".repeat(Math.max(1, 17 - t("inventory.statsPoints").length))}${s.points}`,
      `${t("inventory.statsCards")}${" ".repeat(Math.max(1, 17 - t("inventory.statsCards").length))}${s.cards.length}`,
      `${t("inventory.statsBadges")}${" ".repeat(Math.max(1, 17 - t("inventory.statsBadges").length))}${s.badges.length}`,
      `${t("inventory.statsSponsors")}${" ".repeat(Math.max(1, 17 - t("inventory.statsSponsors").length))}${s.visitedSponsors.length}`,
      `${t("inventory.statsTalks")}${" ".repeat(Math.max(1, 17 - t("inventory.statsTalks").length))}${s.attendedTalks.length}`,
    ];
    this.add.text(cx, 220, lines.join("\n"), {
      fontFamily: "monospace", fontSize: "18px", color: "#e0e7ff", align: "left",
    }).setOrigin(0.5);
  }
}
