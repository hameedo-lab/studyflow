import { Preferences } from "@capacitor/preferences";
import type { AppData } from "./types";
import { seedData } from "./seed";
import { normalize } from "./data-io";

const KEY = "studyflow.data.v1";

export async function loadData(): Promise<AppData> {
  const { value } = await Preferences.get({ key: KEY });
  if (value) {
    try {
      const d = JSON.parse(value) as AppData;
      if (d && d.version === 1 && Array.isArray(d.subjects)) return normalize(d);
    } catch {
      /* fall through to the backup below */
    }
    // Never overwrite data we could not read: keep a copy first.
    await Preferences.set({ key: KEY + ".unreadable", value });
  }
  return seedData();
}

export async function saveData(d: AppData): Promise<void> {
  await Preferences.set({ key: KEY, value: JSON.stringify(d) });
}

/** Keeps a copy of the current data under a separate key before it is replaced by a restore. */
export async function keepSafetyCopy(d: AppData): Promise<void> {
  await Preferences.set({ key: KEY + ".before-restore", value: JSON.stringify(d) });
}
