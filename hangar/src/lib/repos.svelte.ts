// Repos and builds: visibility, Actions minutes, recent runs and the three run buttons.

import { actionsMinutes, type Minutes } from './core/billing';
import { listRuns, listWorkflows, runState, type GhRun, type GhWorkflow } from './core/discovery';
import { GitHubError } from './core/github';
import { catalog } from './catalog.svelte';
import { device, patchShared, shared } from './settings.svelte';
import { auth, gh, ghAccount } from './token.svelte';
import { ui } from './ui.svelte';

class Repos {
  minutes = $state<Minutes | null>(null);
  minutesLoading = $state(false);
  runs: Record<string, { loading: boolean; list: GhRun[]; workflows: GhWorkflow[]; error: string; at: number }> = $state({});
  busy: Record<string, string> = $state({});

  /** Repos marked "should be private" that are public right now. */
  leftPublic = $derived(catalog.repos.filter((r) => !r.private && shared.shouldBePrivate.includes(r.full_name)));

  async loadMinutes() {
    if (!auth.hasToken) return;
    const login = auth.login || device.login;
    if (!login) return;
    this.minutesLoading = true;
    try {
      this.minutes = await actionsMinutes(ghAccount(), login, shared.includedMinutes);
    } finally {
      this.minutesLoading = false;
    }
  }

  async loadRuns(repo: string, force = false) {
    const cur = this.runs[repo];
    if (!force && cur && Date.now() - cur.at < 60_000 && !cur.error) return;
    this.runs[repo] = { loading: true, list: cur?.list || [], workflows: cur?.workflows || [], error: '', at: Date.now() };
    try {
      const g = gh();
      const [list, workflows] = await Promise.all([listRuns(g, repo, null, 15), listWorkflows(g, repo)]);
      this.runs[repo] = { loading: false, list, workflows, error: '', at: Date.now() };
    } catch (e) {
      this.runs[repo] = { loading: false, list: [], workflows: [], error: (e as Error).message, at: Date.now() };
    }
  }

  markShouldBePrivate(repo: string, on: boolean) {
    const set = new Set(shared.shouldBePrivate);
    if (on) set.add(repo);
    else set.delete(repo);
    patchShared({ shouldBePrivate: [...set].sort() });
  }

  async setVisibility(repo: string, makePublic: boolean) {
    const r = catalog.repos.find((x) => x.full_name === repo);
    if (!r) return;
    if (makePublic) {
      const ok = await ui.ask(
        `Make ${r.name} public?`,
        'Anyone on the internet will be able to see its code, releases and build logs until you set it back to private. Actions minutes on public repos are free.',
        'Make public',
        true,
      );
      if (!ok) return;
    }
    this.busy[repo] = 'visibility';
    try {
      await gh().json(`/repos/${repo}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visibility: makePublic ? 'public' : 'private' }),
      });
      r.private = !makePublic;
      r.visibility = makePublic ? 'public' : 'private';
      for (const a of catalog.apps) if (a.repo === repo) a.private = !makePublic;
      ui.say(`${r.name} is now ${makePublic ? 'public' : 'private'}`, 'ok');
    } catch (e) {
      ui.say(
        e instanceof GitHubError && (e.status === 403 || e.status === 404)
          ? 'The token cannot change visibility: give it Administration › Read and write'
          : `GitHub: ${(e as Error).message}`,
        'error',
      );
    } finally {
      delete this.busy[repo];
    }
  }

  async rerunFailed(repo: string, run: GhRun) {
    this.busy[repo] = 'rerun';
    try {
      await gh().request(`/repos/${repo}/actions/runs/${run.id}/rerun-failed-jobs`, { method: 'POST' });
      ui.say(`Re-running the failed jobs of run #${run.run_number}`, 'ok');
      setTimeout(() => this.loadRuns(repo, true), 3000);
    } catch (e) {
      ui.say(e instanceof GitHubError && e.status === 403 ? 'The token needs Actions › Read and write' : `GitHub: ${(e as Error).message}`, 'error');
    } finally {
      delete this.busy[repo];
    }
  }

  async runNow(repo: string, wf: GhWorkflow, branch: string) {
    this.busy[repo] = 'dispatch';
    try {
      await gh().request(`/repos/${repo}/actions/workflows/${wf.id}/dispatches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref: branch }),
      });
      ui.say(`Started “${wf.name}” on ${branch}`, 'ok');
      setTimeout(() => this.loadRuns(repo, true), 4000);
    } catch (e) {
      const s = e instanceof GitHubError ? e.status : 0;
      ui.say(
        s === 422 ? `“${wf.name}” has no manual start (workflow_dispatch) in its file` : s === 403 ? 'The token needs Actions › Read and write' : `GitHub: ${(e as Error).message}`,
        'error',
      );
    } finally {
      delete this.busy[repo];
    }
  }

  stateOf = runState;
}

export const repos = new Repos();
