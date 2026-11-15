import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.recomphub',
  appName: 'Recomp Hub',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#17202A',
  },
  plugins: {
    CapacitorHttp: { enabled: false },
    LocalNotifications: {
      smallIcon: 'ic_stat_recomphub',
      iconColor: '#3FC184',
    },
  },
};

export default config;
