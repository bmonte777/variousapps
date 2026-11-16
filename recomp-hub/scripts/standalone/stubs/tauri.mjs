// @tauri-apps/* in the tests: not on Windows.
export const invoke = async () => undefined;
export const fetch = (...a) => globalThis.fetch(...a);
export default {};
