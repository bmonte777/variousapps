import type { Answer, ChecklistRun, Job } from '../../lib/models';
import { uid } from '../../lib/models';
import { data, save } from '../../lib/store.svelte';

/** Continue the open run of this checklist (same flight), or start a new one. */
export async function startRun(job: Job, template: string, flightNo?: number): Promise<ChecklistRun> {
  const open = data.runs
    .filter((r) => r.jobId === job.id && r.template === template && !r.finishedAt && (flightNo == null || r.flightNo === flightNo))
    .sort((a, b) => b.startedAt - a.startedAt)[0];
  if (open) return open;
  return save('runs', { id: uid('r'), jobId: job.id, template, flightNo, answers: {}, startedAt: Date.now() } satisfies ChecklistRun);
}

export async function answer(run: ChecklistRun, itemId: string, a: Answer, note?: string) {
  run.answers[itemId] = { a, note, at: Date.now() };
  await save('runs', run);
}
