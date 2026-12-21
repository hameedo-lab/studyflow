import { useState } from "react";
import { applyImport, parseSchedule, validateRows } from "./importer";
import type { ParsedRow, ParseResult } from "./importer";
import type { Apply } from "./Today";
import { KIND_LABEL } from "./types";
import type { AppData, TaskKind } from "./types";

const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const SAMPLE = "السبت:\n2:30 - 4:00 رياضيات، الفصل الثاني\n4:00 - 4:15 استراحة\n4:15 - 5:25 فيزياء، الفصل الثالث\nالأحد:\n2:30 - 4:00 رياضيات، حل تمارين";

export function ImportView({ data, now, apply, onClose, initial, onBuild }: { data: AppData; now: Date; apply: Apply; onClose: () => void; initial?: ParseResult; onBuild?: (text: string) => void }) {
  const [text, setText] = useState("");
  const [res, setRes] = useState<ParseResult | null>(initial ?? null);
  const [mode, setMode] = useState<"replace" | "add">("replace");
  const [err, setErr] = useState("");
  const rows = res?.rows ?? [];
  const patch = (id: string, p: Partial<ParsedRow>) => setRes((r) => r && { ...r, rows: r.rows.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  const remove = (id: string) => setRes((r) => r && { ...r, rows: r.rows.filter((x) => x.id !== id) });
  const { errors, conflicts } = validateRows(rows);

  const analyze = () => {
    if (!text.trim()) return setErr("الصق الجدول في الحقل أولًا.");
    setErr("");
    setRes(parseSchedule(text, data.subjects, data.template, now));
  };
  const approve = () => {
    if (!rows.length) return setErr("لا توجد مهام لاعتمادها.");
    if (Object.keys(errors).length) return setErr("أصلح الأخطاء المكتوبة بالأحمر أولًا.");
    if (conflicts.length && !confirm(`يوجد تعارض في المواعيد:\n${conflicts.slice(0, 4).join("\n")}\nهل تريد الاعتماد رغم ذلك؟`)) return;
    if (!confirm(`اعتماد ${rows.length} مهمة؟ يسري الجدول الأسبوعي من الغد، ولا يتغير جدول اليوم.`)) return;
    apply((d) => applyImport(d, rows, mode, new Date()));
    onClose();
  };

  if (!res) {
    return (
      <>
        <h1 className="page">استيراد جدول ذكي</h1>
        <p className="muted">الصق جدولك هنا، سواء كتبته بنفسك أو أعطاك إياه ChatGPT أو Claude. يُحلَّل النص على هاتفك دون إنترنت، وتراجعه قبل أي تغيير.</p>
        <textarea className="report" rows={12} dir="rtl" placeholder={SAMPLE} value={text} onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text");
            if (pasted && !text.trim()) { e.preventDefault(); setText(pasted); setErr(""); setRes(parseSchedule(pasted, data.subjects, data.template, now)); }
          }} />
        {err && <p className="err">{err}</p>}
        <div className="actions"><button className="primary" onClick={analyze}>تحليل النص</button><button onClick={onClose}>إلغاء</button></div>
      </>
    );
  }

  let last = "";
  return (
    <>
      <h1 className="page">معاينة الجدول</h1>
      <p className="muted">تم التعرف على {rows.length} مهمة{res.unparsed.length ? `، ولم أفهم ${res.unparsed.length} من الأسطر` : ""}. عدّل أي معلومة، ثم اعتمد.</p>
      {res.notes.map((n) => <p key={n} className="warn">⚠ {n}</p>)}
      {res.unparsed.length > 0 && (
        <div className="form">
          <b>أسطر لم أفهمها (لن تُضاف):</b>
          {res.unparsed.map((u, i) => <span key={i} className="muted">{u}</span>)}
        </div>
      )}
      {rows.length === 0 && (
        <div className="form">
          <b>لم أستطع قراءة أي موعد.</b>
          <span className="muted">أحتاج في كل سطر وقتًا بصيغة «من - إلى» مع اسم المادة، تحت اسم اليوم، مثل:</span>
          <span className="muted" dir="rtl" style={{ whiteSpace: "pre-line" }}>{SAMPLE}</span>
          {onBuild && text.trim() && <div className="actions"><button className="primary" onClick={() => onBuild(text)}>هذا وصف لاحتياجاتي؟ افتح منشئ الجداول</button></div>}
        </div>
      )}
      {rows.length > 0 && <div className="form">
        <b>طريقة الاعتماد للأيام الأسبوعية</b>
        <label className="check"><input type="radio" checked={mode === "replace"} onChange={() => setMode("replace")} />استبدال الأيام المذكورة: تُحذف مهامها المجدولة من الغد فصاعدًا وتحل محلها الجديدة</label>
        <label className="check"><input type="radio" checked={mode === "add"} onChange={() => setMode("add")} />إضافة إلى جدولي الحالي دون حذف شيء</label>
      </div>}
      {rows.map((r) => {
        const label = r.date ?? (r.weekday === null ? "بدون يوم" : DAY_NAMES[r.weekday]);
        const heading = label !== last ? <h3 key={"h" + r.id}>{label}</h3> : null;
        last = label;
        return (
          <div key={r.id}>
            {heading}
            <div className="row">
              <div className="top"><span className="muted">{r.raw}</span><button className="link" onClick={() => remove(r.id)}>حذف</button></div>
              {r.date ? (
                <input type="date" value={r.date} onChange={(e) => patch(r.id, { date: e.target.value })} />
              ) : (
                <select value={r.weekday ?? ""} onChange={(e) => patch(r.id, { weekday: e.target.value === "" ? null : Number(e.target.value) })}>
                  <option value="">اختر اليوم</option>
                  {[6, 0, 1, 2, 3, 4, 5].map((w) => <option key={w} value={w}>{DAY_NAMES[w]}</option>)}
                </select>
              )}
              <input dir="ltr" inputMode="numeric" placeholder="14:30" value={r.start} onChange={(e) => patch(r.id, { start: e.target.value })} />
              <input dir="ltr" inputMode="numeric" placeholder="16:00" value={r.end} onChange={(e) => patch(r.id, { end: e.target.value })} />
              <select value={r.kind} onChange={(e) => patch(r.id, { kind: e.target.value as TaskKind })}>
                {(Object.keys(KIND_LABEL) as TaskKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
              </select>
              <select value={r.subjectId ?? ""} onChange={(e) => patch(r.id, { subjectId: e.target.value || null })}>
                <option value="">بدون مادة</option>
                {data.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <input className="wide" placeholder="اسم المهمة" value={r.title} onChange={(e) => patch(r.id, { title: e.target.value })} />
              {r.notes.map((n) => <p key={n} className="warn">⚠ {n}</p>)}
              {(errors[r.id] ?? []).map((n) => <p key={n} className="err">{n}</p>)}
            </div>
          </div>
        );
      })}
      {conflicts.length > 0 && <p className="warn">⚠ تعارض في المواعيد: {conflicts.slice(0, 3).join(" | ")}</p>}
      {err && <p className="err">{err}</p>}
      <div className="actions">{rows.length > 0 && <button className="primary" onClick={approve}>اعتماد الجدول</button>}<button onClick={() => { setRes(null); setErr(""); }}>تعديل النص</button><button onClick={onClose}>إلغاء</button></div>
    </>
  );
}
