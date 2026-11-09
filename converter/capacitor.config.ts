import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.converter',
  appName: 'Converter',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0F161B',
  },
};

export default config;
