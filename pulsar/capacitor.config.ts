import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.pulsar',
  appName: 'Pulsar',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0D0420',
  },
  plugins: {
    CapacitorHttp: { enabled: false },
  },
};

export default config;
