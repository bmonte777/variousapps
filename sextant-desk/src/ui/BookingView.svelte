<script lang="ts">
  import { app, recordPayment, setStatus, emailReceipt, forceQueued, discardQueued } from '../lib/store.svelte.ts';
  import { close, open } from '../lib/nav.svelte.ts';
  import { money, parseMoney } from '../lib/money.ts';
  import { fmtRange } from '../lib/dates.ts';
  import { STATUS_LABEL, METHOD_LABEL, LANG_LABEL } from '../lib/labels.ts';
  import { saveReceiptPdf } from '../lib/receipt.ts';
  import { openExternal } from '../lib/platform.ts';
  import { toast } from '../lib/store.svelte.ts';
  import Sheet from './Sheet.svelte';
  import Icon from './Icon.svelte';
  import type { PayMethod } from '../lib/types.ts';

  let { id }: { id: number } = $props();
  // A booking made on this device changes id once the website saves it, so follow it by client_id too.
  const cid = app.bookings.find((x) => x.id === id)?.client_id || '';
  const b = $derived(app.bookings.find((x) => x.id === id) || (cid ? app.bookings.find((x) => x.client_id === cid) : undefined));
  const queued = $derived(b ? app.outbox.filter((o) => o.client_id === b.client_id && (o.conflict || o.error)) : []);
  let paying = $state(false);
  let method = $state<PayMethod>('pos');
  let amount = $state('');
  let busy = $state(false);
  let confirmCancel = $state(false);

  function startPay() {
    if (!b) return;
    paying = true;
    amount = String((Math.max(0, b.total_cents - b.paid_cents) + b.paid_cents) / 100);
  }
  function savePay() {
    if (!b) return;
    recordPayment(b, method, parseMoney(amount));
    paying = false;
    toast('Payment recorded');
  }
  async function pdf() {
    if (!b) return;
    busy = true;
    try {
      const where = await saveReceiptPdf(b, app.business);
      toast(`Receipt saved · ${where}`);
    } catch (e) {
      if ((e as Error).message !== 'Save cancelled') toast('Could not make the PDF');
    } finally {
      busy = false;
    }
  }
  const wa = $derived(b?.phone ? 'https://wa.me/' + b.phone.replace(/[^0-9]/g, '') : '');
</script>

{#if b}
  <Sheet title={b.name || 'Booking'} onclose={close} wide>
    {#snippet actions()}
      <button class="st-btn st-btn--ghost st-btn--sm" onclick={() => open({ kind: 'new', edit: b.id })}><Icon name="settings" />Edit</button>
    {/snippet}

    <div class="row-badges" style="justify-content:flex-start">
      <span class="st-badge st-badge--{b.status}">{STATUS_LABEL[b.status]}</span>
      <span class="st-badge st-badge--{b.source === 'web' ? 'web' : 'app'}">{b.source === 'web' ? 'Website' : 'In person'}</span>
      {#if b.receipt_no}<span class="st-badge st-badge--neutral">{b.receipt_no}</span>{/if}
      {#if b.local}<span class="st-badge st-badge--pending">Waiting to sync</span>{/if}
      <span class="st-badge st-badge--neutral">{b.ref === 'NEW' ? 'New' : b.ref}</span>
    </div>

    {#each queued as q}
      <div class="warnbox" class:errbox={!q.conflict}>
        <b>{q.conflict ? 'Dates clash on the website' : 'The website did not accept this change'}</b>
        <span>{q.error}</span>
        {#if q.conflict}
          <div class="actions">
            <button class="st-btn st-btn--primary st-btn--sm" onclick={() => forceQueued(b.client_id)}>Book anyway</button>
            <button class="st-btn st-btn--outline st-btn--sm" onclick={() => open({ kind: 'new', edit: b.id })}>Change dates</button>
            {#if b.id < 0}<button class="st-btn st-btn--ghost st-btn--sm" onclick={() => { discardQueued(b.client_id); close(); }}>Discard</button>{/if}
          </div>
        {/if}
      </div>
    {/each}

    <div class="grid">
      <div class="st-tile span2"><div class="st-label">Trip</div><div class="st-tile__value" style="font-size:22px">{b.tour_title}</div><div class="st-tile__meta">{fmtRange(b.start_date, b.end_date)}{b.days > 1 ? ` · ${b.days} days` : ''}</div></div>
      <div class="st-tile"><div class="st-label">Guests</div><div class="st-tile__value">{b.guests}</div><div class="st-tile__meta">{b.guests > 6 ? 'Van needed' : 'Ford SUV'}</div></div>
      <div class="st-tile"><div class="st-label">Language</div><div class="st-tile__value" style="font-size:24px">{LANG_LABEL[b.lang] || 'EN'}</div><div class="st-tile__meta">{b.country || '—'}</div></div>
      <div class="st-tile"><div class="st-label">Total</div><div class="st-tile__value" style="font-size:26px">{money(b.total_cents, b.currency)}</div></div>
      <div class="st-tile"><div class="st-label">Paid</div><div class="st-tile__value" style="font-size:26px;color:var(--success)">{money(b.paid_cents, b.currency)}</div><div class="st-tile__meta">{METHOD_LABEL[b.pay_method]}</div></div>
      <div class="st-tile span2"><div class="st-label">Balance</div><div class="st-tile__value" style="font-size:26px" class:st-signal={b.total_cents - b.paid_cents > 0}>{money(Math.max(0, b.total_cents - b.paid_cents), b.currency)}</div>
        {#if b.extras?.length}<div class="st-tile__meta">Extras: {b.extras.map((e) => e.name).join(', ')}</div>{/if}</div>
    </div>

    <div class="st-card" style="padding:18px;display:flex;flex-direction:column;gap:10px">
      <dl class="kv">
        <dt>Pickup</dt><dd>{b.pickup || '—'}</dd>
        <dt>Email</dt><dd>{b.email || '—'}</dd>
        <dt>Phone</dt><dd>{b.phone || '—'}</dd>
        {#if b.notes}<dt>Guest notes</dt><dd style="white-space:pre-wrap">{b.notes}</dd>{/if}
        {#if b.internal_notes}<dt>Private</dt><dd style="white-space:pre-wrap">{b.internal_notes}</dd>{/if}
      </dl>
      <div class="contact">
        {#if b.phone}<button class="st-chip" onclick={() => openExternal('tel:' + b.phone.replace(/\s/g, ''))}><Icon name="phone" />Call</button>{/if}
        {#if wa}<button class="st-chip" onclick={() => openExternal(wa)}><Icon name="whatsapp" />WhatsApp</button>{/if}
        {#if b.email}<button class="st-chip" onclick={() => openExternal('mailto:' + b.email + '?subject=' + encodeURIComponent('Your SextantTours trip ' + (b.ref !== 'NEW' ? b.ref : '')))}><Icon name="mail" />Email</button>{/if}
      </div>
    </div>

    {#if paying}
      <div class="st-card" style="padding:18px;display:flex;flex-direction:column;gap:14px">
        <div class="st-label">Record a payment</div>
        <div class="st-seg" role="group" aria-label="Method">
          {#each [['pos', 'Card (POS)'], ['cash', 'Cash'], ['transfer', 'Transfer']] as [k, l]}
            <button aria-pressed={method === k} onclick={() => (method = k as PayMethod)}>{l}</button>
          {/each}
        </div>
        <label class="st-field"><span>Total amount paid so far (€)</span><input inputmode="decimal" bind:value={amount} /></label>
        <div class="actions"><button class="st-btn st-btn--primary" onclick={savePay}>Save payment</button><button class="st-btn st-btn--ghost" onclick={() => (paying = false)}>Cancel</button></div>
      </div>
    {:else}
      <div class="actions">
        {#if b.total_cents - b.paid_cents > 0}<button class="st-btn st-btn--primary" onclick={startPay}><Icon name="card" />Record payment</button>{/if}
        <button class="st-btn st-btn--outline" disabled={busy} onclick={pdf}><Icon name="receipt" />{busy ? 'Making PDF…' : 'Receipt PDF'}</button>
        {#if b.email}<button class="st-btn st-btn--outline" onclick={() => { emailReceipt(b); toast('Receipt will be emailed at the next sync'); }}><Icon name="mail" />Email receipt</button>{/if}
      </div>
      <div class="actions">
        {#if b.status === 'request' || b.status === 'pending'}<button class="st-btn st-btn--outline st-btn--sm" onclick={() => setStatus(b, 'confirmed')}><Icon name="check" />Confirm (blocks the date)</button>{/if}
        {#if b.status !== 'cancelled'}
          {#if confirmCancel}
            <button class="st-btn st-btn--outline st-btn--sm" style="color:var(--danger)" onclick={() => { setStatus(b, 'cancelled'); confirmCancel = false; toast('Booking cancelled · the date is free again'); }}>Yes, cancel this booking</button>
            <button class="st-btn st-btn--ghost st-btn--sm" onclick={() => (confirmCancel = false)}>Keep it</button>
          {:else}
            <button class="st-btn st-btn--ghost st-btn--sm" onclick={() => (confirmCancel = true)}><Icon name="cross" />Cancel booking</button>
          {/if}
        {:else}
          <button class="st-btn st-btn--ghost st-btn--sm" onclick={() => setStatus(b, 'confirmed')}>Restore booking</button>
        {/if}
      </div>
      {#if b.source === 'web' && b.pay_method === 'stripe'}<p class="st-muted" style="font-size:13px;margin:0">Paid online with Stripe. Refunds are made in the Stripe dashboard; the booking updates here automatically.</p>{/if}
    {/if}
  </Sheet>
{/if}
