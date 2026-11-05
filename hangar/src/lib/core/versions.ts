// Version text helpers. Almost every one of Bruno's apps uses the Actions run number as its
// Android versionCode (and as the last part of versionName, e.g. 1.0.57), so "build number"
// is the main thing compared.

/** First dotted version in the texts (asset name, tag, release name), e.g. "Rumo-1.0.9.apk" → "1.0.9". */
export function versionIn(...texts: (string | null | undefined)[]): string | null {
  for (const t of texts) {
    if (!t) continue;
    const m = /(\d+\.\d+(?:\.\d+){0,2})/.exec(t);
    if (m) return m[1];
  }
  return null;
}

/** "Bet Predictor (build 14)" → 14 */
export function buildIn(...texts: (string | null | undefined)[]): number | null {
  for (const t of texts) {
    if (!t) continue;
    const m = /build\s*#?\s*(\d+)/i.exec(t) || /-build-(\d+)\b/i.exec(t);
    if (m) return Number(m[1]);
  }
  return null;
}

/** Last number in a version: "1.0.57" → 57, "0.4.12" → 12. */
export function lastNumber(v: string | null | undefined): number | null {
  if (!v) return null;
  const m = /(\d+)(?!.*\d)/.exec(v);
  return m ? Number(m[1]) : null;
}

/** Compare dotted versions numerically. Returns -1, 0, 1, or null when either is not a version. */
export function compareVersions(a: string | null | undefined, b: string | null | undefined): number | null {
  if (!a || !b) return null;
  const pa = /^\D*(\d+(?:\.\d+)*)/.exec(a);
  const pb = /^\D*(\d+(?:\.\d+)*)/.exec(b);
  if (!pa || !pb) return null;
  const x = pa[1].split('.').map(Number);
  const y = pb[1].split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

/**
 * Reads the versionName rule from a Gradle file so a run number can be turned into the name the
 * APK will carry: `versionName "1.0.${buildNumber}"` → "1.0.{run}".
 */
export function gradleVersionTemplate(gradle: string): string | null {
  const line = gradle.split('\n').find((l) => /^\s*versionName\b/.test(l));
  if (!line) return null;
  const usesRun = /buildNumber|GITHUB_RUN_NUMBER|runNumber|build_number/i.test(line);
  const lit = /["']([^"'$]*)/.exec(line);
  const prefix = lit ? lit[1] : '';
  if (usesRun) return `${prefix}{run}`;
  return null; // a fixed name such as "1.0" says nothing about the build
}

export function gradleApplicationId(gradle: string): string | null {
  const m = /applicationId\s*=?\s*\(?\s*["']([\w.]+)["']/.exec(gradle);
  return m ? m[1] : null;
}

export function applyTemplate(tpl: string | null | undefined, run: number): string {
  return tpl && tpl.includes('{run}') ? tpl.replace('{run}', String(run)) : `build ${run}`;
}
