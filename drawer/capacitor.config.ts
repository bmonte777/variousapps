import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.brunomonte.drawer',
  appName: 'Drawer',
  webDir: 'dist',
  android: { allowMixedContent: false, backgroundColor: '#1E2229' },
  // pCloud calls and transfers go through the Drawer plugin, not the WebView.
  plugins: { CapacitorHttp: { enabled: false } },
};

export default config;
