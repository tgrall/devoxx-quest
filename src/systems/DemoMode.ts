/**
 * Demo / kiosk mode runtime state & configuration.
 *
 * Single source of truth for whether the game is running in demo/kiosk mode,
 * how it was entered, and what session-level settings govern the demo
 * experience. Scenes and systems import `DemoMode` and read values without
 * reaching into player state or query params.
 *
 * Activation paths:
 *  1. URL-based: deploy with `?demo=1` → PreloadScene auto-starts.
 *  2. In-game:  user clicks "Demo Mode" on the main menu.
 *
 * Demo mode uses an isolated save key so normal player progress is never
 * touched (see SaveSystem).
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** How the current demo session was entered. */
export type DemoEntrySource = "url" | "menu";

/** Tunable settings for the kiosk demo loop. */
export interface DemoConfig {
  /** Total demo loop duration in ms before auto-reset (default: 5 min). */
  readonly loopDurationMs: number;
  /** Pause between demo loops in ms (intermission screen, default: 10 s). */
  readonly intermissionDurationMs: number;
  /** Whether the demo should automatically restart after intermission. */
  readonly autoRestart: boolean;
  /** Player name shown on the demo save. */
  readonly playerName: string;
  /** LocalStorage key used for demo saves (isolates from normal play). */
  readonly saveKey: string;
}

/** Read-only snapshot of the current demo runtime state. */
export interface DemoState {
  readonly active: boolean;
  readonly entrySource: DemoEntrySource | null;
  readonly config: Readonly<DemoConfig>;
}

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

const DEMO_QUERY_PARAM = "demo";

const DEFAULT_CONFIG: Readonly<DemoConfig> = {
  loopDurationMs: 5 * 60 * 1000,      // 5 minutes
  intermissionDurationMs: 10 * 1000,   // 10 seconds
  autoRestart: true,
  playerName: "Devoxx Demo",
  saveKey: "devoxx-quest:demo-save",
};

// ---------------------------------------------------------------------------
// Internal mutable state
// ---------------------------------------------------------------------------

let active = false;
let entrySource: DemoEntrySource | null = null;
let config: Readonly<DemoConfig> = DEFAULT_CONFIG;
let runStartedAt = 0;
let loopCount = 0;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export const DemoMode = {
  // -- Activation / lifecycle -----------------------------------------------

  /**
   * Check the current URL for the `?demo=1` query-param flag.
   * Call once during boot/preload.  Does NOT activate — just detects.
   */
  shouldAutoStart(): boolean {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get(DEMO_QUERY_PARAM) === "1";
    } catch {
      return false;
    }
  },

  /**
   * Activate demo mode for this session.
   * @param source - How the demo was started (`"url"` or `"menu"`).
   * @param overrides - Optional partial config overrides for this session.
   */
  activate(source: DemoEntrySource, overrides?: Partial<DemoConfig>): void {
    active = true;
    entrySource = source;
    config = overrides ? { ...DEFAULT_CONFIG, ...overrides } : DEFAULT_CONFIG;
  },

  /** Deactivate demo mode and reset internal state. */
  deactivate(): void {
    active = false;
    entrySource = null;
    config = DEFAULT_CONFIG;
    runStartedAt = 0;
    loopCount = 0;
  },

  // -- Queries (used by scenes & systems) -----------------------------------

  /** Whether demo/kiosk mode is currently active. */
  isActive(): boolean {
    return active;
  },

  /** How the current demo session was entered, or `null` if inactive. */
  getEntrySource(): DemoEntrySource | null {
    return entrySource;
  },

  /** Current demo session configuration (always returns defaults when inactive). */
  getConfig(): Readonly<DemoConfig> {
    return config;
  },

  /** Convenience: snapshot of the full runtime state. */
  getState(): DemoState {
    return { active, entrySource, config };
  },

  // -- Loop lifecycle (kiosk auto-reset) ------------------------------------

  /**
   * Mark the start of a new demo run. Call from VenueScene.create() so the
   * run timer begins when gameplay actually starts.
   */
  startRun(): void {
    runStartedAt = Date.now();
  },

  /** Whether the current run has exceeded `loopDurationMs`. */
  isRunExpired(): boolean {
    if (!active || runStartedAt === 0) return false;
    return Date.now() - runStartedAt >= config.loopDurationMs;
  },

  /** Milliseconds elapsed since the current run started. */
  getRunElapsedMs(): number {
    if (!active || runStartedAt === 0) return 0;
    return Date.now() - runStartedAt;
  },

  /** How many full demo loops have completed so far. */
  getLoopCount(): number {
    return loopCount;
  },

  /** Increment the loop counter (call before starting a fresh run). */
  incrementLoop(): void {
    loopCount++;
  },
} as const;
