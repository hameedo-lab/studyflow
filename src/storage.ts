import { Preferences } from "@capacitor/preferences";
import type { AppData } from "./types";
import { seedData } from "./seed";

const KEY = "studyflow.data.v1";

export async function loadData(): Promise<AppData> {
  const { value } = await Preferences.get({ key: KEY });
  if (value) {
    try {
      const d = JSON.parse(value) as AppData;
      if (d && d.version === 1 && Array.isArray(d.subjects)) return d;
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
