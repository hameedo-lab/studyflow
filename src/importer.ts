import type { AppData, Slot, Subject, TaskKind } from "./types";
import { uid } from "./types";
import { ensureTasks, toMin, ymd } from "./schedule";

export interface ParsedRow {
  id: string;
  weekday: number | null; // JS weekday (0 = Sunday); set for a recurring weekly slot
  date: string | null; // YYYY-MM-DD; set for a one-off task
  start: string;
  end: string;
  kind: TaskKind;
  subjectId: string | null;
  title: string;
  raw: string;
  notes: string[]; // things the user should double-check
}
export interface ParseResult { rows: ParsedRow[]; unparsed: string[]; notes: string[] }

export const norm = (s: string) =>
  s.replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase();
const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

const DAYS: Record<string, number> = {
  الاحد: 0, الاثنين: 1, الثلاثاء: 2, الاربعاء: 3, الخميس: 4, الجمعه: 5, السبت: 6,
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
};
const MONTHS: Record<string, number> = {
  "كانون الثاني": 1, يناير: 1, شباط: 2, فبراير: 2, اذار: 3, مارس: 3, نيسان: 4, ابريل: 4, ايار: 5, مايو: 5, حزيران: 6, يونيو: 6,
  تموز: 7, يوليو: 7, اب: 8, اغسطس: 8, ايلول: 9, سبتمبر: 9, "تشرين الاول": 10, اكتوبر: 10, "تشرين الثاني": 11, نوفمبر: 11, "كانون الاول": 12, ديسمبر: 12,
};
const ALIASES: Record<string, string[]> = {
  math: ["رياضيات", "math"], physics: ["فيزياء", "فيزيا", "physics"], chem: ["كيمياء", "كيميا", "chemistry"], bio: ["احياء", "biology"],
  english: ["انكليزي", "انجليزي", "انكليزيه", "انجليزيه", "english"], arabic: ["عربي", "عربيه", "arabic"], islamic: ["اسلاميه", "اسلامي", "دين", "islamic", "religion"],
};
const BREAK = /(استراح|راحه|غداء|طعام|اكل|عشاء|فطور|صلاه)/;
const FREE = /(وقت حر|فراغ|نوم)/;
const MER = "(?:صباحا|صباحاً|مساء|مساءً|ظهرا|ظهراً|عصرا|ليلا|ص|م)(?![\\u0621-\\u064A])";
const TOK = `(\\d{1,2})(?::(\\d{2}))?\\s*(${MER})?`;
const RANGE = new RegExp(`${TOK}\\s*(?:-|الى|إلى|حتى)\\s*${TOK}`);

const pad = (n: number) => String(n).padStart(2, "0");
const hm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

export function strip(w: string): string[] {
  const n = norm(w).replace(/[^\u0621-\u064Aa-z0-9]/g, "");
  const noAl = n.startsWith("ال") ? n.slice(2) : n;
  const noW = noAl.startsWith("و") ? noAl.slice(1) : noAl;
  return [n, noAl, noW, noW.startsWith("ال") ? noW.slice(2) : noW];
}

interface T { h: number; m: number; mer: string | null; lead0: boolean }
function resolve(t: T, win: [number, number]): { min: number; note?: string; auto?: boolean } {
  if (t.mer) {
    const pm = /^(م|مساء|مساءً|عصرا|ليلا)$/.test(t.mer);
    const noon = /^ظهر/.test(t.mer);
    if (noon) return { min: (t.h >= 1 && t.h <= 5 ? t.h + 12 : t.h) * 60 + t.m };
    if (pm) return { min: (t.h < 12 ? t.h + 12 : t.h) * 60 + t.m };
    return { min: (t.h % 12) * 60 + t.m };
  }
  if (t.h > 12 || t.h === 0 || t.lead0) return { min: t.h * 60 + t.m };
  const cands = t.h === 12 ? [720 + t.m, t.m] : [t.h * 60 + t.m, (t.h + 12) * 60 + t.m];
  const inWin = cands.filter((c) => c >= win[0] && c <= win[1]);
  if (inWin.length === 1) return { min: inWin[0], auto: true };
  return { min: cands[cands.length - 1], note: "لم يُذكر صباحًا أو مساءً ولم أستطع التأكد منه؛ راجع الوقت." };
}

function parseDate(line: string, today: Date): { date: string | null; rest: string } {
  let m = line.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return { date: `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`, rest: line.replace(m[0], " ") };
  m = line.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return { date: `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`, rest: line.replace(m[0], " ") };
  m = line.match(/(\d{1,2})\/(\d{1,2})(?!\d)/);
  if (m && +m[2] <= 12 && +m[1] <= 31) {
    let y = today.getFullYear();
    if (new Date(y, +m[2] - 1, +m[1]).getTime() < today.getTime() - 180 * 86400000) y += 1;
    return { date: `${y}-${pad(+m[2])}-${pad(+m[1])}`, rest: line.replace(m[0], " ") };
  }
  const n = norm(line);
  for (const [name, mo] of Object.entries(MONTHS)) {
    const mm = n.match(new RegExp(`(\\d{1,2})\\s+${name}`));
    if (mm) {
      let y = today.getFullYear();
      if (new Date(y, mo - 1, +mm[1]).getTime() < today.getTime() - 180 * 86400000) y += 1;
      return { date: `${y}-${pad(mo)}-${pad(+mm[1])}`, rest: line.replace(new RegExp(`${mm[1]}\\s+\\S+(\\s+\\S+)?`), " ") };
    }
  }
  return { date: null, rest: line };
}

export function findDay(words: string[]): { idx: number; weekday: number } | null {
  for (let i = 0; i < words.length; i++) for (const c of strip(words[i])) if (c in DAYS) return { idx: i, weekday: DAYS[c] };
  return null;
}


const BIDI = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
/** Normalises pasted text: hidden direction marks, odd spaces, arrows and dashes, emoji, Arabic digits, AM/PM, "الساعة". */
export function clean(text: string): string {
  return digits(text)
    .replace(BIDI, "")
    .replace(/[\u00A0\u202F]/g, " ")
    .replace(/[‐‑‒–—―−→⟶➜➔←]/g, "-")
    .replace(/：/g, ":")
    .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, " ")
    .replace(/\b(?:to|until|till)\b/gi, "-")
    .replace(/\bPM\b/gi, "م")
    .replace(/\bAM\b/gi, "ص")
    .replace(/(?:ال)?ساع[ةه]\s+/g, "");
}

function validRange(m: RegExpMatchArray, s: string): boolean {
  return +m[1] <= 24 && +m[4] <= 24 && (!m[2] || +m[2] <= 59) && (!m[5] || +m[5] <= 59) &&
    !!(m[2] || m[5] || m[3] || m[6] || /من\s*$/.test(s.slice(0, m.index)));
}
const allRanges = (s: string) => [...s.matchAll(new RegExp(RANGE.source, "g"))].filter((m) => validRange(m, s));
const findRange = (s: string) => allRanges(s)[0] ?? null;
const hasDayOrDate = (s: string) => !!findDay(s.split(/\s+/)) || !!parseDate(s, new Date()).date;

/** Splits table rows (|) and lines with several time ranges into one logical line per session. */
function logicalLines(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\n+/)) {
    const line = raw.trim();
    if (!line || /^[\s|:\-]+$/.test(line)) continue; // empty line or table separator
    if (line.includes("|")) {
      const cells = line.split("|").map((c) => c.trim()).filter(Boolean);
      const withRange = cells.filter((c) => findRange(c));
      const others = cells.filter((c) => !findRange(c));
      if (!withRange.length) { if (others.some(hasDayOrDate)) out.push(others.join(" ")); continue; } // a day row, or a table header (skipped)
      for (const c of withRange) out.push((others.join(" ") + " " + c).trim());
      continue;
    }
    const rs = allRanges(line);
    if (rs.length >= 2) {
      const prefix = line.slice(0, rs[0].index);
      rs.forEach((m, i) => {
        const seg = line.slice(m.index, i + 1 < rs.length ? rs[i + 1].index : undefined);
        out.push(((i === 0 || hasDayOrDate(prefix)) ? prefix + " " : "") + seg);
      });
      continue;
    }
    out.push(line);
  }
  return out;
}

export function aliasMap(subjects: Subject[]): Map<string, string> {
  const aliases = new Map<string, string>();
  for (const s of subjects) {
    for (const a of ALIASES[s.id] ?? []) aliases.set(a, s.id);
    for (const c of strip(s.name)) if (c.length > 2) aliases.set(c, s.id);
  }
  return aliases;
}

export function parseSchedule(text: string, subjects: Subject[], template: Slot[], today: Date): ParseResult {
  const win: [number, number] = template.length
    ? [Math.min(...template.map((s) => toMin(s.start))), Math.max(...template.map((s) => toMin(s.end)))]
    : [780, 1440];
  const aliases = aliasMap(subjects);
  const rows: ParsedRow[] = [];
  const unparsed: string[] = [];
  let cur: { weekday: number | null; date: string | null } = { weekday: null, date: null };
  let autoUsed = false;

  for (const line of logicalLines(clean(text))) {
    const { date, rest: noDate } = parseDate(line, today);
    const words0 = noDate.split(/\s+/);
    const day = findDay(words0);
    const mt = findRange(noDate);
    if (!mt) {
      const wd = day ? day.weekday : date ? new Date(date + "T00:00:00").getDay() : null;
      const leftover = noDate.split(/\s+/).filter((w) => w && !(day && w === words0[day.idx]) && !/^(يوم|ليوم)$/.test(norm(w)) && /[\u0621-\u064Aa-z]/i.test(w));
      if ((day || date) && leftover.length <= 2) { cur = { weekday: date ? null : wd, date }; continue; } // a day or date heading
      unparsed.push(line);
      continue;
    }
    const m = mt;
    const dayW = day ? day.weekday : cur.weekday;
    const rowDate = date ?? (day ? null : cur.date);
    const notes: string[] = [];
    const t1: T = { h: +m[1], m: +(m[2] ?? 0), mer: m[3] ?? null, lead0: /^0\d$/.test(m[1]) };
    const t2: T = { h: +m[4], m: +(m[5] ?? 0), mer: m[6] ?? null, lead0: /^0\d$/.test(m[4]) };
    const r1 = resolve(t1, win);
    let r2 = resolve(t2, win);
    if (r2.min <= r1.min && !t2.mer && r2.min + 720 <= 1440) r2 = { ...r2, min: r2.min + 720 };
    if (r1.auto || r2.auto) autoUsed = true;
    if (r1.note) notes.push(r1.note);
    if (r2.note && r2.note !== r1.note) notes.push(r2.note);
    if (r2.min <= r1.min) notes.push("وقت النهاية ليس بعد وقت البداية.");
    if (rowDate === null && dayW === null) notes.push("لم أجد يومًا لهذه المهمة؛ اختر اليوم.");

    // text of the row without the time range and the day word
    const restWords = noDate.replace(m[0], " ").split(/\s+/).filter((w, i, a) => !(day && norm(w) === norm(words0[day.idx]) && a.indexOf(w) === i)).filter((w) => !/^(يوم|من)$/.test(norm(w)));
    const restText = restWords.join(" ").replace(/\(\s*\)/g, " ").replace(/[|*_#>]+/g, " ").replace(/^\s*\d+[.)]\s*/, "").replace(/\s+/g, " ").replace(/^[\s,،.\-:*•)(]+|[\s,،.\-:*•)(]+$/g, "");
    const nr = norm(restText);
    let kind: TaskKind = "study";
    let subjectId: string | null = null;
    let title = restText;
    if (BREAK.test(nr)) { kind = "break"; if (!title) title = "استراحة"; }
    else if (FREE.test(nr)) { kind = "free"; }
    else {
      let hit = -1;
      const ws = restText.split(/\s+/);
      outer: for (let i = 0; i < ws.length; i++) for (const c of strip(ws[i])) if (aliases.has(c)) { subjectId = aliases.get(c)!; hit = i; break outer; }
      if (subjectId) {
        const details = ws.filter((_, i) => i !== hit).join(" ").replace(/^[\s,،.\-:]+|[\s,،.\-:]+$/g, "");
        title = subjects.find((s) => s.id === subjectId)!.name + (details ? " — " + details : "");
      } else if (/مراجعه/.test(nr)) { kind = "review"; }
      else notes.push("لم أستطع تحديد المادة؛ اخترها أو اكتب اسم المهمة.");
    }
    if (!title) title = "";
    rows.push({ id: uid("r"), weekday: rowDate ? null : dayW, date: rowDate, start: hm(r1.min), end: hm(r2.min), kind, subjectId, title, raw: line, notes });
  }
  // drop exact duplicates
  const seen = new Set<string>();
  const uniq = rows.filter((r) => { const k = [r.weekday, r.date, r.start, r.end, r.title].join("|"); if (seen.has(k)) return false; seen.add(k); return true; });
  const order = (w: number | null) => (w === null ? 9 : (w + 1) % 7);
  uniq.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "") || order(a.weekday) - order(b.weekday) || toMin(a.start) - toMin(b.start));
  const notes: string[] = [];
  if (uniq.length === 0) notes.push("لم أجد أي موعد بصيغة «من - إلى» في النص. إن كان وصفًا لاحتياجاتك (مثل: الرياضيات يوميًا ساعتين) فسيتولاه منشئ الجداول لاحقًا.");
  if (autoUsed) notes.push(`الأوقات التي لم يُذكر فيها صباحًا أو مساءً اعتُبرت مساءً حسب ساعات دراستك (${hm(win[0])} – ${hm(win[1])}). راجعها في المعاينة.`);
  return { rows: uniq, unparsed, notes };
}

export function validateRows(rows: ParsedRow[]): { errors: Record<string, string[]>; conflicts: string[] } {
  const errors: Record<string, string[]> = {};
  const add = (id: string, e: string) => (errors[id] = [...(errors[id] ?? []), e]);
  const ok = (s: string) => /^\d{1,2}:\d{2}$/.test(s) && +s.split(":")[0] <= 24 && +s.split(":")[1] <= 59;
  for (const r of rows) {
    if (!ok(r.start) || !ok(r.end)) add(r.id, "اكتب الوقت بصيغة 14:30.");
    else if (toMin(r.end) <= toMin(r.start)) add(r.id, "وقت النهاية يجب أن يكون بعد البداية.");
    if (r.weekday === null && !r.date) add(r.id, "اختر اليوم.");
    if (!r.title.trim() && !r.subjectId) add(r.id, "اكتب اسم المهمة أو اختر مادة.");
  }
  const conflicts: string[] = [];
  const key = (r: ParsedRow) => (r.date ? r.date : "w" + r.weekday);
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const a = rows[i], b = rows[j];
    if (key(a) !== key(b) || a.kind === "free" || b.kind === "free" || errors[a.id] || errors[b.id]) continue;
    if (toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end)) conflicts.push(`${a.start}-${a.end} ${a.title} ⟷ ${b.start}-${b.end} ${b.title}`);
  }
  return { errors, conflicts };
}

/** Applies approved rows. Weekly rows change the weekly template (from tomorrow); dated rows become one-off tasks. */
export function applyImport(d: AppData, rows: ParsedRow[], mode: "replace" | "add", now: Date, clear: number[] = []): AppData {
  const today = ymd(now);
  const weekly = rows.filter((r) => r.weekday !== null && !r.date);
  const dated = rows.filter((r) => r.date);
  const wdOf = (date: string) => new Date(date + "T00:00:00").getDay();
  const affected = new Set([...weekly.map((r) => r.weekday as number), ...(mode === "replace" ? clear : [])]);
  const newSlots: Slot[] = weekly.map((r) => ({ id: uid("w"), weekday: r.weekday as number, start: r.start, end: r.end, kind: r.kind, subjectId: r.subjectId, title: r.title.trim() || (d.subjects.find((s) => s.id === r.subjectId)?.name ?? "") }));
  let template = d.template, tasks = d.tasks, gen = d.generatedDates;
  if (mode === "replace" && affected.size) {
    const old = template.filter((s) => affected.has(s.weekday));
    template = template.filter((s) => !affected.has(s.weekday));
    tasks = tasks.filter((t) => !(t.date > today && affected.has(wdOf(t.date)) && t.status === "pending" && old.some((s) => s.start === t.start && s.end === t.end && s.title === t.title)));
    gen = gen.filter((g) => !(g > today && affected.has(wdOf(g))));
  }
  template = [...template, ...newSlots];
  if (mode === "add") for (const g of gen) if (g > today) for (const s of newSlots.filter((x) => x.weekday === wdOf(g))) tasks = [...tasks, { id: uid("t"), date: g, start: s.start, end: s.end, kind: s.kind, subjectId: s.subjectId, title: s.title, status: "pending" }];
  for (const r of dated) tasks = [...tasks, { id: uid("t"), date: r.date as string, start: r.start, end: r.end, kind: r.kind, subjectId: r.subjectId, title: r.title.trim() || (d.subjects.find((s) => s.id === r.subjectId)?.name ?? ""), status: "pending" }];
  return ensureTasks({ ...d, template, tasks, generatedDates: gen }, now);
}
