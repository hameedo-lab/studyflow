import { useState } from "react";
import type { CSSProperties } from "react";
import { STATUS_LABEL, itemProgress, subjectProgress, uid } from "./types";
import { checksOf, reqsOf, setChecks } from "./chapterlink";
import { hoursText } from "./statscalc";
import type { AppData, Item, ReviewCard, Status, Subject } from "./types";

const COLORS = ["#ef6f6c", "#4da3ff", "#34c38f", "#f2b84b", "#b58cff", "#3fc1c9", "#8fd14f", "#ff8fc7"];
const tint = (c: string) => ({ "--c": c }) as CSSProperties;

export interface SubjectFields { name: string; color: string; priority: Subject["priority"]; target?: string }

function SubjectForm({ initial, taken, onSave, onCancel, onDelete }: {
  initial: SubjectFields; taken: string[];
  onSave: (v: SubjectFields) => void; onCancel: () => void; onDelete?: () => void;
}) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState("");
  const save = () => {
    const name = v.name.trim();
    if (!name) return setErr("اكتب اسم المادة.");
    if (taken.includes(name)) return setErr("توجد مادة بهذا الاسم.");
    onSave({ ...v, name });
  };
  return (
    <div className="form" style={tint(v.color)}>
      <input placeholder="اسم المادة" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      <div className="swatches">
        {COLORS.map((c) => (
          <button key={c} aria-label={"اللون " + c} className={c === v.color ? "sw on" : "sw"} style={{ background: c }} onClick={() => setV({ ...v, color: c })} />
        ))}
      </div>
      <label className="check">
        <input type="checkbox" checked={v.priority === "high"} onChange={(e) => setV({ ...v, priority: e.target.checked ? "high" : "normal" })} />
        أولوية عالية
      </label>
      <label className="muted">الموعد المستهدف لإكمال المادة (اختياري)</label>
      <input type="date" value={v.target ?? ""} onChange={(e) => setV({ ...v, target: e.target.value || undefined })} />
      {err && <p className="err">{err}</p>}
      <div className="actions">
        <button className="primary" onClick={save}>حفظ</button>
        <button onClick={onCancel}>إلغاء</button>
        {onDelete && (
          <button className="danger" onClick={() => { if (confirm("حذف المادة وكل فصولها؟ لا يمكن التراجع.")) onDelete(); }}>حذف المادة</button>
        )}
      </div>
    </div>
  );
}

export function SubjectsList({ data, onOpen, onAdd, onPlan }: { data: AppData; onOpen: (id: string) => void; onAdd: (v: SubjectFields) => void; onPlan: () => void }) {
  const [adding, setAdding] = useState(false);
  const pinned = data.settings.pinned ?? [];
  const stale = data.settings.planAt ? (Date.now() - new Date(data.settings.planAt + "T00:00:00").getTime()) / 86400000 >= 7 : false;
  return (
    <div className="list">
      <button className="add" style={{ marginTop: 0 }} onClick={onPlan}>التثبيت اليومي وتوزيع المواد</button>
      {stale && <p className="warn">مرّ أسبوع على آخر توزيع. أعد التوزيع ليناسب تقدمك الحالي.</p>}
      {data.subjects.length === 0 && <p className="muted">لا توجد مواد بعد. أضف أول مادة.</p>}
      {data.subjects.map((s) => {
        const p = subjectProgress(s);
        return (
          <button key={s.id} className="subject" style={tint(s.color)} onClick={() => onOpen(s.id)}>
            <span className="name">
              {s.name}
              {pinned.includes(s.id) && <em className="prio pin">مثبّتة يوميًا</em>}
              {s.priority === "high" && <em className="prio">أولوية عالية</em>}
            </span>
            <span className="pct">{p}%</span>
            <span className="bar"><span style={{ width: p + "%" }} /></span>
          </button>
        );
      })}
      {adding ? (
        <SubjectForm
          initial={{ name: "", color: COLORS[0], priority: "normal" }}
          taken={data.subjects.map((s) => s.name)}
          onSave={(v) => { onAdd(v); setAdding(false); }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <button className="add" onClick={() => setAdding(true)}>إضافة مادة</button>
      )}
    </div>
  );
}

function ItemForm({ items, groups, onSave, onCancel }: { items: Item[]; groups: string[]; onSave: (i: Item) => void; onCancel: () => void }) {
  const [title, setTitle] = useState("");
  const [counter, setCounter] = useState(false);
  const [total, setTotal] = useState("");
  const [group, setGroup] = useState("");
  const [err, setErr] = useState("");
  const save = () => {
    const t = title.trim();
    const g = group.trim() || undefined;
    const n = Math.round(Number(total));
    if (!t) return setErr("اكتب اسم العنصر.");
    if (counter && !(n >= 1)) return setErr("اكتب العدد الكلي (1 أو أكثر).");
    if (items.some((i) => i.title === t && (i.group ?? "") === (g ?? ""))) return setErr("يوجد عنصر بالاسم نفسه في هذه المجموعة.");
    onSave(counter
      ? { id: uid("i"), title: t, group: g, kind: "counter", status: "in_progress", percent: null, total: n, done: 0 }
      : { id: uid("i"), title: t, group: g, kind: "single", status: "not_started", percent: null });
  };
  return (
    <div className="form">
      <input placeholder="اسم العنصر (مثل: الفصل الثالث)" value={title} onChange={(e) => setTitle(e.target.value)} />
      <select value={counter ? "c" : "s"} onChange={(e) => setCounter(e.target.value === "c")}>
        <option value="s">فصل أو وحدة أو درس</option>
        <option value="c">عدّاد (مثل 12 قطعة أدب)</option>
      </select>
      {counter && <input type="number" inputMode="numeric" min={1} placeholder="العدد الكلي" value={total} onChange={(e) => setTotal(e.target.value)} />}
      <input list="groups" placeholder="المجموعة (اختياري، مثل: قواعد)" value={group} onChange={(e) => setGroup(e.target.value)} />
      <datalist id="groups">{groups.filter(Boolean).map((g) => <option key={g} value={g} />)}</datalist>
      {err && <p className="err">{err}</p>}
      <div className="actions">
        <button className="primary" onClick={save}>إضافة</button>
        <button onClick={onCancel}>إلغاء</button>
      </div>
    </div>
  );
}

const SUGGESTED = ["مشاهدة الشرح أو قراءة الدرس", "كتابة الملخص أو القوانين", "حل الأمثلة", "حل التمارين", "اختبار النفس"];
const num = (v: string) => (v.trim() === "" ? undefined : Math.max(0, Number(v) || 0));

function EditRow({ item, items, onSave, onDelete, onCancel }: { item: Item; items: Item[]; onSave: (i: Item) => void; onDelete: () => void; onCancel: () => void }) {
  const [title, setTitle] = useState(item.title);
  const [total, setTotal] = useState(String(item.total ?? ""));
  const [lec, setLec] = useState(item.lectures === undefined ? "" : String(item.lectures));
  const [lecDone, setLecDone] = useState(item.lecturesDone === undefined ? "" : String(item.lecturesDone));
  const [hours, setHours] = useState(item.hours === undefined ? "" : String(item.hours));
  const [target, setTarget] = useState(item.target ?? "");
  const [err, setErr] = useState("");
  const save = () => {
    const t = title.trim();
    const n = Math.round(Number(total));
    if (!t) return setErr("اكتب اسم العنصر.");
    if (items.some((i) => i.id !== item.id && i.title === t && (i.group ?? "") === (item.group ?? ""))) return setErr("يوجد عنصر بالاسم نفسه في هذه المجموعة.");
    if (item.kind === "counter") {
      if (!(n >= 1)) return setErr("العدد الكلي يجب أن يكون 1 أو أكثر.");
      return onSave({ ...item, title: t, total: n, done: Math.min(item.done ?? 0, n) });
    }
    const lectures = num(lec) === undefined ? undefined : Math.round(num(lec)!);
    const lecturesDone = lectures === undefined ? undefined : Math.min(lectures, Math.round(num(lecDone) ?? 0));
    onSave({ ...item, title: t, lectures, lecturesDone, hours: num(hours), target: target || undefined });
  };
  return (
    <div className="form">
      <input value={title} onChange={(e) => setTitle(e.target.value)} />
      {item.kind === "counter" ? (
        <input type="number" inputMode="numeric" min={1} placeholder="العدد الكلي" value={total} onChange={(e) => setTotal(e.target.value)} />
      ) : (
        <>
          <input type="number" inputMode="numeric" min={0} placeholder="عدد المحاضرات أو الدروس المطلوبة" value={lec} onChange={(e) => setLec(e.target.value)} />
          {lec !== "" && <input type="number" inputMode="numeric" min={0} placeholder="المنجز منها" value={lecDone} onChange={(e) => setLecDone(e.target.value)} />}
          <input type="number" inputMode="decimal" min={0} placeholder="ساعات الدراسة المطلوبة لإنهائه" value={hours} onChange={(e) => setHours(e.target.value)} />
          <label className="muted">الموعد المستهدف لإكماله</label>
          <input type="date" value={target} onChange={(e) => setTarget(e.target.value)} />
        </>
      )}
      {err && <p className="err">{err}</p>}
      <div className="actions">
        <button className="primary" onClick={save}>حفظ</button>
        <button onClick={onCancel}>إلغاء</button>
        <button className="danger" onClick={() => { if (confirm("حذف هذا العنصر؟")) onDelete(); }}>حذف</button>
      </div>
    </div>
  );
}

function Requirements({ subject, onChange }: { subject: Subject; onChange: (s: Subject) => void }) {
  const reqs = reqsOf(subject);
  const [text, setText] = useState("");
  const set = (r: typeof reqs) => onChange({ ...subject, requirements: r });
  return (
    <div className="form">
      <b>شروط إكمال الفصل في {subject.name}</b>
      <span className="muted">لا يُعدّ الفصل مكتملًا إلا بعد استيفاء كل شرط تحدده هنا. اتركها فارغة لتحدد الحالة يدويًا.</span>
      {reqs.map((r) => (
        <div className="reqrow" key={r.id}>
          <input value={r.label} onChange={(e) => set(reqs.map((x) => (x.id === r.id ? { ...x, label: e.target.value } : x)))} />
          <button className="link" onClick={() => { if (confirm("حذف هذا الشرط؟")) set(reqs.filter((x) => x.id !== r.id)); }}>حذف</button>
        </div>
      ))}
      <div className="reqrow">
        <input placeholder="شرط جديد (مثل: حل الأسئلة الوزارية)" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="link" onClick={() => { if (text.trim()) { set([...reqs, { id: uid("rq"), label: text.trim() }]); setText(""); } }}>إضافة</button>
      </div>
      {reqs.length === 0 && <div className="actions"><button onClick={() => set(SUGGESTED.map((label) => ({ id: uid("rq"), label })))}>استخدام القائمة المقترحة</button></div>}
    </div>
  );
}

export function SubjectDetail({ subject, taken, onChange, onDelete, reviews, onReview, info }: {
  subject: Subject; taken: string[]; onChange: (s: Subject) => void; onDelete: () => void; reviews: ReviewCard[]; onReview: (i: Item) => void;
  info: { studiedSec: number; late: number };
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [editSubject, setEditSubject] = useState(false);
  const [editReqs, setEditReqs] = useState(false);
  const [adding, setAdding] = useState(false);
  const [openChecks, setOpenChecks] = useState<string | null>(null);
  const setItem = (id: string, patch: Partial<Item>) =>
    onChange({ ...subject, items: subject.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  const groups = Array.from(new Set(subject.items.map((i) => i.group ?? "")));
  const p = subjectProgress(subject);
  const reqs = reqsOf(subject);
  const singles = subject.items.filter((i) => i.kind === "single");
  const finished = singles.filter((i) => i.status === "done" || i.status === "needs_review").length;
  const running = singles.filter((i) => i.status === "in_progress").length;
  const withLec = subject.items.filter((i) => i.lectures);
  const lecTotal = withLec.reduce((a, i) => a + (i.lectures ?? 0), 0);
  const lecDone = withLec.reduce((a, i) => a + (i.lecturesDone ?? 0), 0);
  const hoursLeft = singles.reduce((a, i) => { const pr = itemProgress(i); return a + (i.hours ?? 0) * (1 - pr.done / pr.total); }, 0);
  const hoursKnown = singles.some((i) => i.hours);
  const meta = (i: Item) => [
    i.lectures ? `المحاضرات ${i.lecturesDone ?? 0}/${i.lectures}` : "",
    i.hours ? `${i.hours} ساعة` : "",
    i.target ? `الموعد ${i.target}` : "",
  ].filter(Boolean).join(" · ");

  return (
    <div style={tint(subject.color)}>
      <div className="head">
        <h2>{subject.name}</h2>
        <span className="pct">{p}%</span>
        <span className="bar"><span style={{ width: p + "%" }} /></span>
      </div>
      <section className="stats">
        <div><b>{singles.length}</b><span>عدد الفصول</span></div>
        <div><b>{finished} / {running}</b><span>مكتملة / قيد الدراسة</span></div>
        <div><b>{singles.length - finished - running}</b><span>لم تبدأ</span></div>
        <div><b>{info.late}</b><span>مهام متأخرة</span></div>
        <div><b>{hoursText(info.studiedSec)}</b><span>ساعات دراستك للمادة</span></div>
        {lecTotal > 0 && <div><b>{lecDone} / {lecTotal}</b><span>المحاضرات</span></div>}
        {hoursKnown && <div><b>{Math.round(hoursLeft * 10) / 10} ساعة</b><span>متبقية (تقدير)</span></div>}
        {subject.target && <div><b dir="ltr">{subject.target}</b><span>الموعد المستهدف</span></div>}
      </section>
      {editSubject ? (
        <SubjectForm
          initial={{ name: subject.name, color: subject.color, priority: subject.priority, target: subject.target }}
          taken={taken}
          onSave={(v) => { onChange({ ...subject, ...v }); setEditSubject(false); }}
          onCancel={() => setEditSubject(false)}
          onDelete={onDelete}
        />
      ) : (
        <div className="actions">
          <button className="link" onClick={() => setEditSubject(true)}>تعديل المادة</button>
          <button className="link" onClick={() => setEditReqs((v) => !v)}>شروط الإكمال ({reqs.length})</button>
        </div>
      )}
      {editReqs && <Requirements subject={subject} onChange={onChange} />}
      {subject.items.length === 0 && <p className="muted">لا توجد فصول بعد. أضف أول عنصر.</p>}
      {groups.map((g) => (
        <section key={g || "main"}>
          {g && <h3>{g}</h3>}
          {subject.items.filter((i) => (i.group ?? "") === g).map((i) => {
            if (editing === i.id) {
              return <EditRow key={i.id} item={i} items={subject.items}
                onSave={(n) => { setItem(i.id, n); setEditing(null); }}
                onDelete={() => { onChange({ ...subject, items: subject.items.filter((x) => x.id !== i.id) }); setEditing(null); }}
                onCancel={() => setEditing(null)} />;
            }
            if (i.kind === "counter") {
              return (
                <div className="row" key={i.id}>
                  <div className="top"><span className="title">{i.title}</span><button className="link" onClick={() => setEditing(i.id)}>تعديل</button></div>
                  <span className="stepper">
                    <button aria-label="إنقاص" onClick={() => setItem(i.id, { done: Math.max(0, (i.done ?? 0) - 1) })}>−</button>
                    <b>{i.done ?? 0} / {i.total ?? 0}</b>
                    <button aria-label="زيادة" onClick={() => setItem(i.id, { done: Math.min(i.total ?? 0, (i.done ?? 0) + 1) })}>+</button>
                  </span>
                </div>
              );
            }
            const met = checksOf(subject, i);
            return (
              <div className="row" key={i.id}>
                <div className="top"><span className="title">{i.title}</span><button className="link" onClick={() => setEditing(i.id)}>تعديل</button></div>
                {meta(i) && <span className="muted metaline">{meta(i)}</span>}
                {reqs.length > 0 ? (
                  <>
                    <span className="chip">{STATUS_LABEL[i.status]}{i.status === "in_progress" ? ` ${i.percent ?? 0}%` : ""}</span>
                    <button className="link" onClick={() => setOpenChecks(openChecks === i.id ? null : i.id)}>الشروط {met.length}/{reqs.length}</button>
                    {openChecks === i.id && (
                      <div className="checklist">
                        {reqs.map((r) => (
                          <label className="check" key={r.id}>
                            <input type="checkbox" checked={met.includes(r.id)}
                              onChange={(e) => onChange(setChecks(subject, i.id, e.target.checked ? [...met, r.id] : met.filter((x) => x !== r.id), false))} />
                            {r.label}
                          </label>
                        ))}
                        <label className="check">
                          <input type="checkbox" disabled={met.length < reqs.length} checked={i.status === "needs_review"}
                            onChange={(e) => onChange(setChecks(subject, i.id, met, e.target.checked))} />
                          يحتاج إلى مراجعة
                        </label>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <select value={i.status} onChange={(e) => {
                      const status = e.target.value as Status;
                      setItem(i.id, { status, percent: status === "in_progress" ? i.percent : null });
                    }}>
                      {(Object.keys(STATUS_LABEL) as Status[]).map((k) => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}
                    </select>
                    {i.status === "in_progress" && (
                      <input type="number" inputMode="numeric" min={0} max={100} placeholder="النسبة %" value={i.percent ?? ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          setItem(i.id, { percent: v === "" ? null : Math.max(0, Math.min(100, Math.round(Number(v)))) });
                        }} />
                    )}
                  </>
                )}
                {(i.status === "done" || i.status === "needs_review") && (
                  reviews.find((r) => r.itemId === i.id)
                    ? <span className="chip">المراجعة القادمة: {reviews.find((r) => r.itemId === i.id)!.due}</span>
                    : <button className="link" onClick={() => onReview(i)}>جدولة مراجعة</button>
                )}
              </div>
            );
          })}
        </section>
      ))}
      {adding ? (
        <ItemForm items={subject.items} groups={groups}
          onSave={(i) => { onChange({ ...subject, items: [...subject.items, i] }); setAdding(false); }}
          onCancel={() => setAdding(false)} />
      ) : (
        <button className="add" onClick={() => setAdding(true)}>إضافة فصل أو عدّاد</button>
      )}
    </div>
  );
}
