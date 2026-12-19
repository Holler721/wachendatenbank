'use strict';
/* Routen: ris */
module.exports = function (ctx) {
  return async function (req, res, url, p, method) {
    const { authorId, baseUrl, bump, can, canDecl, canRead, canSee, checkPw, db, dispName, fail, limited, logAct, need, newId, readBody, send, shareDecl, str, trashPut } = ctx;
    let m;
    const wnoS = function (id) {
      const s = String(id || 'x'); let a = 2166136261, b = 5381, o = '';
      for (let r = 0; r < 9; r++) { for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i) ^ r, 16777619) >>> 0; b = (Math.imul(b, 33) ^ (s.charCodeAt(i) + a)) >>> 0; } o += ((a ^ b) >>> 0).toString(36).slice(-1); }
      return 'WA-' + o.toUpperCase();
    };
    const attOut = function (l) { return (l || []).map(function (a) { return a.k === 'person' ? Object.assign({}, a, { ti: 'Akte: ' + wnoS(a.src) }) : a; }); };
    const risFilesText = function (u, par, skip) {
      const fl = (Array.isArray(par.files) ? par.files : []).filter(function (f) { return canSee(u, f) && !(skip && skip.indexOf(f.id) >= 0); });
      if (!fl.length) return '';
      return '\n\n— EINTRÄGE —\n' + fl.map(function (f) { return '\n[' + (f.title || 'Eintrag') + '] ' + authorId(f.by, f.byName) + '\n' + (f.text || ''); }).join('\n');
    };
    const risSnap = function (u, x) { // Kopie einer Akte (Person) oder eines Berichts von der Website, mit den Rechten des Schreibenden
      const bad = function (m) { const e = new Error(m); e.status = 400; throw e; };
      const id = x && typeof x.src === 'string' ? x.src : '';
      let a;
      const skip = Array.isArray(x && x.skip) ? x.skip.filter(function (v) { return typeof v === 'string'; }).slice(0, 200) : [];
      if (x && x.k === 'person') {
        const q = db.persons[id];
        if (!q || !canSee(u, q)) bad('Eine gewählte Akte existiert nicht (mehr) oder ist für dich nicht sichtbar.');
        const L = ['Rang: ' + q.r, 'Status: ' + q.s, 'Gefahrenlevel: ' + q.p + ' %'];
        if (q.sp) L.push('Spezies: ' + q.sp);
        if (q.l) L.push('Letzter Ort: ' + q.l);
        if (q.seen) L.push('Zuletzt gesehen: ' + q.seen);
        if (q.look) L.push('Aussehen: ' + q.look);
        if (q.note) L.push('Notiz: ' + q.note);
        (Array.isArray(q.extra) ? q.extra : []).forEach(function (e) { L.push(e.k + ': ' + e.v); });
        a = { k: 'person', ti: 'Akte: ' + wnoS(id), sub: q.r + ' · ' + q.s, text: L.join('\n') + risFilesText(u, q, skip) };
      } else if (x && x.k === 'report') {
        const q = db.reports[id];
        if (!q || !canRead(u, q.cls)) bad('Ein gewählter Bericht existiert nicht (mehr) oder ist für dich nicht lesbar.');
        a = { k: 'report', ti: 'Bericht: ' + q.ti, sub: q.t + ' · ' + q.cls, text: (q.body || '') + risFilesText(u, q, skip) };
      } else bad('Ungültiger Anhang.');
      a.text = a.text.slice(0, 30000); a.src = id; a.id = newId(); a.ts = Date.now();
      return a;
    };
    const risAtt = function (u, b, cur) { // Anhänge aus der Anfrage: {id} behält vorhandene, {k, src} kopiert neu
      if (!('att' in b)) return null;
      if (!Array.isArray(b.att) || b.att.length > 10) { const e = new Error('Höchstens 10 Anhänge.'); e.status = 400; throw e; }
      const old = {}; ((cur && cur.att) || []).forEach(function (a) { old[a.id] = a; });
      const seen = {};
      return b.att.map(function (x) {
        if (x && typeof x.id === 'string' && old[x.id]) return old[x.id];
        const a = risSnap(u, x);
        return a;
      }).filter(function (a) { const key = a.k + a.src; if (seen[key]) return false; seen[key] = 1; return true; });
    };
    const RIS_BOARDS = { wachen: 'Berichts Austausch Wachen', ris: 'Berichts Austausch RIS' };
    const risSide = function (u) { return u.ris ? 'ris' : (can(u, 'ris') ? 'intern' : null); };
    const risWrite = function (u, board) { return board === 'ris' ? !!u.ris : (!u.ris && can(u, 'ris')); };
    if (p === '/api/ris' && method === 'GET') {
      const ru = need(req, 'viewer'), side = risSide(ru);
      if (!side) return send(res, 403, { error: 'Dafür fehlen dir die Rechte.' });
      const out = { side: side, write: { wachen: risWrite(ru, 'wachen'), ris: risWrite(ru, 'ris') }, others: side === 'intern' && can(ru, 'others') };
      Object.keys(RIS_BOARDS).forEach(function (k) {
        out[k] = Object.keys(db.ris[k]).map(function (id) { const x = db.ris[k][id]; return Object.assign({ id: id }, x, { by: authorId(x.bk, x.by), att: attOut(x.att) }); }).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
      });
      out.req = Object.keys(db.ris.req).map(function (id) {
        const x = db.ris.req[id];
        return { id: id, ti: x.ti, kind: x.kind, text: x.text, ts: x.ts, st: x.st, side: x.side, by: authorId(x.bk, x.by), mine: x.bk === ru.name, mineSide: x.side === side, edited: x.edited || 0,
          replies: (x.replies || []).map(function (r) { return { id: r.id, text: r.text, ts: r.ts, side: r.side, by: authorId(r.bk, r.by), st: r.st || '', att: attOut(r.att) }; }) };
      }).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
      out.decl = Object.keys(db.ris.decl).map(function (id) {
        const x = db.ris.decl[id], e = db.declass[x.tok];
        return { id: id, ti: x.ti, note: x.note || '', ts: x.ts, by: authorId(x.bk, x.by), link: baseUrl(req) + '/d/' + x.tok, pw: x.pw, mine: x.bk === ru.name, st: !e ? 'revoked' : (e.ts === x.dts ? 'ok' : 'changed') };
      }).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
      if (out.write.wachen) out.src = {
        persons: Object.keys(db.persons).filter(function (id) { return canSee(ru, db.persons[id]); }).map(function (id) { return { id: id, n: db.persons[id].n, files: (db.persons[id].files || []).filter(function (f) { return canSee(ru, f); }).map(function (f) { return { id: f.id, t: f.title || 'Eintrag' }; }) }; }).sort(function (a, b) { return String(a.n).localeCompare(String(b.n), 'de'); }),
        reports: Object.keys(db.reports).filter(function (id) { return canRead(ru, db.reports[id].cls); }).map(function (id) { return { id: id, n: db.reports[id].ti, t: db.reports[id].t, files: (db.reports[id].files || []).filter(function (f) { return canSee(ru, f); }).map(function (f) { return { id: f.id, t: f.title || 'Eintrag' }; }) }; }).sort(function (a, b) { return String(a.n).localeCompare(String(b.n), 'de'); })
      };
      return send(res, 200, out);
    }
    m = /^\/api\/ris\/decl(?:\/([a-f0-9]{6,20}))?$/.exec(p);
    if (m) {
      const ru = need(req, 'viewer');
      if (!risSide(ru)) return send(res, 403, { error: 'Dafür fehlen dir die Rechte.' });
      if (!m[1] && method === 'POST') {
        if (!risWrite(ru, 'wachen') || !canDecl(ru)) return send(res, 403, { error: 'Dafür brauchst du die Freigabe zum Deklassifizieren und Zugriff auf die RIS Kooperation.' });
        const b = await readBody(req), tok = String(b.token || ''), e = /^[a-f0-9]{30}$/.test(tok) ? db.declass[tok] : null;
        if (!e) return send(res, 404, { error: 'Diese Deklassifizierung gibt es nicht (mehr).' });
        if (limited('rd:' + ru.name, 10)) return send(res, 429, { error: 'Zu viele Versuche. Bitte warte etwas.' });
        if (typeof b.password !== 'string' || !checkPw(b.password, e.hash)) { fail('rd:' + ru.name); return send(res, 400, { error: 'Das Passwort passt nicht zu dieser Deklassifizierung.' }); }
        if (Object.keys(db.ris.decl).length >= 500) return send(res, 400, { error: 'Zu viele gesendete Deklassifizierungen. Bitte alte löschen.' });
        const id = shareDecl(ru, tok, b.password, str(b.note, 500).trim());
        return send(res, 200, { ok: true, id: id });
      }
      const cur = m[1] ? db.ris.decl[m[1]] : null;
      if (!cur) return send(res, 404, { error: 'Eintrag nicht gefunden.' });
      if (method === 'DELETE') {
        if (!(cur.bk === ru.name || ru.role === 'owner')) return send(res, 403, { error: 'Nur wer die Deklassifizierung gesendet hat (oder die Schatten Leitung) kann den Eintrag löschen.' });
        logAct(ru, 'RIS: gesendete Deklassifizierung entfernt', cur.ti); delete db.ris.decl[m[1]]; bump();
        return send(res, 200, { ok: true });
      }
    }
    m = /^\/api\/ris\/req(?:\/([a-f0-9]{6,20})(?:\/(reply))?)?$/.exec(p);
    if (m) {
      const ru = need(req, 'viewer'), side = risSide(ru);
      if (!side) return send(res, 403, { error: 'Dafür fehlen dir die Rechte.' });
      const sname = function (s) { return s === 'ris' ? 'RIS' : 'Wächter'; };
      if (!m[1] && method === 'POST') {
        const b = await readBody(req), ti = str(b.ti, 120).trim(), text = str(b.text, 4000).trim();
        const kind = b.kind === 'info' ? 'info' : 'akte';
        if (!ti || !text) return send(res, 400, { error: 'Betreff und Beschreibung der Anfrage müssen ausgefüllt sein.' });
        if (Object.keys(db.ris.req).length >= 1000) return send(res, 400, { error: 'Zu viele Anfragen. Bitte alte löschen.' });
        const id = newId();
        db.ris.req[id] = { ti: ti, kind: kind, text: text, side: side, st: 'open', ts: Date.now(), by: dispName(ru), bk: ru.name, replies: [] };
        logAct(ru, 'RIS: Anfrage gestellt', sname(side) + ' · ' + (kind === 'info' ? 'Information' : 'Akte') + ': ' + ti); bump();
        return send(res, 200, { ok: true, id: id });
      }
      const cur = m[1] ? db.ris.req[m[1]] : null;
      if (!cur) return send(res, 404, { error: 'Anfrage nicht gefunden.' });
      if (m[2] === 'reply' && method === 'POST') {
        const b = await readBody(req), text = str(b.text, 4000).trim(), isReq = cur.side === side;
        let st = '';
        if (b.st) {
          st = String(b.st);
          if (isReq ? ['open', 'closed'].indexOf(st) < 0 : ['answered', 'declined'].indexOf(st) < 0) return send(res, 400, { error: 'Dieser Status ist für dich nicht möglich.' });
        }
        if (cur.st === 'closed' && st !== 'open') return send(res, 400, { error: 'Die Anfrage ist geschlossen. Nur wer sie gestellt hat, kann sie wieder öffnen.' });
        if (cur.st === 'closed' && !isReq) return send(res, 403, { error: 'Die Anfrage ist geschlossen.' });
        let att = null;
        if (side === 'intern' && 'att' in b) att = risAtt(ru, b, null);
        if (!text && !(att && att.length) && !st) return send(res, 400, { error: 'Bitte eine Antwort schreiben.' });
        if ((cur.replies || []).length >= 100) return send(res, 400, { error: 'Zu viele Antworten in dieser Anfrage.' });
        const r = { id: newId(), text: text, ts: Date.now(), side: side, by: dispName(ru), bk: ru.name };
        if (st) r.st = st;
        if (att && att.length) r.att = att;
        (cur.replies = cur.replies || []).push(r);
        if (st) cur.st = st;
        logAct(ru, 'RIS: Anfrage beantwortet', sname(side) + ' · ' + cur.ti + (st ? ' (' + st + ')' : '')); bump();
        return send(res, 200, { ok: true });
      }
      if (!m[2] && method === 'DELETE') {
        if (!(cur.bk === ru.name || ru.role === 'owner')) return send(res, 403, { error: 'Nur wer die Anfrage gestellt hat (oder die Schatten Leitung) kann sie löschen.' });
        logAct(ru, 'RIS: Anfrage gelöscht', cur.ti); delete db.ris.req[m[1]]; bump();
        return send(res, 200, { ok: true });
      }
    }
    m = /^\/api\/ris\/(wachen|ris)(?:\/([a-f0-9]{6,20}))?$/.exec(p);
    if (m) {
      const ru = need(req, 'viewer'), board = m[1], bname = RIS_BOARDS[board];
      if (!risSide(ru)) return send(res, 403, { error: 'Dafür fehlen dir die Rechte.' });
      const clean = function (b, cur) {
        if (!b || typeof b !== 'object') { const e = new Error('Ungültige Daten.'); e.status = 400; throw e; }
        const o = { ti: str(b.ti, 120), ref: str(b.ref, 60), text: str(b.text, 8000) };
        if (board === 'wachen') { const at = risAtt(ru, b, cur); if (at) o.att = at; }
        if (board === 'ris') { o.lvl = str(b.lvl, 3).replace(/\D/g, '') || '1'; o.rank = str(b.rank, 40); o.place = str(b.place, 60); o.staff = str(b.staff, 300); o.units = str(b.units, 200); }
        const natt = (o.att || (cur && cur.att) || []).length;
        if (!o.ti) { const e = new Error('Der Titel fehlt.'); e.status = 400; throw e; }
        if (!o.text && !natt) { const e = new Error('Der Berichtstext fehlt (oder hänge eine Akte bzw. einen Bericht an).'); e.status = 400; throw e; }
        return o;
      };
      if (!m[2] && method === 'POST') {
        if (!risWrite(ru, board)) return send(res, 403, { error: 'In „' + bname + '“ darf dein Konto nicht schreiben.' });
        if (Object.keys(db.ris[board]).length >= 1000) return send(res, 400, { error: 'Zu viele Berichte.' });
        const o = clean(await readBody(req), null), id = newId();
        Object.assign(o, { ts: Date.now(), by: dispName(ru), bk: ru.name });
        db.ris[board][id] = o;
        logAct(ru, 'RIS: Bericht angelegt', bname + ': ' + o.ti + (o.att && o.att.length ? ' (' + o.att.length + ' Anhänge von der Website)' : '')); bump();
        return send(res, 200, { ok: true, id: id });
      }
      const cur = m[2] ? db.ris[board][m[2]] : null;
      if (m[2] && !cur) return send(res, 404, { error: 'Bericht nicht gefunden.' });
      if (cur && (method === 'PATCH' || method === 'DELETE')) {
        if (!risWrite(ru, board)) return send(res, 403, { error: board === 'ris' ? '„' + bname + '“ bearbeiten nur RIS-Konten.' : '„' + bname + '“ bearbeiten nur Konten der Wächter-Seite mit dem Recht „RIS Kooperation“.' });
        if (method === 'PATCH') {
          Object.assign(cur, clean(await readBody(req), cur), { edited: Date.now() });
          logAct(ru, 'RIS: Bericht geändert', bname + ': ' + cur.ti); bump();
          return send(res, 200, { ok: true });
        }
        logAct(ru, 'RIS: Bericht gelöscht', bname + ': ' + cur.ti);
        delete db.ris[board][m[2]]; const rk = m[2]; const undo = trashPut(ru, 'RIS-Bericht „' + cur.ti + '“', function () { if (db.ris[board][rk]) return 'Nicht möglich.'; db.ris[board][rk] = cur; }); bump();
        return send(res, 200, { ok: true, undo: undo });
      }
    }
  };
};
