import type { CSSProperties } from "react";
import { STATUS_LABEL, subjectProgress } from "./types";
import type { AppData, Item, Status, Subject } from "./types";

const tint = (c: string) => ({ "--c": c }) as CSSProperties;

export function SubjectsList({ data, onOpen }: { data: AppData; onOpen: (id: string) => void }) {
  return (
    <div className="list">
      {data.subjects.map((s) => {
        const p = subjectProgress(s);
        return (
          <button key={s.id} className="subject" style={tint(s.color)} onClick={() => onOpen(s.id)}>
            <span className="name">
              {s.name}
              {s.priority === "high" && <em className="prio">أولوية عالية</em>}
            </span>
            <span className="pct">{p}%</span>
            <span className="bar"><span style={{ width: p + "%" }} /></span>
          </button>
        );
      })}
    </div>
  );
}

export function SubjectDetail({ subject, onChange }: { subject: Subject; onChange: (s: Subject) => void }) {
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
      {groups.map((g) => (
        <section key={g || "main"}>
          {g && <h3>{g}</h3>}
          {subject.items.filter((i) => (i.group ?? "") === g).map((i) =>
            i.kind === "counter" ? (
              <div className="row" key={i.id}>
                <span className="title">{i.title}</span>
                <span className="stepper">
                  <button aria-label="إنقاص" onClick={() => setItem(i.id, { done: Math.max(0, (i.done ?? 0) - 1) })}>−</button>
                  <b>{i.done ?? 0} / {i.total ?? 0}</b>
                  <button aria-label="زيادة" onClick={() => setItem(i.id, { done: Math.min(i.total ?? 0, (i.done ?? 0) + 1) })}>+</button>
                </span>
              </div>
            ) : (
              <div className="row" key={i.id}>
                <span className="title">{i.title}</span>
                <select
                  value={i.status}
                  onChange={(e) => {
                    const status = e.target.value as Status;
                    setItem(i.id, { status, percent: status === "in_progress" ? i.percent : null });
                  }}
                >
                  {(Object.keys(STATUS_LABEL) as Status[]).map((k) => (
                    <option key={k} value={k}>{STATUS_LABEL[k]}</option>
                  ))}
                </select>
                {i.status === "in_progress" && (
                  <input
                    type="number" inputMode="numeric" min={0} max={100} placeholder="النسبة %"
                    value={i.percent ?? ""}
                    onChange={(e) => {
                      const v = e.target.value;
                      setItem(i.id, { percent: v === "" ? null : Math.max(0, Math.min(100, Math.round(Number(v)))) });
                    }}
                  />
                )}
              </div>
            ),
          )}
        </section>
      ))}
    </div>
  );
}
