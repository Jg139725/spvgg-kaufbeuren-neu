/* SVK V98 – Ergebnisse & Spielberichte (öffentlich)
   Einbinden: <div id="svk-results" data-team="herren1" data-games="../data/herren-spielplan.json"></div>
   Liest gespielte Spiele aus der JSON-Datei und veröffentlichte Berichte aus Supabase (match_reports).
   Direktlink auf einen Bericht: spielplan.html#bericht-2026-10-17 */
(() => {
  const root = document.getElementById('svk-results');
  const C = window.SVK_SUPABASE;
  if (!root) return;
  const team = root.dataset.team || 'herren1';
  const src = root.dataset.games || '';
  const bfvKey = root.dataset.bfvKey || ''; // Schlüssel in data/jugend-bfv.json (herren2, frauen, u17 …)
  const OWN = 'Kaufbeuren';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const validScore = s => /^\d{1,2}:\d{1,2}$/.test(String(s || '').trim());
  const fmt = iso => { try { return new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso + 'T12:00:00')); } catch (_) { return iso; } };
  const isOwn = n => String(n || '').includes(OWN);
  const minute = m => { const s = String(m ?? '').trim(); return s ? s.replace(/'$/, '') + '′' : ''; };
  const minNum = m => parseInt(String(m || '').replace(/\D.*$/, ''), 10) || 0;

  const css = document.createElement('style');
  css.textContent = `
  .sr-list{display:grid;gap:10px}
  [data-sr-wrap][hidden]{display:none}
  .sr-section{padding:60px 0;background:#f2f6fb}.sr-section .sr-inner{width:min(1180px,calc(100% - 40px));margin:0 auto}
  .sr-block{margin:44px 0}
  .sr-kicker{font-size:12px;font-weight:900;letter-spacing:.13em;text-transform:uppercase;color:#075eb8}
  .sr-title{font-size:clamp(26px,4vw,36px);line-height:1.1;margin:6px 0 8px;color:#061d42}
  .sr-sub{color:#65758a;margin:0 0 18px}
  .sr-game{display:grid;grid-template-columns:130px minmax(0,1fr) 70px minmax(0,1fr) 150px;align-items:center;gap:16px;background:#fff;border:1px solid #dce5ef;border-radius:16px;padding:14px 18px}
  .sr-game .d{font-size:13px;color:#65758a;line-height:1.3}.sr-game .d strong{display:block;color:#0c1a30;font-size:14px}
  .sr-game .h{text-align:right;font-weight:700}.sr-game .a{font-weight:700}
  .sr-game .own{color:#075eb8}
  .sr-lbl{display:inline-block;margin-top:3px;font-size:11px;font-weight:800;color:#075eb8;background:#eef5fc;border-radius:6px;padding:1px 6px}
  .sr-game.has-rep{cursor:pointer;transition:border-color .15s,box-shadow .15s}
  .sr-game.has-rep:hover,.sr-game.has-rep:focus-visible{border-color:#075eb8;box-shadow:0 4px 14px rgba(7,94,184,.12);outline:none}
  .sr-res{justify-self:center;font-weight:900;font-size:18px;padding:6px 10px;border-radius:10px;background:#eef5fc;color:#061d42;min-width:56px;text-align:center}
  .sr-res.win{background:#e4f6ea;color:#16723a}.sr-res.loss{background:#fdeceb;color:#b42318}.sr-res.draw{background:#f1f3f6;color:#3d4a5c}
  .sr-btn{justify-self:end;border:0;border-radius:999px;background:#075eb8;color:#fff;font-weight:800;padding:9px 14px;cursor:pointer;font:inherit;font-size:13px;font-weight:800}
  .sr-btn[disabled]{background:#eef2f6;color:#8392a5;cursor:default}
  .sr-more{margin-top:14px;border:1px solid #cfdbe8;background:#fff;color:#075eb8;border-radius:999px;padding:10px 16px;font-weight:800;cursor:pointer;font:inherit}
  .sr-dlg{border:0;border-radius:20px;padding:0;width:min(860px,calc(100% - 24px));max-height:calc(100vh - 40px);color:#0c1a30}
  .sr-dlg::backdrop{background:rgba(6,29,66,.65)}
  .sr-top{background:linear-gradient(120deg,#061d42,#0968c8);color:#fff;padding:26px 26px 22px;position:relative}
  .sr-top .meta{padding-right:40px;font-size:12px;opacity:.8;text-transform:uppercase;letter-spacing:.08em;font-weight:800}
  .sr-score{display:grid;grid-template-columns:1fr auto 1fr;gap:16px;align-items:center;margin-top:14px}
  .sr-score .t{font-weight:800;font-size:clamp(15px,2.6vw,20px)}.sr-score .t:first-child{text-align:right}
  .sr-score .r{font-size:clamp(32px,6vw,46px);font-weight:900;line-height:1;text-align:center}
  .sr-score .r small{display:block;font-size:12px;font-weight:700;opacity:.75;margin-top:6px}
  .sr-close{z-index:3;position:absolute;top:12px;right:12px;border:0;background:rgba(255,255,255,.15);color:#fff;width:36px;height:36px;border-radius:50%;font-size:20px;cursor:pointer}
  .sr-facts{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:13px;opacity:.85;margin-top:14px;justify-content:center}
  .sr-body{padding:22px 26px 28px}
  .sr-body h3{font-size:13px;text-transform:uppercase;letter-spacing:.08em;color:#65758a;margin:22px 0 10px}
  .sr-body h3:first-child{margin-top:0}
  .sr-goals{list-style:none;margin:0;padding:0;display:grid;gap:6px}
  .sr-goals li{display:grid;grid-template-columns:1fr 54px 1fr;gap:10px;align-items:center}
  .sr-goals .m{text-align:center;font-weight:800;color:#075eb8;background:#eef5fc;border-radius:8px;padding:4px 0;font-size:13px}
  .sr-goals .l{text-align:right}.sr-goals small{color:#65758a}
  .sr-cols{display:grid;grid-template-columns:1fr 1fr;gap:22px}
  .sr-players{list-style:none;margin:0;padding:0;border:1px solid #e3eaf2;border-radius:14px;overflow:hidden}
  .sr-players li{display:grid;grid-template-columns:34px 1fr auto;gap:8px;align-items:center;padding:9px 12px;border-bottom:1px solid #eef2f6;font-size:14px}
  .sr-players li:last-child{border-bottom:0}
  .sr-players .n{font-weight:800;color:#075eb8;text-align:center}
  .sr-players .tag{font-size:10px;font-weight:900;border-radius:5px;padding:1px 5px;margin-left:6px;background:#061d42;color:#fff;vertical-align:middle}
  .sr-ev{display:flex;gap:6px;font-size:12px;color:#3d4a5c;white-space:nowrap}
  .sr-card{display:inline-block;width:9px;height:12px;border-radius:2px;vertical-align:-1px;margin-right:2px}
  .sr-card.gelb{background:#f5c400}.sr-card.rot{background:#d92d20}.sr-card.gelbrot{background:linear-gradient(135deg,#f5c400 50%,#d92d20 50%)}
  .sr-in{color:#16723a;font-weight:800}.sr-out{color:#b42318;font-weight:800}
  .sr-summary{white-space:pre-line;line-height:1.6;margin:0}
  .sr-empty{color:#65758a;font-size:14px;margin:0}
  @media(max-width:760px){.sr-game{grid-template-columns:1fr auto;grid-template-areas:"d d" "h r" "a r" "b b";gap:6px 12px}.sr-game .d{grid-area:d}.sr-game .h{grid-area:h;text-align:left}.sr-game .a{grid-area:a}.sr-res{grid-area:r}.sr-btn{grid-area:b;justify-self:stretch;margin-top:6px}.sr-cols{grid-template-columns:1fr}.sr-top,.sr-body{padding-left:18px;padding-right:18px}}
  `;
  document.head.appendChild(css);

  let rows = [], reports = [], showAll = false;

  async function loadGames() {
    if (!src) return [];
    const r = await fetch(src + (src.includes('?') ? '&' : '?') + 'cb=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return [];
    const d = await r.json();
    const groups = bfvKey ? ((d.teams && d.teams[bfvKey]) || []) : [];
    const multi = groups.filter(g => (g.results || []).length).length > 1;
    const all = [...(d.allGames || []), ...(d.lastGame ? [d.lastGame] : []),
      ...groups.flatMap(g => (g.results || []).map(x => ({ ...x, label: multi ? g.label : '' })))];
    const seen = new Set(), out = [];
    all.forEach(g => {
      if (!g || !g.date || !validScore(g.score) || g.status === 'abgesagt') return;
      const k = `${g.date}|${g.home}|${g.away}`;
      if (seen.has(k)) return; seen.add(k);
      out.push({ date: g.date, time: g.time || '', home: g.home, away: g.away, score: g.score, venue: g.venue || '', label: g.label || '', zusatz: g.zusatz || '' });
    });
    return out;
  }
  async function loadReports() {
    if (!C || !C.url) return [];
    const url = `${C.url.replace(/\/$/, '')}/rest/v1/match_reports?select=*&published=eq.true&team=eq.${encodeURIComponent(team)}&order=match_date.desc`;
    const r = await fetch(url, { headers: { apikey: C.anonKey, Authorization: 'Bearer ' + C.anonKey }, cache: 'no-store' });
    return r.ok ? r.json() : [];
  }

  function resultClass(home, away, score) {
    if (!validScore(score)) return '';
    const [h, a] = score.split(':').map(Number);
    const own = isOwn(home) ? h : a, opp = isOwn(home) ? a : h;
    return own > opp ? 'win' : own < opp ? 'loss' : 'draw';
  }

  function renderList() {
    const list = showAll ? rows : rows.slice(0, 8);
    root.innerHTML = `<div class="sr-list">${list.map((x, i) => {
      const g = x.game, rep = x.report, score = (rep && rep.score) || g.score;
      return `<article class="sr-game${rep ? ' has-rep' : ''}" id="bericht-${esc(g.date)}" data-i="${i}"${rep ? ' tabindex="0" role="button" aria-label="Spielbericht öffnen"' : ''}>
        <div class="d"><strong>${esc(fmt(g.date))}</strong>${esc(g.time ? g.time + ' Uhr' : '')}${g.label ? `<br><span class="sr-lbl">${esc(g.label)}</span>` : ''}</div>
        <div class="h${isOwn(g.home) ? ' own' : ''}">${esc(g.home)}</div>
        <div class="sr-res ${resultClass(g.home, g.away, score)}">${esc(score || '–:–')}${g.zusatz ? `<small style="display:block;font-size:10px;font-weight:700">${esc(g.zusatz)}</small>` : ''}</div>
        <div class="a${isOwn(g.away) ? ' own' : ''}">${esc(g.away)}</div>
        <button type="button" class="sr-btn" data-i="${i}"${rep ? ' tabindex="-1"' : ' disabled'}>${rep ? 'Spielbericht' : 'Kein Bericht'}</button>
      </article>`;
    }).join('') || '<p class="sr-empty">Noch keine Ergebnisse vorhanden.</p>'}</div>
    ${!showAll && rows.length > 8 ? `<button type="button" class="sr-more">Alle ${rows.length} Ergebnisse anzeigen</button>` : ''}`;
    root.querySelectorAll('.sr-game.has-rep').forEach(row => {
      const open = () => openReport(list[+row.dataset.i]);
      row.onclick = open;
      row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
    });
    const more = root.querySelector('.sr-more');
    if (more) more.onclick = () => { showAll = true; renderList(); };
  }

  /* Ereignisse je Spieler (Tore, Karten, Wechsel) */
  function playerEvents(rep, name) {
    if (!name) return '';
    const ev = [];
    (rep.goals || []).forEach(g => { if (g.side !== 'opp' && g.scorer === name && g.kind !== 'eigentor') ev.push(`⚽ ${esc(minute(g.minute))}`); });
    (rep.cards || []).forEach(c => { if (c.side !== 'opp' && c.player === name) ev.push(`<span class="sr-card ${esc(c.kind || 'gelb')}"></span>${esc(minute(c.minute))}`); });
    (rep.subs || []).forEach(s => {
      if (s.out === name) ev.push(`<span class="sr-out">▼</span> ${esc(minute(s.minute))}`);
      if (s.in === name) ev.push(`<span class="sr-in">▲</span> ${esc(minute(s.minute))}`);
    });
    return ev.length ? `<span class="sr-ev">${ev.join(' ')}</span>` : '<span></span>';
  }
  function playerList(rep, list, isStart) {
    if (!list || !list.length) return '<p class="sr-empty">Nicht eingetragen.</p>';
    return `<ul class="sr-players">${list.map(p => `<li><span class="n">${esc(p.number || '')}</span><span>${esc(p.name || '')}${isStart && p.captain ? '<span class="tag">C</span>' : ''}${isStart && p.keeper ? '<span class="tag">TW</span>' : ''}</span>${playerEvents(rep, p.name)}</li>`).join('')}</ul>`;
  }

  let dlg;
  function openReport(x) {
    const g = x.game, rep = x.report;
    if (!rep) return;
    const svkHome = isOwn(rep.home);
    const goals = [...(rep.goals || [])].sort((a, b) => minNum(a.minute) - minNum(b.minute));
    let h = 0, a = 0;
    const goalItems = goals.map(gl => {
      const forHome = (gl.side === 'opp') !== svkHome; // SVK-Tor zählt für SVK-Seite
      forHome ? h++ : a++;
      const kind = gl.kind === 'elfmeter' ? ' (Elfmeter)' : gl.kind === 'eigentor' ? ' (Eigentor)' : gl.kind === 'freistoss' ? ' (Freistoß)' : gl.kind === 'kopfball' ? ' (Kopfball)' : '';
      const who = `<strong>${esc(gl.scorer || 'Tor')}</strong>${esc(kind)}${gl.assist ? `<br><small>Vorlage: ${esc(gl.assist)}</small>` : ''}`;
      return `<li><span class="l">${forHome ? who : ''}</span><span class="m">${h}:${a}<br>${esc(minute(gl.minute))}</span><span>${forHome ? '' : who}</span></li>`;
    }).join('');
    const subs = [...(rep.subs || [])].sort((p, q) => minNum(p.minute) - minNum(q.minute));
    const oppCards = (rep.cards || []).filter(c => c.side === 'opp');
    const facts = [rep.competition, rep.venue, rep.referee ? 'Schiedsrichter: ' + rep.referee : '', rep.attendance ? rep.attendance + ' Zuschauer' : '', rep.coach ? 'Trainer: ' + rep.coach : ''].filter(Boolean);

    if (!dlg) { dlg = document.createElement('dialog'); dlg.className = 'sr-dlg'; document.body.appendChild(dlg); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); }
    dlg.innerHTML = `
      <div class="sr-top"><button type="button" class="sr-close" aria-label="Schließen">×</button>
        <div class="meta">Spielbericht · ${esc(fmt(rep.match_date))}${rep.kickoff ? ' · ' + esc(rep.kickoff) + ' Uhr' : ''}</div>
        <div class="sr-score"><div class="t">${esc(rep.home)}</div><div class="r">${esc(rep.score || g.score || '–:–')}${rep.halftime ? `<small>Halbzeit ${esc(rep.halftime)}</small>` : ''}</div><div class="t">${esc(rep.away)}</div></div>
        ${facts.length ? `<div class="sr-facts">${facts.map(f => `<span>${esc(f)}</span>`).join('')}</div>` : ''}
      </div>
      <div class="sr-body">
        <h3>Tore</h3>${goalItems ? `<ul class="sr-goals">${goalItems}</ul>` : '<p class="sr-empty">Keine Tore.</p>'}
        <div class="sr-cols">
          <div><h3>Startelf</h3>${playerList(rep, rep.starters, true)}</div>
          <div><h3>Bank</h3>${playerList(rep, rep.bench, false)}</div>
        </div>
        ${subs.length ? `<h3>Auswechslungen</h3><ul class="sr-players">${subs.map(s => `<li><span class="n">${esc(minute(s.minute))}</span><span><span class="sr-in">▲</span> ${esc(s.in)} &nbsp; <span class="sr-out">▼</span> ${esc(s.out)}</span><span></span></li>`).join('')}</ul>` : ''}
        ${oppCards.length ? `<h3>Karten Gegner</h3><ul class="sr-players">${oppCards.map(c => `<li><span class="n">${esc(minute(c.minute))}</span><span><span class="sr-card ${esc(c.kind || 'gelb')}"></span> ${esc(c.player)}</span><span></span></li>`).join('')}</ul>` : ''}
        ${rep.summary ? `<h3>Bericht</h3><p class="sr-summary">${esc(rep.summary)}</p>` : ''}
      </div>`;
    dlg.querySelector('.sr-close').onclick = () => dlg.close();
    dlg.showModal();
    try { history.replaceState(null, '', '#bericht-' + rep.match_date); } catch (_) { }
    dlg.addEventListener('close', () => { try { history.replaceState(null, '', location.pathname + location.search); } catch (_) { } }, { once: true });
  }

  async function init() {
    root.innerHTML = '<p class="sr-empty">Ergebnisse werden geladen …</p>';
    let games = [];
    try { games = await loadGames(); } catch (_) { }
    try { reports = await loadReports(); } catch (_) { reports = []; }
    const key = (d, h, a) => `${d}|${h}|${a}`;
    const byKey = new Map(reports.map(r => [key(r.match_date, r.home, r.away), r]));
    rows = games.map(g => ({ game: g, report: byKey.get(key(g.date, g.home, g.away)) }));
    // Berichte zu Spielen, die nicht (mehr) in der JSON stehen, trotzdem zeigen
    reports.forEach(r => { if (!games.some(g => key(g.date, g.home, g.away) === key(r.match_date, r.home, r.away))) rows.push({ game: { date: r.match_date, time: r.kickoff, home: r.home, away: r.away, score: r.score, venue: r.venue }, report: r }); });
    rows.sort((p, q) => q.game.date.localeCompare(p.game.date));
    const m = location.hash.match(/^#bericht-(\d{4}-\d{2}-\d{2})$/);
    if (m) { const i = rows.findIndex(x => x.game.date === m[1]); if (i >= 8) showAll = true; }
    const wrap = root.closest('[data-sr-wrap]');
    if (wrap) { if (!rows.length) return; wrap.hidden = false; } // Abschnitt nur zeigen, wenn es Ergebnisse gibt
    renderList();
    if (m) { const x = rows.find(r => r.game.date === m[1] && r.report); if (x) openReport(x); }
  }
  init();
})();
