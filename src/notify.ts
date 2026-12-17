import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import type { Planned } from "./plan";

const CHANNEL = "study-reminders";
const TEST_ID = 2147483600;

export const nativeNotifications = () => Capacitor.isNativePlatform();

async function ensureChannel() {
  await LocalNotifications.createChannel({ id: CHANNEL, name: "تذكيرات الدراسة", description: "بداية الجلسات والاستراحات", importance: 5, visibility: 1, vibration: true });
}
export async function permission(): Promise<string> { return (await LocalNotifications.checkPermissions()).display; }
export async function requestPermission(): Promise<string> { return (await LocalNotifications.requestPermissions()).display; }
export async function exactAlarmOk(): Promise<boolean> {
  try { return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === "granted"; } catch { return true; }
}
export async function openExactSettings(): Promise<void> { await LocalNotifications.changeExactNotificationSetting(); }

/** Replaces every scheduled reminder with the given plan (the test notification is left alone). */
export async function syncNotifications(plan: Planned[]): Promise<void> {
  await ensureChannel();
  const { notifications } = await LocalNotifications.getPending();
  const old = notifications.filter((n) => n.id !== TEST_ID).map((n) => ({ id: n.id }));
  if (old.length) await LocalNotifications.cancel({ notifications: old });
  if (plan.length) {
    await LocalNotifications.schedule({
      notifications: plan.map((p) => ({ id: p.id, title: "StudyFlow", body: p.body, channelId: CHANNEL, schedule: { at: new Date(p.at), allowWhileIdle: true } })),
    });
  }
}

export async function scheduleTest(seconds: number): Promise<void> {
  await ensureChannel();
  await LocalNotifications.schedule({
    notifications: [{ id: TEST_ID, title: "StudyFlow", body: "إشعار تجريبي: التذكيرات تعمل على هاتفك.", channelId: CHANNEL, schedule: { at: new Date(Date.now() + seconds * 1000), allowWhileIdle: true } }],
  });
}
