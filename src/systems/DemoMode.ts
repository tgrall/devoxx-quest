/**
 * Demo / kiosk mode entrypoint helpers.
 *
 * Two activation paths:
 *  1. URL-based: deploy with `?demo=1` query param → auto-starts demo after preload.
 *  2. In-game: call `DemoMode.activate()` from any scene (e.g. a menu button).
 *
 * Demo mode uses an isolated save key so normal player progress is never touched.
 * The full kiosk loop (5-min timer, intermission, auto-restart) will be added in
 * a later todo — this module only handles activation detection and the flag.
 */

const DEMO_QUERY_PARAM = "demo";

let active = false;

export const DemoMode = {
  /** Name shown on the demo player's save. */
  DEMO_PLAYER_NAME: "Devoxx Demo",

  /** LocalStorage key prefix used by demo mode (isolates saves from normal play). */
  SAVE_KEY: "devoxx-quest:demo-save",

  /**
   * Check the current URL for the demo query-param flag.
   * Call once during boot/preload. Does NOT activate — just detects.
   */
  shouldAutoStart(): boolean {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get(DEMO_QUERY_PARAM) === "1";
    } catch {
      return false;
    }
  },

  /** Mark demo mode as active for the rest of this session. */
  activate(): void {
    active = true;
  },

  /** Deactivate demo mode (useful for returning to normal play). */
  deactivate(): void {
    active = false;
  },

  /** Whether demo/kiosk mode is currently active. */
  isActive(): boolean {
    return active;
  },
} as const;
