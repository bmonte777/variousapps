// any other @capacitor/* plugin in the tests: does nothing.
const none = new Proxy({}, { get: () => async () => ({}) });
export const LocalNotifications = none, App = none, Filesystem = none, Share = none, KeepAwake = none, TextToSpeech = none;
export const Directory = {}, Encoding = {};
export default none;
