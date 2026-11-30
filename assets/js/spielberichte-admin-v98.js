/* SVK V98 – Spielberichte im Redaktionssystem
   Eigener Tab „Spielberichte“: Tore, Startelf, Bank, Wechsel, Karten und Text je Spiel.
   Speichert in public.match_reports (siehe supabase/SVK_V98_SPIELBERICHTE.sql). */
(() => {
  const C = window.SVK_SUPABASE;
  if (!C || typeof supabase === 'undefined') return;
  const db = supabase.createClient(C.url, C.anonKey);
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m]));
  const fmtDate = iso => { const p = String(iso || '').split('-'); return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : iso; };
  const TEAMS = { herren1: '1. Herren', herren2: '2. Herren', frauen: 'Frauen', u19: 'U19 (A-Jugend)', u17: 'U17 (B-Jugend)', u15: 'U15 (C-Jugend)', u13: 'U13 (D1-Jugend)', u12: 'U12 (D2/D3-Jugend)', u11: 'U11 (E1-Jugend)', u10: 'U10 (E2-Jugend)', u09: 'U9 (F1-Jugend)', u08: 'U8 (F2-Jugend)', 'g-jugend': 'G-Jugend', maedels: 'Mädels' };
  const JUGEND = ['u19', 'u17', 'u15', 'u13', 'u12', 'u11', 'u10', 'u09', 'u08', 'g-jugend', 'maedels'];
  const OWN = 'Kaufbeuren';
  const isOwn = name => String(name || '').includes(OWN);
  const validScore = s => /^\d{1,2}:\d{1,2}$/.test(String(s || '').trim());

  let role = null, team = 'herren1', reports = [], games = [], names = {}, current = null;

  /* ---------- Styles ---------- */
  const css = document.createElement('style');
  css.textContent = `
  #mrPanel .mr-row{display:grid;grid-template-columns:110px 1fr auto;gap:14px;align-items:center;border:1px solid #dbe5ef;border-radius:14px;padding:12px 14px;margin-bottom:8px;background:#fff}
  #mrPanel .mr-row .mr-score{font-weight:800}
  #mrPanel .mr-badge{display:inline-block;font-size:11px;font-weight:800;border-radius:999px;padding:3px 9px;margin-left:8px}
  #mrPanel .mr-badge.ok{background:#e6f6ec;color:#16723a}#mrPanel .mr-badge.draft{background:#fff5e0;color:#8a5a00}#mrPanel .mr-badge.none{background:#eef2f6;color:#5d6b7c}
  #mrPanel .mr-btns{display:flex;gap:8px}
  #mrEditor{width:min(980px,calc(100% - 24px))}
  #mrEditor h3{margin:22px 0 8px;font-size:16px;border-top:1px solid #e5edf5;padding-top:16px}
  #mrEditor .mr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:0 12px}
  #mrEditor .mr-line{display:grid;gap:8px;align-items:center;margin-bottom:6px}
  #mrEditor .mr-line input,#mrEditor .mr-line select{margin:0;padding:9px}
  #mrEditor .mr-line.st{grid-template-columns:24px 64px 1fr auto auto}
  #mrEditor .mr-line.bn{grid-template-columns:64px 1fr 36px}
  #mrEditor .mr-line.gl{grid-template-columns:70px 130px 1fr 1fr 130px 36px}
  #mrEditor .mr-line.sb{grid-template-columns:70px 1fr 1fr 36px}
  #mrEditor .mr-line.cd{grid-template-columns:70px 130px 1fr 130px 36px}
  #mrEditor .mr-line label{display:flex;gap:4px;align-items:center;font-size:12px;white-space:nowrap;margin:0}
  #mrEditor .mr-line label input{width:auto}
  #mrEditor .mr-idx{font-size:12px;color:#667;text-align:right}
  #mrEditor .mr-x{background:#fff0ef;color:#b42318;padding:8px 0}
  #mrEditor .mr-add{margin-top:4px}
  #mrEditor .mr-warn{background:#fff5e0;color:#8a5a00;border-radius:10px;padding:10px 12px;font-size:13px;margin-top:10px}
  #mrEditor .mr-head{font-size:11px;text-transform:uppercase;color:#667;letter-spacing:.05em}
  @media(max-width:700px){#mrPanel .mr-row{grid-template-columns:1fr}#mrEditor .mr-line.gl,#mrEditor .mr-line.cd,#mrEditor .mr-line.sb{grid-template-columns:1fr 1fr}#mrEditor .mr-line .mr-x{grid-column:1/-1}#mrEditor .mr-head{display:none}}
  `;
  document.head.appendChild(css);

  /* ---------- Tab + Panel einbauen ---------- */
  const tabs = document.querySelector('.cms-tabs');
  const app = $('app');
  if (!tabs || !app) return;
  const tab = document.createElement('button');
  tab.id = 'tabSpielberichte'; tab.className = 'secondary hidden'; tab.type = 'button'; tab.textContent = 'Spielberichte';
  tabs.appendChild(tab);

  const panel = document.createElement('section');
  panel.id = 'mrPanel'; panel.className = 'hidden';
  panel.innerHTML = `
    <div class="toolbar"><div><strong>Spielberichte</strong><div class="meta">Zu jedem Spiel Tore, Startelf, Bank, Wechsel und Karten eintragen. Erscheint auf der jeweiligen Mannschaftsseite unter „Ergebnisse &amp; Spielberichte“.</div></div>
      <div class="mr-btns"><select id="mrTeam" style="margin:0;width:auto"></select><button type="button" id="mrNew">+ Spiel manuell</button></div></div>
    <p id="mrMsg" class="meta"></p><div id="mrList"></div>`;
  tabs.after(panel);

  const dlg = document.createElement('dialog');
  dlg.id = 'mrEditor';
  dlg.innerHTML = `<form id="mrForm" method="dialog">
    <h2 id="mrTitle">Spielbericht</h2>
    <div class="mr-grid">
      <label>Datum<input id="mrDate" type="date" required></label>
      <label>Anstoß<input id="mrKickoff" placeholder="15:00"></label>
      <label>Heim<input id="mrHome" required list="mrTeamsList"></label>
      <label>Gast<input id="mrAway" required list="mrTeamsList"></label>
      <label>Ergebnis (Heim:Gast)<input id="mrScore" placeholder="2:1"></label>
      <label>Halbzeit<input id="mrHalftime" placeholder="1:0"></label>
      <label>Wettbewerb<input id="mrCompetition" placeholder="Bezirksliga Schwaben Süd"></label>
      <label>Spielort<input id="mrVenue"></label>
      <label>Schiedsrichter<input id="mrReferee"></label>
      <label>Zuschauer<input id="mrAttendance" type="number" min="0"></label>
      <label>Trainer<input id="mrCoach"></label>
    </div>
    <datalist id="mrPlayers"></datalist><datalist id="mrTeamsList"></datalist>

    <h3>Startelf</h3>
    <div class="mr-line st mr-head"><span></span><span>Nr.</span><span>Name</span><span></span><span></span></div>
    <div id="mrStarters"></div>

    <h3>Bank</h3>
    <div class="mr-line bn mr-head"><span>Nr.</span><span>Name</span><span></span></div>
    <div id="mrBench"></div><button type="button" class="secondary mr-add" data-add="bench">+ Bankspieler</button>

    <h3>Tore</h3>
    <div class="mr-line gl mr-head"><span>Min.</span><span>Für</span><span>Torschütze</span><span>Vorlage</span><span>Art</span><span></span></div>
    <div id="mrGoals"></div><button type="button" class="secondary mr-add" data-add="goals">+ Tor</button>
    <div id="mrScoreWarn" class="mr-warn" hidden></div>

    <h3>Auswechslungen</h3>
    <div class="mr-line sb mr-head"><span>Min.</span><span>Raus</span><span>Rein</span><span></span></div>
    <div id="mrSubs"></div><button type="button" class="secondary mr-add" data-add="subs">+ Wechsel</button>

    <h3>Karten</h3>
    <div class="mr-line cd mr-head"><span>Min.</span><span>Team</span><span>Spieler</span><span>Karte</span><span></span></div>
    <div id="mrCards"></div><button type="button" class="secondary mr-add" data-add="cards">+ Karte</button>

    <h3>Kurzbericht (optional)</h3>
    <textarea id="mrSummary" rows="5" placeholder="Ein paar Sätze zum Spielverlauf …"></textarea>
    <label style="display:flex;gap:8px;align-items:center"><input id="mrPublished" type="checkbox" style="width:auto;margin:0"> Auf der Website anzeigen</label>
    <p id="mrEditorMsg" class="meta"></p>
    <div class="actions"><button type="button" class="secondary" id="mrCancel">Abbrechen</button><button type="submit" id="mrSave">Speichern</button></div>
  </form>`;
  document.body.appendChild(dlg);

  /* ---------- Zeilen-Bausteine ---------- */
  const opt = (v, label, sel) => `<option value="${esc(v)}"${sel === v ? ' selected' : ''}>${esc(label)}</option>`;
  const rowBuilders = {
    starters: (r = {}, i = 0) => `<div class="mr-line st"><span class="mr-idx">${i + 1}</span><input data-k="number" placeholder="Nr." value="${esc(r.number)}"><input data-k="name" list="mrPlayers" placeholder="Name" value="${esc(r.name)}"><label><input type="checkbox" data-k="captain"${r.captain ? ' checked' : ''}>C</label><label><input type="checkbox" data-k="keeper"${r.keeper ? ' checked' : ''}>TW</label></div>`,
    bench: (r = {}) => `<div class="mr-line bn"><input data-k="number" placeholder="Nr." value="${esc(r.number)}"><input data-k="name" list="mrPlayers" placeholder="Name" value="${esc(r.name)}"><button type="button" class="mr-x" title="Entfernen">×</button></div>`,
    goals: (r = {}) => `<div class="mr-line gl"><input data-k="minute" placeholder="Min." value="${esc(r.minute)}"><select data-k="side">${opt('svk', 'SVK', r.side || 'svk')}${opt('opp', 'Gegner', r.side)}</select><input data-k="scorer" list="mrPlayers" placeholder="Torschütze" value="${esc(r.scorer)}"><input data-k="assist" list="mrPlayers" placeholder="Vorlage" value="${esc(r.assist)}"><select data-k="kind">${opt('tor', 'Tor', r.kind || 'tor')}${opt('elfmeter', 'Elfmeter', r.kind)}${opt('eigentor', 'Eigentor', r.kind)}${opt('freistoss', 'Freistoß', r.kind)}${opt('kopfball', 'Kopfball', r.kind)}</select><button type="button" class="mr-x" title="Entfernen">×</button></div>`,
    subs: (r = {}) => `<div class="mr-line sb"><input data-k="minute" placeholder="Min." value="${esc(r.minute)}"><input data-k="out" list="mrPlayers" placeholder="Raus" value="${esc(r.out)}"><input data-k="in" list="mrPlayers" placeholder="Rein" value="${esc(r.in)}"><button type="button" class="mr-x" title="Entfernen">×</button></div>`,
    cards: (r = {}) => `<div class="mr-line cd"><input data-k="minute" placeholder="Min." value="${esc(r.minute)}"><select data-k="side">${opt('svk', 'SVK', r.side || 'svk')}${opt('opp', 'Gegner', r.side)}</select><input data-k="player" list="mrPlayers" placeholder="Spieler" value="${esc(r.player)}"><select data-k="kind">${opt('gelb', 'Gelb', r.kind || 'gelb')}${opt('gelbrot', 'Gelb-Rot', r.kind)}${opt('rot', 'Rot', r.kind)}</select><button type="button" class="mr-x" title="Entfernen">×</button></div>`
  };
  const boxes = { starters: 'mrStarters', bench: 'mrBench', goals: 'mrGoals', subs: 'mrSubs', cards: 'mrCards' };

  function fillRows(kind, rows) { $(boxes[kind]).innerHTML = rows.map((r, i) => rowBuilders[kind](r, i)).join(''); }
  function addRow(kind) { $(boxes[kind]).insertAdjacentHTML('beforeend', rowBuilders[kind]({})); }
  function readRows(kind, mustHave) {
    return [...$(boxes[kind]).children].map(line => {
      const o = {};
      line.querySelectorAll('[data-k]').forEach(el => { o[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
      return o;
    }).filter(o => mustHave.some(k => o[k]));
  }

  dlg.addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) { addRow(add.dataset.add); return; }
    if (e.target.classList.contains('mr-x')) { e.target.closest('.mr-line').remove(); checkScore(); }
  });
  dlg.addEventListener('input', e => { if (e.target.closest('#mrGoals') || ['mrScore', 'mrHome', 'mrAway'].includes(e.target.id)) checkScore(); });
  dlg.addEventListener('change', e => { if (e.target.closest('#mrGoals')) checkScore(); });
  $('mrCancel').onclick = () => dlg.close();

  /* Torliste mit Endergebnis abgleichen (nur Hinweis, blockiert nicht) */
  function checkScore() {
    const warn = $('mrScoreWarn');
    const score = $('mrScore').value.trim();
    const goals = readRows('goals', ['minute', 'scorer']);
    if (!validScore(score) || !goals.length) { warn.hidden = true; return; }
    const svkHome = isOwn($('mrHome').value);
    let own = 0, opp = 0;
    goals.forEach(g => { if (g.side === 'opp') opp++; else own++; });
    const [h, a] = score.split(':').map(Number);
    const expOwn = svkHome ? h : a, expOpp = svkHome ? a : h;
    if (own !== expOwn || opp !== expOpp) {
      warn.hidden = false;
      warn.textContent = `Hinweis: Eingetragen sind ${own} Tor(e) für SVK und ${opp} für den Gegner – das Ergebnis ${score} sagt ${expOwn}:${expOpp} aus SVK-Sicht.`;
    } else warn.hidden = true;
  }

  /* ---------- Daten laden ---------- */
  async function loadNames() {
    if (Object.keys(names).length) return;
    try {
      const r = await fetch('../data/kader-namen.json?cb=' + Date.now(), { cache: 'no-store' });
      if (r.ok) names = await r.json();
    } catch (_) { }
    try {
      const { data } = await db.from('damen_players').select('name').order('sort_order');
      if (data) names.frauen = data.map(x => x.name).filter(Boolean);
    } catch (_) { }
  }
  async function loadGames() {
    games = [];
    // 1. Herren: eigene Spieldatei mit ganzer Saison; alle anderen: Ergebnisse aus data/jugend-bfv.json
    const src = team === 'herren1' ? '../data/herren-spielplan.json' : '../data/jugend-bfv.json';
    try {
      const r = await fetch(src + '?cb=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();
      const groups = team === 'herren1' ? [] : ((d.teams && d.teams[team]) || []);
      const multi = groups.length > 1;
      const all = [...(d.allGames || []), ...(d.fixtures || []), ...(d.lastGame ? [d.lastGame] : []),
        ...groups.flatMap(gr => (gr.results || []).map(x => ({ ...x, label: multi ? gr.label : '' })))];
      const today = new Date().toISOString().slice(0, 10);
      const seen = new Set();
      all.forEach(g => {
        if (!g || !g.date || g.date > today || g.status === 'abgesagt' || g.cancelled) return;
        const k = `${g.date}|${g.home}|${g.away}`;
        if (seen.has(k)) return; seen.add(k);
        games.push({ date: g.date, time: g.time || '', home: g.home, away: g.away, score: validScore(g.score) ? g.score : '', venue: g.venue || '', competition: g.wettbewerb || '', label: g.label || '' });
      });
    } catch (_) { }
  }
  async function loadReports() {
    const { data, error } = await db.from('match_reports').select('*').eq('team', team).order('match_date', { ascending: false });
    if (error) { $('mrMsg').textContent = 'Fehler: ' + error.message; reports = []; return; }
    reports = data || [];
  }

  async function render() {
    $('mrMsg').textContent = 'Lade …';
    await Promise.all([loadNames(), loadGames(), loadReports()]);
    $('mrMsg').textContent = '';
    const key = (d, h, a) => `${d}|${h}|${a}`;
    const byKey = new Map(reports.map(r => [key(r.match_date, r.home, r.away), r]));
    const rows = games.map(g => ({ game: g, report: byKey.get(key(g.date, g.home, g.away)) }));
    reports.forEach(r => { if (!games.some(g => key(g.date, g.home, g.away) === key(r.match_date, r.home, r.away))) rows.push({ game: { date: r.match_date, time: r.kickoff, home: r.home, away: r.away, score: r.score, venue: r.venue }, report: r }); });
    rows.sort((a, b) => b.game.date.localeCompare(a.game.date));
    $('mrList').innerHTML = rows.map((x, i) => {
      const g = x.game, r = x.report;
      const badge = r ? (r.published ? '<span class="mr-badge ok">Bericht online</span>' : '<span class="mr-badge draft">Entwurf</span>') : '<span class="mr-badge none">kein Bericht</span>';
      return `<div class="mr-row"><div><strong>${esc(fmtDate(g.date))}</strong><div class="meta">${esc(g.time || '')}${g.label ? ' · ' + esc(g.label) : ''}</div></div>
        <div>${esc(g.home)} <span class="mr-score">${esc((r && r.score) || g.score || '–:–')}</span> ${esc(g.away)} ${badge}</div>
        <div class="mr-btns"><button type="button" data-open="${i}">${r ? 'Bearbeiten' : 'Bericht anlegen'}</button>${r ? `<button type="button" class="delete" data-del="${esc(r.id)}">Löschen</button>` : ''}</div></div>`;
    }).join('') || '<p class="meta">Noch keine gespielten Spiele vorhanden. Über „+ Spiel manuell“ kannst du ein Spiel selbst anlegen.</p>';
    $('mrList').querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const x = rows[+b.dataset.open]; openEditor(x.report, x.game); });
    $('mrList').querySelectorAll('[data-del]').forEach(b => b.onclick = () => del(b.dataset.del));
  }

  /* ---------- Editor ---------- */
  function openEditor(r, g = {}) {
    current = r || null;
    const v = r || {};
    $('mrTitle').textContent = (r ? 'Spielbericht bearbeiten' : 'Neuer Spielbericht') + ' · ' + TEAMS[team];
    $('mrDate').value = v.match_date || g.date || '';
    $('mrKickoff').value = v.kickoff || g.time || '';
    $('mrHome').value = v.home || g.home || '';
    $('mrAway').value = v.away || g.away || '';
    $('mrScore').value = v.score || g.score || '';
    $('mrHalftime').value = v.halftime || '';
    $('mrCompetition').value = v.competition || g.competition || '';
    $('mrVenue').value = v.venue || g.venue || '';
    $('mrReferee').value = v.referee || '';
    $('mrAttendance').value = v.attendance ?? '';
    $('mrCoach').value = v.coach || '';
    $('mrSummary').value = v.summary || '';
    $('mrPublished').checked = r ? r.published !== false : true;
    // Startelf immer 11 Plätze
    const st = [...(v.starters || [])]; while (st.length < 11) st.push({});
    fillRows('starters', st.slice(0, Math.max(11, st.length)));
    const bn = [...(v.bench || [])]; while (bn.length < 5) bn.push({});
    fillRows('bench', bn);
    fillRows('goals', v.goals || []);
    fillRows('subs', v.subs || []);
    fillRows('cards', v.cards || []);
    $('mrPlayers').innerHTML = (names[team] || []).map(n => `<option value="${esc(n)}">`).join('');
    const clubs = new Set(); games.forEach(x => { clubs.add(x.home); clubs.add(x.away); });
    $('mrTeamsList').innerHTML = [...clubs].sort().map(n => `<option value="${esc(n)}">`).join('');
    $('mrEditorMsg').textContent = '';
    checkScore();
    dlg.showModal();
  }

  $('mrForm').onsubmit = async e => {
    e.preventDefault();
    const score = $('mrScore').value.trim();
    if (score && !validScore(score)) { $('mrEditorMsg').textContent = 'Ergebnis bitte im Format 2:1 eingeben.'; return; }
    const ht = $('mrHalftime').value.trim();
    if (ht && !validScore(ht)) { $('mrEditorMsg').textContent = 'Halbzeitstand bitte im Format 1:0 eingeben.'; return; }
    const { data: { user } } = await db.auth.getUser();
    const att = $('mrAttendance').value.trim();
    const payload = {
      team,
      match_date: $('mrDate').value,
      kickoff: $('mrKickoff').value.trim(),
      home: $('mrHome').value.trim(),
      away: $('mrAway').value.trim(),
      score, halftime: ht,
      competition: $('mrCompetition').value.trim(),
      venue: $('mrVenue').value.trim(),
      referee: $('mrReferee').value.trim(),
      attendance: att === '' ? null : Number(att),
      coach: $('mrCoach').value.trim(),
      starters: readRows('starters', ['name', 'number']),
      bench: readRows('bench', ['name', 'number']),
      goals: readRows('goals', ['minute', 'scorer']),
      subs: readRows('subs', ['out', 'in']),
      cards: readRows('cards', ['player']),
      summary: $('mrSummary').value.trim(),
      published: $('mrPublished').checked,
      updated_by: user?.id || null,
      updated_at: new Date().toISOString()
    };
    $('mrEditorMsg').textContent = 'Speichere …';
    const res = current
      ? await db.from('match_reports').update(payload).eq('id', current.id).select('id')
      : await db.from('match_reports').insert({ ...payload, created_by: user?.id || null }).select('id');
    if (res.error) {
      $('mrEditorMsg').textContent = /duplicate|unique/i.test(res.error.message) ? 'Für dieses Spiel gibt es schon einen Bericht.' : 'Fehler: ' + res.error.message;
      return;
    }
    if (!res.data?.length) { $('mrEditorMsg').textContent = 'Keine Berechtigung, diesen Bericht zu speichern.'; return; }
    dlg.close();
    render();
  };

  async function del(id) {
    if (!confirm('Spielbericht wirklich löschen?')) return;
    const { data, error } = await db.from('match_reports').delete().eq('id', id).select('id');
    if (error) alert(error.message); else if (!data?.length) alert('Keine Berechtigung, diesen Bericht zu löschen.'); else render();
  }

  /* ---------- Tabs & Rollen ---------- */
  const OTHER_PANELS = ['newsPanel', 'trainingPanel', 'trainersPanel', 'foerdervereinPanel', 'damenCmsPanel'];
  function allowedTeams() {
    if (['admin', 'editor'].includes(role)) return Object.keys(TEAMS);
    if (role === 'jugend_redaktion') return JUGEND;
    if (role === 'herren_news_redaktion') return ['herren1', 'herren2'];
    if (role === 'damen_redaktion') return ['frauen'];
    return [];
  }
  async function show() {
    document.querySelectorAll('.cms-tabs button').forEach(b => b.className = b.className.includes('hidden') ? 'secondary hidden' : 'secondary');
    tab.className = 'active';
    OTHER_PANELS.forEach(id => $(id)?.classList.add('hidden'));
    panel.classList.remove('hidden');
    render();
  }
  tab.onclick = show;
  tabs.querySelectorAll('button').forEach(b => { if (b !== tab) b.addEventListener('click', () => { panel.classList.add('hidden'); tab.className = 'secondary'; }); });
  $('mrTeam').onchange = () => { team = $('mrTeam').value; render(); };
  $('mrNew').onclick = () => openEditor(null, { date: new Date().toISOString().slice(0, 10), home: 'SpVgg Kaufbeuren' });

  async function initRole() {
    const { data: { session } } = await db.auth.getSession();
    if (!session) { tab.classList.add('hidden'); return; }
    const { data } = await db.from('profiles').select('role').eq('id', session.user.id).maybeSingle();
    role = data?.role || null;
    const teams = allowedTeams();
    if (!teams.length) { tab.classList.add('hidden'); return; }
    tab.classList.remove('hidden');
    if (!teams.includes(team)) team = teams[0];
    $('mrTeam').innerHTML = teams.map(t => opt(t, TEAMS[t], team)).join('');
  }
  if (window.MutationObserver) new MutationObserver(() => { if (!app.classList.contains('hidden')) initRole(); else { tab.classList.add('hidden'); panel.classList.add('hidden'); } }).observe(app, { attributes: true, attributeFilter: ['class'] });
  if (!app.classList.contains('hidden')) initRole();
})();
