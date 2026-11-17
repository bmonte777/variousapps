<script lang="ts">
  import { app, createBooking, updateBooking, conflicts, tourById, toast } from '../lib/store.svelte.ts';
  import { close, open } from '../lib/nav.svelte.ts';
  import { quote } from '../lib/pricing.ts';
  import { money, parseMoney } from '../lib/money.ts';
  import { addDays, fmtDay, fmtRange, today } from '../lib/dates.ts';
  import { LANG_LABEL } from '../lib/labels.ts';
  import Sheet from './Sheet.svelte';
  import MiniCal from './MiniCal.svelte';
  import Dial from './Dial.svelte';
  import Icon from './Icon.svelte';
  import type { Lang, PayMethod, Extra, Booking } from '../lib/types.ts';

  let { date = '', edit = 0 }: { date?: string; edit?: number } = $props();
  const existing: Booking | undefined = edit ? app.bookings.find((b) => b.id === edit) : undefined;
  const tours = app.tours.filter((t) => t.status !== 'trash');

  let tourId = $state(existing ? existing.tour_id : tours[0]?.id || 0);
  let customTitle = $state(existing && !existing.tour_id ? existing.tour_title : '');
  let start = $state(existing?.start_date || date || addDays(today(), 1));
  let days = $state(existing?.days || tourById(tours[0]?.id || 0)?.days || 1);
  let guests = $state(existing?.guests || 2);
  let extraKeys = $state<string[]>(existing ? (existing.extras || []).map((e) => e.key) : []);
  let ownPrice = $state(!!existing);
  let priceText = $state(existing ? String(existing.total_cents / 100) : '');
  let name = $state(existing?.name || '');
  let email = $state(existing?.email || '');
  let phone = $state(existing?.phone || '');
  let country = $state(existing?.country || '');
  let lang = $state<Lang>(existing?.lang || 'en');
  let pickup = $state(existing?.pickup || '');
  let notes = $state(existing?.notes || '');
  let internal = $state(existing?.internal_notes || '');
  let payState = $state<'none' | 'deposit' | 'full'>(existing ? (existing.paid_cents >= existing.total_cents && existing.paid_cents > 0 ? 'full' : existing.paid_cents > 0 ? 'deposit' : 'none') : 'full');
  let method = $state<PayMethod>(existing && existing.pay_method !== 'none' && existing.pay_method !== 'stripe' ? existing.pay_method : 'pos');
  let depositText = $state(existing && existing.paid_cents > 0 ? String(existing.paid_cents / 100) : '');
  let sendEmail = $state(!existing);
  let acceptClash = $state(false);
  let err = $state('');

  const tour = $derived(tourById(tourId));
  $effect(() => {
    // picking a tour sets its length
    if (tour && !existing) days = tour.days;
  });
  const q = $derived(quote(tour, guests, extraKeys));
  const total = $derived(ownPrice || !tour ? parseMoney(priceText) : q.total);
  const paid = $derived(payState === 'full' ? total : payState === 'deposit' ? parseMoney(depositText) : 0);
  const clash = $derived(conflicts(start, days, existing?.id || 0));
  const maxGuests = $derived(tour?.max_guests || 10);
  const extras = $derived<Extra[]>(tour ? q.extras : existing?.extras || []);

  function toggleExtra(k: string) {
    extraKeys = extraKeys.includes(k) ? extraKeys.filter((x) => x !== k) : [...extraKeys, k];
  }
  function saveIt() {
    err = '';
    if (!name.trim()) return (err = 'Add the guest name.');
    if (!tour && !customTitle.trim()) return (err = 'Pick a tour or name the custom journey.');
    if (total <= 0) return (err = 'Set the price.');
    if (clash.length && !acceptClash) return (err = 'Those dates clash. Tick "Book anyway" or pick another date.');
    const title = tour ? tour.title : customTitle.trim();
    if (existing) {
      updateBooking(
        existing,
        {
          tour_id: tour ? tour.id : 0, tour_title: title, start_date: start, days, guests, extras, total_cents: total,
          name: name.trim(), email: email.trim(), phone: phone.trim(), country: country.trim(), lang, pickup: pickup.trim(),
          notes, internal_notes: internal, paid_cents: paid, pay_method: paid > 0 ? method : 'none',
          status: paid >= total ? 'paid' : existing.status === 'request' || existing.status === 'pending' ? 'confirmed' : existing.status,
        },
        acceptClash,
      );
      toast('Booking updated');
      open({ kind: 'booking', id: existing.id });
      return;
    }
    const b = createBooking(
      {
        tour_id: tour ? tour.id : 0, tour_title: title, start_date: start, days, guests, extras, total_cents: total,
        name: name.trim(), email: email.trim(), phone: phone.trim(), country: country.trim(), lang, pickup: pickup.trim(),
        notes, internal_notes: internal, status: 'confirmed', paid_cents: paid, pay_method: method,
      },
      { force: acceptClash, sendEmail: sendEmail && !!email.trim() },
    );
    toast(app.online ? 'Booking saved · the website calendar closes those days' : 'Saved on this device · it syncs when you are online');
    open({ kind: 'booking', id: b.id });
  }
</script>

<Sheet title={existing ? 'Edit booking' : 'New booking'} onclose={close} wide>
  <div class="st-label">Tour</div>
  <div class="tourpick">
    {#each tours as t}
      <button class:is-active={tourId === t.id} onclick={() => { tourId = t.id; ownPrice = false; }}>
        <b>{t.title}</b><small>{t.days === 1 ? '1 day' : `${t.days} days`} · from {money(t.base_cents, app.currency)} for {t.base_guests}</small>
      </button>
    {/each}
    <button class:is-active={!tour} onclick={() => { tourId = 0; ownPrice = true; }}><b>Custom journey</b><small>Your own route and price</small></button>
  </div>
  {#if !tour}
    <div class="form">
      <label class="st-field"><span>Journey name (shows on the receipt)</span><input bind:value={customTitle} placeholder="Private day in Caramulo" /></label>
      <label class="st-field"><span>Days</span><input type="number" min="1" max="21" bind:value={days} /></label>
    </div>
  {/if}

  <div class="two">
    <div class="st-card" style="padding:18px">
      <MiniCal bind:value={start} {days} exceptId={existing?.id || 0} />
      <p class="st-muted" style="margin:10px 0 0;font-size:13.5px">{fmtRange(start, addDays(start, Math.max(1, days) - 1))}</p>
    </div>
    <div style="display:flex;flex-direction:column;gap:14px">
      <div class="st-tile" style="flex-direction:row;align-items:center;gap:14px">
        <Dial value={guests} max={guests > 6 ? 10 : 6} size={104} label="Seats" />
        <div style="flex:1;display:flex;flex-direction:column;gap:8px">
          <div class="st-label">Guests</div>
          <div class="st-stepper"><button aria-label="Fewer guests" disabled={guests <= 1} onclick={() => guests--}>−</button><output>{guests}</output><button aria-label="More guests" disabled={guests >= maxGuests} onclick={() => guests++}>+</button></div>
          <small class="st-muted">{guests > 6 ? 'Rented van (7–10)' : 'My Ford SUV (up to 6)'}</small>
        </div>
      </div>
      {#if tour?.extras.length}
        {#each tour.extras as e}
          <label class="st-check"><input type="checkbox" checked={extraKeys.includes(e.key)} onchange={() => toggleExtra(e.key)} /> <span style="flex:1">{e.name}</span> <b>{money(e.per === 'guest' ? e.cents * guests : e.cents, app.currency)}</b></label>
        {/each}
      {/if}
      <label class="st-check"><input type="checkbox" bind:checked={ownPrice} /> <span style="flex:1">Set my own price</span></label>
      {#if ownPrice || !tour}
        <label class="st-field"><span>Total price (€)</span><input inputmode="decimal" bind:value={priceText} placeholder={tour ? String(q.total / 100) : '0'} /></label>
      {/if}
      <div class="total"><span class="st-label">Total</span><span class="v">{money(total, app.currency)}</span></div>
    </div>
  </div>

  {#if clash.length}
    <div class="warnbox">
      <b>Clash with {clash.length === 1 ? 'one day' : `${clash.length} days`}</b>
      {#each clash.slice(0, 4) as c}<span>{fmtDay(c.date)} · {c.why}</span>{/each}
      <label class="st-check" style="border:0;padding:0;min-height:0"><input type="checkbox" bind:checked={acceptClash} /> Book anyway</label>
    </div>
  {/if}

  <div class="form">
    <div class="st-label section-label">Guest</div>
    <label class="st-field"><span>Name</span><input bind:value={name} autocomplete="name" /></label>
    <label class="st-field"><span>Phone / WhatsApp</span><input bind:value={phone} type="tel" inputmode="tel" /></label>
    <label class="st-field"><span>Email</span><input bind:value={email} type="email" inputmode="email" /></label>
    <label class="st-field"><span>Country</span><input bind:value={country} /></label>
    <div class="st-field full"><span>Language for emails</span>
      <div class="st-seg" role="group" aria-label="Language">{#each Object.entries(LANG_LABEL) as [k, l]}<button aria-pressed={lang === k} onclick={() => (lang = k as Lang)}>{l}</button>{/each}</div>
    </div>
    <label class="st-field full"><span>Pickup (hotel or address)</span><input bind:value={pickup} /></label>
    <label class="st-field"><span>Guest notes</span><textarea bind:value={notes} rows="2"></textarea></label>
    <label class="st-field"><span>Private notes</span><textarea bind:value={internal} rows="2"></textarea></label>

    <div class="st-label section-label">Payment</div>
    <div class="st-field full">
      <div class="st-seg" role="group" aria-label="Paid">
        <button aria-pressed={payState === 'full'} onclick={() => (payState = 'full')}>Paid in full</button>
        <button aria-pressed={payState === 'deposit'} onclick={() => (payState = 'deposit')}>Deposit</button>
        <button aria-pressed={payState === 'none'} onclick={() => (payState = 'none')}>Not paid</button>
      </div>
    </div>
    {#if payState !== 'none'}
      <div class="st-field full">
        <div class="st-seg" role="group" aria-label="Method">
          {#each [['pos', 'Card (POS)'], ['cash', 'Cash'], ['transfer', 'Transfer']] as [k, l]}<button aria-pressed={method === k} onclick={() => (method = k as PayMethod)}>{l}</button>{/each}
        </div>
      </div>
      {#if payState === 'deposit'}<label class="st-field"><span>Amount received (€)</span><input inputmode="decimal" bind:value={depositText} /></label>{/if}
    {/if}
    {#if !existing && email.trim()}<label class="st-check full"><input type="checkbox" bind:checked={sendEmail} /> Email the guest a confirmation{paid > 0 ? ' and receipt' : ''} in {LANG_LABEL[lang]}</label>{/if}
  </div>

  {#if err}<div class="warnbox errbox"><b>{err}</b></div>{/if}
  <div class="total"><span class="st-muted">{paid > 0 ? `Paid ${money(paid, app.currency)} · balance ${money(Math.max(0, total - paid), app.currency)}` : 'Nothing paid yet'}</span>
    <button class="st-btn st-btn--primary" onclick={saveIt}><Icon name="check" />{existing ? 'Save changes' : 'Save booking'}</button></div>
</Sheet>
