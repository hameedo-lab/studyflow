import { useState } from "react";
import { applyImport } from "./importer";
import { planToRows, planWeek } from "./weekplan";
import type { PlanResult } from "./weekplan";
import { hm, ymd } from "./schedule";
import { subjectProgress } from "./types";
import type { AppData } from "./types";
import type { Apply } from "./Today";

const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export function PlannerView({ data, apply, onClose }: { data: AppData; apply: Apply; onClose: () => void }) {
  const [pinned, setPinned] = useState<string[]>((data.settings.pinned ?? []).filter((id) => data.subjects.some((s) => s.id === id)));
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const toggle = (id: string) => { setPinned((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])); setPlan(null); };
  const name = (id: string | null) => data.subjects.find((s) => s.id === id)?.name ?? "";
  const approve = () => {
    if (!plan || !confirm("اعتماد التوزيع الجديد؟ يسري من الغد، ولا يتغير جدول اليوم ولا ما أنجزته.")) return;
    apply((d) => {
      const next = applyImport(d, planToRows(plan), "replace", new Date());
      return { ...next, settings: { ...next.settings, pinned, planAt: ymd(new Date()) } };
    });
    onClose();
  };

  if (!plan) {
    return (
      <>
        <h1 className="page">التثبيت اليومي</h1>
        <p className="muted">اختر المواد التي تدرسها كل يوم (يُفضّل 2 أو 3). يوزّع التطبيق بقية الحصص على باقي المواد بحسب ما تبقى لك فيها وأولويتها، وتراجع المقترح قبل اعتماده.</p>
        {data.subjects.map((s) => (
          <label className="row check" key={s.id} style={{ ["--c" as string]: s.color }}>
            <input type="checkbox" checked={pinned.includes(s.id)} onChange={() => toggle(s.id)} />
            <span className="title">{s.name}{s.priority === "high" ? " (أولوية عالية)" : ""}</span>
            <span className="muted">منجز {subjectProgress(s)}%</span>
          </label>
        ))}
        <div className="actions">
          <button className="primary" onClick={() => setPlan(planWeek(data, pinned))}>اقتراح التوزيع</button>
          <button onClick={onClose}>إلغاء</button>
        </div>
      </>
    );
  }
  return (
    <>
      <h1 className="page">التوزيع المقترح</h1>
      {plan.notes.map((n) => <p key={n} className="warn">⚠ {n}</p>)}
      <div className="form">
        <b>حصص كل مادة في الأسبوع</b>
        {plan.summary.map((s) => (
          <span key={s.subjectId} className="muted">
            {s.name}: {s.pinned ? "مثبّتة يوميًا — " : ""}{s.sessions} حصة ({hm(s.minutes * 60)}){!s.pinned ? `، المتبقي فيها ${s.remaining}%` : ""}
          </span>
        ))}
      </div>
      {plan.days.map((day) => (
        <div className="row" key={day.weekday}>
          <b className="title">{DAY_NAMES[day.weekday]}</b>
          {day.slots.filter((s) => s.kind === "study").map((s) => <span key={s.id} className="chip" dir="ltr">{s.start} {name(s.subjectId)}</span>)}
        </div>
      ))}
      <div className="actions">
        <button className="primary" onClick={approve}>اعتماد التوزيع</button>
        <button onClick={() => setPlan(null)}>تغيير التثبيت</button>
        <button onClick={onClose}>إلغاء</button>
      </div>
    </>
  );
}
