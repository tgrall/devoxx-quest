/** Shared localStorage preference helpers (avoids circular imports). */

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
