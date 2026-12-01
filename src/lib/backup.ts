/**
 * Backups (see src-tauri/src/backup.rs): Rust copies the notes into a new
 * backup folder, then the database is written there with `VACUUM INTO`,
 * a consistent copy even while LifeOS uses it.
 */
import { invoke } from "@tauri-apps/api/core";
import { getDb } from "./db/client";
import { today } from "./dates";

const two = (n: number) => String(n).padStart(2, "0");

/** "daily": once a day (null if already done today); "manual": now. */
export async function backupNow(kind: "daily" | "manual", now = new Date()): Promise<string | null> {
  const stamp = kind === "daily" ? today(now) : `${today(now)}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
  const path = await invoke<string | null>("backup_prepare", { kind, stamp });
  if (!path) return null;
  const db = await getDb();
  await db.execute("VACUUM INTO $1", [path]);
  return path;
}

/** Name of the newest backup folder ("2026-12-01-daily"…), or null. */
export const latestBackup = () => invoke<string | null>("backup_latest");
export const openBackups = () => invoke<void>("backup_open");
