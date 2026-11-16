// @capacitor/core in the tests: a browser, not a phone.
export const Capacitor = { isNativePlatform: () => false, getPlatform: () => 'web', isPluginAvailable: () => false, convertFileSrc: (s) => s };
export const CapacitorHttp = {};
export const registerPlugin = () => new Proxy({}, { get: () => async () => ({}) });
export class WebPlugin {}
