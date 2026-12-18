import { useEffect, useRef, useState } from "react";
import { exactAlarmOk, nativeNotifications, openExactSettings, permission, requestPermission, scheduleTest } from "./notify";
import type { Apply } from "./Today";
import { buildAiExport, parseBackup } from "./data-io";
import { copyText, shareBackup, shareText } from "./share";
import { keepSafetyCopy } from "./storage";
import type { AppData } from "./types";

const PERM: Record<string, string> = { granted: "مسموح", denied: "مرفوض", prompt: "لم يُطلب بعد", "prompt-with-rationale": "لم يُطلب بعد" };

export function SettingsTab({ data, apply, info }: { data: AppData; apply: Apply; info: { scheduled: number; error: string } }) {
  const native = nativeNotifications();
  const [perm, setPerm] = useState("");
  const [exact, setExact] = useState<boolean | null>(null);
  const [msg, setMsg] = useState("");
  const [bmsg, setBmsg] = useState("");
  const [report, setReport] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const backup = async () => { try { await shareBackup(data); setBmsg("تم تجهيز النسخة. احفظها في Drive أو الملفات أو أرسلها لنفسك."); } catch (e) { setBmsg(String((e as Error).message ?? e)); } };
  const restore = async (file: File | undefined) => {
    if (!file) return;
    try {
      const restored = parseBackup(await file.text());
      const n = restored.subjects.length, m = restored.tasks.length;
      if (!confirm(`استبدال بياناتك الحالية بالنسخة الاحتياطية؟ (${n} مواد، ${m} مهمة). سيُحفظ نسخة من بياناتك الحالية قبل الاستبدال.`)) return;
      await keepSafetyCopy(data);
      apply(() => restored);
      setBmsg("تمت الاستعادة.");
    } catch (e) { setBmsg(String((e as Error).message ?? e)); }
    if (fileRef.current) fileRef.current.value = "";
  };
  const act = async (f: () => Promise<void>, ok: string) => { try { await f(); setBmsg(ok); } catch (e) { setBmsg(String((e as Error).message ?? e)); } };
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
        <h1>حد الدراسة اليومي</h1>
        <p className="muted">لا يتجاوز التطبيق هذا الحد عند توزيع المهام المتأخرة إلا بموافقتك.</p>
        <select className="sel" value={data.settings.dailyLimitMin ?? 0} onChange={(e) => set({ dailyLimitMin: Number(e.target.value) || undefined })}>
          <option value={0}>تلقائي (أثقل أيام جدولي)</option>
          {[240, 300, 360, 420, 480].map((m) => <option key={m} value={m}>{m / 60} ساعات</option>)}
        </select>
      </section>
      <section className="card">
        <h1>النسخ الاحتياطي</h1>
        <p className="muted">احفظ نسخة من بياناتك خارج الهاتف، فتستعيدها لو حُذف التطبيق أو تغيّر هاتفك.</p>
        <div className="actions">
          <button className="primary" onClick={() => void backup()}>إنشاء نسخة احتياطية</button>
          <button onClick={() => fileRef.current?.click()}>استعادة من ملف</button>
        </div>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => void restore(e.target.files?.[0])} />
        {bmsg && <p className="muted">{bmsg}</p>}
      </section>
      <section className="card">
        <h1>تصدير تقدمي للمساعد الذكي</h1>
        <p className="muted">ينشئ تقريرًا بمواد دراستك وتقدمك والمتأخر والساعات المتاحة. لا يُرسل شيء تلقائيًا: تراجع النص، ثم تنسخه أو تشاركه مع ChatGPT أو Claude ليبني لك جدولًا محدثًا.</p>
        <div className="actions"><button className="primary" onClick={() => setReport(buildAiExport(data, new Date()))}>إنشاء التقرير</button></div>
        {report && (
          <>
            <textarea className="report" readOnly value={report} rows={10} dir="rtl" />
            <div className="actions">
              <button onClick={() => void act(() => copyText(report), "تم النسخ. الصقه في المساعد الذكي.")}>نسخ</button>
              <button onClick={() => void act(() => shareText(report), "")}>مشاركة</button>
            </div>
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
