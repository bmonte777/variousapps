// Settings › Alarms and reminders › Test: fires a sample of each kind 10 seconds from now, through
// the same path the real ones take, so you can close the app (or lock the phone) and check it rings.
//   Android: the wake-up alarm and the Shifts reminder through the native ShiftAlarm plugin
//            (AlarmManager, full screen for the alarm); the workout reminder and the tea alert
//            through Capacitor Local Notifications (allowWhileIdle), as Kettle and the tea timer do.
//   Windows: the native one-off timer in the Rust side (notify_at), shown even with the window
//            closed to the tray; the alarm also brings up the in-app alarm screen.
//   Browser: a web notification (development only).
// The samples' texts and ids come from lib/notices.ts › testNotice (pure, tested).

import { L } from './tr.svelte';
import { isAndroid, isTauri } from './platform';
import { TEST_DELAY, testNotice, type TestKind } from './notices';
import { ShiftAlarm, testDesktopAlarm } from '../modules/shiftclock/lib/alarms.svelte';

/** Schedules the sample; resolves to false when notifications are not allowed. */
export async function fireTest(kind: TestKind): Promise<boolean> {
  const n = testNotice(kind, Date.now(), L);
  try {
    if (isAndroid) {
      if (kind === 'alarm' || kind === 'reminder') {
        await ShiftAlarm.requestNotifications().catch(() => ({ granted: true }));
        await ShiftAlarm.test({ fullScreen: n.fullScreen, seconds: TEST_DELAY / 1000, title: n.title, body: n.body, id: n.id });
        return true;
      }
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      let p = await LocalNotifications.checkPermissions();
      if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
      if (p.display !== 'granted') return false;
      await LocalNotifications.cancel({ notifications: [{ id: n.id }] }).catch(() => {});
      await LocalNotifications.schedule({ notifications: [{ id: n.id, title: n.title, body: n.body, schedule: { at: new Date(n.at), allowWhileIdle: true } }] });
      return true;
    }
    if (isTauri) {
      const nt = await import('@tauri-apps/plugin-notification');
      let ok = await nt.isPermissionGranted();
      if (!ok) ok = (await nt.requestPermission()) === 'granted';
      if (!ok) return false;
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('notify_at', { atMs: n.at, title: n.title, body: n.body });
      if (kind === 'alarm') setTimeout(() => testDesktopAlarm(true, false), TEST_DELAY);
      return true;
    }
    if (typeof Notification === 'undefined') return false;
    if (Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission !== 'granted') return false;
    setTimeout(() => {
      new Notification(n.title, { body: n.body });
      if (kind === 'alarm') testDesktopAlarm(true, false);
    }, TEST_DELAY);
    return true;
  } catch {
    return false;
  }
}
