// Local-only shim for sandboxed Windows shells that cannot create the stdio pipe which
// child_process.exec needs. Vite probes `net use` to map network drives during build; the
// probe is optional, so answer it without spawning a process. This file is not loaded by the
// app, the CI build, or the screenshots script.
const cp = require('node:child_process');
const originalExec = cp.exec;

cp.exec = function guardedExec(command, ...args) {
  if (typeof command === 'string' && /^\s*net\s+use\b/i.test(command)) {
    const callback = args.find((arg) => typeof arg === 'function');
    if (callback) queueMicrotask(() => callback(null, '', ''));
    return {
      pid: 0,
      stdout: null,
      stderr: null,
      stdin: null,
      on() {},
      once() {},
      kill() {},
      unref() {},
    };
  }
  return originalExec.call(this, command, ...args);
};
