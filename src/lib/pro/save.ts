/** Save a quote or an invoice as PDF (save dialog in Rust), then offer to open it. */
import { invoke } from "@tauri-apps/api/core";
import { app, say } from "../app.svelte";
import { docFileName, docPdf, type Seller } from "./docPdf";
import type { ProDoc } from "./pro";

export const sellerFromSettings = (): Seller => {
  const s = app.settings;
  return { name: s.proName, trade: s.proTrade, address: s.proAddress, siret: s.proSiret, email: s.proEmail, phone: s.proPhone, iban: s.proIban, vatFree: s.proVatFree, mentions: s.proMentions };
};

export async function savePdf(d: ProDoc): Promise<void> {
  const seller = sellerFromSettings();
  const bytes = docPdf(d, seller);
  const path = await invoke<string | null>("file_save", { name: docFileName(d), ext: "pdf", data: Array.from(bytes) });
  if (!path) return;
  say(`PDF enregistré : ${path.split("/").pop()}`, "ok", { label: "Ouvrir", run: () => invoke("file_open", { path }) });
  if (!seller.name.trim() || !seller.siret.trim()) say("Pense à remplir tes informations (nom, SIRET, adresse) dans Finance › Pro.", "info");
}
