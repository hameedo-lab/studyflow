import type { AppData, Rating, ReviewCard } from "./types";
import { uid } from "./types";
import { ymd } from "./schedule";
import { addDays } from "./statscalc";

export const LADDER = [1, 3, 7, 14, 30]; // the default steps; the real interval then follows the user's answers
const MAX = 120;
export const RATING_LABEL: Record<Rating, string> = { forgot: "نسيته", hard: "بصعوبة", good: "أتذكره جيدًا", easy: "أتذكره تمامًا" };

const up = (c: number) => LADDER.find((x) => x > c) ?? Math.min(MAX, Math.round(c * 1.5));

/** Days until the next review: forgetting restarts at 1 day, remembering moves up the ladder (and beyond it). */
export function nextInterval(current: number, r: Rating): number {
  if (r === "forgot") return 1;
  if (r === "hard") return Math.max(1, Math.round(current * 0.7));
  if (r === "good") return Math.min(MAX, up(current));
  return Math.min(MAX, up(up(current)));
}

export function newCard(today: Date, subjectId: string | null, title: string, itemId?: string, note?: string, firstDays = 1): ReviewCard {
  return { id: uid("rv"), subjectId, itemId, title, note: note?.trim() || undefined, interval: firstDays, due: ymd(addDays(today, firstDays)), added: ymd(today), history: [] };
}

export function rate(c: ReviewCard, r: Rating, today: Date): ReviewCard {
  const interval = nextInterval(c.interval, r);
  return { ...c, interval, due: ymd(addDays(today, interval)), history: [...c.history, { date: ymd(today), rating: r }] };
}

export const dueCards = (d: AppData, today: string) => d.reviews.filter((c) => c.due <= today).sort((a, b) => a.due.localeCompare(b.due));
