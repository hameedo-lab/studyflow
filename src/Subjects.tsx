import { useState } from "react";
import type { CSSProperties } from "react";
import { STATUS_LABEL, subjectProgress, uid } from "./types";
import type { AppData, Item, ReviewCard, Status, Subject } from "./types";

const COLORS = ["#ef6f6c", "#4da3ff", "#34c38f", "#f2b84b", "#b58cff", "#3fc1c9", "#8fd14f", "#ff8fc7"];
const tint = (c: string) => ({ "--c": c }) as CSSProperties;

export interface SubjectFields { name: string; color: string; priority: Subject["priority"] }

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

function EditRow({ item, items, onSave, onDelete, onCancel }: { item: Item; items: Item[]; onSave: (i: Item) => void; onDelete: () => void; onCancel: () => void }) {
  const [title, setTitle] = useState(item.title);
  const [total, setTotal] = useState(String(item.total ?? ""));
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
    onSave({ ...item, title: t });
  };
  return (
    <div className="form">
      <input value={title} onChange={(e) => setTitle(e.target.value)} />
      {item.kind === "counter" && <input type="number" inputMode="numeric" min={1} placeholder="العدد الكلي" value={total} onChange={(e) => setTotal(e.target.value)} />}
      {err && <p className="err">{err}</p>}
      <div className="actions">
        <button className="primary" onClick={save}>حفظ</button>
        <button onClick={onCancel}>إلغاء</button>
        <button className="danger" onClick={() => { if (confirm("حذف هذا العنصر؟")) onDelete(); }}>حذف</button>
      </div>
    </div>
  );
}

export function SubjectDetail({ subject, taken, onChange, onDelete, reviews, onReview }: {
  subject: Subject; taken: string[]; onChange: (s: Subject) => void; onDelete: () => void; reviews: ReviewCard[]; onReview: (i: Item) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [editSubject, setEditSubject] = useState(false);
  const [adding, setAdding] = useState(false);
  const setItem = (id: string, patch: Partial<Item>) =>
    onChange({ ...subject, items: subject.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  const groups = Array.from(new Set(subject.items.map((i) => i.group ?? "")));
  const p = subjectProgress(subject);

  return (
    <div style={tint(subject.color)}>
      <div className="head">
        <h2>{subject.name}</h2>
        <span className="pct">{p}%</span>
        <span className="bar"><span style={{ width: p + "%" }} /></span>
      </div>
      {editSubject ? (
        <SubjectForm
          initial={{ name: subject.name, color: subject.color, priority: subject.priority }}
          taken={taken}
          onSave={(v) => { onChange({ ...subject, ...v }); setEditSubject(false); }}
          onCancel={() => setEditSubject(false)}
          onDelete={onDelete}
        />
      ) : (
        <button className="link" onClick={() => setEditSubject(true)}>تعديل المادة</button>
      )}
      {subject.items.length === 0 && <p className="muted">لا توجد فصول بعد. أضف أول عنصر.</p>}
      {groups.map((g) => (
        <section key={g || "main"}>
          {g && <h3>{g}</h3>}
          {subject.items.filter((i) => (i.group ?? "") === g).map((i) =>
            editing === i.id ? (
              <EditRow key={i.id} item={i} items={subject.items}
                onSave={(n) => { setItem(i.id, n); setEditing(null); }}
                onDelete={() => { onChange({ ...subject, items: subject.items.filter((x) => x.id !== i.id) }); setEditing(null); }}
                onCancel={() => setEditing(null)} />
            ) : i.kind === "counter" ? (
              <div className="row" key={i.id}>
                <div className="top"><span className="title">{i.title}</span><button className="link" onClick={() => setEditing(i.id)}>تعديل</button></div>
                <span className="stepper">
                  <button aria-label="إنقاص" onClick={() => setItem(i.id, { done: Math.max(0, (i.done ?? 0) - 1) })}>−</button>
                  <b>{i.done ?? 0} / {i.total ?? 0}</b>
                  <button aria-label="زيادة" onClick={() => setItem(i.id, { done: Math.min(i.total ?? 0, (i.done ?? 0) + 1) })}>+</button>
                </span>
              </div>
            ) : (
              <div className="row" key={i.id}>
                <div className="top"><span className="title">{i.title}</span><button className="link" onClick={() => setEditing(i.id)}>تعديل</button></div>
                <select value={i.status} onChange={(e) => {
                  const status = e.target.value as Status;
                  setItem(i.id, { status, percent: status === "in_progress" ? i.percent : null });
                }}>
                  {(Object.keys(STATUS_LABEL) as Status[]).map((k) => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}
                </select>
                {(i.status === "done" || i.status === "needs_review") && (
                  reviews.find((r) => r.itemId === i.id)
                    ? <span className="chip">المراجعة القادمة: {reviews.find((r) => r.itemId === i.id)!.due}</span>
                    : <button className="link" onClick={() => onReview(i)}>جدولة مراجعة</button>
                )}
                {i.status === "in_progress" && (
                  <input type="number" inputMode="numeric" min={0} max={100} placeholder="النسبة %" value={i.percent ?? ""}
                    onChange={(e) => {
                      const v = e.target.value;
                      setItem(i.id, { percent: v === "" ? null : Math.max(0, Math.min(100, Math.round(Number(v)))) });
                    }} />
                )}
              </div>
            ),
          )}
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
