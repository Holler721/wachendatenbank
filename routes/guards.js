'use strict';
/* Routen: guards */
module.exports = function (ctx) {
  return async function (req, res, url, p, method) {
    const { guardOut, FORUM_THREAD, MAIN, RC_ST, TRASH_TTL, bump, canForum, canRecruit, canRecruitReview, db, dispName, forumLib, forumQueue, isObj, logAct, need, newId, rankOf, readBody, send, str, trash, trashPut } = ctx;
    let m;
    const isRat = function (x) { return /^ratsmitglied(er)?$/.test(String(x.groupLabel || (db.roles[x.role] || {}).label || '').trim().toLowerCase()); };
    // Ausbilder: Spektral Rat, Leitung und ernannte Wächter – nicht Mace Windu (unantastbar) und nicht die Gruppe „Ratsmitglied“
    const isTrainer = function (x) { return !!x && !x.ris && !x.blocked && !x.untouchable && x.name !== MAIN && !isRat(x) && (x.role === 'editor' || x.role === 'owner' || !!(db.guards[x.name] && db.guards[x.name].trainer)); };
    const trainerRef = function (k) { const x = db.users[k]; return x ? { key: k, display: dispName(x), sid: x.sid || '' } : null; };
    const GEV = ['Beförderung', 'Verwarnung', 'Suspendierung', 'Degradierung', 'Lob', 'Sonstiges'];
    /* Wachen Register: Personalakten der angemeldeten Konten mit Prüfungen, Beförderungen/Verwarnungen und Ausbildern */
    if (p === '/api/guards' && method === 'GET') {
      const gu = need(req, 'guards');
      const list = Object.keys(db.users).map(function (k) { return db.users[k]; }).filter(function (x) { return x && !guardOut(x); }).map(function (x) {
        const g = db.guards[x.name] || {};
        return { key: x.name, display: dispName(x), sid: x.sid || '', label: x.groupLabel || (db.roles[x.role] || {}).label || x.role, rank: rankOf(x.role), created: x.created || '', blocked: !!x.blocked, expires: x.expires || 0, inv: !!x.inv, seen: x.seen || 0, trainer: !!g.trainer, note: g.note || '',
          exams: (Array.isArray(g.exams) ? g.exams : []).map(function (e) { return Object.assign({}, e, { trainer: e.tr ? trainerRef(e.tr) : null }); }),
          events: Array.isArray(g.events) ? g.events : [] };
      }).sort(function (a, b) { return b.rank - a.rank || a.display.localeCompare(b.display, 'de'); });
      const cnt = {}; Object.keys(db.guards).forEach(function (k) { ((db.guards[k] || {}).exams || []).forEach(function (e) { if (e.tr) cnt[e.tr] = (cnt[e.tr] || 0) + 1; }); });
      const trainers = Object.keys(db.users).map(function (k) { return db.users[k]; }).filter(isTrainer).map(function (x) { return { key: x.name, display: dispName(x), sid: x.sid || '', rank: rankOf(x.role), label: x.groupLabel || (db.roles[x.role] || {}).label || x.role, n: cnt[x.name] || 0 }; }).sort(function (a, b) { return b.rank - a.rank || a.display.localeCompare(b.display, 'de'); });
      const exams = Object.keys(db.archive.tasks).map(function (id) { return { id: id, ti: db.archive.tasks[id].ti }; }).sort(function (a, b) { return a.ti.localeCompare(b.ti, 'de'); });
      return send(res, 200, { list: list, exams: exams, trainers: trainers, kinds: GEV, me: gu.name });
    }
    m = /^\/api\/guards\/([^\/]{1,80})(?:\/(exams|events)(?:\/([a-f0-9]{6,20}))?)?$/.exec(p);
    if (m) {
      const gu = need(req, 'guards'), key = decodeURIComponent(m[1]), tu = db.users[key], col = m[2] || '';
      if (!tu || guardOut(tu)) return send(res, 404, { error: 'Dieses Konto hat keine Akte im Wachen Register.' });
      if (!isObj(db.guards[key])) db.guards[key] = {};
      const g = db.guards[key]; if (!Array.isArray(g.exams)) g.exams = []; if (!Array.isArray(g.events)) g.events = [];
      if (!col && method === 'PATCH') {
        const b = await readBody(req);
        if ('note' in b) { g.note = str(b.note, 4000); logAct(gu, 'Wachen Register: Notiz geändert', dispName(tu)); }
        if ('trainer' in b) { g.trainer = !!b.trainer; logAct(gu, g.trainer ? 'Wachen Register: Ausbilder ernannt' : 'Wachen Register: Ausbilder entzogen', dispName(tu)); }
        bump(); return send(res, 200, { ok: true });
      }
      if (col) {
        const bad = function (msg) { const e = new Error(msg); e.status = 400; throw e; };
        const day = function (v) { v = str(v, 10); return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) ? v : new Date().toISOString().slice(0, 10); };
        const clean = async function () {
          const b = await readBody(req);
          if (col === 'exams') {
            let ti = str(b.ti, 120), ex = typeof b.ex === 'string' ? b.ex : '';
            if (ex) { const a = db.archive.tasks[ex]; if (!a) bad('Diese Prüfung gibt es im Archiv nicht.'); ti = a.ti; } else ex = '';
            if (!ti) bad('Bitte eine Prüfung wählen oder einen Namen eingeben.');
            const tr = typeof b.tr === 'string' && b.tr && db.users[b.tr] && isTrainer(db.users[b.tr]) ? b.tr : '';
            if (b.tr && !tr) bad('Dieses Konto ist kein Ausbilder.');
            return { ex: ex, ti: ti, tr: tr, date: day(b.date), note: str(b.note, 1000) };
          }
          const kind = GEV.indexOf(b.kind) >= 0 ? b.kind : bad('Bitte eine Art wählen.');
          const ti = str(b.ti, 120);
          if (!ti && kind === 'Sonstiges') bad('Bitte einen Titel angeben.');
          return { kind: kind, ti: ti, from: str(b.from, 60), to: str(b.to, 60), date: day(b.date), note: str(b.note, 1000) };
        };
        const arr = g[col], one = col === 'exams' ? 'Prüfung' : 'Eintrag', max = col === 'exams' ? 100 : 200;
        const nm = function (o) { return col === 'exams' ? o.ti : o.kind + (o.ti ? ': ' + o.ti : ''); };
        if (!m[3] && method === 'POST') {
          if (arr.length >= max) return send(res, 400, { error: 'Zu viele Einträge bei diesem Konto.' });
          const o = await clean(); o.id = newId(); o.by = dispName(gu); o.bk = gu.name; o.ts = Date.now();
          arr.push(o); logAct(gu, 'Wachen Register: ' + one + ' angehängt', dispName(tu) + ' · ' + nm(o));
          let fpost = null;
          if (col === 'exams') fpost = forumQueue('exam', { rank: tu.groupLabel || (db.roles[tu.role] || {}).label || tu.role, name: dispName(tu), ti: o.ti }, gu);
          else if (o.kind === 'Beförderung' || o.kind === 'Verwarnung') {
            const rk = tu.groupLabel || (db.roles[tu.role] || {}).label || tu.role;
            const why = [o.ti, o.note].filter(Boolean).join('\n');
            fpost = forumQueue(o.kind === 'Beförderung' ? 'promo' : 'warn', { rank: rk, name: dispName(tu), from: o.from, to: o.to, reason: why }, gu);
          }
          bump();
          return send(res, 200, { ok: true, id: o.id, forum: fpost && canForum(gu) ? { id: fpost.id, ti: fpost.ti, html: fpost.html, thread: FORUM_THREAD } : undefined });
        }
        const cur = arr.filter(function (x) { return x.id === m[3]; })[0];
        if (!cur) return send(res, 404, { error: one + ' nicht gefunden.' });
        if (method === 'PATCH') { Object.assign(cur, await clean(), { edited: Date.now() }); logAct(gu, 'Wachen Register: ' + one + ' geändert', dispName(tu) + ' · ' + nm(cur)); bump(); return send(res, 200, { ok: true }); }
        if (method === 'DELETE') { g[col] = arr.filter(function (x) { return x !== cur; }); logAct(gu, 'Wachen Register: ' + one + ' entfernt', dispName(tu) + ' · ' + nm(cur)); const undo = trashPut(gu, one + ' „' + nm(cur) + '“ (' + dispName(tu) + ')', function () { if (!db.users[tu.name]) return 'Das Konto gibt es nicht mehr.'; const gg = db.guards[tu.name] || (db.guards[tu.name] = {}); if (!Array.isArray(gg[col])) gg[col] = []; gg[col].push(cur); gg[col].sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); }); }); bump(); return send(res, 200, { ok: true, undo: undo }); }
      }
    }
    m = /^\/api\/undo\/([a-f0-9]{6,20})$/.exec(p);
    if (m && method === 'POST') {
      const uu = need(req, 'viewer');
      const i = trash.findIndex(function (x) { return x.id === m[1]; });
      if (i < 0 || Date.now() - trash[i].ts > TRASH_TTL) return send(res, 404, { error: 'Das kann nicht mehr rückgängig gemacht werden.' });
      const t = trash[i];
      if (t.bk !== uu.name) return send(res, 403, { error: 'Nur wer gelöscht hat, kann das rückgängig machen.' });
      const err = t.restore();
      if (err) return send(res, 409, { error: err });
      trash.splice(i, 1);
      logAct(uu, 'Löschen rückgängig gemacht', t.label); bump();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/forum-tpl' && method === 'GET') {
      need(req, 'config');
      return send(res, 200, { placeholders: forumLib.PLACEHOLDERS, kinds: forumLib.KINDS.map(function (k) { const c = db.forum.tpl[k]; return { kind: k, label: forumLib.LABELS[k], def: forumLib.DEFAULTS[k], tpl: c || forumLib.DEFAULTS[k], custom: !!c }; }) });
    }
    m = /^\/api\/forum-tpl\/(join|leave|exam|promo|warn)(?:\/(preview))?$/.exec(p);
    if (m) {
      const tu = need(req, 'config'), kind = m[1];
      const b = await readBody(req);
      const txt = typeof b.tpl === 'string' ? b.tpl.slice(0, 20000) : '';
      if (m[2] && method === 'POST') return send(res, 200, { html: forumLib.render(kind, forumLib.SAMPLE, txt.trim() ? { [kind]: txt } : null) });
      if (method === 'PUT') {
        if (!txt.trim() || txt === forumLib.DEFAULTS[kind]) { delete db.forum.tpl[kind]; logAct(tu, 'Forum-Vorlage zurückgesetzt', forumLib.LABELS[kind]); }
        else { db.forum.tpl[kind] = txt; logAct(tu, 'Forum-Vorlage geändert', forumLib.LABELS[kind]); }
        bump();
        return send(res, 200, { ok: true, custom: !!db.forum.tpl[kind] });
      }
    }
    if (p === '/api/forum' && method === 'GET') {
      const fg = need(req, 'guards'); if (!canForum(fg)) return send(res, 403, { error: 'Forenbeiträge sehen nur Ausbilder.' });
      return send(res, 200, { list: db.forum.posts.slice().reverse().slice(0, 100), thread: FORUM_THREAD });
    }
    m = /^\/api\/forum\/([a-f0-9]{6,20})$/.exec(p);
    if (m) {
      const fu = need(req, 'guards'); if (!canForum(fu)) return send(res, 403, { error: 'Forenbeiträge sehen nur Ausbilder.' });
      const fp = db.forum.posts.filter(function (x) { return x.id === m[1]; })[0];
      if (!fp) return send(res, 404, { error: 'Beitrag nicht gefunden.' });
      if (method === 'PATCH') {
        const b = await readBody(req);
        fp.status = b.status === 'gepostet' ? 'gepostet' : (b.status === 'bearbeitung' ? 'bearbeitung' : 'offen');
        fp.url = /^https?:\/\//.test(String(b.url || '')) ? String(b.url).slice(0, 500) : (fp.status === 'gepostet' ? (fp.url || '') : '');
        logAct(fu, 'Forenbeitrag ' + (fp.status === 'gepostet' ? 'als gepostet markiert' : fp.status === 'bearbeitung' ? 'in Arbeit gesetzt' : 'wieder geöffnet'), fp.ti); bump();
        return send(res, 200, { ok: true });
      }
      if (method === 'DELETE') { db.forum.posts = db.forum.posts.filter(function (x) { return x !== fp; }); logAct(fu, 'Forenbeitrag verworfen', fp.ti); const undo = trashPut(fu, 'Forenbeitrag „' + fp.ti + '“', function () { db.forum.posts.push(fp); db.forum.posts.sort(function (a, b) { return a.ts - b.ts; }); }); bump(); return send(res, 200, { ok: true, undo: undo }); }
    }
    /* Rekrutierungs-Vorschläge */
    if (p === '/api/recruits' || /^\/api\/recruits\/[a-f0-9]{6,20}$/.test(p)) {
      const ru = need(req, 'viewer');
      if (!canRecruit(ru)) return send(res, 403, { error: 'Rekrutierungs-Vorschläge sind für RIS-Konten nicht verfügbar.' });
      const rev = canRecruitReview(ru);
      const out = function (x) { return Object.assign({}, x, { by: x.by, mine: x.bk === ru.name }); };
      if (p === '/api/recruits' && method === 'GET') {
        const list = db.recruits.filter(function (x) { return rev || x.bk === ru.name; }).slice().reverse().map(out);
        return send(res, 200, { list: list, review: rev });
      }
      if (p === '/api/recruits' && method === 'POST') {
        const b = await readBody(req);
        const name = str(b.name, 80), why = str(b.why, 1500);
        if (!name || !why) return send(res, 400, { error: 'Name des Jedi und Begründung müssen ausgefüllt sein.' });
        if (db.recruits.length >= 500) return send(res, 400, { error: 'Zu viele Vorschläge. Bitte zuerst alte löschen.' });
        const o = { id: newId(), name: name, rank: str(b.rank, 80), why: why, st: 'offen', note: '', by: dispName(ru), bk: ru.name, ts: Date.now() };
        db.recruits.push(o); logAct(ru, 'Rekrutierungs-Vorschlag abgegeben', name); bump();
        return send(res, 200, { ok: true, id: o.id });
      }
      const rm = /^\/api\/recruits\/([a-f0-9]{6,20})$/.exec(p);
      const cur = rm && db.recruits.filter(function (x) { return x.id === rm[1]; })[0];
      if (!cur || (!rev && cur.bk !== ru.name)) return send(res, 404, { error: 'Vorschlag nicht gefunden.' });
      if (method === 'PATCH') {
        const b = await readBody(req);
        if (rev) {
          if (b.st !== undefined) { if (RC_ST.indexOf(b.st) < 0) return send(res, 400, { error: 'Ungültiger Status.' }); cur.st = b.st; cur.dec = dispName(ru); cur.dts = Date.now(); }
          if (b.note !== undefined) cur.note = str(b.note, 500);
        }
        if (cur.bk === ru.name && cur.st === 'offen') {
          if (b.name !== undefined) { const n = str(b.name, 80); if (!n) return send(res, 400, { error: 'Name fehlt.' }); cur.name = n; }
          if (b.rank !== undefined) cur.rank = str(b.rank, 80);
          if (b.why !== undefined) { const w = str(b.why, 1500); if (!w) return send(res, 400, { error: 'Begründung fehlt.' }); cur.why = w; }
        }
        logAct(ru, 'Rekrutierungs-Vorschlag geändert', cur.name + (b.st !== undefined ? ' → ' + cur.st : '')); bump();
        return send(res, 200, { ok: true });
      }
      if (method === 'DELETE') {
        if (!rev && cur.st !== 'offen') return send(res, 403, { error: 'Bearbeitete Vorschläge können nur das Wachen Register löschen.' });
        db.recruits = db.recruits.filter(function (x) { return x !== cur; }); logAct(ru, 'Rekrutierungs-Vorschlag gelöscht', cur.name);
        const undo = trashPut(ru, 'Vorschlag „' + cur.name + '“', function () { db.recruits.push(cur); db.recruits.sort(function (a, b) { return a.ts - b.ts; }); }); bump();
        return send(res, 200, { ok: true, undo: undo });
      }
    }
    /* Globale Suche */
  };
};
