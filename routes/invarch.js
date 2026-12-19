'use strict';
/* Routen: invarch */
module.exports = function (ctx) {
  return async function (req, res, url, p, method) {
    const { ARC_SPEC, INV_SPEC, authorId, bump, can, canSee, cleanArc, cleanInv, db, dispName, logAct, need, needInv, newId, readBody, send } = ctx;
    let m;
    if (p === '/api/inv' && method === 'GET') {
      needInv(req);
      const out = {};
      Object.keys(INV_SPEC).forEach(function (k) {
        out[k] = Object.keys(db.inv[k]).map(function (id) { const x = db.inv[k][id]; return Object.assign({ id: id }, x, { by: authorId(x.bk, x.by) }); }).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
      });
      return send(res, 200, out);
    }
    m = /^\/api\/inv\/(covers|informants|talks)(?:\/([a-f0-9]{6,20}))?$/.exec(p);
    if (m) {
      const iu = needInv(req), kind = m[1], one = INV_SPEC[kind].one;
      if (!m[2] && method === 'POST') {
        if (Object.keys(db.inv[kind]).length >= 500) return send(res, 400, { error: 'Zu viele Einträge.' });
        const o = cleanInv(kind, await readBody(req));
        const id = newId();
        Object.assign(o, { ts: Date.now(), by: dispName(iu), bk: iu.name });
        db.inv[kind][id] = o;
        logAct(iu, 'Ermittler: ' + one + ' angelegt', ''); // bewusst ohne Inhalt: Logs sehen auch Konten ohne Ermittler-Freigabe
        bump();
        return send(res, 200, { ok: true, id: id });
      }
      const cur = m[2] ? db.inv[kind][m[2]] : null;
      if (m[2] && !cur) return send(res, 404, { error: one + ' nicht gefunden.' });
      if (cur && (method === 'PATCH' || method === 'DELETE')) {
        if (cur.bk !== iu.name && !can(iu, 'others')) return send(res, 403, { error: 'Fremde Einträge ändern nur Konten mit dem Recht „Fremde Inhalte“.' });
        if (method === 'PATCH') {
          Object.assign(cur, cleanInv(kind, await readBody(req)), { edited: Date.now() });
          logAct(iu, 'Ermittler: ' + one + ' geändert', ''); bump();
          return send(res, 200, { ok: true });
        }
        delete db.inv[kind][m[2]];
        logAct(iu, 'Ermittler: ' + one + ' gelöscht', ''); bump();
        return send(res, 200, { ok: true });
      }
    }
    /* Archiv: Machtfähigkeiten und Prüfungen */
    if (p === '/api/archive' && method === 'GET') {
      const au = need(req, 'viewer');
      const out = { write: can(au, 'archive'), others: can(au, 'others') };
      Object.keys(ARC_SPEC).forEach(function (k) {
        out[k] = Object.keys(db.archive[k]).map(function (id) {
          const it = Object.assign({ id: id }, db.archive[k][id]);
          if (Array.isArray(it.leaders)) it.leaders = it.leaders.map(function (l) { // aktuellen Namen verwenden, sonst den gespeicherten
            const cur = l.t === 'p' ? db.persons[l.id] : db.users[l.id];
            return { t: l.t, id: l.id, n: cur ? (l.t === 'p' ? cur.n : dispName(cur)) : l.n, gone: !cur };
          });
          return it;
        }).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
      });
      if (out.write) out.cand = {
        persons: Object.keys(db.persons).filter(function (id) { return canSee(au, db.persons[id]); }).map(function (id) { return { t: 'p', id: id, n: db.persons[id].n }; }).sort(function (a, b) { return String(a.n).localeCompare(String(b.n), 'de'); }),
        users: Object.keys(db.users).map(function (id) { return { t: 'u', id: id, n: dispName(db.users[id]) }; }).sort(function (a, b) { return String(a.n).localeCompare(String(b.n), 'de'); })
      };
      return send(res, 200, out);
    }
    m = /^\/api\/archive\/(powers|tasks)(?:\/([a-f0-9]{6,20}))?$/.exec(p);
    if (m) {
      const au = need(req, 'archive'), kind = m[1], one = ARC_SPEC[kind].one, tkey = kind === 'powers' ? 'n' : 'ti';
      if (!m[2] && method === 'POST') {
        if (Object.keys(db.archive[kind]).length >= 300) return send(res, 400, { error: 'Zu viele Einträge.' });
        const o = cleanArc(kind, await readBody(req), au), id = newId();
        Object.assign(o, { ts: Date.now(), by: dispName(au), bk: au.name });
        db.archive[kind][id] = o;
        logAct(au, 'Archiv: ' + one + ' angelegt', o[tkey]); bump();
        return send(res, 200, { ok: true, id: id });
      }
      const cur = m[2] ? db.archive[kind][m[2]] : null;
      if (m[2] && !cur) return send(res, 404, { error: one + ' nicht gefunden.' });
      if (cur && (method === 'PATCH' || method === 'DELETE')) {
        if (cur.bk !== au.name && !can(au, 'others')) return send(res, 403, { error: 'Fremde Einträge ändern nur Konten mit dem Recht „Fremde Inhalte“.' });
        if (method === 'PATCH') {
          Object.assign(cur, cleanArc(kind, await readBody(req), au), { edited: Date.now() });
          logAct(au, 'Archiv: ' + one + ' geändert', cur[tkey]); bump();
          return send(res, 200, { ok: true });
        }
        logAct(au, 'Archiv: ' + one + ' gelöscht', cur[tkey]);
        delete db.archive[kind][m[2]]; bump();
        return send(res, 200, { ok: true });
      }
    }

  };
};
