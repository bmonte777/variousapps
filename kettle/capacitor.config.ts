import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.kettle',
  appName: 'Kettle',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#1F2624',
  },
  plugins: {
    CapacitorHttp: { enabled: false },
    LocalNotifications: {
      smallIcon: 'ic_stat_kettle',
      iconColor: '#F2E27A',
    },
  },
};

export default config;
