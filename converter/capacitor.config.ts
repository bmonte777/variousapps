import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.converter',
  appName: 'Converter',
  webDir: 'dist',
  plugins: {
    // fetch() goes through the native HTTP stack, so exchange-rate servers need no CORS headers
    CapacitorHttp: { enabled: true },
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0F161B',
  },
};

export default config;
