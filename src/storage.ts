import { Preferences } from "@capacitor/preferences";
import type { AppData } from "./types";
import { seedData } from "./seed";
import { seedTemplate } from "./schedule";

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

// Data saved by older app versions lacks the schedule fields: fill them in without touching anything else.
function normalize(d: AppData): AppData {
  return {
    ...d,
    template: d.template ?? seedTemplate(),
    tasks: d.tasks ?? [],
    generatedDates: d.generatedDates ?? [],
    logs: d.logs ?? [],
    timer: d.timer ?? null,
    examDate: d.examDate ?? null,
    settings: d.settings ?? { notify: false, leadMin: 5 },
  };
}
