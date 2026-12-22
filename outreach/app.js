'use strict';
// The publishable key is meant to be public. Row level security in the database decides who sees what.
const db = supabase.createClient('https://lphfdjvamvjstcdlmosh.supabase.co', 'sb_publishable_BaVTa0bvq5uykhnAqpbFaA_eCWi2a4W', { auth: { flowType: 'pkce' } });

const $ = id => document.getElementById(id);
const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STAGE = { found: 'Found', waiting: 'Needs approval', queued: 'Approved', contacted: 'Emailed', replied: 'Replied', yes: 'Said yes', live: 'Site live', lost: 'Not interested', dnc: 'Do not contact' };
const PIPE = ['found', 'waiting', 'contacted', 'replied', 'yes', 'live'];
const KIND = { first: 'First email', follow_up: 'Follow-up', answer: 'Answer' };
const STEPS = [['details', 'Collect details', 'not_started'], ['building', 'Building', 'development'], ['your_check', 'Your check', 'development'], ['client_check', 'Client check', 'client_review'], ['live', 'Live', 'delivered']];
const TYPES = ['Plumber', 'Barber', 'Roofer', 'Cleaner', 'Landscaper', 'Auto repair', 'Bakery'];

let D = null, view = 'today', q = '', fs = '', ft = '', busy = false, undo = null;

/* ---------- data ---------- */
const ok = r => { if (r.error) throw r.error; return r.data; };
async function all(make) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const page = ok(await make().range(from, from + 999));
    out.push(...page);
    if (page.length < 1000) return out;
  }
}
async function load() {
  let set = ok(await db.from('automation_settings').select('*').maybeSingle());
  if (!set) set = ok(await db.from('automation_settings').insert({ business_types: TYPES }).select().single());
  const [biz, out, mail, sites, items, dnc, log] = await Promise.all([
    all(() => db.from('businesses').select('id,name,contact_name,lead_source,category,city,email,phone,website,notes,stage,stage_changed_at,email_source,no_website_evidence').order('created_at', { ascending: false }).order('id')),
    all(() => db.from('outbox').select('*').order('created_at').order('id')),
    all(() => db.from('emails').select('id,business_id,counterpart_email,subject,body,sent_at,handled_at,reply_guess').eq('direction', 'received').order('sent_at', { ascending: false }).order('id')),
    all(() => db.from('projects').select('id,business_id,name,site_step,site_url').not('site_step', 'is', null).order('created_at', { ascending: false }).order('id')),
    all(() => db.from('project_checklist_items').select('id,project_id,title,done,position').order('position').order('id')),
    all(() => db.from('do_not_contact').select('business_id,business_name,email').order('created_at').order('id')),
    db.from('activity_log').select('title,occurred_at').order('occurred_at', { ascending: false }).limit(8).then(ok)
  ]);
  D = { set, biz: biz.filter(b => !(b.website || '').trim()), byId: new Map(biz.map(b => [b.id, b])), out, mail, sites, items, dnc, log };
}
const biz = id => D.byId.get(id) || { id, name: 'Removed business', stage: 'lost' };
const waiting = () => D.out.filter(o => o.status === 'waiting');
const queued = () => D.out.filter(o => o.status === 'approved');
const open = () => D.mail.filter(m => !m.handled_at && m.business_id);
const checks = () => D.sites.filter(s => s.site_step === 'your_check');
const sentToday = () => { const t = new Date().toDateString(); return D.out.filter(o => o.sent_at && new Date(o.sent_at).toDateString() === t).length; };
function blocked(b) { const m = (b.email || '').toLowerCase(); return D.dnc.some(d => d.business_id === b.id || (m && (d.email || '').toLowerCase() === m)); }
function stage(b) {
  if (blocked(b)) return 'dnc';
  const site = D.sites.find(s => s.business_id === b.id);
  if (b.stage === 'won' || site?.site_step === 'live') return 'live';
  if (site || ['proposal_sent', 'negotiating'].includes(b.stage)) return 'yes';
  if (b.stage === 'lost') return 'lost';
  if (b.stage === 'interested') return 'replied';
  if (['contacted', 'follow_up_needed'].includes(b.stage)) return 'contacted';
  if (D.out.some(o => o.business_id === b.id && o.status === 'approved')) return 'queued';
  if (D.out.some(o => o.business_id === b.id && o.status === 'waiting')) return 'waiting';
  return 'found';
}
function ago(d) {
  const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const n = Math.round((day(new Date()) - day(new Date(d))) / 864e5);
  return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n + ' days ago';
}

/* ---------- email wording ---------- */
function ready() {
  if (D.set.sender_name.trim() && D.set.postal_address.trim()) return true;
  throw new Error('Add your name and postal address in Settings first. US law requires both in these emails.');
}

/* ---------- screens ---------- */
const btn = (a, t, id, c = '') => `<button class="btn ${c}" data-a="${a}" data-id="${e(id ?? '')}">${t}</button>`;
const opts = (o, v) => o.map(([k, t]) => `<option value="${e(k)}"${k === v ? ' selected' : ''}>${e(t)}</option>`).join('');
const place = b => [b.category, b.city].filter(Boolean).map(e).join(' in ') || 'No type or city yet';
const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
const names = a => a.slice(0, 4).map(x => biz(x.business_id).name).join(', ') + (a.length > 4 ? ` and ${a.length - 4} more` : '');
const V = {
  today() {
    const need = [], w = waiting(), r = open(), c = checks(), miss = D.sites.filter(s => s.site_step === 'details'), s = D.set;
    if (!s.sender_name.trim() || !s.postal_address.trim()) need.push(['Add your name and postal address', 'Needed before any email can be written', 'settings', 'Open settings']);
    if (w.length) need.push([plural(w.length, 'email') + ' to approve', names(w), 'approve', 'Review emails']);
    if (r.length) need.push([plural(r.length, 'reply', 'replies') + ' to answer', names(r), 'replies', 'Read replies']);
    if (c.length) need.push([plural(c.length, 'finished site') + ' to check', names(c), 'sites', 'Check sites']);
    if (miss.length) need.push([plural(miss.length, 'site') + ' waiting for details', names(miss), 'sites', 'See what is missing']);
    const count = {}; D.biz.forEach(b => { const k = stage(b); count[k] = (count[k] || 0) + 1; });
    return `<h2>Where every business is</h2><p class="sub">Press a step to see who is in it.</p><div class="pipe">${PIPE.map(p => `<button data-a="stage" data-id="${p}"><b>${(count[p] || 0) + (p === 'waiting' ? count.queued || 0 : 0)}</b><span>${p === 'waiting' ? 'Email drafted' : STAGE[p]}</span></button>`).join('')}</div>
    <div class="two"><section><h2>Needs you</h2>${need.length ? `<ul class="list">${need.map(n => `<li><div><h3>${n[0]}</h3><small>${e(n[1])}</small></div>${btn('go', n[3], n[2])}</li>`).join('')}</ul>` : '<p class="empty">Nothing is waiting on you.</p>'}</section>
    <section><h2>What happened</h2>${D.log.length ? `<ul class="list">${D.log.map(l => `<li><span>${e(l.title)}</span><small>${ago(l.occurred_at)}</small></li>`).join('')}</ul>` : '<p class="empty">Nothing yet.</p>'}</section></div>`;
  },
  leads() {
    const types = [...new Set(D.biz.map(b => b.category).filter(Boolean))].sort();
    return `<div class="row sp"><h2>Leads</h2>${btn('add', 'Add a business', '', 'p')}</div><p class="sub">Businesses with no website on file. Press a name to edit it or write an email.</p><div class="filters"><label>Search<input id="q" value="${e(q)}" placeholder="Name or city"></label><label>Status<select id="fs">${opts([['', 'All'], ...Object.entries(STAGE)], fs)}</select></label><label>Type<select id="ft">${opts([['', 'All'], ...types.map(t => [t, t])], ft)}</select></label></div><div id="rows">${rows()}</div>`;
  },
  approve() {
    const w = waiting(), k = queued();
    return `<h2>Emails to approve</h2><p class="sub">Read each one and change anything you like. Approved emails wait in line until sending is connected.</p>
    ${w.map(d => { const b = biz(d.business_id); return `<article class="mail"><div class="row sp"><div><h3>${e(b.name)}</h3><span class="meta">${place(b)}, ${e(d.to_email)}</span><br><span class="meta">Email found: ${e(b.email_source || 'source not recorded')}. No website: ${e(b.no_website_evidence || 'check not recorded')}.</span></div><span class="tag">${KIND[d.kind]}</span></div><label>Subject<input id="s-${d.id}" data-d="${d.id}" data-f="subject" value="${e(d.subject)}"></label><label>Message<textarea id="b-${d.id}" data-d="${d.id}" data-f="body" rows="11">${e(d.body)}</textarea></label><div class="row">${btn('ok', 'Approve', d.id, 'p')}${d.kind === 'answer' ? '' : btn('fresh', 'Use current wording', d.id)}${btn('skip', 'Skip this one', d.id)}${btn('dnc', 'Never contact', b.id, 'r')}</div></article>`; }).join('') || '<p class="empty">No emails waiting. Open a lead and press Write email to draft one.</p>'}
    <h2 style="margin-top:28px">Approved, not sent</h2>${k.length ? `<ul class="list">${k.map(d => `<li><div><h3>${e(biz(d.business_id).name)}</h3><small>${e(d.subject)}</small></div>${btn('back', 'Take back', d.id)}</li>`).join('')}</ul>` : '<p class="empty">Nothing in line.</p>'}`;
  },
  replies() {
    const o = open(), d = D.mail.filter(m => m.handled_at).slice(0, 20);
    return `<h2>Replies</h2><p class="sub">Replies appear here once the outreach mailbox is connected.</p>${o.map(m => { const b = biz(m.business_id); return `<article class="mail"><div class="row sp"><div><h3>${e(b.name)}</h3><span class="meta">${ago(m.sent_at)}, ${e(m.counterpart_email)}</span></div>${m.reply_guess ? `<span class="tag hot">${e(m.reply_guess)}</span>` : ''}</div><p class="quote">${e(m.body)}</p><div class="row">${btn('yes', 'They said yes', b.id, 'p')}${btn('ans', 'Draft an answer', m.id)}${btn('no', 'Not interested', b.id)}${btn('dnc', 'Never contact', b.id, 'r')}</div></article>`; }).join('') || '<p class="empty">No replies waiting.</p>'}
    ${d.length ? `<h2 style="margin-top:28px">Handled</h2><ul class="list">${d.map(m => `<li><div><h3>${e(biz(m.business_id).name)}</h3><small>${e((m.body || '').slice(0, 160))}</small></div><span class="tag">${STAGE[stage(biz(m.business_id))]}</span></li>`).join('')}</ul>` : ''}`;
  },
  sites() {
    return `<h2>Sites</h2><p class="sub">A site starts once a business says yes, and goes live only after you and the client have both checked it.</p>${D.sites.map(x => {
      const b = biz(x.business_id), i = STEPS.findIndex(s => s[0] === x.site_step), its = D.items.filter(t => t.project_id === x.id), left = its.filter(t => !t.done).length, url = /^https:\/\//i.test(x.site_url || '') ? x.site_url : '';
      return `<article class="mail"><div class="row sp"><div><h3>${e(b.name)}</h3><span class="meta">${place(b)}</span></div>${i === 2 ? '<span class="tag hot">Waiting for you</span>' : ''}</div><div class="steps">${STEPS.map((s, n) => `<span class="${n <= i ? 'd' : ''} ${n === i ? 'c' : ''}">${s[1]}</span>`).join('')}</div>
      ${i === 0 ? `<div>${its.map(t => `<label class="ck"><input type="checkbox" id="c-${t.id}" data-c="${t.id}"${t.done ? ' checked' : ''}>${e(t.title)}</label>`).join('')}</div>` : `<label>Link to the site<input id="u-${x.id}" data-u="${x.id}" type="url" placeholder="https://" value="${e(x.site_url)}"></label>${url ? `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">Open the site</a>` : ''}`}
      <div class="row">${i === 0 ? `<button class="btn p" data-a="next" data-id="${x.id}"${left ? ' disabled' : ''}>Start building</button>${left ? `<span class="meta">${left} still missing</span>` : ''}` : i === 1 ? btn('next', 'It is built', x.id, 'p') : i === 2 ? btn('next', 'Looks good, client can check', x.id, 'p') + btn('redo', 'Needs changes', x.id) : i === 3 ? btn('next', 'Client approved, it is live', x.id, 'p') + btn('redo', 'Client wants changes', x.id) : ''}</div></article>`;
    }).join('') || '<p class="empty">No sites yet. Open a lead and press They said yes to start one.</p>'}`;
  },
  settings() {
    const s = D.set, f = (k, t, x = '') => `<label>${t}<input id="set-${k}" data-s="${k}" value="${e(s[k])}" ${x}></label>`;
    const types = [...new Set([...TYPES, ...s.business_types])];
    return `<h2>Settings</h2><p class="sub">Changes save when you leave a box.</p><div class="two"><section><h3>Your details</h3><div class="grid" style="margin:12px 0 26px">${f('sender_name', 'Name on emails')}${f('postal_address', 'Postal address')}${f('site_price', 'Price of a site ($)', 'type="number" min="0"')}${f('yearly_fee', 'Yearly hosting fee ($)', 'type="number" min="0"')}${f('follow_up_days', 'Days before a follow-up', 'type="number" min="1" max="60"')}</div>
    <h3>Who to look for</h3><div class="grid" style="margin:12px 0 8px">${f('area', 'Area')}${f('daily_cap', 'Most emails per day (up to 50)', 'type="number" min="0" max="50"')}</div>${types.map((t, i) => `<label class="ck"><input type="checkbox" id="t-${i}" data-t="${e(t)}"${s.business_types.includes(t) ? ' checked' : ''}>${e(t)}</label>`).join('')}</section>
    <section><h3>What runs by itself</h3><p class="note" style="margin-top:12px">These jobs are not connected yet. Your choices are saved for when they are.</p>${[['run_find', 'Find businesses'], ['run_email', 'Send approved emails'], ['run_follow_up', 'Write follow-ups, one per business'], ['run_build', 'Build sites after a yes']].map(a => `<label class="ck"><input type="checkbox" id="w-${a[0]}" data-w="${a[0]}"${s[a[0]] ? ' checked' : ''}><span>${a[1]}</span></label>`).join('')}
    <label style="margin-top:20px">Emails I approve myself<select id="set-approval" data-s="approval">${opts([['every', 'Every email'], ['first_only', 'First emails, follow-ups send themselves']], s.approval)}</select></label></section></div><div style="margin-top:32px">${btn('out', 'Sign out')}</div>`;
  }
};
function hits() { const t = q.trim().toLowerCase(); return D.biz.filter(b => { const s = stage(b); return (!fs || s === fs || fs === 'waiting' && s === 'queued') && (!ft || b.category === ft) && `${b.name} ${b.city || ''}`.toLowerCase().includes(t); }); }
function rows() {
  const r = hits();
  if (!r.length) return `<p class="empty">${D.biz.length ? 'No business matches. Clear the search or pick another status.' : 'No businesses yet. Add one to get started.'}</p>`;
  return `<table><thead><tr><th>Business</th><th>Contact</th><th>Type and place</th><th>Status</th></tr></thead><tbody>${r.slice(0, 200).map(b => { const s = stage(b); return `<tr><td><button class="lk" data-a="lead" data-id="${b.id}">${e(b.name)}</button></td><td>${b.email ? e(b.email) : b.phone ? 'No email, call ' + e(b.phone) : 'No contact details'}</td><td>${place(b)}</td><td><span class="tag${s === 'replied' ? ' hot' : ''}">${STAGE[s]}</span></td></tr>`; }).join('')}</tbody></table>${r.length > 200 ? `<p class="meta">Showing 200 of ${r.length}. Search to narrow it down.</p>` : ''}`;
}
function head() {
  const p = D.set.paused, n = queued().length;
  $('status').textContent = p ? `Everything is paused.${n ? ` ${plural(n, 'approved email')} on hold.` : ''}` : `Open. ${sentToday()} of ${D.set.daily_cap} emails sent today.`;
  $('sign').hidden = false; $('sign').className = 'sign' + (p ? ' off' : ''); $('sign').setAttribute('aria-pressed', p);
  $('sign').innerHTML = p ? '<b>Closed</b>Press to start again' : '<b>Open</b>Press to pause everything';
  const c = { approve: waiting().length, replies: open().length, sites: checks().length };
  $('nav').innerHTML = [['today', 'Today'], ['leads', 'Leads'], ['approve', 'Approve'], ['replies', 'Replies'], ['sites', 'Sites'], ['settings', 'Settings']].map(([k, t]) => `<button data-a="go" data-id="${k}"${k === view ? ' aria-current="page"' : ''}>${t}${c[k] ? `<span class="n">${c[k]}</span>` : ''}</button>`).join('');
}
function draw() { head(); $('main').innerHTML = V[view](); }
function go(v) { view = V[v] ? v : 'today'; draw(); if (location.hash.slice(1) !== view) location.hash = view; scrollTo(0, 0); }
function toast(t, back) {
  undo = back || null;
  $('toast').innerHTML = `<span>${e(t)}</span>${back ? '<button data-a="undo">Undo</button>' : ''}`;
  $('toast').style.display = 'flex'; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').style.display = 'none', 8000);
}

/* ---------- actions ---------- */
const put = async (table, id, v) => ok(await db.from(table).update(v).eq('id', id).select('id').single());
const setMail = (id, v) => put('outbox', id, v);
const field = (id, f) => $(`${f === 'subject' ? 's' : 'b'}-${id}`)?.value;
const A = {
  async pause() { const paused = !D.set.paused; ok(await db.from('automation_settings').update({ paused }).eq('owner_id', D.set.owner_id).select('owner_id').single()); return [paused ? 'Everything is paused.' : 'Open again.']; },
  async ok(id) {
    if (/\[[^\]\n]+\]/.test(field(id, 'subject') + field(id, 'body'))) throw new Error('Fill in the part in [brackets] first.');
    await setMail(id, { subject: field(id, 'subject'), body: field(id, 'body'), status: 'approved' });
    return ['Approved.', () => setMail(id, { status: 'waiting' })];
  },
  async back(id) { await setMail(id, { status: 'waiting' }); return ['Moved back to approval.']; },
  async skip(id) { await setMail(id, { status: 'skipped' }); return ['Skipped.', () => setMail(id, { status: 'waiting' })]; },
  async dnc(id) { ok(await db.rpc('block_business', { p_business: id, p_reason: 'Blocked in the dashboard' })); $('dlg').close(); return [`${biz(id).name} will never be emailed.`]; },
  async yes(id) {
    const b = biz(id), m = D.mail.find(x => x.business_id === id), to = m?.counterpart_email || b.email;
    ok(await db.rpc('start_site', { p_business: id })); $('dlg').close();
    if (!to || !D.set.sender_name.trim() || !D.set.postal_address.trim()) return [`Started a site for ${b.name}. No email was drafted, because an address or your details are missing.`];
    ok(await db.from('outbox').insert({ business_id: id, kind: 'answer', to_email: to, ...EMAILS.yes(b, D.set) }));
    return [`Started a site for ${b.name}. The questions for them are under Approve.`];
  },
  async follow(id) {
    ready(); const b = biz(id); if (!b.email) throw new Error('Add an email address first.');
    ok(await db.from('outbox').insert({ business_id: id, kind: 'follow_up', to_email: b.email, ...EMAILS.follow_up(b, D.set) }));
    $('dlg').close(); return ['Follow-up drafted. Check it under Approve.'];
  },
  async fresh(id) {
    ready(); await saving; const o = D.out.find(x => x.id === id), old = { subject: o.subject, body: o.body };
    await setMail(id, EMAILS[o.kind](biz(o.business_id), D.set)); return ['Replaced with the current wording.', () => setMail(id, old)];
  },
  async no(id) {
    ok(await db.from('outbox').update({ status: 'skipped' }).eq('business_id', id).in('status', ['waiting', 'approved']));
    ok(await db.from('emails').update({ handled_at: new Date().toISOString() }).eq('business_id', id).eq('direction', 'received').is('handled_at', null));
    await put('businesses', id, { stage: 'lost', lost_reason: 'Not interested' }); return [`${biz(id).name} marked not interested.`];
  },
  async ans(id) {
    ready(); const m = D.mail.find(x => x.id === id), b = biz(m.business_id), to = m.counterpart_email || b.email;
    if (!to) throw new Error('This reply has no email address to answer.');
    ok(await db.from('outbox').insert({ business_id: b.id, kind: 'answer', to_email: to, ...EMAILS.answer(b, D.set) }));
    await put('emails', id, { handled_at: new Date().toISOString() });
    if (stage(b) !== 'yes' && b.stage !== 'interested') await put('businesses', b.id, { stage: 'interested' });
    return ['Answer drafted. Check it under Approve.'];
  },
  async write(id) {
    await saveLead(id); ready(); const b = biz(id), to = $('l-email').value.trim();
    if (!to) throw new Error('Add an email address first.');
    ok(await db.from('outbox').insert({ business_id: id, kind: 'first', to_email: to, ...EMAILS.first(typed(b), D.set) }));
    if (['new_lead', 'researching'].includes(b.stage)) await put('businesses', id, { stage: 'ready_to_contact' });
    $('dlg').close(); return ['Email drafted. Check it under Approve.'];
  },
  async save(id) { await saveLead(id); $('dlg').close(); return ['Saved.']; },
  async next(id) { return step(id, 1); },
  async redo(id) { return step(id, 0); }
};
const typed = b => ({ ...b, name: $('l-name').value.trim(), category: $('l-category').value.trim(), city: $('l-city').value.trim() });
async function step(id, fwd) {
  const x = D.sites.find(s => s.id === id), i = fwd ? STEPS.findIndex(s => s[0] === x.site_step) + 1 : 1, s = STEPS[i];
  await put('projects', id, { site_step: s[0], status: s[2] });
  if (s[0] === 'live') { const d = new Date(), p = n => String(n).padStart(2, '0'); await put('businesses', x.business_id, { stage: 'won', client_status: 'active', client_since: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }); }
  return [`${biz(x.business_id).name}: ${s[1].toLowerCase()}.`];
}
async function saveLead(id) {
  const g = k => $('l-' + k).value.trim() || null, v = { name: g('name'), category: g('category'), city: g('city'), email: g('email'), phone: g('phone'), email_source: g('email_source'), no_website_evidence: g('no_website_evidence'), notes: g('notes') };
  if (!v.name) throw new Error('Add the business name first.');
  if (v.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) throw new Error('That email address does not look right.');
  if (id) await put('businesses', id, v); else ok(await db.from('businesses').insert({ ...v, lead_source: 'Added by hand' }));
}
function show(id) {
  const b = id ? biz(id) : {}, s = id ? stage(b) : '', f = (k, t, x = '') => `<label>${t}<input id="l-${k}" value="${e(b[k])}" ${x}></label>`;
  const canFollow = s === 'contacted' && !D.out.some(o => o.business_id === id && o.kind === 'follow_up' && o.status !== 'skipped'), canWrite = s === 'found' && !D.out.some(o => o.business_id === id && o.kind === 'first' && o.status !== 'skipped');
  $('dlg').innerHTML = `<h2>${id ? e(b.name) : 'Add a business'}</h2><p class="sub">${id ? `${STAGE[s]}. Last moved ${ago(b.stage_changed_at).toLowerCase()}.` : 'Only add an email address the business published itself.'}</p><div style="display:grid;gap:14px">${f('name', 'Name')}<div class="grid">${f('category', 'Type')}${f('city', 'City')}${f('email', 'Email', 'type="email"')}${f('phone', 'Phone')}${f('email_source', 'Where the email was found')}${f('no_website_evidence', 'How you checked for a website')}</div><label>Notes<textarea id="l-notes" rows="3">${e(b.notes)}</textarea></label><div class="row">${btn('save', 'Save', id, canWrite ? '' : 'p')}${canWrite ? btn('write', 'Write email', id, 'p') : ''}${canFollow ? btn('follow', 'Write follow-up', id) : ''}${id && !['yes', 'live', 'dnc'].includes(s) ? btn('yes', 'They said yes', id) : ''}${id && s !== 'dnc' ? btn('dnc', 'Never contact', id, 'r') : ''}${btn('close', 'Close')}</div><p id="l-msg" role="alert"></p></div>`;
  if (!$('dlg').open) $('dlg').showModal();
}
function problem(x) {
  const m = x?.message || String(x);
  if (/outbox_one_per_kind/.test(m)) return 'There is already a first email for this business.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Could not reach the database. Check your connection and try again.';
  return m;
}
const fail = x => { const t = problem(x); if ($('dlg').open && $('l-msg')) $('l-msg').textContent = t; else toast(t); };

/* ---------- unsaved email edits go to the database when you leave the box ---------- */
let saving = Promise.resolve();
const queue = job => (saving = saving.then(job).catch(fail));

document.addEventListener('click', async v => {
  const b = v.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;
  if (a === 'go') return go(id);
  if (a === 'stage') { fs = id; q = ft = ''; return go('leads'); }
  if (a === 'lead') return show(id);
  if (a === 'add') return show('');
  if (a === 'close') return $('dlg').close();
  if (a === 'out') { await db.auth.signOut(); return; }
  if (a === 'dnc' && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Press again to block for good'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Never contact'; } }, 5000); return; }
  if (busy) return; busy = true;
  try {
    await saving;
    let msg, back;
    if (a === 'undo') { const u = undo; undo = null; if (u) await u(); msg = 'Undone.'; } else [msg, back] = await A[a](id);
    await load(); draw(); toast(msg, back); if (a === 'pause') $('sign').classList.add('flip');
  } catch (x) { fail(x); } finally { busy = false; }
});
document.addEventListener('input', v => { if (['q', 'fs', 'ft'].includes(v.target.id)) { q = $('q').value; fs = $('fs').value; ft = $('ft').value; $('rows').innerHTML = rows(); } });
document.addEventListener('change', v => {
  const t = v.target, d = t.dataset, own = x => queue(async () => { ok(await db.from('automation_settings').update(x).eq('owner_id', D.set.owner_id).select('owner_id').single()); Object.assign(D.set, x); head(); toast('Saved.'); });
  if (d.d) { const val = t.value; queue(async () => { const o = D.out.find(x => x.id === d.d); if (o?.status !== 'waiting') return; await setMail(d.d, { [d.f]: val }); o[d.f] = val; }); }
  else if (d.s) {
    if (!t.checkValidity() || (t.type === 'number' && t.value === '')) { t.value = D.set[d.s]; return toast('That number is out of range, so it was not saved.'); }
    own({ [d.s]: t.type === 'number' ? Number(t.value) : t.value.trim() });
  }
  else if (d.t) own({ business_types: [...document.querySelectorAll('[data-t]:checked')].map(x => x.dataset.t) });
  else if (d.w) own({ [d.w]: t.checked });
  else if (d.c) queue(async () => { const done = t.checked; await put('project_checklist_items', d.c, { done }); D.items.find(x => x.id === d.c).done = done; draw(); $(t.id)?.focus(); });
  else if (d.u) {
    const u = t.value.trim(); if (u && !/^https:\/\//i.test(u)) return toast('Use a link that starts with https://');
    queue(async () => { await put('projects', d.u, { site_url: u || null }); D.sites.find(x => x.id === d.u).site_url = u; draw(); toast('Saved.'); });
  }
});
addEventListener('hashchange', () => { const h = location.hash.slice(1) || 'today'; if (D && h !== view) go(h); });

/* ---------- sign-in ---------- */
$('lf').addEventListener('submit', async v => {
  v.preventDefault(); $('lb').disabled = true; $('lm').textContent = 'Sending';
  const { error } = await db.auth.signInWithOtp({ email: $('le').value.trim(), options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } });
  $('lb').disabled = false;
  $('lm').textContent = !error ? 'A link is on its way. It can take a minute, so check spam too.' : error.code === 'otp_disabled' || /signups? not allowed/i.test(error.message) ? 'No email was sent, because there is no account for that address. Check for a typo, or use the email your account was made with.' : /rate|seconds/i.test(error.message) ? 'Too many links were requested. Wait an hour, then try again.' : problem(error);
});
function signedOut(msg) { D = null; $('app').hidden = true; $('sign').hidden = true; $('main').innerHTML = $('nav').innerHTML = $('dlg').innerHTML = ''; if ($('dlg').open) $('dlg').close(); $('login').hidden = false; $('status').textContent = 'Sign in to see your leads.'; if (msg) $('lm').textContent = msg; }
async function start() {
  const url = new URL(location.href), bad = url.searchParams.get('error_description') || new URLSearchParams(location.hash.slice(1)).get('error_description');
  const { data } = await db.auth.getSession();
  if (!data.session) return signedOut(bad ? 'That link did not work or has expired. Ask for a new one.' : '');
  if (url.search) history.replaceState(null, '', url.pathname + (V[url.hash.slice(1)] ? url.hash : ''));
  $('login').hidden = true;
  try { await load(); $('app').hidden = false; view = V[location.hash.slice(1)] ? location.hash.slice(1) : 'today'; draw(); }
  catch (x) { $('status').textContent = problem(x) + ' Reload the page to try again.'; }
}
db.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') signedOut(); });
start();
