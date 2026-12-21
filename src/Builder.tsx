import { useMemo, useState } from "react";
import { applyImport } from "./importer";
import type { ParsedRow } from "./importer";
import { buildWeek, parseNeeds } from "./needs";
import type { DayKind, Needs, SubjectNeed } from "./needs";
import { planToRows } from "./weekplan";
import { hm } from "./schedule";
import type { AppData } from "./types";
import type { Apply } from "./Today";

const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const ORDER = [6, 0, 1, 2, 3, 4, 5];
const KIND_LABEL: Record<DayKind, string> = { study: "دراسة", test: "اختبارات", review: "مراجعة", off: "راحة (يُفرَّغ اليوم)", keep: "بلا تغيير" };
const mm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const SAMPLE = "أريد الدراسة 6 ساعات يوميًا، أعود من المدرسة الساعة الواحدة، أنام الساعة الثانية عشرة، وأريد إعطاء الرياضيات وقتًا أكبر. الفيزياء ثلاث مرات أسبوعيًا، وأريد يوم الجمعة للاختبارات.";

export function BuilderView({ data, apply, onClose, initialText, onEdit }: { data: AppData; apply: Apply; onClose: () => void; initialText?: string; onEdit: (rows: ParsedRow[]) => void }) {
  const first = useMemo(() => (initialText?.trim() ? parseNeeds(initialText, data) : null), []);
  const [text, setText] = useState(initialText ?? "");
  const [needs, setNeeds] = useState<Needs | null>(first?.needs ?? null);
  const [understood, setUnderstood] = useState<string[]>(first?.understood ?? []);
  const [unknown, setUnknown] = useState<string[]>(first?.unknown ?? []);
  const [variant, setVariant] = useState(0);
  const plan = useMemo(() => (needs ? buildWeek(data, needs, variant) : null), [needs, variant, data.subjects]);
  const upd = (p: Partial<Needs>) => setNeeds((n) => n && { ...n, ...p });
  const updSubj = (id: string, p: Partial<SubjectNeed>) => setNeeds((n) => n && { ...n, subjects: { ...n.subjects, [id]: { ...n.subjects[id], ...p } } });
  const analyze = () => { const r = parseNeeds(text, data); setNeeds(r.needs); setUnderstood(r.understood); setUnknown(r.unknown); setVariant(0); };

  if (!needs || !plan) {
    return (
      <>
        <h1 className="page">منشئ الجداول الذكي</h1>
        <p className="muted">اكتب بكلامك العادي ما تريده، مثل ساعات الدراسة ومواعيد عودتك ونومك وعدد مرات كل مادة. يُحلَّل الوصف على هاتفك دون إنترنت ودون أي خدمة مدفوعة، ثم تعدّل ما فهمه قبل أن يقترح الجدول. ويمكنك البدء بحقل فارغ لتبني من إعداداتك الحالية.</p>
        <textarea className="report" rows={8} dir="rtl" placeholder={SAMPLE} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="actions"><button className="primary" onClick={analyze}>تحليل واقتراح جدول</button><button onClick={onClose}>إلغاء</button></div>
      </>
    );
  }
  const approve = () => {
    if (!confirm("اعتماد هذا الجدول؟ يستبدل جدول الأيام الظاهرة، ويسري من الغد، ولا يتغير جدول اليوم ولا ما أنجزته.")) return;
    apply((d) => applyImport(d, planToRows(plan), "replace", new Date(), plan.clear));
    onClose();
  };
  const hours = [3, 4, 5, 6, 7, 8, 9];
  if (!hours.includes(needs.dailyMin / 60)) hours.push(needs.dailyMin / 60);

  return (
    <>
      <h1 className="page">الجدول المقترح</h1>
      {understood.length > 0 && <div className="form"><b>ما فهمته من وصفك</b>{understood.map((u, i) => <span key={i} className="muted">✓ {u}</span>)}</div>}
      {unknown.length > 0 && <div className="form"><b>جمل لم أفهمها (لم تُطبَّق)</b>{unknown.map((u, i) => <span key={i} className="muted">{u}</span>)}</div>}
      {plan.notes.map((n, i) => <p key={i} className="warn">⚠ {n}</p>)}

      <div className="form">
        <b>الإعدادات (عدّل وسيتغير الجدول فورًا)</b>
        <label className="muted">ساعات الدراسة اليومية (تشمل المراجعة)</label>
        <select value={needs.dailyMin / 60} onChange={(e) => upd({ dailyMin: Number(e.target.value) * 60 })}>{hours.sort((a, b) => a - b).map((h) => <option key={h} value={h}>{h} ساعات</option>)}</select>
        <label className="muted">العودة من المدرسة</label>
        <input type="time" value={mm(needs.returnMin)} onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); if (!isNaN(h)) upd({ returnMin: h * 60 + m }); }} />
        <label className="muted">وقت النوم</label>
        <select value={needs.bedMin} onChange={(e) => upd({ bedMin: Number(e.target.value) })}>
          {[1260, 1320, 1380, 1440].map((m) => <option key={m} value={m}>{m === 1440 ? "12:00 منتصف الليل" : `${m / 60 - 12}:00 مساءً`}</option>)}
        </select>
        <label className="muted">الاستراحة بين الجلسات</label>
        <select value={needs.breakMin} onChange={(e) => upd({ breakMin: Number(e.target.value) })}>{[10, 15, 20].map((m) => <option key={m} value={m}>{m} دقيقة</option>)}</select>
        <label className="check"><input type="checkbox" checked={needs.review} onChange={(e) => upd({ review: e.target.checked })} />مراجعة أخطاء اليوم (30 دقيقة)</label>
      </div>

      <div className="form">
        <b>نوع كل يوم</b>
        {ORDER.map((w) => (
          <div className="reqrow" key={w}><span>{DAY_NAMES[w]}</span>
            <select value={needs.dayKind[w]} onChange={(e) => upd({ dayKind: { ...needs.dayKind, [w]: e.target.value as DayKind } })}>
              {(Object.keys(KIND_LABEL) as DayKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select></div>
        ))}
      </div>

      <div className="form">
        <b>المواد</b>
        {data.subjects.map((s) => {
          const n = needs.subjects[s.id];
          return (
            <div key={s.id} className="row" style={{ ["--c" as string]: s.color }}>
              <label className="check title"><input type="checkbox" checked={n.included} onChange={(e) => updSubj(s.id, { included: e.target.checked })} />{s.name}</label>
              {n.included && (
                <>
                  <select value={n.mode} onChange={(e) => updSubj(s.id, { mode: e.target.value as SubjectNeed["mode"] })}>
                    <option value="auto">حسب تقدمي</option><option value="daily">يوميًا</option><option value="weekly">عدد مرات أسبوعيًا</option>
                  </select>
                  {n.mode === "weekly" && <select value={n.n} onChange={(e) => updSubj(s.id, { n: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6].map((k) => <option key={k} value={k}>{k} مرات</option>)}</select>}
                  {n.mode !== "auto" && <select value={n.minutes ?? 0} onChange={(e) => updSubj(s.id, { minutes: Number(e.target.value) || null })}>
                    <option value={0}>مدة تلقائية</option>{[30, 45, 60, 75, 90, 120].map((m) => <option key={m} value={m}>{m} دقيقة</option>)}</select>}
                </>
              )}
            </div>
          );
        })}
      </div>

      <div className="form">
        <b>حصص كل مادة في الأسبوع</b>
        {plan.summary.map((s) => <span key={s.subjectId} className="muted">{s.name}: {s.sessions} حصة ({hm(s.minutes * 60)})</span>)}
      </div>
      {plan.days.map((day) => (
        <div className="row" key={day.weekday}>
          <b className="title">{DAY_NAMES[day.weekday]}</b>
          {day.slots.filter((s) => s.kind === "study" || s.kind === "review").map((s) => <span key={s.id} className="chip" dir="ltr">{s.start} {s.title}</span>)}
        </div>
      ))}
      {plan.clear.length > 0 && <p className="muted">أيام ستُفرَّغ من مهامها المجدولة: {plan.clear.map((w) => DAY_NAMES[w]).join("، ")}</p>}
      <div className="actions">
        <button className="primary" onClick={approve}>اعتماد الجدول</button>
        <button onClick={() => setVariant((v) => v + 1)}>إعادة توليد</button>
        <button onClick={() => onEdit(planToRows(plan))}>تعديل يدوي</button>
        <button onClick={() => setNeeds(null)}>تعديل الوصف</button>
        <button onClick={onClose}>إلغاء</button>
      </div>
    </>
  );
}
