import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.sextantdesk',
  appName: 'SextantTours Desk',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0F1112',
  },
  plugins: {
    CapacitorHttp: { enabled: false },
    LocalNotifications: {
      smallIcon: 'ic_stat_sextant',
      iconColor: '#7FB8D9',
    },
  },
};

export default config;
