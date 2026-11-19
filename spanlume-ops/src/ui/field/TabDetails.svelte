<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { Job, JobStatus } from '../../lib/models';
  import { JOB_STATUSES } from '../../lib/models';
  import { deleteJob, enqueue, saveJob, setStatus } from '../../lib/store.svelte';
  import { jobLog, syncNow } from '../../lib/sync.svelte';
  import { goHome, toast } from '../../lib/ui.svelte';
  import Icon from '../common/Icon.svelte';
  import JobForm from '../common/JobForm.svelte';

  let { job }: { job: Job } = $props();
  let formKey = $state(0);

  async function step(s: JobStatus) {
    await setStatus(job, s);
    toast(job.remoteId ? t('Status {s} queued for the portal.', { s: t(s) }) : t('Status set to {s} (local job).', { s: t(s) }));
    void syncNow();
  }
  async function sendLog() {
    await enqueue({ kind: 'job', jobId: job.id, payload: jobLog(job) });
    toast(t('Job log queued for the website job file.'));
    void syncNow();
  }
  async function saveForm(j: Job) {
    Object.assign(job, j);
    await saveJob(job);
    formKey++;
    toast(t('Job saved.'));
  }
  async function del() {
    if (!confirm(t('Delete this job and everything logged for it on this device?'))) return;
    await deleteJob(job);
    goHome();
  }
</script>

<div class="cols">
  <section class="sp-card" style="padding: 18px">
    <p class="sp-eyebrow">{t('Status')}{job.remoteId ? ` · ${t('sent to the client portal')}` : ` · ${t('local job')}`}</p>
    <ol class="steps">
      {#each JOB_STATUSES as s, i}
        {@const cur = JOB_STATUSES.indexOf(job.status)}
        <li>
          <button class="stepbtn" class:on={i <= cur} class:cur={i === cur} onclick={() => step(s)}>
            <span class="sp-box" class:sp-box--on={i <= cur}>{#if i <= cur}<Icon name="check" size={16} />{/if}</span>{t(s)}
          </button>
        </li>
      {/each}
    </ol>
    <p class="sp-small sp-muted">{t('Delivered stamps the date, starts the 12-month access and emails the client from the website.')}</p>
    <div class="sp-row" style="margin-top: 8px">
      <button class="sp-btn sp-btn--secondary sp-btn--sm" onclick={sendLog} disabled={!job.remoteId}><Icon name="upload" size={16} />{t('Send job log')}</button>
      <button class="sp-btn sp-btn--danger sp-btn--sm" onclick={del}><Icon name="trash" size={16} />{t('Delete from device')}</button>
    </div>
  </section>
  <section class="sp-card" style="padding: 18px">
    <p class="sp-eyebrow" style="margin-bottom: 10px">{t('Job details')}</p>
    {#key formKey}<JobForm {job} remote={!!job.remoteId} onsave={saveForm} />{/key}
  </section>
</div>

<style>
  .cols { display: grid; grid-template-columns: minmax(260px, 340px) minmax(0, 1fr); gap: 16px; max-width: 1200px; align-items: start; }
  @media (max-width: 900px) { .cols { grid-template-columns: minmax(0, 1fr); } }
  .steps { list-style: none; margin: 12px 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .stepbtn { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 0 8px; border: 1px solid transparent; border-radius: var(--radius-md); background: transparent; color: var(--ink-muted); cursor: pointer; font: 500 15px/1 var(--font-sans); text-transform: capitalize; }
  .stepbtn.on { color: var(--ink); }
  .stepbtn.cur { border-color: var(--lume); font-weight: 600; }
</style>
