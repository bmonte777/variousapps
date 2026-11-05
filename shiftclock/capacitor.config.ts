import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.shiftclock',
  appName: 'ShiftClock',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0D0B12',
  },
};

export default config;
