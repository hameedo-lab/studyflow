import type { AppData, Item, Subject } from "./types";
import { seedTemplate } from "./schedule";

function chapters(prefix: string, label: string, count: number, done: number, group?: string): Item[] {
  return Array.from({ length: count }, (_, k) => ({
    id: `${prefix}-${group ?? "c"}${k + 1}`,
    title: `${label} ${k + 1}`,
    group,
    kind: "single" as const,
    status: k < done ? ("done" as const) : ("not_started" as const),
    percent: null,
  }));
}

function counter(id: string, title: string, total: number, done: number): Item {
  return { id, title, kind: "counter", status: "in_progress", percent: null, total, done };
}

function single(id: string, title: string, status: Item["status"], group?: string): Item {
  return { id, title, group, kind: "single", status, percent: null };
}

export function seedData(): AppData {
  const physics = chapters("phy", "الفصل", 9, 1);
  physics[1].status = "in_progress"; // chapter 2 is nearly done: the real percentage must be entered by the user

  const subjects: Subject[] = [
    { id: "islamic", name: "الإسلامية", color: "#3fc1c9", priority: "normal", items: chapters("isl", "الوحدة", 5, 2) },
    {
      id: "english", name: "الإنكليزي", color: "#f2b84b", priority: "normal",
      items: [
        ...chapters("eng", "الوحدة", 6, 2),
        counter("eng-essays", "الإنشاءات المتبقية", 14, 0),
        counter("eng-lit", "قطع الأدب", 12, 4),
        counter("eng-inner", "القطع الداخلية", 10, 3),
      ],
    },
    {
      id: "arabic", name: "العربي", color: "#b58cff", priority: "normal",
      items: [
        single("ar-g1", "قواعد الجزء الأول", "done"),
        single("ar-l1", "أدب الجزء الأول (منجز تقريبًا)", "in_progress"),
        single("ar-p2", "الجزء الثاني", "not_started"),
      ],
    },
    { id: "math", name: "الرياضيات", color: "#ef6f6c", priority: "high", items: chapters("math", "الفصل", 6, 1),
      requirements: ["مشاهدة الشرح", "كتابة القوانين", "حل الأمثلة", "حل التمارين", "اختبار النفس"].map((label, i) => ({ id: "rq" + (i + 1), label })) },
    { id: "bio", name: "الأحياء", color: "#8fd14f", priority: "normal", items: chapters("bio", "الفصل", 5, 2) },
    { id: "physics", name: "الفيزياء", color: "#4da3ff", priority: "normal", items: physics },
    { id: "chem", name: "الكيمياء", color: "#34c38f", priority: "normal", items: chapters("chem", "الفصل", 7, 1) },
  ];
  return { version: 1, fileName: "السادس العلمي – العراق", subjects, template: seedTemplate(), tasks: [], generatedDates: [], logs: [], timer: null, examDate: null, snapshots: [], reviews: [], settings: { notify: false, leadMin: 5 } };
}
