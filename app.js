/* Website Sales Desk: leads, calls, business finder, email, invoices.
   All data lives in localStorage under one key. No server needed. */
(function () {
  'use strict';

  // ---------- storage ----------
  const KEY = 'salesdesk.v1';
  const STATUSES = ['New', 'No answer', 'Emailed', 'Called', 'Interested', 'Demo sent', 'Won', 'Lost'];
  const CALL_OUTCOMES = [
    ['No answer', 'No answer'],
    ['Voicemail', 'No answer'],
    ['Spoke: call back later', 'Called'],
    ['Spoke: not interested', 'Lost'],
    ['Spoke: interested', 'Interested'],
    ['Spoke: agreed to buy', 'Won'],
  ];

  const DEFAULT_TEMPLATES = [
    {
      id: 't1', name: 'First contact',
      subject: 'A website for {business}',
      body: 'Hi {contact},\n\nI came across {business} in {city} and noticed you don\'t have a website yet. A lot of customers search online before they visit, so a simple site with your hours, menu or services, photos and a contact button can bring in new business.\n\nI build websites for local businesses. I\'d be happy to make you a free preview so you can see what yours could look like, with no obligation.\n\nWould you be open to a quick 10 minute call this week?\n\nBest regards,\n{myname}\n{mycompany}\n{myphone}'
    },
    {
      id: 't2', name: 'After a call',
      subject: 'Great talking today, {contact}',
      body: 'Hi {contact},\n\nThanks for taking my call today. As promised, here is a short summary:\n\n- A modern website for {business} that works on phones\n- Your services, opening hours, photos and contact details\n- Shows up when people search for you on Google\n\nI\'ll put together a free preview and send it over in the next few days.\n\nBest regards,\n{myname}\n{myphone}'
    },
    {
      id: 't3', name: 'Preview ready',
      subject: 'Your website preview for {business}',
      body: 'Hi {contact},\n\nYour free website preview is ready:\n{demolink}\n\nHave a look on your phone and computer, and tell me what you would like changed. If you like it, I can have it live on your own domain within a week.\n\nBest regards,\n{myname}\n{myphone}'
    },
    {
      id: 't4', name: 'Follow-up',
      subject: 'Following up: website for {business}',
      body: 'Hi {contact},\n\nJust following up on my earlier message about a website for {business}. Is this something you would like to talk about? If now isn\'t a good time, just let me know when suits you better.\n\nBest regards,\n{myname}\n{myphone}'
    },
  ];

  const DEFAULT_SETTINGS = { myname: '', mycompany: '', myemail: '', myphone: '', myaddress: '', taxid: '', payment: '', currency: 'USD', taxrate: 0, terms: 14, demolink: '' };

  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && d.leads) {
        d.settings = Object.assign({}, DEFAULT_SETTINGS, d.settings);
        d.templates = d.templates && d.templates.length ? d.templates : DEFAULT_TEMPLATES.slice();
        d.invoices = d.invoices || [];
        d.nextInvoice = d.nextInvoice || 1;
        return d;
      }
    } catch (e) { /* fall through */ }
    return { leads: [], invoices: [], templates: DEFAULT_TEMPLATES.slice(), settings: Object.assign({}, DEFAULT_SETTINGS), nextInvoice: 1 };
  }
  let db = load();
  function save() { localStorage.setItem(KEY, JSON.stringify(db)); }

  // ---------- helpers ----------
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => new Date().toISOString().slice(0, 10);
  const addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const fmtDate = (d) => d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString() : '';
  const fmtDateTime = (d) => d ? new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';
  const slug = (s) => String(s).replace(/[^a-z]/gi, '');
  function money(n) {
    const cur = (db.settings.currency || 'USD').trim().toUpperCase();
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).format(n || 0); }
    catch (e) { return (n || 0).toFixed(2) + ' ' + cur; }
  }
  function leadById(id) { return db.leads.find(l => l.id === id); }
  function lastContact(l) { return l.log && l.log.length ? l.log[l.log.length - 1].at : ''; }
  function callCount(l) { return (l.log || []).filter(e => e.kind === 'call').length; }
  function addLog(lead, kind, text) {
    lead.log = lead.log || [];
    lead.log.push({ at: new Date().toISOString(), kind, text });
  }
  function toast(msg) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t);
      Object.assign(t.style, { position: 'fixed', bottom: '20px', right: '20px', background: '#151b2b', color: '#fff', padding: '10px 16px', borderRadius: '8px', zIndex: 50, transition: 'opacity .3s' }); }
    t.textContent = msg; t.style.opacity = 1;
    clearTimeout(t._h); t._h = setTimeout(() => { t.style.opacity = 0; }, 2500);
  }

  // ---------- navigation ----------
  function show(view) {
    $$('.nav button').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
    render(view);
    location.hash = view;
  }
  $$('.nav button').forEach(b => b.addEventListener('click', () => show(b.dataset.view)));

  function render(view) {
    ({ dashboard: renderDashboard, leads: renderLeads, finder: () => {}, email: renderEmail, invoices: renderInvoices, settings: renderSettings }[view] || (() => {}))();
  }

  // ---------- modal ----------
  function openModal(html) { $('#modal-box').innerHTML = html; $('#modal').hidden = false; }
  function closeModal() { $('#modal').hidden = true; $('#modal-box').innerHTML = ''; }
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

  // ---------- dashboard ----------
  function renderDashboard() {
    const weekAgo = Date.now() - 7 * 864e5;
    let callsWeek = 0;
    db.leads.forEach(l => (l.log || []).forEach(e => { if (e.kind === 'call' && new Date(e.at) > weekAgo) callsWeek++; }));
    const unpaid = db.invoices.filter(i => i.status !== 'Paid' && i.status !== 'Draft').reduce((s, i) => s + invTotals(i).total, 0);
    const m = today().slice(0, 7);
    const paidMonth = db.invoices.filter(i => i.status === 'Paid' && (i.paidAt || '').slice(0, 7) === m).reduce((s, i) => s + invTotals(i).total, 0);
    const stats = [
      [db.leads.length, 'Leads'],
      [callsWeek, 'Calls last 7 days'],
      [db.leads.filter(l => l.status === 'Interested' || l.status === 'Demo sent').length, 'Interested / demo sent'],
      [db.leads.filter(l => l.status === 'Won').length, 'Clients won'],
      [money(unpaid), 'Unpaid invoices'],
      [money(paidMonth), 'Paid this month'],
    ];
    $('#stats').innerHTML = stats.map(([n, l]) => `<div class="stat"><div class="n">${esc(n)}</div><div class="l">${esc(l)}</div></div>`).join('');

    const t = today();
    const due = db.leads.filter(l => l.followUp && l.followUp <= t && l.status !== 'Won' && l.status !== 'Lost')
      .sort((a, b) => a.followUp.localeCompare(b.followUp));
    $('#due-list').innerHTML = due.length ? due.map(l => `
      <div class="list-item"><div><a href="#" data-open="${l.id}">${esc(l.name)}</a><br>
        <span class="small muted">${esc(l.phone || l.email || '')}</span></div>
        <div class="${l.followUp < t ? 'overdue' : 'today'} small">${l.followUp < t ? 'Overdue ' : 'Today '}${fmtDate(l.followUp)}</div></div>`).join('')
      : '<p class="muted">Nothing due. Go find new businesses to call.</p>';

    const acts = [];
    db.leads.forEach(l => (l.log || []).forEach(e => acts.push({ l, e })));
    acts.sort((a, b) => b.e.at.localeCompare(a.e.at));
    $('#activity-list').innerHTML = acts.length ? acts.slice(0, 12).map(({ l, e }) => `
      <div class="list-item"><div><a href="#" data-open="${l.id}">${esc(l.name)}</a>: ${esc(e.text)}</div>
      <div class="small muted">${fmtDateTime(e.at)}</div></div>`).join('')
      : '<p class="muted">No activity yet.</p>';
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-open]');
    if (a) { e.preventDefault(); openLead(a.dataset.open); }
  });

  // ---------- leads ----------
  $('#lead-status-filter').innerHTML += STATUSES.map(s => `<option>${s}</option>`).join('');
  $('#lead-search').addEventListener('input', renderLeads);
  $('#lead-status-filter').addEventListener('change', renderLeads);
  $('#btn-new-lead').addEventListener('click', () => editLead(null));

  function renderLeads() {
    const q = $('#lead-search').value.toLowerCase();
    const st = $('#lead-status-filter').value;
    const t = today();
    const rows = db.leads.filter(l => (!st || l.status === st) &&
      (!q || [l.name, l.contact, l.city, l.phone, l.email, l.type].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => (a.followUp || '9999').localeCompare(b.followUp || '9999') || a.name.localeCompare(b.name));
    $('#lead-rows').innerHTML = rows.map(l => `
      <tr class="click" data-id="${l.id}">
        <td><b>${esc(l.name)}</b><br><span class="small muted">${esc([l.type, l.city].filter(Boolean).join(' · '))}</span></td>
        <td>${esc(l.contact || '')}${l.phone ? `<br><a href="tel:${esc(l.phone)}" class="small" data-stop>${esc(l.phone)}</a>` : ''}${l.email ? `<br><span class="small">${esc(l.email)}</span>` : ''}</td>
        <td><span class="pill ${slug(l.status)}">${esc(l.status)}</span></td>
        <td>${callCount(l)}</td>
        <td class="small">${fmtDate(lastContact(l))}</td>
        <td class="small ${l.followUp && l.followUp < t ? 'overdue' : l.followUp === t ? 'today' : ''}">${fmtDate(l.followUp)}</td>
        <td><button class="small" data-call="${l.id}">Log call</button></td>
      </tr>`).join('');
    $('#lead-empty').hidden = db.leads.length > 0;
  }
  $('#lead-rows').addEventListener('click', e => {
    if (e.target.closest('[data-stop]')) return;
    const c = e.target.closest('[data-call]');
    if (c) { logCall(c.dataset.call); return; }
    const tr = e.target.closest('tr[data-id]');
    if (tr) openLead(tr.dataset.id);
  });

  function openLead(id) {
    const l = leadById(id); if (!l) return;
    const log = (l.log || []).slice().reverse();
    openModal(`
      <div class="head-row"><h1>${esc(l.name)}</h1><button data-x>Close</button></div>
      <p><span class="pill ${slug(l.status)}">${esc(l.status)}</span>
        ${l.followUp ? `<span class="small muted"> · Follow up ${fmtDate(l.followUp)}</span>` : ''}</p>
      <div class="grid2">
        <div>
          ${row('Contact person', l.contact)}
          ${row('Phone', l.phone ? `<a href="tel:${esc(l.phone)}">${esc(l.phone)}</a>` : '', true)}
          ${row('Email', l.email ? `<a href="mailto:${esc(l.email)}">${esc(l.email)}</a>` : '', true)}
          ${row('Website', l.website ? `<a href="${esc(fixUrl(l.website))}" target="_blank" rel="noopener">${esc(l.website)}</a>` : 'None', true)}
        </div>
        <div>
          ${row('Type', l.type)}
          ${row('Address', [l.address, l.city].filter(Boolean).join(', '))}
          ${row('Look up', `<a target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(l.name + ' ' + (l.city || ''))}">Google</a> · <a target="_blank" rel="noopener" href="https://www.google.com/maps/search/${encodeURIComponent(l.name + ' ' + (l.address || '') + ' ' + (l.city || ''))}">Maps</a> · <a target="_blank" rel="noopener" href="https://www.facebook.com/search/top?q=${encodeURIComponent(l.name + ' ' + (l.city || ''))}">Facebook</a>`, true)}
        </div>
      </div>
      ${l.notes ? `<p class="pre" style="white-space:pre-line">${esc(l.notes)}</p>` : ''}
      <div class="btns">
        <button class="primary" data-act="call">Log call</button>
        <button data-act="note">Add note</button>
        <button data-act="email">Write email</button>
        <button data-act="invoice">Make invoice</button>
        <button data-act="edit">Edit</button>
        <button class="danger" data-act="delete">Delete</button>
      </div>
      <div class="log"><h2>History</h2>
        ${log.length ? log.map(e => `<div class="log-item"><div class="meta">${fmtDateTime(e.at)} · ${esc(e.kind)}</div>${esc(e.text)}</div>`).join('') : '<p class="muted">No history yet.</p>'}
      </div>`);
    $('#modal-box').onclick = e => {
      if (e.target.closest('[data-x]')) return closeModal();
      const a = e.target.closest('[data-act]'); if (!a) return;
      const act = a.dataset.act;
      if (act === 'call') logCall(id);
      if (act === 'note') addNote(id);
      if (act === 'edit') editLead(id);
      if (act === 'email') { closeModal(); show('email'); $('#e-lead').value = id; fillEmail(); }
      if (act === 'invoice') { closeModal(); editInvoice(null, id); }
      if (act === 'delete' && confirm('Delete ' + l.name + ' and its history?')) {
        db.leads = db.leads.filter(x => x.id !== id); save(); closeModal(); refresh();
      }
    };
  }
  function row(label, val, raw) {
    return `<p style="margin:0 0 8px"><span class="small muted">${esc(label)}</span><br>${val ? (raw ? val : esc(val)) : '<span class="muted">-</span>'}</p>`;
  }
  function fixUrl(u) { return /^https?:\/\//i.test(u) ? u : 'https://' + u; }

  function editLead(id) {
    const l = id ? leadById(id) : { status: 'New' };
    const f = (n, label, type) => `<label>${label}<input name="${n}" type="${type || 'text'}" value="${esc(l[n] || '')}"></label>`;
    openModal(`
      <div class="head-row"><h1>${id ? 'Edit lead' : 'New lead'}</h1><button data-x>Close</button></div>
      <form id="lead-form">
        <div class="grid2"><div>
          ${f('name', 'Business name *')}${f('contact', 'Contact person')}${f('phone', 'Phone', 'tel')}${f('email', 'Email', 'email')}
        </div><div>
          ${f('type', 'Business type')}${f('address', 'Address')}${f('city', 'City')}${f('website', 'Current website')}
        </div></div>
        <div class="row3">
          <label>Status<select name="status">${STATUSES.map(s => `<option ${s === l.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
          ${f('followUp', 'Follow-up date', 'date')}
          <span></span>
        </div>
        <label>Notes<textarea name="notes" rows="4">${esc(l.notes || '')}</textarea></label>
        <button class="primary" type="submit">Save</button>
      </form>`);
    $('#modal-box').onclick = e => { if (e.target.closest('[data-x]')) closeModal(); };
    $('#lead-form').onsubmit = e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target));
      if (!data.name.trim()) { alert('Business name is required.'); return; }
      if (id) Object.assign(l, data);
      else { const n = Object.assign({ id: uid(), createdAt: new Date().toISOString(), log: [] }, data); addLog(n, 'created', 'Lead added'); db.leads.push(n); }
      save(); closeModal(); refresh();
      toast('Lead saved');
    };
  }

  function logCall(id) {
    const l = leadById(id);
    openModal(`
      <div class="head-row"><h1>Log call: ${esc(l.name)}</h1><button data-x>Close</button></div>
      ${l.phone ? `<p>Phone: <a href="tel:${esc(l.phone)}"><b>${esc(l.phone)}</b></a></p>` : '<p class="muted">No phone number saved.</p>'}
      <form id="call-form">
        <label>Outcome<select name="outcome">${CALL_OUTCOMES.map(([o]) => `<option>${o}</option>`).join('')}</select></label>
        <label>Notes (who you spoke to, what they said)<textarea name="notes" rows="4"></textarea></label>
        <label>Next follow-up<input type="date" name="followUp" value="${addDays(today(), 2)}"></label>
        <button class="primary" type="submit">Save call</button>
      </form>`);
    $('#modal-box').onclick = e => { if (e.target.closest('[data-x]')) closeModal(); };
    const form = $('#call-form');
    form.outcome.onchange = () => {
      const o = form.outcome.value;
      form.followUp.value = o.includes('not interested') || o.includes('agreed') ? '' : addDays(today(), o === 'No answer' || o === 'Voicemail' ? 2 : 5);
    };
    form.onsubmit = e => {
      e.preventDefault();
      const o = form.outcome.value;
      const newStatus = CALL_OUTCOMES.find(x => x[0] === o)[1];
      addLog(l, 'call', o + (form.notes.value.trim() ? ': ' + form.notes.value.trim() : ''));
      // Don't move a lead backwards (e.g. Demo sent -> No answer).
      if (STATUSES.indexOf(newStatus) > STATUSES.indexOf(l.status) || newStatus === 'Lost' || l.status === 'New') l.status = newStatus;
      l.followUp = form.followUp.value;
      save(); closeModal(); refresh(); toast('Call logged');
    };
  }

  function addNote(id) {
    const l = leadById(id);
    openModal(`
      <div class="head-row"><h1>Note: ${esc(l.name)}</h1><button data-x>Close</button></div>
      <form id="note-form"><label>Note<textarea name="t" rows="4"></textarea></label>
      <button class="primary" type="submit">Save</button></form>`);
    $('#modal-box').onclick = e => { if (e.target.closest('[data-x]')) closeModal(); };
    $('#note-form').onsubmit = e => {
      e.preventDefault();
      const t = e.target.t.value.trim(); if (!t) return;
      addLog(l, 'note', t); save(); openLead(id); refresh();
    };
  }

  // ---------- business finder (OpenStreetMap) ----------
  const BIZ_TYPES = [
    ['Restaurants', 'nwr["amenity"="restaurant"]'],
    ['Cafes', 'nwr["amenity"="cafe"]'],
    ['Bars & pubs', 'nwr["amenity"~"^(bar|pub)$"]'],
    ['Fast food & takeaway', 'nwr["amenity"="fast_food"]'],
    ['Bakeries', 'nwr["shop"="bakery"]'],
    ['Hair salons & barbers', 'nwr["shop"="hairdresser"]'],
    ['Beauty & nails', 'nwr["shop"~"^(beauty|cosmetics)$"]'],
    ['Tattoo studios', 'nwr["shop"="tattoo"]'],
    ['Car repair & garages', 'nwr["shop"~"^(car_repair|tyres)$"]'],
    ['Car dealers', 'nwr["shop"="car"]'],
    ['Plumbers', 'nwr["craft"="plumber"]'],
    ['Electricians', 'nwr["craft"="electrician"]'],
    ['Carpenters & builders', 'nwr["craft"~"^(carpenter|builder|roofer|painter|tiler)$"]'],
    ['Cleaning & laundry', 'nwr["shop"~"^(dry_cleaning|laundry)$"]'],
    ['Florists', 'nwr["shop"="florist"]'],
    ['Clothing & boutiques', 'nwr["shop"~"^(clothes|boutique|shoes)$"]'],
    ['Gift, toy & hobby shops', 'nwr["shop"~"^(gift|toys|hobby|books|art)$"]'],
    ['Furniture & interior', 'nwr["shop"~"^(furniture|interior_decoration|kitchen)$"]'],
    ['Pet shops & vets', 'nwr["shop"="pet"];nwr["amenity"="veterinary"]'],
    ['Dentists', 'nwr["amenity"="dentist"]'],
    ['Physio & clinics', 'nwr["healthcare"~"^(physiotherapist|chiropractor|alternative)$"]'],
    ['Gyms & fitness', 'nwr["leisure"="fitness_centre"]'],
    ['Hotels & B&Bs', 'nwr["tourism"~"^(hotel|guest_house|hostel)$"]'],
    ['Accountants', 'nwr["office"~"^(accountant|tax_advisor)$"]'],
    ['Lawyers', 'nwr["office"="lawyer"]'],
    ['Real estate agents', 'nwr["office"="estate_agent"]'],
    ['Any shop', 'nwr["shop"]'],
  ];
  $('#f-type').innerHTML = BIZ_TYPES.map(([n], i) => `<option value="${i}">${n}</option>`).join('');
  let finderResults = [];

  $('#f-go').addEventListener('click', runFinder);
  $('#f-city').addEventListener('keydown', e => { if (e.key === 'Enter') runFinder(); });

  async function runFinder() {
    const city = $('#f-city').value.trim();
    if (!city) { $('#f-status').textContent = 'Type a city or area first.'; return; }
    const [typeName, sel] = BIZ_TYPES[+$('#f-type').value];
    const btn = $('#f-go'); btn.disabled = true;
    $('#f-status').textContent = 'Looking up ' + city + '…';
    $('#f-table').hidden = true;
    try {
      const geo = await geocode(city);
      if (!geo) throw new Error('Could not find "' + city + '". Try adding the country, e.g. "Bergen, Norway".');
      const [s, w, n, e] = geo.box;
      const bbox = `(${s},${w},${n},${e})`;
      $('#f-status').textContent = 'Searching for ' + typeName.toLowerCase() + ' in ' + geo.label + '… (can take up to a minute)';
      const parts = sel.split(';').map(x => x + bbox + ';').join('');
      const q = `[out:json][timeout:60];(${parts});out center tags 800;`;
      const res = await fetchOverpass(q);
      const t = res.elements.filter(x => x.tags && x.tags.name).map(x => toBiz(x, typeName, city));
      finderResults = t;
      renderFinder();
    } catch (err) {
      $('#f-status').textContent = 'Search failed: ' + err.message;
    } finally { btn.disabled = false; }
  }
  // City name -> bounding box [south, west, north, east]. Nominatim first, Photon as a fallback.
  async function geocode(city) {
    try {
      const g = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(city)).then(r => r.json());
      if (g.length) { const [s, n, w, e] = g[0].boundingbox.map(Number); return { box: [s, w, n, e], label: g[0].display_name }; }
    } catch (e) { /* try fallback */ }
    try {
      const g = await fetch('https://photon.komoot.io/api/?limit=1&q=' + encodeURIComponent(city)).then(r => r.json());
      const f = g.features && g.features[0];
      if (f) {
        const p = f.properties, label = [p.name, p.state, p.country].filter(Boolean).join(', ');
        if (p.extent) { const [w, n, e, s] = p.extent; return { box: [s, w, n, e], label }; }
        const [lon, lat] = f.geometry.coordinates; const d = 0.08;
        return { box: [lat - d, lon - d, lat + d, lon + d], label };
      }
    } catch (e) { /* give up */ }
    return null;
  }
  async function fetchOverpass(q) {
    const servers = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
    let last;
    for (const url of servers) {
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
        if (r.ok) return await r.json();
        last = new Error('map server busy (' + r.status + '), try again in a minute');
      } catch (e) { last = new Error('could not reach the map server. Check your internet connection.'); }
    }
    throw last;
  }
  function toBiz(x, typeName, city) {
    const t = x.tags;
    const site = t.website || t['contact:website'] || t.url || '';
    const fb = t['contact:facebook'] || t.facebook || '';
    const addr = [[t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' '), t['addr:postcode']].filter(Boolean).join(', ');
    return {
      osm: x.type + '/' + x.id,
      name: t.name,
      phone: t.phone || t['contact:phone'] || t['contact:mobile'] || '',
      email: t.email || t['contact:email'] || '',
      website: site, facebook: fb,
      address: addr,
      city: t['addr:city'] || city,
      type: typeName,
      hours: t.opening_hours || '',
    };
  }
  function renderFinder() {
    const noSite = $('#f-nosite').checked, needPhone = $('#f-phone').checked;
    const have = new Set(db.leads.map(l => l.osm).filter(Boolean));
    const list = finderResults.filter(b => (!noSite || !b.website) && (!needPhone || b.phone));
    $('#f-status').textContent = `Found ${finderResults.length} businesses, ${finderResults.filter(b => !b.website).length} with no website listed. Showing ${list.length}.`;
    $('#f-table').hidden = !list.length;
    $('#f-rows').innerHTML = list.map(b => `
      <tr>
        <td><b>${esc(b.name)}</b><br><a class="small" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(b.name + ' ' + b.city)}">Google it</a></td>
        <td>${b.phone ? `<a href="tel:${esc(b.phone)}">${esc(b.phone)}</a>` : '<span class="muted">-</span>'}</td>
        <td class="small">${b.email ? esc(b.email) : '<span class="muted">-</span>'}</td>
        <td class="small">${esc(b.address) || '<span class="muted">-</span>'}</td>
        <td class="small">${b.website ? `<a target="_blank" rel="noopener" href="${esc(fixUrl(b.website))}">has site</a>` : b.facebook ? 'Facebook only' : '<b>None</b>'}</td>
        <td>${have.has(b.osm) ? '<span class="muted small">Added</span>' : `<button class="small primary" data-add="${esc(b.osm)}">Add to leads</button>`}</td>
      </tr>`).join('');
  }
  $('#f-nosite').addEventListener('change', renderFinder);
  $('#f-phone').addEventListener('change', renderFinder);
  $('#f-rows').addEventListener('click', e => {
    const b = e.target.closest('[data-add]'); if (!b) return;
    const biz = finderResults.find(x => x.osm === b.dataset.add);
    const lead = { id: uid(), createdAt: new Date().toISOString(), status: 'New', log: [], osm: biz.osm, name: biz.name, phone: biz.phone, email: biz.email,
      website: biz.website, address: biz.address, city: biz.city, type: biz.type, contact: '', followUp: today(),
      notes: [biz.hours && 'Hours: ' + biz.hours, biz.facebook && 'Facebook: ' + biz.facebook].filter(Boolean).join('\n') };
    addLog(lead, 'created', 'Found via business search');
    db.leads.push(lead); save(); renderFinder(); toast(biz.name + ' added to leads');
  });

  // ---------- email ----------
  function fillVars(text, l) {
    const s = db.settings;
    const v = { business: l ? l.name : '', contact: l && l.contact ? l.contact.split(' ')[0] : 'there', city: l ? (l.city || 'your area') : '',
      myname: s.myname, mycompany: s.mycompany, myphone: s.myphone, myemail: s.myemail, demolink: (l && l.demolink) || s.demolink || '[demo link]' };
    return text.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
  }
  function renderEmail() {
    const cur = $('#e-lead').value;
    $('#e-lead').innerHTML = '<option value="">(no lead, write freely)</option>' +
      db.leads.slice().sort((a, b) => a.name.localeCompare(b.name)).map(l => `<option value="${l.id}">${esc(l.name)}${l.email ? '' : ' (no email)'}</option>`).join('');
    if (cur && leadById(cur)) $('#e-lead').value = cur;
    const curT = $('#e-template').value;
    $('#e-template').innerHTML = '<option value="">(blank)</option>' + db.templates.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
    if (curT) $('#e-template').value = curT;
    $('#tpl-list').innerHTML = db.templates.map(t => `
      <div class="list-item"><div><b>${esc(t.name)}</b><br><span class="small muted">${esc(t.subject)}</span></div>
      <div class="btns"><button class="small" data-tpl-edit="${t.id}">Edit</button><button class="small danger" data-tpl-del="${t.id}">Delete</button></div></div>`).join('');
  }
  function fillEmail() {
    const l = leadById($('#e-lead').value);
    if (l) $('#e-to').value = l.email || '';
    const t = db.templates.find(x => x.id === $('#e-template').value);
    if (t) { $('#e-subject').value = fillVars(t.subject, l); $('#e-body').value = fillVars(t.body, l); }
  }
  $('#e-lead').addEventListener('change', fillEmail);
  $('#e-template').addEventListener('change', fillEmail);

  function logEmailSent() {
    const l = leadById($('#e-lead').value);
    if (!l) return;
    if (!l.email && $('#e-to').value) l.email = $('#e-to').value;
    addLog(l, 'email', 'Email: ' + $('#e-subject').value);
    if (l.status === 'New' || l.status === 'No answer') l.status = 'Emailed';
    if (/preview|demo/i.test($('#e-subject').value) && STATUSES.indexOf(l.status) < STATUSES.indexOf('Demo sent')) l.status = 'Demo sent';
    if (!l.followUp || l.followUp <= today()) l.followUp = addDays(today(), 3);
    save();
  }
  function needTo() { if (!$('#e-to').value.trim()) { alert('Add a "To" address first.'); return false; } return true; }
  $('#e-gmail').addEventListener('click', () => {
    if (!needTo()) return;
    const u = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent($('#e-to').value) +
      '&su=' + encodeURIComponent($('#e-subject').value) + '&body=' + encodeURIComponent($('#e-body').value);
    window.open(u, '_blank'); logEmailSent(); toast('Opened in Gmail. Press Send there.');
  });
  $('#e-mailto').addEventListener('click', () => {
    if (!needTo()) return;
    location.href = 'mailto:' + encodeURIComponent($('#e-to').value) + '?subject=' + encodeURIComponent($('#e-subject').value) + '&body=' + encodeURIComponent($('#e-body').value);
    logEmailSent();
  });
  $('#e-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText('Subject: ' + $('#e-subject').value + '\n\n' + $('#e-body').value); toast('Copied'); }
    catch (e) { toast('Copy failed. Select the text and press Ctrl+C.'); }
  });
  $('#btn-new-tpl').addEventListener('click', () => editTemplate(null));
  $('#tpl-list').addEventListener('click', e => {
    const ed = e.target.closest('[data-tpl-edit]'); if (ed) editTemplate(ed.dataset.tplEdit);
    const del = e.target.closest('[data-tpl-del]');
    if (del && confirm('Delete this template?')) { db.templates = db.templates.filter(t => t.id !== del.dataset.tplDel); save(); renderEmail(); }
  });
  function editTemplate(id) {
    const t = id ? db.templates.find(x => x.id === id) : { name: '', subject: '', body: '' };
    openModal(`
      <div class="head-row"><h1>${id ? 'Edit' : 'New'} template</h1><button data-x>Close</button></div>
      <p class="muted small">Placeholders: {business}, {contact}, {city}, {myname}, {mycompany}, {myphone}, {myemail}, {demolink}</p>
      <form id="tpl-form">
        <label>Name<input name="name" value="${esc(t.name)}"></label>
        <label>Subject<input name="subject" value="${esc(t.subject)}"></label>
        <label>Body<textarea name="body" rows="14">${esc(t.body)}</textarea></label>
        <button class="primary" type="submit">Save</button>
      </form>`);
    $('#modal-box').onclick = e => { if (e.target.closest('[data-x]')) closeModal(); };
    $('#tpl-form').onsubmit = e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(e.target));
      if (id) Object.assign(t, d); else db.templates.push(Object.assign({ id: uid() }, d));
      save(); closeModal(); renderEmail();
    };
  }

  // ---------- invoices ----------
  function invTotals(inv) {
    const sub = (inv.items || []).reduce((s, it) => s + (+it.qty || 0) * (+it.price || 0), 0);
    const tax = sub * (+inv.taxrate || 0) / 100;
    return { sub, tax, total: sub + tax };
  }
  function invStatus(inv) { return inv.status === 'Sent' && inv.due && inv.due < today() ? 'Overdue' : inv.status; }
  function renderInvoices() {
    const list = db.invoices.slice().sort((a, b) => b.number.localeCompare(a.number));
    $('#inv-rows').innerHTML = list.map(i => `
      <tr class="click" data-id="${i.id}">
        <td><b>${esc(i.number)}</b></td><td>${esc(i.clientName)}</td><td>${fmtDate(i.date)}</td><td>${fmtDate(i.due)}</td>
        <td>${money(invTotals(i).total)}</td><td><span class="pill ${invStatus(i)}">${invStatus(i)}</span></td>
        <td><button class="small" data-print="${i.id}">PDF / print</button></td>
      </tr>`).join('');
    $('#inv-empty').hidden = db.invoices.length > 0;
  }
  $('#btn-new-inv').addEventListener('click', () => editInvoice(null));
  $('#inv-rows').addEventListener('click', e => {
    const p = e.target.closest('[data-print]'); if (p) { printInvoice(p.dataset.print); return; }
    const tr = e.target.closest('tr[data-id]'); if (tr) editInvoice(tr.dataset.id);
  });

  function editInvoice(id, leadId) {
    const s = db.settings;
    let inv = id ? db.invoices.find(x => x.id === id) : null;
    const isNew = !inv;
    if (isNew) {
      const l = leadId ? leadById(leadId) : null;
      inv = { id: uid(), number: 'INV-' + String(db.nextInvoice).padStart(4, '0'), leadId: leadId || '', date: today(), due: addDays(today(), +s.terms || 14),
        clientName: l ? l.name : '', clientEmail: l ? l.email || '' : '', clientAddress: l ? [l.contact, l.address, l.city].filter(Boolean).join('\n') : '',
        items: [{ desc: 'Website design and build', qty: 1, price: 0 }], taxrate: +s.taxrate || 0, notes: '', status: 'Draft' };
    }
    const itemRow = (it) => `<tr><td><input name="desc" value="${esc(it.desc)}"></td><td style="width:70px"><input name="qty" type="number" step="any" value="${esc(it.qty)}"></td>
      <td style="width:120px"><input name="price" type="number" step="any" value="${esc(it.price)}"></td><td style="width:30px"><button type="button" class="small" data-rm>×</button></td></tr>`;
    openModal(`
      <div class="head-row"><h1>${isNew ? 'New invoice' : 'Invoice ' + esc(inv.number)}</h1><button data-x>Close</button></div>
      <form id="inv-form">
        <div class="row3">
          <label>Invoice number<input name="number" value="${esc(inv.number)}"></label>
          <label>Date<input name="date" type="date" value="${esc(inv.date)}"></label>
          <label>Due date<input name="due" type="date" value="${esc(inv.due)}"></label>
        </div>
        <div class="grid2">
          <div>
            <label>Client (lead)<select name="leadId"><option value="">(not linked)</option>${db.leads.map(l => `<option value="${l.id}" ${l.id === inv.leadId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
            <label>Client name<input name="clientName" value="${esc(inv.clientName)}"></label>
            <label>Client email<input name="clientEmail" value="${esc(inv.clientEmail)}"></label>
          </div>
          <label>Client address<textarea name="clientAddress" rows="6">${esc(inv.clientAddress)}</textarea></label>
        </div>
        <table class="items-tbl"><thead><tr><th>Description</th><th>Qty</th><th>Price</th><th></th></tr></thead>
          <tbody id="items">${inv.items.map(itemRow).join('')}</tbody></table>
        <div class="btns">
          <button type="button" class="small" data-add-item="">+ Line</button>
          <button type="button" class="small" data-add-item="Domain name (1 year)">+ Domain</button>
          <button type="button" class="small" data-add-item="Hosting (12 months)">+ Hosting</button>
          <button type="button" class="small" data-add-item="Monthly maintenance">+ Maintenance</button>
          <button type="button" class="small" data-add-item="Logo design">+ Logo</button>
        </div>
        <div class="row3" style="margin-top:12px">
          <label>Tax / VAT %<input name="taxrate" type="number" step="any" value="${esc(inv.taxrate)}"></label>
          <label>Status<select name="status">${['Draft', 'Sent', 'Paid'].map(x => `<option ${x === inv.status ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <div class="totals" id="inv-totals"></div>
        </div>
        <label>Notes on invoice<textarea name="notes" rows="2">${esc(inv.notes)}</textarea></label>
        <div class="btns">
          <button class="primary" type="submit">Save</button>
          <button type="button" data-save-print>Save &amp; PDF / print</button>
          <button type="button" data-save-email>Save &amp; email client</button>
          ${isNew ? '' : '<button type="button" class="danger" data-del>Delete</button>'}
        </div>
        ${s.myname || s.mycompany ? '' : '<p class="small muted">Tip: add your name, company and payment details in Settings so they show on the invoice.</p>'}
      </form>`);
    const form = $('#inv-form');
    const readItems = () => $$('#items tr').map(tr => ({ desc: $('[name=desc]', tr).value, qty: +$('[name=qty]', tr).value || 0, price: +$('[name=price]', tr).value || 0 }));
    const upd = () => {
      const t = invTotals({ items: readItems(), taxrate: form.taxrate.value });
      $('#inv-totals').innerHTML = `Subtotal ${money(t.sub)}<br>Tax ${money(t.tax)}<br><b>Total ${money(t.total)}</b>`;
    };
    form.addEventListener('input', upd); upd();
    form.leadId.onchange = () => {
      const l = leadById(form.leadId.value); if (!l) return;
      form.clientName.value = l.name; form.clientEmail.value = l.email || '';
      form.clientAddress.value = [l.contact, l.address, l.city].filter(Boolean).join('\n');
    };
    const commit = () => {
      const d = Object.fromEntries(new FormData(form));
      ['desc', 'qty', 'price'].forEach(k => delete d[k]);
      const wasPaid = inv.status === 'Paid';
      Object.assign(inv, d, { items: readItems().filter(it => it.desc || it.price), taxrate: +d.taxrate || 0 });
      if (inv.status === 'Paid' && !wasPaid) {
        inv.paidAt = new Date().toISOString();
        const l = leadById(inv.leadId);
        if (l) { addLog(l, 'invoice', inv.number + ' paid: ' + money(invTotals(inv).total)); l.status = 'Won'; }
      }
      if (isNew && !db.invoices.includes(inv)) {
        db.invoices.push(inv);
        const m = /(\d+)$/.exec(inv.number); db.nextInvoice = Math.max(db.nextInvoice, m ? +m[1] + 1 : db.nextInvoice + 1);
        const l = leadById(inv.leadId); if (l) addLog(l, 'invoice', inv.number + ' created: ' + money(invTotals(inv).total));
      }
      save();
    };
    $('#modal-box').onclick = e => {
      if (e.target.closest('[data-x]')) return closeModal();
      if (e.target.closest('[data-rm]')) { e.target.closest('tr').remove(); upd(); return; }
      const add = e.target.closest('[data-add-item]');
      if (add) { $('#items').insertAdjacentHTML('beforeend', itemRow({ desc: add.dataset.addItem, qty: 1, price: '' })); upd(); return; }
      if (e.target.closest('[data-save-print]')) { commit(); closeModal(); refresh(); printInvoice(inv.id); return; }
      if (e.target.closest('[data-save-email]')) { commit(); closeModal(); refresh(); emailInvoice(inv.id); return; }
      if (e.target.closest('[data-del]') && confirm('Delete invoice ' + inv.number + '?')) {
        db.invoices = db.invoices.filter(x => x.id !== inv.id); save(); closeModal(); refresh();
      }
    };
    form.onsubmit = e => { e.preventDefault(); commit(); closeModal(); refresh(); toast('Invoice saved'); };
  }

  function invoiceHtml(inv) {
    const s = db.settings, t = invTotals(inv);
    return `<div class="invoice">
      <div class="top">
        <div><h1>INVOICE</h1><div>${esc(inv.number)}</div></div>
        <div style="text-align:right"><b>${esc(s.mycompany || s.myname)}</b><div class="pre">${esc(s.mycompany ? s.myname : '')}
${esc(s.myaddress)}
${esc(s.myemail)}
${esc(s.myphone)}${s.taxid ? '\nOrg/Tax no: ' + esc(s.taxid) : ''}</div></div>
      </div>
      <div class="top">
        <div><div class="small" style="color:#666">BILL TO</div><b>${esc(inv.clientName)}</b><div class="pre">${esc(inv.clientAddress)}
${esc(inv.clientEmail)}</div></div>
        <div style="text-align:right">Invoice date: ${fmtDate(inv.date)}<br>Due date: <b>${fmtDate(inv.due)}</b></div>
      </div>
      <table><thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Amount</th></tr></thead><tbody>
        ${inv.items.map(it => `<tr><td>${esc(it.desc)}</td><td class="num">${esc(it.qty)}</td><td class="num">${money(it.price)}</td><td class="num">${money(it.qty * it.price)}</td></tr>`).join('')}
        <tr class="sum"><td colspan="3" class="num">Subtotal</td><td class="num">${money(t.sub)}</td></tr>
        ${inv.taxrate ? `<tr class="sum"><td colspan="3" class="num">Tax / VAT ${esc(inv.taxrate)}%</td><td class="num">${money(t.tax)}</td></tr>` : ''}
        <tr class="grand"><td colspan="3" class="num">Total due</td><td class="num">${money(t.total)}</td></tr>
      </tbody></table>
      ${s.payment ? `<p><b>Payment details</b></p><p class="pre">${esc(s.payment)}</p><p>Please use <b>${esc(inv.number)}</b> as the payment reference.</p>` : ''}
      ${inv.notes ? `<p class="pre">${esc(inv.notes)}</p>` : ''}
      ${inv.status === 'Paid' ? '<p style="font-size:20px;color:#1d8a4e;font-weight:700">PAID</p>' : ''}
    </div>`;
  }
  function printInvoice(id) {
    const inv = db.invoices.find(x => x.id === id);
    $('#print-area').innerHTML = invoiceHtml(inv);
    const old = document.title; document.title = inv.number + ' ' + inv.clientName;
    setTimeout(() => { window.print(); document.title = old; }, 50);
  }
  function emailInvoice(id) {
    const inv = db.invoices.find(x => x.id === id), s = db.settings;
    if (inv.status === 'Draft') { inv.status = 'Sent'; save(); }
    const body = `Hi,\n\nPlease find attached invoice ${inv.number} for ${money(invTotals(inv).total)}, due ${fmtDate(inv.due)}.\n\n` +
      (s.payment ? 'Payment details:\n' + s.payment + '\nReference: ' + inv.number + '\n\n' : '') +
      'Thank you for your business!\n\n' + [s.myname, s.mycompany, s.myphone].filter(Boolean).join('\n');
    const u = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(inv.clientEmail || '') +
      '&su=' + encodeURIComponent('Invoice ' + inv.number + (s.mycompany ? ' from ' + s.mycompany : '')) + '&body=' + encodeURIComponent(body);
    window.open(u, '_blank');
    const l = leadById(inv.leadId); if (l) { addLog(l, 'invoice', inv.number + ' emailed'); save(); }
    toast('Gmail opened. Save the invoice as PDF and attach it.');
    refresh();
  }

  // ---------- settings & backup ----------
  function renderSettings() {
    const f = $('#settings-form');
    Object.entries(db.settings).forEach(([k, v]) => { if (f[k]) f[k].value = v; });
  }
  $('#settings-form').addEventListener('submit', e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    d.taxrate = +d.taxrate || 0; d.terms = +d.terms || 14;
    db.settings = Object.assign({}, db.settings, d); save(); toast('Settings saved');
  });
  $('#btn-export').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' }));
    a.download = 'salesdesk-backup-' + today() + '.json'; a.click();
  });
  $('#file-import').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const d = JSON.parse(await file.text());
      if (!d.leads) throw new Error('not a backup file');
      if (!confirm('Replace ALL current data with this backup? Download a backup of the current data first if unsure.')) return;
      localStorage.setItem(KEY, JSON.stringify(d)); db = load(); refresh(); toast('Backup restored');
    } catch (err) { alert('Could not restore: ' + err.message); }
    e.target.value = '';
  });
  $('#file-csv').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    const rows = parseCsv(await file.text());
    const head = (rows.shift() || []).map(h => h.trim().toLowerCase());
    let n = 0;
    rows.forEach(r => {
      const o = {}; head.forEach((h, i) => { o[h] = (r[i] || '').trim(); });
      const name = o.name || o.business; if (!name) return;
      const l = { id: uid(), createdAt: new Date().toISOString(), status: 'New', log: [], name, contact: o.contact || '', phone: o.phone || '', email: o.email || '',
        city: o.city || '', address: o.address || '', website: o.website || '', type: o.type || '', notes: o.notes || '', followUp: '' };
      addLog(l, 'created', 'Imported from CSV'); db.leads.push(l); n++;
    });
    save(); toast(n + ' leads imported'); e.target.value = ''; refresh();
  });
  function parseCsv(text) {
    const out = []; let row = [], cell = '', q = false;
    const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); out.push(row); }
    return out.filter(r => r.some(x => x.trim()));
  }

  function refresh() { render(($('.view.active') || {}).id.replace('view-', '')); }

  // ---------- start ----------
  const start = location.hash.slice(1);
  show(['dashboard', 'leads', 'finder', 'email', 'invoices', 'settings'].includes(start) ? start : 'dashboard');
})();
