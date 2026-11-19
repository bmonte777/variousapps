import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.spanlume.ops',
  appName: 'Spanlume Ops',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0B141C',
  },
  plugins: {
    CapacitorHttp: { enabled: false },
  },
};

export default config;
