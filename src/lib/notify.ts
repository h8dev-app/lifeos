/**
 * Notifications of LifeOS: the island at the top of every screen
 * (src-tauri/src/island.rs), or the system notification when the island is
 * turned off in Réglages or cannot run (no XWayland).
 */
import { invoke } from "@tauri-apps/api/core";
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import type { IslandNote } from "./island";

let allowed: boolean | null = null;

async function systemNotify(n: Omit<IslandNote, "id">): Promise<void> {
  if (allowed === null) {
    allowed = await isPermissionGranted();
    if (!allowed) allowed = (await requestPermission()) === "granted";
  }
  if (allowed) sendNotification({ title: n.title, body: [n.when, n.body].filter(Boolean).join(" · ") });
}

/** While a work session asks for quiet, notifications wait here. */
export const quiet = { on: false, held: [] as { n: Omit<IslandNote, "id">; style: string }[] };

/** Show the notifications held during a work session. */
export async function releaseHeld(): Promise<void> {
  const list = quiet.held.splice(0);
  for (const h of list) await notify(h.n, h.style);
}

/** Show a notification in the chosen style ("island" or "system"); held during a quiet work session unless `force`. */
export async function notify(n: Omit<IslandNote, "id">, style: string = "island", force = false): Promise<void> {
  if (quiet.on && !force) {
    quiet.held.push({ n, style });
    return;
  }
  if (style !== "system") {
    try {
      await invoke("island_notify", { note: { id: crypto.randomUUID(), ...n } });
      return;
    } catch (e) {
      console.error("island", e);
    }
  }
  await systemNotify(n);
}
