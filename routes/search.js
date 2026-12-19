'use strict';
/* Routen: search */
module.exports = function (ctx) {
  return async function (req, res, url, p, method) {
    const { guardOut, can, canRead, canSee, db, dispName, need, send } = ctx;
    let m;
    if (p === '/api/search' && method === 'GET') {
      const su = need(req, 'viewer');
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 60);
      if (q.length < 2 || su.ris) return send(res, 200, { list: [] });
      const out = [], per = {};
      const snip = function (t) { t = String(t || ''); const i = t.toLowerCase().indexOf(q); if (i < 0) return ''; const a = Math.max(0, i - 30); return (a ? '… ' : '') + t.slice(a, i + q.length + 50).replace(/\s+/g, ' ') + (t.length > i + q.length + 50 ? ' …' : ''); };
      const add = function (k, id, ti, sub, fields, extra) {
        if ((per[k] || 0) >= 8) return;
        let hit = String(ti).toLowerCase().indexOf(q) >= 0, sn = '';
        if (!hit) for (let i = 0; i < fields.length; i++) { sn = snip(fields[i]); if (sn) { hit = true; break; } }
        if (!hit) return; per[k] = (per[k] || 0) + 1;
        out.push(Object.assign({ k: k, id: id, ti: ti, sub: sub, sn: sn }, extra || {}));
      };
      const fx = function (arr) { return (Array.isArray(arr) ? arr : []).map(function (x) { return x && (x.k + ' ' + x.v); }); };
      Object.keys(db.persons).forEach(function (id) {
        const x = db.persons[id]; if (!canSee(su, x)) return;
        const fl = (Array.isArray(x.files) ? x.files : []).filter(function (f) { return canSee(su, f); });
        add('person', id, x.n, x.r + ' · ' + x.s, [x.note, x.sp, x.look, x.l].concat(fx(x.extra), fl.map(function (f) { return f.title + ' ' + f.text; })));
      });
      Object.keys(db.reports).forEach(function (id) {
        const x = db.reports[id]; if (!canRead(su, x.cls)) return;
        const fl = (Array.isArray(x.files) ? x.files : []).filter(function (f) { return canSee(su, f); });
        add('report', id, x.ti, x.t + ' · ' + x.cls, [x.body].concat(fx(x.extra), fl.map(function (f) { return f.title + ' ' + f.text; })));
      });
      Object.keys(db.ops).forEach(function (id) { const x = db.ops[id]; if (canSee(su, x)) add('op', id, x.n, 'Operation · ' + (x.loc || ''), [x.loc, x.c]); });
      Object.keys(db.orders).forEach(function (id) { const x = db.orders[id]; add('order', id, x.ti, 'Auftrag · ' + (x.target || ''), [x.target, x.why, x.desc]); });
      Object.keys(db.archive.powers).forEach(function (id) { const x = db.archive.powers[id]; add('archive', id, x.n, 'Machtfähigkeit', [x.desc]); });
      Object.keys(db.archive.tasks).forEach(function (id) { const x = db.archive.tasks[id]; add('archive', id, x.ti, 'Prüfung', [x.desc]); });
      if (can(su, 'guards')) Object.keys(db.users).forEach(function (k) {
        const x = db.users[k]; if (!x || guardOut(x)) return; const g = db.guards[k] || {};
        add('guard', k, dispName(x), 'Wachen Register · Wächter ID ' + (x.sid || ''), [x.sid, g.note].concat((g.exams || []).map(function (e) { return e.ti + ' ' + e.note; }), (g.events || []).map(function (e) { return e.kind + ' ' + e.ti + ' ' + e.note; })));
      });
      return send(res, 200, { list: out.slice(0, 48) });
    }
    /* RIS Kooperation: Berichtsaustausch zwischen Wächtern und RIS */
  };
};
