import { useEffect, useState } from "react";
import { exactAlarmOk, nativeNotifications, openExactSettings, permission, requestPermission, scheduleTest } from "./notify";
import type { Apply } from "./Today";
import type { AppData } from "./types";

const PERM: Record<string, string> = { granted: "مسموح", denied: "مرفوض", prompt: "لم يُطلب بعد", "prompt-with-rationale": "لم يُطلب بعد" };

export function SettingsTab({ data, apply, info }: { data: AppData; apply: Apply; info: { scheduled: number; error: string } }) {
  const native = nativeNotifications();
  const [perm, setPerm] = useState("");
  const [exact, setExact] = useState<boolean | null>(null);
  const [msg, setMsg] = useState("");
  const refresh = async () => {
    if (!native) return;
    try { setPerm(await permission()); setExact(await exactAlarmOk()); } catch (e) { setMsg(String(e)); }
  };
  useEffect(() => { void refresh(); }, []);
  const set = (patch: Partial<AppData["settings"]>) => apply((d) => ({ ...d, settings: { ...d.settings, ...patch } }));

  const toggle = async (on: boolean) => {
    if (!on) return set({ notify: false });
    try {
      const p = await requestPermission();
      setPerm(p);
      if (p !== "granted") return setMsg("لم يُمنح الإذن. افتح إعدادات الهاتف ثم التطبيقات ثم StudyFlow ثم الإشعارات وفعّلها.");
      setMsg("");
      set({ notify: true });
      setExact(await exactAlarmOk());
    } catch (e) { setMsg(String(e)); }
  };
  const test = async () => {
    try {
      if ((await requestPermission()) !== "granted") return setMsg("فعّل إذن الإشعارات أولًا.");
      await scheduleTest(10);
      setMsg("سيصل إشعار بعد 10 ثوانٍ. أغلق التطبيق تمامًا وانتظر.");
    } catch (e) { setMsg(String(e)); }
  };

  return (
    <>
      <h1 className="page">الإعدادات</h1>
      <section className="card">
        <h1>الإشعارات</h1>
        {!native ? (
          <p className="muted">الإشعارات تعمل في تطبيق Android فقط.</p>
        ) : (
          <>
            <label className="check">
              <input type="checkbox" checked={data.settings.notify} onChange={(e) => void toggle(e.target.checked)} />
              تفعيل تذكيرات الدراسة
            </label>
            <p className="muted">حالة الإذن: {PERM[perm] ?? "…"}</p>
            <label className="muted">التنبيه قبل بداية الجلسة</label>
            <select className="sel" value={data.settings.leadMin} onChange={(e) => set({ leadMin: Number(e.target.value) })}>
              <option value={0}>بدون تنبيه مسبق</option>
              <option value={5}>قبل 5 دقائق</option>
              <option value={10}>قبل 10 دقائق</option>
              <option value={15}>قبل 15 دقيقة</option>
            </select>
            {data.settings.notify && <p className="muted">إشعارات مجدولة لأقرب 48 ساعة: {info.scheduled}</p>}
            {info.error && <p className="err">{info.error}</p>}
            {exact === false && (
              <>
                <p className="muted">التنبيهات الدقيقة غير مسموحة، وقد تتأخر الإشعارات عن موعدها.</p>
                <div className="actions"><button onClick={() => void openExactSettings().then(refresh)}>السماح بالتنبيهات الدقيقة</button></div>
              </>
            )}
            <div className="actions"><button className="primary" onClick={() => void test()}>إشعار تجريبي بعد 10 ثوانٍ</button></div>
            {msg && <p className="muted">{msg}</p>}
          </>
        )}
      </section>
      <section className="card">
        <h1>لكي لا تتأخر التذكيرات</h1>
        <p className="muted">بعض الهواتف توقف التطبيقات في الخلفية لتوفير البطارية. افتح إعدادات الهاتف ثم التطبيقات ثم StudyFlow ثم البطارية، واختر «غير مقيّد» أو «السماح بالنشاط في الخلفية». في هواتف شاومي وسامسونج فعّل أيضًا «التشغيل التلقائي». جرّب الإشعار التجريبي بعد إغلاق التطبيق، وهو الاختبار الحقيقي.</p>
      </section>
    </>
  );
}
