import { isAndroid, isTauri } from './platform.ts';

let nextId = 1000;

/** A system notification on the phone or the PC. Silent no-op if notifications are off. */
export async function notify(title: string, body: string) {
  try {
    if (isAndroid) {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      const p = await LocalNotifications.checkPermissions();
      if (p.display !== 'granted') {
        const r = await LocalNotifications.requestPermissions();
        if (r.display !== 'granted') return;
      }
      await LocalNotifications.schedule({ notifications: [{ id: nextId++, title, body, smallIcon: 'ic_stat_sextant', iconColor: '#7FB8D9' }] });
      return;
    }
    if (isTauri) {
      const n = await import('@tauri-apps/plugin-notification');
      let ok = await n.isPermissionGranted();
      if (!ok) ok = (await n.requestPermission()) === 'granted';
      if (ok) n.sendNotification({ title, body });
      return;
    }
    if (typeof Notification !== 'undefined') {
      if (Notification.permission === 'default') await Notification.requestPermission();
      if (Notification.permission === 'granted') new Notification(title, { body });
    }
  } catch {
    /* notifications are a convenience */
  }
}
