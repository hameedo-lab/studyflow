import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { backupJson } from "./data-io";
import { ymd } from "./schedule";
import type { AppData } from "./types";

const cancelled = (e: unknown) => String((e as Error)?.message ?? e).toLowerCase().includes("cancel");

/** Writes the backup to a file and opens the phone's share sheet so it can be saved to Drive, Files, etc. */
export async function shareBackup(d: AppData): Promise<void> {
  const res = await Filesystem.writeFile({ path: `studyflow-backup-${ymd(new Date())}.json`, data: backupJson(d), directory: Directory.Cache, encoding: Encoding.UTF8 });
  try { await Share.share({ title: "نسخة StudyFlow الاحتياطية", files: [res.uri], dialogTitle: "احفظ النسخة الاحتياطية" }); }
  catch (e) { if (!cancelled(e)) throw e; }
}

export async function shareText(text: string): Promise<void> {
  try { await Share.share({ text, dialogTitle: "أرسل التقرير إلى المساعد الذكي" }); }
  catch (e) { if (!cancelled(e)) throw e; }
}

export async function copyText(text: string): Promise<void> {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    if (!ok) throw new Error("تعذّر النسخ، استخدم زر المشاركة.");
  }
}
