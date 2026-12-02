/* Kairos demo logic.
 * Makes the static prototype behave like an app: selections respond to taps,
 * the profile and D-day update live, recorded moments show up tonight, and
 * comments, board notes and reactions are kept. Everything is stored in this
 * browser only (localStorage), under keys that start with "kairos.".
 */
(function () {
  'use strict';
  var G = (typeof window !== 'undefined') ? window : globalThis;
  if (G.__kairosBoot) return;

  /* Storage: localStorage when the browser allows it; otherwise memory (plus window.name so it survives moving between screens). */
  var lsOK = (function () { try { localStorage.setItem('kairos.__t', '1'); localStorage.removeItem('kairos.__t'); return true; } catch (e) { return false; } })();
  var mem = (function () { try { var o = JSON.parse(G.name || ''); if (o && o.__kairos) return o.__kairos; } catch (e) {} return {}; })();
  function persist() { if (!lsOK) { try { G.name = JSON.stringify({ __kairos: mem }); } catch (e) {} } }
  var store = {
    get: function (k, d) {
      if (lsOK) { try { var v = localStorage.getItem('kairos.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
      return Object.prototype.hasOwnProperty.call(mem, k) ? JSON.parse(mem[k]) : d;
    },
    set: function (k, v) {
      if (lsOK) { try { localStorage.setItem('kairos.' + k, JSON.stringify(v)); } catch (e) {} }
      else { mem[k] = JSON.stringify(v); persist(); }
      later();
    },
    clear: function () {
      if (lsOK) { try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('kairos.') === 0) localStorage.removeItem(k); }); } catch (e) {} }
      Object.keys(mem).forEach(function (k) { delete mem[k]; }); persist();
      $$('[data-default]').forEach(function (f) { f.value = f.getAttribute('data-default'); });
      $$('#fcode').forEach(function (f) { f.value = ''; f.__tried = false; });
      cal.open = null;
      later();
    }
  };
  var timer = null;
  function later() { if (timer) return; timer = setTimeout(function () { timer = null; refresh(); }, 0); }
  function once(e, tag) { var k = '__k' + tag; if (e[k]) return false; e[k] = 1; return true; }
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var BRASS = '#b8963e', BORDER = '#9a9479', SAND = '#e6dfc8', INK = '#1f241a', GOLD = '#d4b26a';

  function bind(key, text) { $$('[data-bind="' + key + '"]').forEach(function (el) { if (el.__o == null) el.__o = el.textContent; if (el.textContent !== text) el.textContent = text; }); }
  function unbind(key) { $$('[data-bind="' + key + '"]').forEach(function (el) { if (el.__o != null && el.textContent !== el.__o) el.textContent = el.__o; }); }
  function bindWidth(key, pct) { $$('[data-bind-width="' + key + '"]').forEach(function (el) { if (el.__w == null) el.__w = el.style.width; el.style.width = pct == null ? el.__w : pct + '%'; }); }
  function el(tag, style, text) { var e = document.createElement(tag); if (style) e.setAttribute('style', style); if (text != null) e.textContent = text; return e; }
  function todayKey() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function duration(mins) { var h = Math.floor(mins / 60), m = mins % 60; return (h ? h + ' h' : '') + (h && m ? ' ' : '') + (m || !h ? m + ' min' : ''); }
  function feltLabel(v) { v = +v; return v < 25 ? 'a blink' : v < 50 ? 'a little while' : v < 75 ? 'a long while' : 'forever'; }
  function clock(d) { var h = d.getHours(), m = d.getMinutes(); return (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + ' ' + (h < 12 ? 'AM' : 'PM'); }
  function dayLabel(d) { return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase(); }
  function titleOf(text) { var t = (text || '').split(/[.!?\n]/)[0].trim(); if (!t) t = 'A moment'; return t.length > 42 ? t.slice(0, 40).trim() + '…' : t; }
  function shortName(n) { return n.replace(/^(Pvt\.|Cpl\.|Sgt\.|PFC)\s+/, ''); }

  /* ---------- profile & D-day ---------- */
  var PROFILE = { name: 'Seungjae Chang', rank: 'Pvt.', unit: '2nd squad', badge: '#4c5a2e', enlist: '2025-12-16', discharge: '2027-06-17', showD: true };
  function profile() { var p = store.get('profile', {}); var out = {}; for (var k in PROFILE) out[k] = (p[k] === undefined ? PROFILE[k] : p[k]); return out; }
  function saveProfile(patch) { var p = profile(); for (var k in patch) p[k] = patch[k]; store.set('profile', p); renderProfile(); }
  function service(p) {
    var t = new Date(); t.setHours(0, 0, 0, 0);
    var end = new Date(p.discharge + 'T00:00:00'), start = new Date(p.enlist + 'T00:00:00');
    if (isNaN(end) || isNaN(start)) return null;
    var left = Math.round((end - t) / 864e5), total = Math.max(1, Math.round((end - start) / 864e5));
    var served = Math.max(0, Math.min(total, total - left));
    return { left: left, total: total, served: served, pct: Math.round(served / total * 100) };
  }
  function renderProfile() {
    var p = profile(), r = service(p);
    var dday = !r ? 'D-?' : r.left > 0 ? 'D-' + r.left : r.left === 0 ? 'D-DAY' : 'DONE';
    bind('dday', dday);
    if (r) { bind('served', r.served + ' of ' + r.total + ' days served'); bindWidth('servedPct', r.pct); }
    var parts = (p.name || '').trim().split(/\s+/).filter(Boolean);
    var last = parts.length ? parts[parts.length - 1] : '', first = parts.length > 1 ? parts.slice(0, -1).join(' ') : '';
    bind('tagName', ((last || 'NAME') + (first ? ', ' + first : '')).toUpperCase());
    bind('tagRank', (p.rank.replace('.', '') + ' · ' + (p.unit || 'unit')).toUpperCase());
    bind('tagDday', 'KAIROS · ' + (p.showD ? dday : 'D-DAY HIDDEN'));
    bind('initial', ((first || last || 'K').charAt(0)).toUpperCase());
    bind('shortName', ((first ? first.charAt(0) + '. ' : '') + (last || 'Name') + ' · ' + (p.unit || 'unit')).toUpperCase());
    var badge = $('#tagBadge'); if (badge) badge.style.background = p.badge;
    var tagd = $('#tagd'); if (tagd) tagd.textContent = p.showD ? dday : 'D-DAY HIDDEN';
    var box = $('#showd'), note = $('#dnote');
    if (box) box.checked = !!p.showD;
    if (note) note.style.display = p.showD ? 'none' : 'block';
    var f;
    if ((f = $('#pname')) && document.activeElement !== f) f.value = p.name;
    if ((f = $('#punit')) && document.activeElement !== f) f.value = p.unit;
    if ((f = $('#penlist'))) f.value = p.enlist;
    if ((f = $('#pdischarge'))) f.value = p.discharge;
    $$('[data-date]').forEach(function (b) { var l = $('[data-date-label]', b), v = b.getAttribute('data-date') === 'penlist' ? p.enlist : p.discharge; if (l && l.textContent !== fmtDate(v)) l.textContent = fmtDate(v); });
    drawCalendar();
  }

  /* ---------- the in-app calendar (replaces the phone's own date picker) ---------- */
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var SAND = '#e6dfc8', INK = '#1f241a', OLIVE = '#4c5a2e', MONO = "'IBM Plex Mono', monospace";
  function ymd(y, m, d) { return y + '-' + (m < 9 ? '0' : '') + (m + 1) + '-' + (d < 10 ? '0' : '') + d; }
  function parts(v) { var a = (v || '').split('-'); return { y: +a[0], m: +a[1] - 1, d: +a[2] }; }
  function fmtDate(v) { var p = parts(v); return isNaN(p.y) ? '—' : (p.d < 10 ? '0' : '') + p.d + ' ' + MONTHS[p.m].slice(0, 3).toUpperCase() + ' ' + p.y; }
  var cal = { open: null, y: 0, m: 0 };
  function openCalendar(field) { var p = parts(profile()[field === 'penlist' ? 'enlist' : 'discharge']); cal.open = field; cal.y = p.y; cal.m = p.m; drawCalendar(true); }
  function closeCalendar() { cal.open = null; drawCalendar(); }
  function stepMonth(n) { var t = cal.y * 12 + cal.m + n; cal.y = Math.floor(t / 12); cal.m = t - cal.y * 12; drawCalendar(); }
  function calButton(text, label, style, fn) { var b = el('button', 'cursor: pointer; border: 0; background: transparent; color: ' + INK + '; ' + style, text); b.setAttribute('aria-label', label); b.setAttribute('data-k-cal', '1'); b.addEventListener('click', function (e) { e.stopPropagation(); fn(); }); return b; }
  function drawCalendar(animate) {
    var host = $('[data-date]'); host = host && host.closest ? host.closest('[data-screen]') : null; if (!host) return;
    var wrap = $('#kcal', host);
    if (!cal.open) { if (wrap) wrap.style.display = 'none'; return; }
    if (!wrap) {
      wrap = el('div', 'position: absolute; inset: 0; z-index: 20; display: none; flex-direction: column; justify-content: flex-end; background: rgba(20,24,17,0.5)');
      wrap.id = 'kcal'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
      wrap.addEventListener('click', function (e) { if (e.target === wrap) closeCalendar(); });
      host.appendChild(wrap);
    }
    var p = profile(), isEnd = cal.open === 'pdischarge', sel = isEnd ? p.discharge : p.enlist, other = isEnd ? p.enlist : p.discharge;
    var now = new Date(), today = ymd(now.getFullYear(), now.getMonth(), now.getDate());
    wrap.setAttribute('aria-label', isEnd ? 'Choose your discharge date' : 'Choose your enlistment date');
    wrap.textContent = ''; wrap.style.display = 'flex';
    var sheet = el('div', 'box-sizing: border-box; padding: 18px 22px 22px; border-radius: 18px 18px 0 0; background: repeating-radial-gradient(circle at 92% 6%, rgba(76,90,46,0.10) 0 1px, rgba(0,0,0,0) 1px 26px), linear-gradient(165deg, #efe9d3 0%, #e4dcbf 60%, #d6cea8 100%); color: ' + INK + '; box-shadow: 0 -12px 40px rgba(0,0,0,0.35); font-family: Inter, sans-serif' + (animate ? '; animation: kSheet .28s ease both' : ''));
    var top = el('div', 'display: flex; align-items: center; justify-content: space-between; gap: 12px');
    var tl = el('div', 'display: flex; flex-direction: column; gap: 2px');
    tl.appendChild(el('span', 'font-family: ' + MONO + '; font-size: 11px; letter-spacing: .14em; color: #5a5d4c', isEnd ? 'DISCHARGE DATE' : 'ENLISTED ON'));
    var chosen = el('span', 'font-family: ' + MONO + '; font-size: 17px; font-weight: 500; letter-spacing: .06em', fmtDate(sel)); chosen.id = 'kcal-chosen'; tl.appendChild(chosen);
    top.appendChild(tl);
    top.appendChild(calButton('Done', 'Done', 'min-height: 44px; padding: 0 18px; border-radius: 6px; background: ' + INK + '; color: ' + SAND + '; font: 600 15px Inter, sans-serif', closeCalendar));
    sheet.appendChild(top);
    var nav = el('div', 'margin-top: 14px; display: flex; align-items: center; justify-content: space-between');
    var arrow = 'width: 44px; height: 44px; border-radius: 6px; border: 1px solid #9a9479; font: 600 18px Inter, sans-serif; line-height: 1';
    var left = el('div', 'display: flex; gap: 6px'), right = el('div', 'display: flex; gap: 6px');
    left.appendChild(calButton('«', 'Previous year', arrow, function () { stepMonth(-12); })); left.appendChild(calButton('‹', 'Previous month', arrow, function () { stepMonth(-1); }));
    right.appendChild(calButton('›', 'Next month', arrow, function () { stepMonth(1); })); right.appendChild(calButton('»', 'Next year', arrow, function () { stepMonth(12); }));
    var title = el('span', "font-family: 'Stardos Stencil', Impact, sans-serif; font-weight: 700; font-size: 19px; letter-spacing: .03em; text-transform: uppercase; text-align: center; white-space: nowrap", MONTHS[cal.m] + ' ' + cal.y); title.id = 'kcal-title'; title.setAttribute('aria-live', 'polite');
    nav.appendChild(left); nav.appendChild(title); nav.appendChild(right); sheet.appendChild(nav);
    var grid = el('div', 'margin-top: 12px; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px');
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach(function (d) { grid.appendChild(el('span', 'text-align: center; font-family: ' + MONO + '; font-size: 11px; letter-spacing: .1em; color: #5a5d4c; padding: 4px 0', d)); });
    var first = new Date(cal.y, cal.m, 1).getDay(), days = new Date(cal.y, cal.m + 1, 0).getDate();
    for (var i = 0; i < first; i++) grid.appendChild(el('span', ''));
    for (var d = 1; d <= days; d++) (function (d) {
      var v = ymd(cal.y, cal.m, d), on = v === sel, blocked = isEnd ? v <= other : v >= other;
      var st = 'height: 40px; border-radius: 4px; font: ' + (on ? 600 : 500) + ' 15px Inter, sans-serif; transition: background-color .2s ease, color .2s ease; ';
      st += on ? 'background: ' + OLIVE + '; color: ' + SAND + '; box-shadow: inset 0 0 0 1px rgba(31,36,26,0.25)' : blocked ? 'color: rgba(31,36,26,0.28); cursor: default' : v === today ? 'box-shadow: inset 0 0 0 1.5px #b8963e' : v === other ? 'box-shadow: inset 0 0 0 1px ' + OLIVE + '; color: ' + OLIVE : '';
      var b = calButton(String(d), fmtDate(v) + (v === today ? ', today' : ''), st, function () { if (blocked) return; var patch = {}; patch[isEnd ? 'discharge' : 'enlist'] = v; saveProfile(patch); });
      b.setAttribute('data-day', v); b.setAttribute('aria-pressed', on ? 'true' : 'false'); if (blocked) b.setAttribute('aria-disabled', 'true');
      grid.appendChild(b);
    })(d);
    sheet.appendChild(grid);
    var r = service(p);
    sheet.appendChild(el('p', 'margin: 12px 0 0; font-family: ' + MONO + '; font-size: 12px; letter-spacing: .06em; color: #4e5144', isEnd ? (r && r.left > 0 ? 'D-' + r.left + ' · ' + r.total + ' days of service' : 'Pick the day your service ends') : (r ? r.served + ' of ' + r.total + ' days served' : 'Pick the day you enlisted')));
    wrap.appendChild(sheet);
  }

  /* ---------- draft moment ---------- */
  var DRAFT = { kind: 'My unit', text: "Late dinner with my squad after drills. We couldn't stop laughing.", who: ['Pvt. Kim', 'Cpl. Park', 'Pvt. Lee'], felt: 18, word: 'laughing', photo: null };
  function draft() { var d = store.get('draft', {}); var out = {}; for (var k in DRAFT) out[k] = (d[k] === undefined ? DRAFT[k] : d[k]); return out; }
  function saveDraft(patch) { var d = draft(); for (var k in patch) d[k] = patch[k]; store.set('draft', d); renderDraft(); }
  function renderDraft() {
    var d = draft();
    bind('who', d.who.length ? d.who.map(shortName).join(', ') : 'Nobody tagged');
    var kind = d.kind === 'My unit' ? 'Unit' : d.kind;
    bind('draftLabel', kind + ' · ' + titleOf(d.text).toLowerCase());
    bind('photoNote', d.photo != null ? '1 photo attached ✓' : 'Add a photo (optional)');
    var f;
    if ((f = $('#what')) && document.activeElement !== f) f.value = d.text;
    if ((f = $('#felt')) && document.activeElement !== f) f.value = d.felt;
    if ((f = $('#word')) && document.activeElement !== f) f.value = d.word;
    $$('input[name="who"]').forEach(function (c) { c.checked = d.who.indexOf(c.value) !== -1; styleCheckRow(c); });
  }
  function styleCheckRow(c) {
    var row = c.closest('label'); if (!row) return;
    row.style.borderColor = c.checked ? BRASS : BORDER;
    row.style.background = c.checked ? 'rgba(184,150,62,0.15)' : 'transparent';
  }

  /* ---------- saved moments ---------- */
  function moments() { return store.get('moments', []); }
  function todays() { var k = todayKey(); return moments().filter(function (m) { return m.day === k; }); }
  function keepMoment() {
    var d = draft(), now = new Date();
    var mins = [35, 48, 62, 85, 110, 140][Math.floor(Math.random() * 6)];
    var start = new Date(now.getTime() - mins * 6e4);
    var m = { id: 'm' + now.getTime(), day: todayKey(), title: titleOf(d.text), text: d.text, kind: d.kind, word: (d.word || '').trim() || '—',
      felt: +d.felt, who: d.who, photo: d.photo, start: start.toISOString(), end: now.toISOString(), mins: mins };
    var list = moments(); list.push(m); store.set('moments', list);
    store.set('current', m.id); store.set('draft', {});
  }
  function timeRange(m) { var a = new Date(m.start), b = new Date(m.end); return dayLabel(b) + ' · ' + clock(a) + ' – ' + clock(b); }
  function renderCounts() {
    var n = todays().length, quiet = store.get('quiet', '') === todayKey();
    bind('homePill', quiet ? 'Kairos is quiet today · tap to turn it back on' : 'You saved ' + plural(1 + n, 'moment') + ' today');
    bind('sealedCount', plural(1 + n, 'moment').toUpperCase() + ' INSIDE');
    bind('unsealCount', String(2 + n));
    bind('weekCount', plural(5 + moments().length, 'moment') + ' kept');
    var last = moments().slice(-1)[0];
    if (last) { bind('sealTitle', last.title + '.'); bind('sealWord', '“' + last.word + '”'); } else { unbind('sealTitle'); unbind('sealWord'); }
  }
  function renderTonight() {
    var list = $('#momentsList'); if (!list) return;
    var mine = todays(), total = 205;
    Array.prototype.forEach.call(list.children, function (c) { c.style.flexShrink = '0'; });
    mine.forEach(function (m) { total += m.mins; });
    var slots = $$('[data-slot]', list), show = mine.slice(-slots.length);
    slots.forEach(function (a, i) {
      var m = show[i];
      if (!m) { a.style.display = 'none'; a.removeAttribute('data-mid'); return; }
      var sp = a.children;
      sp[0].textContent = timeRange(m) + ' · NEW';
      sp[1].textContent = m.title;
      sp[2].textContent = '“' + m.word + '” · felt like ' + feltLabel(m.felt) + ', was ' + duration(m.mins);
      a.style.background = 'rgba(184,150,62,0.16)'; a.style.boxShadow = 'inset 0 0 0 1px rgba(212,178,106,0.45)';
      var fresh = a.getAttribute('data-mid') !== m.id;
      a.setAttribute('data-mid', m.id); a.style.display = 'flex';
      if (fresh && i === show.length - 1) list.scrollTop = list.scrollHeight;
    });
    bind('totalAway', duration(total));
  }
  var DKEYS = ['dTime', 'dTitle', 'dWord', 'dText', 'dFeltT', 'dActualT'];
  function renderDetail() {
    if (!$('[data-bind="dTitle"]')) return;
    var id = store.get('detail', null);
    var m = moments().filter(function (x) { return x.id === id; })[0];
    if (!m) { DKEYS.forEach(unbind); bindWidth('dFeltW', null); bindWidth('dActualW', null); $$('[data-show="dPhoto"]').forEach(function (e) { e.style.display = ''; }); return; }
    var b = new Date(m.end), a = new Date(m.start);
    bind('dTime', dayLabel(b) + ' · ' + clock(a) + ' – ' + clock(b));
    bind('dTitle', m.title); bind('dWord', '“' + m.word + '”'); bind('dText', m.text);
    bind('dFeltT', feltLabel(m.felt)); bindWidth('dFeltW', Math.max(6, m.felt));
    bind('dActualT', duration(m.mins)); bindWidth('dActualW', Math.min(100, Math.round(m.mins / 150 * 100)));
    $$('[data-show="dPhoto"]').forEach(function (e) { e.style.display = m.photo != null ? '' : 'none'; });
  }

  /* ---------- selections (chips, rank, badge color, photos) ---------- */
  function paint(group, btn, on) {
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (group === 'badge') { btn.style.boxShadow = on ? '0 0 0 3px ' + SAND + ', 0 0 0 5px ' + INK : '0 0 0 1px ' + BORDER; return; }
    if (group === 'photo') { btn.style.border = on ? '3px solid ' + BRASS : '1px solid ' + BORDER; return; }
    btn.style.background = on ? BRASS : 'transparent';
    btn.style.borderColor = on ? BRASS : BORDER;
  }
  function selectionDefaults(group) {
    if (group === 'rank') return [profile().rank];
    if (group === 'badge') return [profile().badge];
    if (group === 'it-was') return [draft().kind];
    if (group === 'photo') { var pk = store.get('photoPick', null), p = pk == null ? draft().photo : pk; return p == null ? [] : [String(p)]; }
    return store.get('sel.' + group, []);
  }
  function onSelect(group, values) {
    if (group === 'rank') saveProfile({ rank: values[0] || 'Pvt.' });
    else if (group === 'badge') saveProfile({ badge: values[0] || '#4c5a2e' });
    else if (group === 'it-was') saveDraft({ kind: values[0] || 'Something else' });
    else if (group === 'photo') store.set('photoPick', values[0] == null ? null : +values[0]);
    else store.set('sel.' + group, values);
  }
  function renderAskAfter() {
    var v = store.get('sel.ask-me-after', []);
    var short = { 'Time with your unit': 'Unit' };
    bind('askAfter', v.length ? v.map(function (x) { return short[x] || x; }).join(', ') : 'Nothing yet');
  }
  function setupGroups() {
    $$('[data-group]').forEach(function (group) {
      var name = group.getAttribute('data-group'), multi = group.hasAttribute('data-multi');
      var buttons = $$('button[data-value]', group);
      var saved = selectionDefaults(name);
      buttons.forEach(function (b) { paint(name, b, saved.indexOf(b.getAttribute('data-value')) !== -1); });
      buttons.forEach(function (b) {
        if (!once(b, 'g')) return;
        b.addEventListener('click', function () {
          var on = b.getAttribute('aria-pressed') !== 'true';
          if (!multi) buttons.forEach(function (o) { paint(name, o, false); });
          paint(name, b, multi ? on : true);
          var values = buttons.filter(function (o) { return o.getAttribute('aria-pressed') === 'true'; }).map(function (o) { return o.getAttribute('data-value'); });
          onSelect(name, values);
        });
      });
    });
    renderAskAfter();
  }

  /* ---------- squad board: reactions, notes, comments ---------- */
  function setupReactions() {
    $$('[data-react]').forEach(function (b) {
      if (!b.__r) {
        var m = b.textContent.match(/^(.*?)(?:\s·\s(\d+))?$/), box = b.parentElement && b.parentElement.parentElement;
        b.__r = { label: m[1], base: +(m[2] || 0), key: 'react.' + m[1] + '.' + (box ? box.textContent : '').replace(/\s+/g, ' ').slice(0, 48) };
        b.addEventListener('click', function () { store.set(b.__r.key, !store.get(b.__r.key, false)); drawReact(b); });
      }
      drawReact(b);
    });
  }
  function drawReact(b) {
    var on = !!store.get(b.__r.key, false), n = b.__r.base + (on ? 1 : 0), t = n ? b.__r.label + ' · ' + n : b.__r.label;
    if (b.textContent !== t) b.textContent = t;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.style.background = on ? BRASS : 'transparent';
    b.style.borderColor = on ? BRASS : BORDER;
  }
  function renderBoard() {
    var posts = $('#posts'); if (!posts) return;
    $$('[data-k-added]', posts).forEach(function (n) { n.parentNode.removeChild(n); });
    var p = profile(), who = ((p.rank.replace('.', '')) + '. ' + ((p.name || '').trim().split(/\s+/).slice(-1)[0] || 'Me')).toUpperCase();
    store.get('notes', []).slice().reverse().forEach(function (n) {
      var c = el('div', 'display: flex; flex-direction: column; gap: 8px; padding: 14px; border-radius: 8px; background: rgba(184,150,62,0.16); box-shadow: inset 0 0 0 1px rgba(184,150,62,0.45)');
      c.appendChild(el('span', "font-family: 'IBM Plex Mono', monospace; font-size: 12px; letter-spacing: .08em; color: #5a5d4c", who + ' (YOU) · TONIGHT'));
      c.appendChild(el('span', 'font-size: 15px; font-weight: 600', n.about));
      c.appendChild(el('span', 'font-size: 14px; line-height: 1.45', n.text));
      c.setAttribute('data-k-added', '1');
      posts.insertBefore(c, posts.firstChild);
    });
    Object.keys(THREADS).forEach(function (id) { bind('cc.' + id, plural(THREADS[id].seeds.length + myComments(id).length, 'comment')); });
  }
  /* Every post on the board opens the same thread screen, filled in for that post. */
  var THREADS = {
    kim: { to: 'Kim', head: 'PVT. KIM · SUN, NOV 15 · 1:00 – 3:00 AM', title: 'Night watch', meta: '“endless” · felt like forever · was 2 h', reacts: 'Same · 3   Salute · 2',
      text: 'I counted seconds in my head the whole time and thought an hour had passed, but it was only 20 minutes.',
      seeds: [['CPL. PARK', 'I had the 3–5 shift right after. Same exact feeling.'], ['PVT. LEE', 'At least the stars were out.'], ['YOU', 'Hang in there. Dinner Friday?']] },
    park: { to: 'Park', head: 'CPL. PARK · SUN, NOV 15 · 6:10 – 7:35 PM', title: 'Late dinner with the squad', meta: '“loud” · felt like a long while · was 1 h 25 min', reacts: 'You were there too',
      text: 'Whole squad at one table for once. I kept checking who was missing, and nobody was.',
      seeds: [['PVT. KIM', 'Best table we have had all month.'], ['PVT. LEE', 'Park laughed so hard he dropped his tray.']] },
    lee: { to: 'Lee', head: 'PVT. LEE · SUN, NOV 15 · 8:10 – 8:50 PM', title: 'Call home', meta: '“home” · felt like a blink · was 40 min', reacts: 'Miss that · 4',
      text: 'Mom picked up on the first ring. Forty minutes went by like five, and I forgot half of what I wanted to say.',
      seeds: [['CPL. PARK', 'Tell her the squad says hi.']] }
  };
  function threadId() { var t = store.get('thread', 'kim'); return THREADS[t] ? t : 'kim'; }
  function myComments(id) { return store.get('comments.' + id, []); }
  function bubble(who, text) {
    var mine = who === 'YOU';
    var d = el('div', 'flex: none; display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; border-radius: 8px; max-width: 86%; background: ' + (mine ? 'rgba(184,150,62,0.18); align-self: flex-end' : 'rgba(31,36,26,0.06)'));
    d.appendChild(el('span', "font-family: 'IBM Plex Mono', monospace; font-size: 11px; letter-spacing: .08em; color: #5a5d4c", who));
    d.appendChild(el('span', 'font-size: 15px; line-height: 1.4', text));
    d.setAttribute('data-k-added', '1');
    return d;
  }
  function renderComments() {
    var box = $('#comments'); if (!box) return;
    var id = threadId(), t = THREADS[id], mine = myComments(id);
    bind('tHead', t.head); bind('tTitle', t.title); bind('tMeta', t.meta); bind('tText', t.text); bind('tReacts', t.reacts);
    var r = $('#reply'); if (r) r.setAttribute('placeholder', 'Write to ' + t.to + '…');
    var sig = id + ':' + mine.length;
    if (box.__sig === sig) return;
    var grew = box.__sig != null && box.__sig.split(':')[0] === id;
    box.__sig = sig;
    $$('[data-seed]', box).forEach(function (n) { n.style.display = id === 'kim' ? 'flex' : 'none'; });
    $$('[data-k-added]', box).forEach(function (n) { n.parentNode.removeChild(n); });
    if (id !== 'kim') t.seeds.forEach(function (c) { box.appendChild(bubble(c[0], c[1])); });
    mine.forEach(function (c) { box.appendChild(bubble('YOU', c)); });
    box.scrollTop = grew ? box.scrollHeight : 0;
  }

  /* ---------- buttons that do something before (or instead of) navigating ---------- */
  function setupActions() {
    $$('[data-action]').forEach(function (a) {
      if (!once(a, 'a')) return;
      a.addEventListener('click', function () {
        var act = a.getAttribute('data-action');
        if (act === 'keep-moment') keepMoment();
        else if (act === 'let-go') store.set('draft', {});
        else if (act === 'attach-photo') { var pick = store.get('photoPick', null); saveDraft({ photo: pick == null ? 1 : pick }); }
        else if (act === 'quiet') store.set('quiet', todayKey());
        else if (act === 'unquiet') store.set('quiet', '');
        else if (act === 'post-note') {
          var f = $('#squadnote'), t = f ? f.value.trim() : '';
          if (t) { var n = store.get('notes', []); n.push({ text: t, about: 'Re: Late dinner with the squad' }); store.set('notes', n); }
        } else if (act === 'send-comment') {
          var r = $('#reply'), txt = r ? r.value.trim() : '';
          if (!txt) { if (r) r.focus(); return; }
          var key = 'comments.' + threadId(), c = store.get(key, []); c.push(txt); store.set(key, c);
          r.value = '';
        } else if (act === 'find-code') { var fc = $('#fcode'); if (fc) { fc.__tried = true; renderCode(); if (fc.value.length < 8) fc.focus(); } }
        else if (act === 'fill-code') { var fk = $('#fcode'); if (fk) { fk.value = fk.value === KIM_CODE ? '' : KIM_CODE; fk.__tried = false; renderCode(); } }
        else if (act === 'add-friend') store.set('friend.kim', !store.get('friend.kim', false));
        else if (act === 'reset') store.clear();
      });
    });
    $$('#reply').forEach(function (r) {
      if (!once(r, 'e')) return;
      r.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var b = $('[data-action="send-comment"]'); if (b) b.click(); } });
    });
  }

  /* ---------- form fields ---------- */
  function setupFields() {
    var on = function (id, ev, fn) { var f = $('#' + id); if (f && once(f, 'f' + ev)) f.addEventListener(ev, function () { fn(f); }); };
    on('pname', 'input', function (f) { saveProfile({ name: f.value }); });
    on('punit', 'input', function (f) { saveProfile({ unit: f.value }); });
    $$('[data-date]').forEach(function (b) { if (once(b, 'dt')) b.addEventListener('click', function () { openCalendar(b.getAttribute('data-date')); }); });
    on('showd', 'change', function (f) { saveProfile({ showD: f.checked }); });
    on('what', 'input', function (f) { saveDraft({ text: f.value }); });
    on('felt', 'input', function (f) { saveDraft({ felt: +f.value }); });
    on('word', 'input', function (f) { saveDraft({ word: f.value }); });
    on('noask', 'change', function (f) { store.set('noask', f.checked); });
    var noask = $('#noask'); if (noask) noask.checked = store.get('noask', true);
    var note = $('#squadnote'); if (note && note.__o == null) note.__o = note.value;
    $$('input[name="who"]').forEach(function (c) {
      if (!once(c, 'w')) return;
      c.addEventListener('change', function () {
        styleCheckRow(c);
        saveDraft({ who: $$('input[name="who"]').filter(function (x) { return x.checked; }).map(function (x) { return x.value; }) });
      });
    });
    var radios = $$('input[name="hours"]');
    var hours = store.get('hours', null) || (radios[0] ? radios[0].value : 'Evening hand-out');
    var paintRows = function () { radios.forEach(function (x) { var l = x.closest('label'); if (l) { l.style.borderColor = x.checked ? BRASS : BORDER; l.style.background = x.checked ? 'rgba(184,150,62,0.15)' : 'transparent'; } }); };
    radios.forEach(function (r) {
      r.checked = r.value === hours;
      if (once(r, 'h')) r.addEventListener('change', function () { if (r.checked) store.set('hours', r.value); radios.forEach(function (x) { x.checked = x === r; }); paintRows(); });
    });
    paintRows();
    bind('phoneHours', hours.split(' · ')[0]);
    $$('[data-cycle]').forEach(function (b) {
      var key = 'cycle.' + b.getAttribute('data-cycle'), opts = b.getAttribute('data-options').split('|'), out = $('[data-cycle-value]', b);
      if (out.__o == null) out.__o = out.textContent;
      var cur = store.get(key, out.__o);
      if (out.textContent !== cur) out.textContent = cur;
      if (once(b, 'c')) b.addEventListener('click', function () { var i = (opts.indexOf(out.textContent) + 1) % opts.length; out.textContent = opts[i]; store.set(key, opts[i]); });
    });
  }

  function addResetLink() {
    var nav = $('.demo-nav'); if (!nav || !once(nav, 'n')) return;
    var a = el('a', null, 'Reset demo'); a.href = 'index.html'; a.setAttribute('data-action', 'reset');
    nav.appendChild(a);
  }

  /* ---------- add a squadmate by code ---------- */
  var KIM_CODE = 'R4T8W2KZ';
  function myCode() {
    var c = store.get('myCode', null);
    if (!c) { var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c = ''; for (var i = 0; i < 8; i++) c += abc.charAt(Math.floor(Math.random() * abc.length)); store.set('myCode', c); }
    return c;
  }
  function renderCode() {
    var f = $('#fcode'); if (!f) return;
    bind('myCode', myCode());
    var clean = f.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (f.value !== clean) f.value = clean;
    var found = clean === KIM_CODE, miss = !found && (clean.length === 8 || !!f.__tried);
    var r = $('#fresult'), m = $('#fmiss');
    if (r) r.style.display = found ? 'flex' : 'none';
    if (m) { m.style.display = miss ? 'block' : 'none'; m.textContent = clean.length < 8 ? 'A code has 8 letters and numbers.' : 'No squadmate has that code. Check it and try again.'; }
    var b = $('[data-action="add-friend"]'), added = !!store.get('friend.kim', false);
    if (b) { b.textContent = added ? 'Added to your squad ✓ (tap to undo)' : 'Add to my squad'; b.setAttribute('aria-pressed', added ? 'true' : 'false'); b.style.background = added ? BRASS : 'transparent'; b.style.borderColor = added ? BRASS : '#d4b26a'; b.style.color = added ? '#1f241a' : '#e6dfc8'; }
    if (once(f, 'q')) {
      f.addEventListener('input', function () { f.__tried = false; renderCode(); });
      f.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); f.__tried = true; renderCode(); } });
    }
  }

  /* ---------- Back returns to the screen you came from ---------- */
  function stem(href) { var m = /([A-Za-z]+)\.(?:dc\.)?html/.exec(href || ''); return m ? (m[1] === 'index' ? 'Welcome' : m[1]) : null; }
  function screenOf(node) { var s = node.closest ? node.closest('[data-screen]') : null; return s ? s.getAttribute('data-screen') : null; }
  function renderBack() {
    $$('a[data-return]').forEach(function (a) {
      if (a.__h == null) a.__h = a.getAttribute('href');
      var here = screenOf(a), from = here ? store.get('from.' + here, null) : null, href = a.__h;
      if (from && from !== here) href = a.__h.replace(/[A-Za-z]+(\.(?:dc\.)?html)/, function (_, ext) { return (from === 'Welcome' && ext === '.html' ? 'index' : from) + ext; });
      if (a.getAttribute('href') !== href) a.setAttribute('href', href);
    });
  }
  function noteNavigation(a) {
    if (a.hasAttribute('data-return')) return;
    var here = screenOf(a), to = stem(a.getAttribute('href'));
    if (here && to && to !== here) store.set('from.' + to, here);
  }

  /* Draws every screen that is on the page from what is stored, and wires anything not wired yet. Safe to call again and again. */
  function refresh() {
    if (typeof document === 'undefined' || !document.body) return;
    addResetLink();
    $$('[data-default]').forEach(function (f) { if (once(f, 'v')) f.value = f.getAttribute('data-default'); });
    renderProfile();
    renderDraft();
    renderCounts();
    renderTonight();
    renderDetail();
    renderBoard();
    renderComments();
    setupGroups();
    setupReactions();
    setupFields();
    setupActions();
    renderCode();
    renderBack();
    if (once(document, 'd')) {
      document.addEventListener('click', function (e) {
        var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (a) noteNavigation(a);
        if (a && a.hasAttribute('data-thread')) store.set('thread', a.getAttribute('data-thread'));
        if (a && /(^|\/)Detail\./.test(a.getAttribute('href') || '')) store.set('detail', a.getAttribute('data-mid') || null);
        setTimeout(refresh, 40); setTimeout(refresh, 400);
      }, true);
    }
  }
  G.__kairosBoot = function () { refresh(); setTimeout(refresh, 60); setTimeout(refresh, 600); };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', G.__kairosBoot); else G.__kairosBoot();
  }
})();
