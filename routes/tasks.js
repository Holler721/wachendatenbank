'use strict';
/* Routen: tasks */
module.exports = function (ctx) {
  return async function (req, res, url, p, method) {
    const { addNote, can, db, dispName, logAct, need, newId, rankOf, readBody, save, send, str, taskOut, taskSweep, userKey } = ctx;
    let m;
    if (p === '/api/tasks' && method === 'GET') {
      const me = need(req, 'viewer'); taskSweep();
      const ids = Object.keys(db.tasks), isOwner = me.role === 'owner';
      const mine = ids.filter(function (i) { return db.tasks[i].to === me.name; }).map(function (i) { return taskOut(i, db.tasks[i], false); })
        .filter(function (t) { return t.st === 'open' || Date.now() - t.doneTs < 7 * 86400000; }).sort(function (a, b) { return (a.st === 'open' ? 0 : 1) - (b.st === 'open' ? 0 : 1) || (a.due || 9e15) - (b.due || 9e15); });
      const mayAssign = can(me, 'tasks');
      const given = mayAssign ? ids.filter(function (i) { return isOwner || db.tasks[i].by === me.name; }).map(function (i) { return taskOut(i, db.tasks[i], true); })
        .sort(function (a, b) { return b.ts - a.ts; }).slice(0, 200) : [];
      const people = !mayAssign ? [] : Object.keys(db.users).map(function (k) { return db.users[k]; }).filter(function (u) { return !u.ris && !u.blocked && (isOwner || (rankOf(u.role) <= rankOf(me.role))); })
        .map(function (u) { return { name: u.name, display: dispName(u), sid: u.sid || '' }; }).sort(function (a, b) { return a.display.localeCompare(b.display, 'de'); });
      return send(res, 200, { mine: mine, given: given, people: people, can: mayAssign, notes: Array.isArray(db.notes[me.name]) ? db.notes[me.name] : [] });
    }
    if (p === '/api/tasks' && method === 'POST') {
      const me = need(req, 'tasks'), b = await readBody(req);
      const ti = str(b.ti, 120).trim(), text = str(b.text, 2000).trim();
      if (!ti) return send(res, 400, { error: 'Bitte einen Titel für die Aufgabe angeben.' });
      const to = (Array.isArray(b.to) ? b.to : [b.to]).map(function (x) { return userKey(str(x, 60)); }).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
      if (!to.length) return send(res, 400, { error: 'Bitte mindestens ein Konto auswählen.' });
      if (to.length > 30) return send(res, 400, { error: 'Höchstens 30 Konten auf einmal.' });
      let due = 0;
      if (b.due) { due = Math.round(Number(b.due)); if (!isFinite(due) || due < Date.now() + 30000 || due > Date.now() + 365 * 86400000) return send(res, 400, { error: 'Die Frist muss in der Zukunft liegen (höchstens ein Jahr).' }); }
      for (const k of to) {
        const u = db.users[k];
        if (!u || u.ris || u.blocked) return send(res, 400, { error: 'Dieses Konto kann keine Aufgabe erhalten.' });
        if (me.role !== 'owner' && rankOf(u.role) > rankOf(me.role)) return send(res, 403, { error: 'Du kannst keine Aufgaben an höhere Ränge vergeben.' });
      }
      if (Object.keys(db.tasks).length + to.length > 2000) return send(res, 400, { error: 'Zu viele Aufgaben. Bitte alte löschen.' });
      to.forEach(function (k) {
        db.tasks[newId()] = { ti: ti, text: text, to: k, by: me.name, byName: dispName(me), due: due, ts: Date.now(), st: 'open' };
        logAct(me, 'Aufgabe zugewiesen', dispName(db.users[k]) + ': ' + ti);
      });
      save();
      return send(res, 200, { ok: true, n: to.length });
    }
    const tm = /^\/api\/tasks\/([a-f0-9]{6,20})(?:\/(done))?$/.exec(p);
    if (tm) {
      const me = need(req, 'viewer'), t = db.tasks[tm[1]];
      if (!t) return send(res, 404, { error: 'Aufgabe nicht gefunden.' });
      if (tm[2] === 'done' && method === 'POST') {
        if (t.to !== me.name) return send(res, 403, { error: 'Das ist nicht deine Aufgabe.' });
        if (t.st === 'done') return send(res, 200, { ok: true });
        const b = await readBody(req);
        t.st = 'done'; t.doneTs = Date.now(); t.reply = str(b.reply, 500).trim();
        addNote(t.by, { kind: 'done', tid: tm[1], ti: t.ti, to: t.to, toName: dispName(me), late: !!t.late, reply: t.reply });
        logAct(me, 'Aufgabe erledigt', t.ti); save();
        return send(res, 200, { ok: true });
      }
      if (!tm[2] && method === 'DELETE') {
        if (t.by !== me.name && me.role !== 'owner') return send(res, 403, { error: 'Nur wer die Aufgabe erstellt hat (oder die Schatten Leitung) kann sie löschen.' });
        delete db.tasks[tm[1]]; logAct(me, 'Aufgabe gelöscht', t.ti); save();
        return send(res, 200, { ok: true });
      }
    }
    if (p === '/api/notes/ack' && method === 'POST') {
      const me = need(req, 'viewer'), b = await readBody(req), ids = Array.isArray(b.ids) ? b.ids.map(String) : [];
      if (Array.isArray(db.notes[me.name])) { db.notes[me.name] = db.notes[me.name].filter(function (n) { return ids.indexOf(n.id) < 0; }); save(); }
      return send(res, 200, { ok: true });
    }
  };
};
