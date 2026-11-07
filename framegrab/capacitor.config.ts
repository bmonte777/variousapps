import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.framegrab',
  appName: 'Framegrab',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#15171C',
  },
  plugins: {
    CapacitorHttp: { enabled: false },
  },
};

export default config;
