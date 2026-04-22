/**
 * Autonomous venue navigation controller for demo / kiosk mode.
 *
 * When demo mode is active the DemoDirector takes over player movement in
 * VenueScene.  It picks sponsor booths and talk rooms as targets, moves the
 * player sprite toward them (via physics velocity — no synthetic keyboard
 * events), and triggers interactions when in range.
 *
 * Design goals:
 *  - Robust unattended behaviour over perfect game strategy.
 *  - Avoids getting stuck: stuck-detection timer re-targets after 2.5 s of
 *    no progress.
 *  - Avoids hammering the same completed target: recency ring + isComplete()
 *    checks.
 *  - Gracefully wanders when every target is exhausted.
 *  - Zero impact on normal (non-demo) play — the director is only
 *    instantiated when DemoMode.isActive().
 */

import { DemoMode } from "./DemoMode";

// ── Tuning ──────────────────────────────────────────────────────────────────

const SPEED = 150; // px/s — slightly slower than human (180) for a natural look
const APPROACH_RANGE = 28; // px — close enough to a waypoint to advance phase
const INTERACT_RANGE = 36; // px — close enough to final dest to trigger interaction
const COOLDOWN_MS = 700; // ms between finishing an interaction and picking the next
const STUCK_WINDOW_MS = 2500; // ms to wait before checking progress
const STUCK_MIN_DELTA = 10; // px — must move at least this far in the window
const WANDER_INTERVAL_MS = 2800; // ms between random wander direction changes

// ── Public types ────────────────────────────────────────────────────────────

interface Point {
  x: number;
  y: number;
}

/** A potential interaction target supplied by VenueScene. */
export interface DemoNavTarget {
  /** Stable identifier (e.g. "sponsor:acme" or "talk:Room A"). */
  id: string;
  /** Optional intermediate waypoint (e.g. a room-door entrance). */
  waypoint?: Point;
  /** Position where the interaction should trigger. */
  destination: Point;
  /** Fire the interaction — expected to open a modal scene. */
  interact(): void;
  /** Whether this target is fully completed (visited / all talks attended). */
  isComplete(): boolean;
}

// ── Internal ────────────────────────────────────────────────────────────────

type Phase = "choose" | "approach" | "enter" | "cooldown" | "wander";

/**
 * Call {@link DemoDirector.update} every frame from VenueScene.
 * It returns `true` when it has taken control of the player (demo active),
 * signalling VenueScene to skip its normal keyboard-driven movement.
 */
export class DemoDirector {
  private phase: Phase = "choose";
  private target: DemoNavTarget | null = null;

  // cooldown
  private cooldownEnd = 0;

  // stuck detection
  private stuckRef: Point = { x: 0, y: 0 };
  private stuckTime = 0;

  // wander
  private wanderVec: Point = { x: 0, y: 0 };
  private wanderTime = 0;

  // recency ring — avoids ping-ponging between the same few targets
  private recentIds: string[] = [];
  private static readonly RECENT_CAP = 5;

  constructor(
    private readonly player: Phaser.Physics.Arcade.Sprite,
    private readonly getTargets: () => DemoNavTarget[],
  ) {}

  // ── Public API ──────────────────────────────────────────────────────────

  /**
   * Drive one frame of demo autopilot.
   * @param paused Whether VenueScene considers itself paused (modal open).
   * @returns `true` when the director is in control — caller should skip kbd.
   */
  update(paused: boolean): boolean {
    if (!DemoMode.isActive()) return false;

    if (paused) {
      this.halt();
      return true;
    }

    const now = Date.now();

    switch (this.phase) {
      case "choose":
        this.pickTarget(now);
        break;

      case "approach":
        this.moveToward(
          now,
          this.target?.waypoint ?? this.target?.destination ?? null,
          APPROACH_RANGE,
          "enter",
        );
        break;

      case "enter":
        this.moveToward(now, this.target?.destination ?? null, INTERACT_RANGE, null);
        break;

      case "cooldown":
        this.halt();
        if (now >= this.cooldownEnd) this.phase = "choose";
        break;

      case "wander":
        this.doWander(now);
        break;
    }

    return true;
  }

  /** Notify the director that the modal interaction has completed. */
  onInteractionDone(): void {
    this.target = null;
    this.cooldownEnd = Date.now() + COOLDOWN_MS;
    this.phase = "cooldown";
  }

  // ── Target selection ──────────────────────────────────────────────────

  private pickTarget(now: number): void {
    const all = this.getTargets();
    const open = all.filter((t) => !t.isComplete());

    // Prefer targets not recently visited
    let pool = open.filter((t) => !this.recentIds.includes(t.id));
    if (pool.length === 0) {
      this.recentIds = [];
      pool = open;
    }

    if (pool.length === 0) {
      this.beginWander(now);
      return;
    }

    // Sort by distance, then pick randomly from the closest few for variety
    const px = this.player.x;
    const py = this.player.y;
    pool.sort(
      (a, b) =>
        distSq(px, py, a.destination.x, a.destination.y) -
        distSq(px, py, b.destination.x, b.destination.y),
    );

    const range = Math.min(3, pool.length);
    this.target = pool[Math.floor(Math.random() * range)];

    // If a waypoint exists and we're far from the destination, start with approach
    if (
      this.target.waypoint &&
      distSq(px, py, this.target.destination.x, this.target.destination.y) >
        INTERACT_RANGE * INTERACT_RANGE
    ) {
      this.phase = "approach";
    } else {
      this.phase = "enter";
    }

    this.resetStuck(now);
  }

  // ── Movement ──────────────────────────────────────────────────────────

  private moveToward(
    now: number,
    goal: Point | null,
    threshold: number,
    nextPhase: Phase | null,
  ): void {
    if (!goal || !this.target) {
      this.phase = "choose";
      return;
    }

    const px = this.player.x;
    const py = this.player.y;
    const d2 = distSq(px, py, goal.x, goal.y);

    if (d2 < threshold * threshold) {
      if (nextPhase) {
        // Reached waypoint — advance to next phase
        this.phase = nextPhase;
        this.resetStuck(now);
      } else {
        // Reached interaction point — trigger
        this.halt();
        this.pushRecent(this.target.id);
        this.target.interact();
        // VenueScene sets paused=true; director halts until onInteractionDone.
        this.phase = "cooldown";
        this.cooldownEnd = Infinity; // sentinel cleared by onInteractionDone
      }
      return;
    }

    // Stuck detection: if we haven't moved enough within the window, bail
    if (now - this.stuckTime > STUCK_WINDOW_MS) {
      const movedSq = distSq(px, py, this.stuckRef.x, this.stuckRef.y);
      if (movedSq < STUCK_MIN_DELTA * STUCK_MIN_DELTA) {
        this.pushRecent(this.target.id);
        this.halt();
        this.target = null;
        this.phase = "choose";
        return;
      }
      this.resetStuck(now);
    }

    // Velocity toward goal
    const d = Math.sqrt(d2);
    const vx = ((goal.x - px) / d) * SPEED;
    const vy = ((goal.y - py) / d) * SPEED;

    this.player.setVelocity(vx, vy);
    this.applyAnim(vx, vy);
  }

  // ── Wander (all targets complete) ─────────────────────────────────────

  private beginWander(now: number): void {
    this.phase = "wander";
    this.wanderTime = now;
    this.randomWanderVec();
  }

  private doWander(now: number): void {
    if (now - this.wanderTime > WANDER_INTERVAL_MS) {
      // Re-check for available targets (state may have changed externally)
      if (this.getTargets().some((t) => !t.isComplete())) {
        this.phase = "choose";
        return;
      }
      this.randomWanderVec();
      this.wanderTime = now;
    }
    this.player.setVelocity(this.wanderVec.x, this.wanderVec.y);
    this.applyAnim(this.wanderVec.x, this.wanderVec.y);
  }

  private randomWanderVec(): void {
    const angle = Math.random() * Math.PI * 2;
    const s = SPEED * 0.5;
    this.wanderVec = { x: Math.cos(angle) * s, y: Math.sin(angle) * s };
  }

  // ── Helpers ───────────────────────────────────────────────────────────

  private halt(): void {
    this.player.setVelocity(0, 0);
    this.player.anims.stop();
    this.player.setFrame("down-0");
  }

  private applyAnim(vx: number, vy: number): void {
    if (Math.abs(vx) > Math.abs(vy)) {
      this.player.anims.play(vx < 0 ? "walk-left" : "walk-right", true);
    } else {
      this.player.anims.play(vy < 0 ? "walk-up" : "walk-down", true);
    }
  }

  private resetStuck(now: number): void {
    this.stuckTime = now;
    this.stuckRef = { x: this.player.x, y: this.player.y };
  }

  private pushRecent(id: string): void {
    this.recentIds.push(id);
    if (this.recentIds.length > DemoDirector.RECENT_CAP) this.recentIds.shift();
  }
}

// Squared distance — avoids sqrt for comparisons
function distSq(x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return dx * dx + dy * dy;
}
