import type { BuildState } from './core/discovery';
import type { UpdateState } from './core/status';
import type { Theme } from './themes';

export const PLAIN: Record<UpdateState | 'running' | 'failed', string> = {
  current: 'Up to date',
  update: 'Update ready',
  missing: 'Not installed',
  unknown: 'Check',
  nobuild: 'No build',
  running: 'Building',
  failed: 'Build failed',
};

export function stateWord(t: Theme, themed: boolean, s: UpdateState | 'running' | 'failed'): string {
  return themed ? t.words[s] : PLAIN[s];
}

export const BUILD_WORD: Record<BuildState, string> = {
  success: 'Green',
  failure: 'Failed',
  running: 'Running',
  cancelled: 'Cancelled',
  none: 'No runs',
};

/** The chip an app card shows: a running or failed build outranks "up to date". */
export function cardState(v: UpdateState | undefined, build: BuildState | undefined): UpdateState | 'running' | 'failed' {
  if (v === 'update' || v === 'missing') return v;
  if (build === 'running') return 'running';
  if (build === 'failure') return 'failed';
  return v || 'unknown';
}
