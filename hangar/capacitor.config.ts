import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.hangar',
  appName: 'Hangar',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#1E201C',
  },
  plugins: {
    // Requests go through CapacitorHttp explicitly (lib/platform.ts), so fetch() is left alone.
    CapacitorHttp: { enabled: false },
    LocalNotifications: { smallIcon: 'ic_stat_hangar', iconColor: '#F2C200' },
  },
};

export default config;
