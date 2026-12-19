'use strict';
/* Routen: content */
module.exports = function (ctx) {
  return async function (req, res, url, p, method) {
    const { BUILTIN, DOC_TYPES, FORUM_THREAD, HIST_LBL, LOG_MAX, MAIN, OP_PHASES, PERMS, PERM_LBL, RANK_OWNER, REMOTE, SESSION_MS, authorId, bump, can, canAssign, canDecl, canForum, canOversee, canRead, canSee, checkPw, cleanConfig, cleanDisplay, cleanGroups, cleanMap, cleanOp, cleanPerson, cleanPrefs, cleanRank, cleanReport, cleanSid, cleanUntil, crypto, dKind, db, declassOf, dispName, dropFileDeclass, forumQueue, fullDate, genPassword, genSid, hashPw, histPush, histVal, isObj, logAct, makeToken, need, newId, permsSubset, personDText, publicUser, rankOf, readBody, remoteOk, rolePerms, rolesList, save, send, setCookie, shareDecl, snapP, str, trashPut, untilTxt, userKey, validPassword, wiaLead, wiaList, wiaMember } = ctx;
    let m;
    if (p === '/api/persons' && method === 'POST') {
      const cu0 = need(req, 'persons');
      if (Object.keys(db.persons).length >= 2000) return send(res, 400, { error: 'Das Register ist voll.' });
      const o = cleanPerson(await readBody(req), false);
      o.ts = Date.now();
      const id = newId();
      db.persons[id] = o; logAct(cu0, 'Person angelegt', o.n + ' (' + o.r + ', ' + o.s + ')'); bump();
      return send(res, 200, { id: id });
    }
    const fm = /^\/api\/(persons|reports)\/([A-Za-z0-9_-]{1,40})\/files(?:\/([A-Za-z0-9_-]{1,40}))?$/.exec(p);
    if (fm) {
      const isRep = fm[1] === 'reports';
      const W = isRep ? { perm: 'reports', one: 'Anhang', what: 'Bericht', max: 100 } : { perm: 'files', one: 'Akte', what: 'Person', max: 200 };
      const u = need(req, W.perm);
      const par = isRep ? db.reports[fm[2]] : db.persons[fm[2]];
      if (!par || (isRep ? !canRead(u, par.cls) : !canSee(u, par))) return send(res, 404, { error: W.what + ' nicht gefunden.' });
      const parName = isRep ? par.ti : par.n;
      par.files = Array.isArray(par.files) ? par.files : [];
      const clean = function (b) {
        const text = str(b && b.text, 8000); if (!text) { const e = new Error('Der Text fehlt.'); e.status = 400; throw e; }
        return { title: str(b.title, 120) || W.one, text: text, groups: cleanGroups(b.groups) };
      };
      if (!fm[3] && method === 'POST') {
        if (par.files.length >= W.max) return send(res, 400, { error: 'Zu viele Einträge bei diesem ' + (isRep ? 'Bericht' : 'Eintrag') + '.' });
        const f = Object.assign(clean(await readBody(req)), { id: newId(), ts: Date.now(), by: u.name, byName: dispName(u) });
        par.files.push(f); logAct(u, W.one + ' hinzugefügt', parName + ': ' + f.title); bump();
        return send(res, 200, { id: f.id });
      }
      const f = fm[3] && par.files.filter(function (x) { return x.id === fm[3] && canSee(u, x); })[0];
      if (!f) return send(res, 404, { error: W.one + ' nicht gefunden.' });
      if (f.by !== u.name && !can(u, 'others')) return send(res, 403, { error: 'Fremde Einträge ändern nur Gruppen mit dem Recht „Fremde Inhalte“.' });
      if (method === 'PATCH') { Object.assign(f, clean(await readBody(req)), { edited: Date.now() }); logAct(u, W.one + ' geändert', parName + ': ' + f.title); bump(); return send(res, 200, { ok: true }); }
      if (method === 'DELETE') { dropFileDeclass([f.id]); par.files = par.files.filter(function (x) { return x !== f; }); logAct(u, W.one + ' gelöscht', parName + ': ' + f.title); const undo = trashPut(u, W.one + ' „' + f.title + '“', function () { if (!Array.isArray(par.files) || par.files.indexOf(f) >= 0) return 'Nicht möglich.'; par.files.push(f); par.files.sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); }); }); bump(); return send(res, 200, { ok: true, undo: undo }); }
    }
    if (p === '/api/roles' && method === 'PUT') {
      const ru = need(req, 'groups');
      const b = await readBody(req);
      const bad = function (m) { const e = new Error(m); e.status = 400; throw e; };
      if (!b || !Array.isArray(b.roles) || b.roles.length > 20) bad('Ungültige Gruppen (maximal 20).');
      const out = {}, names = {};
      b.roles.forEach(function (r) {
        if (!r || typeof r !== 'object') bad('Ungültige Gruppe.');
        const label = str(r.label, 30); if (!label) bad('Jede Gruppe braucht einen Namen.');
        if (names[label.toLowerCase()]) bad('„' + label + '“ gibt es doppelt.');
        names[label.toLowerCase()] = 1;
        let key = typeof r.key === 'string' && db.roles[r.key] ? r.key : 'r' + crypto.randomBytes(4).toString('hex');
        if (out[key]) bad('Gruppe doppelt.');
        const perms = {}; PERMS.forEach(function (x) { perms[x] = key === 'owner' ? true : !!(r.perms && r.perms[x]); });
        out[key] = { label: label, perms: perms, rank: key === 'owner' ? RANK_OWNER : cleanRank(r.rank, db.roles[key] ? db.roles[key].rank : 1) };
      });
      Object.keys(db.roles).forEach(function (k) {
        if (out[k]) return;
        if (BUILTIN[k]) bad('Die Grundgruppe „' + db.roles[k].label + '“ kann nicht entfernt werden.');
        const n = Object.keys(db.users).filter(function (x) { return db.users[x].role === k; }).length;
        if (n) bad('Die Gruppe „' + db.roles[k].label + '“ hat noch ' + n + ' Konto/Konten. Weise ihnen zuerst eine andere Gruppe zu.');
      });
      if (ru.role !== 'owner') {
        const mine = rolePerms(ru);
        Object.keys(out).forEach(function (k) {
          const old = db.roles[k];
          const pmChanged = PERMS.some(function (x) { return !!out[k].perms[x] !== !!(old && old.perms[x]); });
          const lblChanged = !old || old.label !== out[k].label || old.rank !== out[k].rank;
          if (lblChanged && (out[k].rank >= rankOf(ru.role) || (old && old.rank >= rankOf(ru.role)))) bad('Du kannst nur Gruppen mit niedrigerem Rang als deinem eigenen (Rang ' + rankOf(ru.role) + ') anlegen oder ändern. „' + out[k].label + '“ ist nicht niedriger.');
          PERMS.forEach(function (x) { if (!!out[k].perms[x] !== !!(old && old.perms[x]) && !mine[x]) bad('Du kannst nur Rechte vergeben oder entziehen, die du selbst hast („' + PERM_LBL[x] + '“ nicht).'); });
          if (old && (pmChanged || lblChanged) && !permsSubset(old.perms, mine)) bad('Die Gruppe „' + old.label + '“ hat mehr Rechte als du und lässt sich nur von der Schatten Leitung ändern.');
        });
        Object.keys(db.roles).forEach(function (k) { if (!out[k] && (db.roles[k].rank >= rankOf(ru.role) || !permsSubset(db.roles[k].perms, mine))) bad('Die Gruppe „' + db.roles[k].label + '“ hat mehr Rechte als du und lässt sich nur von der Schatten Leitung entfernen.'); });
      }
      db.roles = out;
      const fix = function (it) {
        if (!it || !Array.isArray(it.groups) || !it.groups.length) return;
        it.groups = it.groups.filter(function (k) { return !!db.roles[k]; });
        if (!it.groups.length) it.groups = ['owner']; // bleibt eingeschränkt
      };
      Object.keys(db.persons).forEach(function (k) { const x = db.persons[k]; fix(x); (Array.isArray(x.files) ? x.files : []).forEach(fix); });
      Object.keys(db.ops).forEach(function (k) { fix(db.ops[k]); });
      Object.keys(db.reports).forEach(function (k) { (Array.isArray(db.reports[k].files) ? db.reports[k].files : []).forEach(fix); });
      logAct(ru, 'Gruppen und Rechte geändert', Object.keys(out).map(function (k) { const pm = out[k].perms; return out[k].label + ': ' + (PERMS.filter(function (x) { return pm[x]; }).map(function (x) { return PERM_LBL[x]; }).join(', ') || 'keine'); }).join(' | '));
      bump();
      return send(res, 200, { ok: true, roles: rolesList() });
    }
    if (p === '/api/orders' && method === 'POST') {
      const ou = need(req, 'opsStart');
      if (Object.keys(db.orders).length >= 300) return send(res, 400, { error: 'Zu viele Aufträge.' });
      const b = await readBody(req), o = { ti: str(b && b.ti, 120), target: str(b && b.target, 120), why: str(b && b.why, 1000), desc: str(b && b.desc, 4000) };
      if (!o.ti) return send(res, 400, { error: 'Der Titel fehlt.' });
      if (!o.target) return send(res, 400, { error: 'Zielperson / Zielobjekt fehlt.' });
      if (!o.desc) return send(res, 400, { error: 'Die Beschreibung des Auftrags fehlt.' });
      Object.assign(o, { ts: Date.now(), by: dispName(ou), bk: ou.name });
      const id = newId(); db.orders[id] = o; logAct(ou, 'Sonstigen Auftrag erstellt', o.ti + ' (Ziel: ' + o.target + ')'); bump();
      return send(res, 200, { id: id });
    }
    const om2 = /^\/api\/orders\/([A-Za-z0-9_-]{1,40})$/.exec(p);
    if (om2 && (method === 'PATCH' || method === 'DELETE')) {
      const ou = need(req, 'opsStart'), cur = db.orders[om2[1]];
      if (!cur) return send(res, 404, { error: 'Auftrag nicht gefunden.' });
      if (cur.bk !== ou.name && !can(ou, 'others')) return send(res, 403, { error: 'Fremde Aufträge bearbeiten nur Gruppen mit dem Recht „Fremde Inhalte“.' });
      if (method === 'DELETE') { logAct(ou, 'Sonstigen Auftrag beendet', cur.ti); delete db.orders[om2[1]]; bump(); return send(res, 200, { ok: true }); }
      const b = await readBody(req), o = { ti: str(b && b.ti, 120), target: str(b && b.target, 120), why: str(b && b.why, 1000), desc: str(b && b.desc, 4000) };
      if (!o.ti || !o.target || !o.desc) return send(res, 400, { error: 'Titel, Ziel und Beschreibung müssen ausgefüllt sein.' });
      Object.assign(cur, o, { edited: Date.now() }); logAct(ou, 'Sonstigen Auftrag geändert', o.ti); bump();
      return send(res, 200, { ok: true });
    }
    const dcm = /^\/api\/(persons|orders)\/([A-Za-z0-9_-]{1,40})\/docs(?:\/([a-f0-9]{6,20}))?$/.exec(p);
    if (dcm) {
      const isOrd = dcm[1] === 'orders', du = need(req, 'viewer'), cp = (isOrd ? db.orders : db.persons)[dcm[2]];
      if (!cp || (!isOrd && !canSee(du, cp))) return send(res, 404, { error: 'Nicht gefunden.' });
      const b = method === 'DELETE' ? {} : await readBody(req);
      const kind = isOrd ? 'order' : (b.kind === 'kos' ? 'kos' : (b.kind === 'watch' ? 'watch' : (url.searchParams.get('kind') === 'kos' ? 'kos' : (url.searchParams.get('kind') === 'watch' ? 'watch' : ''))));
      if (!kind || (!isOrd && !cp[kind])) return send(res, 400, { error: 'Dieser Auftrag läuft nicht.' });
      if (!wiaMember(cp, kind, du)) return send(res, 403, { error: 'Nur Mitglieder des Auftrags dürfen dokumentieren.' });
      if (!isObj(cp.docs)) cp.docs = {};
      if (!Array.isArray(cp.docs[kind])) cp.docs[kind] = [];
      const arr = cp.docs[kind], nm = isOrd ? cp.ti : cp.n, sidOf = du.sid || dispName(du);
      if (!dcm[3] && method === 'POST') {
        if (arr.length >= 200) return send(res, 400, { error: 'Die Dokumentation ist voll.' });
        const d = { id: newId(), type: DOC_TYPES.indexOf(b.type) >= 0 ? b.type : '', title: str(b.title, 120), text: str(b.text, 4000), ts: Date.now(), by: dispName(du), bk: du.name };
        if (!d.type) return send(res, 400, { error: 'Bitte Gespräch, Protokoll oder Eliminierung wählen.' });
        if (!d.text) return send(res, 400, { error: 'Der Text fehlt.' });
        arr.push(d); logAct(du, 'Auftrag dokumentiert', d.type + ': ' + nm + ' (' + sidOf + ')'); bump();
        return send(res, 200, { id: d.id });
      }
      const cd = arr.filter(function (x) { return x.id === dcm[3]; })[0];
      if (!cd) return send(res, 404, { error: 'Eintrag nicht gefunden.' });
      if (method === 'PATCH') {
        if (cd.bk !== du.name) return send(res, 403, { error: 'Nur der Verfasser ändert seinen Eintrag.' });
        const t = str(b.text, 4000); if (!t) return send(res, 400, { error: 'Der Text fehlt.' });
        cd.text = t; cd.title = str(b.title, 120); cd.edited = Date.now(); logAct(du, 'Dokumentation geändert', cd.type + ': ' + nm); bump();
        return send(res, 200, { ok: true });
      }
      if (method === 'DELETE') {
        if (cd.bk !== du.name && !wiaLead(cp, kind, du)) return send(res, 403, { error: 'Nur der Verfasser oder die Auftragsleitung löscht Einträge.' });
        arr.splice(arr.indexOf(cd), 1); logAct(du, 'Dokumentation gelöscht', cd.type + ': ' + nm); bump();
        return send(res, 200, { ok: true });
      }
    }
    const wm = /^\/api\/(persons|orders)\/([A-Za-z0-9_-]{1,40})\/wia$/.exec(p);
    if (wm && method === 'POST') {
      const isOrd = wm[1] === 'orders';
      const wu = need(req, 'viewer'), b = await readBody(req), cp = (isOrd ? db.orders : db.persons)[wm[2]];
      if (!cp || (!isOrd && !canSee(wu, cp))) return send(res, 404, { error: isOrd ? 'Auftrag nicht gefunden.' : 'Person nicht gefunden.' });
      const kind = isOrd ? 'order' : (b.kind === 'kos' ? 'kos' : (b.kind === 'watch' ? 'watch' : ''));
      if (!kind || (!isOrd && !cp[kind])) return send(res, 400, { error: 'Für diese Person läuft dieser Auftrag nicht.' });
      cp.n = isOrd ? cp.ti : cp.n;
      const list = wiaList(cp, kind), K = kind === 'kos' ? 'KoS' : (kind === 'order' ? 'Sonstiger Auftrag' : 'Beschattung');
      const isOwner = wu.role === 'owner', lead = wiaLead(cp, kind, wu);
      const bySid = function (s) { s = String(s || '').trim().toLowerCase(); return Object.keys(db.users).map(function (k) { return db.users[k]; }).filter(function (u) { return !u.ris && ((u.sid || '').toLowerCase() === s || u.name === s); })[0]; };
      const sidOf = function (u) { return u.sid || dispName(u); };
      if (typeof b.oversee === 'boolean') {
        if (!canOversee(wu)) return send(res, 403, { error: 'Überwachen dürfen nur Spektral Rat und Schatten Leitung.' });
        const ex = list.filter(function (e) { return e.k === wu.name; })[0];
        if (b.oversee) {
          if (ex && !ex.ov) return send(res, 400, { error: 'Du bist schon Mitglied oder hast angefragt. Zieh das zuerst zurück.' });
          if (!ex) { if (list.length >= 30) return send(res, 400, { error: 'Es sind schon genug Konten zugeteilt.' }); list.push({ k: wu.name, st: 'ok', lead: false, ov: true }); logAct(wu, 'Auftrag überwacht', K + ': ' + cp.n + ' (Überwacher ' + sidOf(wu) + ')'); }
        } else if (ex && ex.ov) { list.splice(list.indexOf(ex), 1); logAct(wu, 'Überwachung beendet', K + ': ' + cp.n + ' (' + sidOf(wu) + ')'); }
      } else if (typeof b.assignOver === 'string') { // Schatten Leitung weist Überwacher zu
        if (!isOwner) return send(res, 403, { error: 'Überwacher weist nur die Schatten Leitung zu.' });
        const tu = bySid(b.assignOver); if (!tu || tu.blocked) return send(res, 404, { error: 'Konto nicht gefunden oder gesperrt.' });
        const ex = list.filter(function (e) { return e.k === tu.name; })[0];
        if (ex && !ex.ov) return send(res, 400, { error: 'Dieses Konto ist schon Mitglied des Auftrags.' });
        if (!ex) { if (list.length >= 30) return send(res, 400, { error: 'Es sind schon genug Konten zugeteilt.' }); list.push({ k: tu.name, st: 'ok', lead: false, ov: true }); }
        logAct(wu, 'Überwacher zugewiesen', K + ': ' + cp.n + ' → ' + sidOf(tu));
      } else if (typeof b.assign === 'string') { // Schatten Leitung teilt zu (= Auftragsleitung)
        if (!isOwner) return send(res, 403, { error: 'Konten zuteilen darf nur die Schatten Leitung.' });
        const tu = bySid(b.assign); if (!tu || tu.blocked) return send(res, 404, { error: 'Konto nicht gefunden oder gesperrt.' });
        if (!canSee(tu, cp)) return send(res, 400, { error: 'Dieses Konto darf die Person nicht sehen.' });
        const ex = list.filter(function (e) { return e.k === tu.name; })[0];
        if (ex) { ex.st = 'ok'; ex.lead = true; delete ex.ov; } else { if (list.length >= 30) return send(res, 400, { error: 'Es sind schon genug Konten zugeteilt.' }); list.push({ k: tu.name, st: 'ok', lead: true }); }
        logAct(wu, 'Konto auf Auftrag zugeteilt', K + ': ' + cp.n + ' → ' + sidOf(tu) + ' (Auftragsleitung)');
      } else if (typeof b.accept === 'string') { // Auftragsleitung entscheidet über Anfragen
        if (!lead) return send(res, 403, { error: 'Das entscheidet nur die Auftragsleitung.' });
        const tu = bySid(b.accept), ex = tu && list.filter(function (e) { return e.k === tu.name; })[0];
        if (!ex) return send(res, 404, { error: 'Anfrage nicht gefunden.' });
        if (b.yes === false) {
          if ((ex.lead || ex.ov) && !isOwner) return send(res, 403, { error: 'Die Auftragsleitung und Überwacher entfernt nur die Schatten Leitung.' });
          list.splice(list.indexOf(ex), 1); logAct(wu, ex.st === 'ok' ? 'Konto vom Auftrag entfernt' : 'Auftragsanfrage abgelehnt', K + ': ' + cp.n + ' → ' + sidOf(tu));
        } else { ex.st = 'ok'; logAct(wu, 'Auftragsanfrage akzeptiert', K + ': ' + cp.n + ' → ' + sidOf(tu)); }
      } else if (b.take === false) {
        const ix = list.map(function (e) { return e.k; }).indexOf(wu.name);
        if (ix >= 0) { list.splice(ix, 1); logAct(wu, 'Auftrag abgegeben', K + ': ' + cp.n + ' (' + sidOf(wu) + ')'); }
      } else {
        const ex = list.filter(function (e) { return e.k === wu.name; })[0];
        if (ex && ex.ov) return send(res, 400, { error: 'Du überwachst diesen Auftrag. Beende zuerst die Überwachung.' });
        if (!ex) {
          if (list.length >= 30) return send(res, 400, { error: 'Es haben schon genug Konten den Auftrag angefragt.' });
          list.push({ k: wu.name, st: isOwner ? 'ok' : 'req', lead: false });
          logAct(wu, isOwner ? 'Auftrag übernommen' : 'Auftrag angefragt', K + ': ' + cp.n + ' (' + sidOf(wu) + ')');
        }
      }
      bump();
      return send(res, 200, { ok: true });
    }
    m = /^\/api\/persons\/([A-Za-z0-9_-]{1,40})$/.exec(p);
    if (m) {
      const pu = need(req, method === 'PATCH' ? 'viewer' : 'persons');
      const cur = db.persons[m[1]];
      if (!cur || !canSee(pu, cur)) return send(res, 404, { error: 'Akte nicht gefunden.' });
      if (method === 'PATCH') {
        const rb = await readBody(req);
        if (!can(pu, 'persons')) {
          const only = rb && typeof rb === 'object' && Object.keys(rb).every(function (k) { return ['watch', 'kos', 'watchWhy', 'kosWhy'].indexOf(k) >= 0; });
          if (!can(pu, 'mark') || !only) return send(res, 403, { error: 'Dafür fehlen dir die Rechte (Personen bzw. Beschatten / KoS).' });
        }
        const o = cleanPerson(rb, true);
        const LBL = { n: 'Name', r: 'Rang', s: 'Zugehörigkeit', p: 'Gefahrenlevel', l: 'Ort', note: 'Notiz', watch: 'Beschattung', kos: 'KoS', watchWhy: 'Beschattungs-Auftrag', kosWhy: 'KoS-Auftrag', groups: 'Sichtbarkeit', sp: 'Spezies', look: 'Aussehen', extra: 'Weitere Felder' };
        const ch = [];
        Object.keys(o).forEach(function (k) {
          if (JSON.stringify(o[k]) === JSON.stringify(cur[k])) return;
          if (k === 'r' || k === 's' || k === 'p' || k === 'n' || k === 'l') ch.push(LBL[k] + ': ' + cur[k] + ' → ' + o[k]);
          else if (k === 'watch') ch.push(o.watch ? 'Beschattung gestartet' : 'Beschattung beendet');
          else if (k === 'kos') ch.push(o.kos ? 'KoS (Kill on Sight) gesetzt' : 'KoS aufgehoben');
          else if (LBL[k]) ch.push(LBL[k] + ' geändert');
        });
        const before = cur.n;
        histPush(cur, o, pu, ['watch', 'kos', 'watchWhy', 'kosWhy']);
        Object.assign(cur, o); if (cur.wia) { if (!cur.watch) delete cur.wia.watch; if (!cur.kos) delete cur.wia.kos; }
        if (ch.length) logAct(pu, 'Person geändert', before + ' (' + ch.join(', ') + ')'); bump();
        return send(res, 200, { ok: true });
      }
      if (method === 'DELETE') { logAct(pu, 'Person entfernt', cur.n); { const dt = declassOf('person', m[1]); if (dt) delete db.declass[dt]; dropFileDeclass((Array.isArray(cur.files) ? cur.files : []).map(function (x) { return x.id; })); } delete db.persons[m[1]]; const pid = m[1]; const undo = trashPut(pu, 'Person „' + cur.n + '“', function () { if (db.persons[pid]) return 'Diese Person gibt es schon wieder.'; db.persons[pid] = cur; }); bump(); return send(res, 200, { ok: true, undo: undo }); }
    }
    if (p === '/api/reports' && method === 'POST') {
      const u = need(req, 'reports');
      if (Object.keys(db.reports).length >= 1000) return send(res, 400, { error: 'Das Berichtsarchiv ist voll.' });
      const o = cleanReport(await readBody(req), false);
      if (!canRead(u, o.cls)) return send(res, 403, { error: 'Diese Geheimhaltungsstufe darfst du nicht vergeben.' });
      o.by = u.name; o.byName = dispName(u); o.d = fullDate(); o.ts = Date.now();
      const id = newId();
      db.reports[id] = o; logAct(u, 'Bericht angelegt', o.t + ' · ' + o.cls + ': ' + o.ti); bump();
      return send(res, 200, { id: id });
    }
    const dm = /^\/api\/(reports|persons)\/([A-Za-z0-9_-]{1,40})(?:\/files\/([A-Za-z0-9_-]{1,40}))?\/declassify$/.exec(p);
    if (dm) {
      const isP = dm[1] === 'persons', fid = dm[3] || '', kind = fid ? 'file' : (isP ? 'person' : 'report');
      dm[1] = fid || dm[2];
      const u = need(req, 'viewer');
      const cur0 = fid ? (isP ? db.persons[dm[2]] : db.reports[dm[2]]) : (isP ? db.persons[dm[1]] : db.reports[dm[1]]);
      if (!canDecl(u)) return send(res, 403, { error: 'Dafür brauchst du die Freigabe zum Deklassifizieren (vergibt die Schatten Leitung unter Konten).' });
      if (!cur0 || !(isP ? canSee(u, cur0) : canRead(u, cur0.cls))) return send(res, 404, { error: isP ? 'Akte nicht gefunden.' : 'Bericht nicht gefunden.' });
      /* einheitliche Sicht auf die Quelle: Titel, Text, Zusatzfelder */
      let cur;
      if (fid) {
        const ff = (Array.isArray(cur0.files) ? cur0.files : []).filter(function (x) { return x.id === fid && canSee(u, x); })[0];
        if (!ff) return send(res, 404, { error: 'Eintrag nicht gefunden.' });
        cur = { ti: ff.title, t: isP ? 'Akte' : 'Anhang', d: '', by: ff.by, byName: ff.byName, body: ff.text, extra: [], cls: '' };
      } else cur = isP ? { ti: cur0.n, t: 'Akte', d: '', by: '', byName: '', body: personDText(cur0), extra: cur0.extra, cls: '' } : cur0;
      const old = declassOf(kind, dm[1]);
      if (method === 'GET' && isP && !fid) return send(res, 200, { ti: cur.ti, body: cur.body, extra: Array.isArray(cur.extra) ? cur.extra : [] });
      if (method === 'DELETE') {
        if (!old) return send(res, 404, { error: isP ? 'Diese Akte ist nicht deklassifiziert.' : 'Dieser Bericht ist nicht deklassifiziert.' });
        delete db.declass[old]; logAct(u, 'Deklassifizierung widerrufen', cur.ti); bump();
        return send(res, 200, { ok: true });
      }
      if (method === 'POST') {
        const b = await readBody(req);
        const pw = typeof b.password === 'string' ? b.password : '';
        if (pw.length < 8 || pw.length > 100) return send(res, 400, { error: 'Das Passwort muss 8 bis 100 Zeichen lang sein.' });
        const strip = function (x) { return String(x || '').replace(/\[\[|\]\]/g, ''); };
        let text;
        if (typeof b.body === 'string' && b.body.trim()) {
          if (strip(b.body).replace(/\s+/g, ' ').trim() !== strip(cur.body).replace(/\s+/g, ' ').trim()) return send(res, 400, { error: 'Beim Schwärzen darf der Text nicht verändert werden. Setze nur [[doppelte Klammern]] um die zu schwärzenden Stellen.' });
          text = b.body.replace(/\[\[[\s\S]*?\]\]/g, '████████');
          if (u.role !== 'owner' && text === b.body) return send(res, 400, { error: 'Du musst den Bericht eigenhändig schwärzen: Setze mindestens eine Stelle in [[doppelte Klammern]].' });
        } else if (u.role !== 'owner') return send(res, 400, { error: 'Nur die Schatten Leitung darf ohne Schwärzung deklassifizieren. Du musst den Bericht eigenhändig schwärzen.' });
        else text = String(cur.body || '').replace(/\[\[([\s\S]*?)\]\]/g, '$1');
        const curEx = Array.isArray(cur.extra) ? cur.extra : [];
        const blk = function (s) { return String(s).replace(/\[\[[\s\S]*?\]\]/g, '████████'); };
        const rev = function (s) { return String(s).replace(/\[\[([\s\S]*?)\]\]/g, '$1'); };
        let pubEx;
        if (Array.isArray(b.extra) && typeof b.body === 'string' && b.body.trim()) {
          if (b.extra.length !== curEx.length) return send(res, 400, { error: 'Die Zusatzfelder dürfen beim Schwärzen nicht verändert werden.' });
          pubEx = b.extra.map(function (x, i) {
            const k = str(x && x.k, 60), v2 = str(x && x.v, 2000);
            if (strip(k).trim() !== strip(curEx[i].k).trim() || strip(v2).replace(/\s+/g, ' ').trim() !== strip(curEx[i].v).replace(/\s+/g, ' ').trim()) return null;
            return { k: blk(k), v: blk(v2) };
          });
          if (pubEx.indexOf(null) >= 0) return send(res, 400, { error: 'Die Zusatzfelder dürfen beim Schwärzen nicht verändert werden. Setze nur [[doppelte Klammern]].' });
        } else if (u.role === 'owner') {
          const bl = typeof b.body === 'string' && b.body.trim();
          pubEx = curEx.map(function (x) { return { k: bl ? blk(x.k) : rev(x.k), v: bl ? blk(x.v) : rev(x.v) }; });
        } else pubEx = [];
        if (!old && Object.keys(db.declass).length >= 500) return send(res, 400, { error: 'Zu viele deklassifizierte Berichte.' });
        const tok = old || crypto.randomBytes(15).toString('hex');
        db.declass[tok] = { rid: dm[1], kind: kind, ti: cur.ti, t: cur.t, d: cur.d, byName: (isP && !fid) ? '' : authorId(cur.by, cur.byName), body: text,
          extra: pubEx,
          decName: dispName(u), decSid: u.sid || '', ts: Date.now(), hash: hashPw(pw) };
        logAct(u, old ? 'Deklassifizierung erneuert' : (fid ? 'Anhang deklassifiziert' : (isP ? 'Akte deklassifiziert' : 'Bericht deklassifiziert')), cur.ti + ' (per Link und Passwort abrufbar)'); bump();
        if (b.sendRis === true && !u.ris && can(u, 'ris') && Object.keys(db.ris.decl).length < 500) { shareDecl(u, tok, pw, ''); }
        return send(res, 200, { token: tok, sent: b.sendRis === true && !u.ris && can(u, 'ris') });
      }
    }
    const hm = /^\/api\/(persons|reports)\/([A-Za-z0-9_-]{1,40})\/(history|restore)$/.exec(p);
    if (hm) {
      const isP = hm[1] === 'persons', hu = need(req, isP ? 'persons' : 'reports');
      const cur = isP ? db.persons[hm[2]] : db.reports[hm[2]];
      if (!cur || !(isP ? canSee(hu, cur) : canRead(hu, cur.cls))) return send(res, 404, { error: isP ? 'Akte nicht gefunden.' : 'Bericht nicht gefunden.' });
      if (!isP && cur.by !== hu.name && !can(hu, 'others')) return send(res, 403, { error: 'Fremde Berichte bearbeiten nur Gruppen mit dem Recht „Fremde Inhalte“.' });
      const L = HIST_LBL[hm[1]], hist = Array.isArray(cur.hist) ? cur.hist : [];
      if (hm[3] === 'history' && method === 'GET') {
        return send(res, 200, { list: hist.slice().reverse().map(function (h) {
          return { id: h.id, ts: h.ts, by: authorId(h.bk, ''), ch: Object.keys(h.old).filter(function (k) { return L[k]; }).map(function (k) { return { k: k, l: L[k], old: histVal(h.old[k]).slice(0, 4000), now: histVal(cur[k]).slice(0, 4000) }; }) };
        }).filter(function (h) { return h.ch.length; }) });
      }
      if (hm[3] === 'restore' && method === 'POST') {
        const b = await readBody(req), h = hist.filter(function (x) { return x.id === b.id; })[0];
        if (!h) return send(res, 404, { error: 'Diese Version gibt es nicht mehr.' });
        const now = {}; Object.keys(h.old).forEach(function (k) { if (L[k]) now[k] = h.old[k] === null ? (k === 'extra' || k === 'groups' ? [] : '') : h.old[k]; });
        if (!isP && now.cls && !canRead(hu, now.cls)) return send(res, 403, { error: 'Diese Geheimhaltungsstufe darfst du nicht vergeben.' });
        histPush(cur, now, hu, []);
        Object.assign(cur, now); if (!isP) cur.edited = fullDate();
        logAct(hu, isP ? 'Person: Version wiederhergestellt' : 'Bericht: Version wiederhergestellt', isP ? cur.n : cur.ti); bump();
        return send(res, 200, { ok: true });
      }
    }
    const rm = /^\/api\/reports\/([A-Za-z0-9_-]{1,40})$/.exec(p);
    if (rm) {
      const u = need(req, 'reports');
      const cur = db.reports[rm[1]];
      if (!cur || !canRead(u, cur.cls)) return send(res, 404, { error: 'Bericht nicht gefunden.' });
      if (cur.by !== u.name && !can(u, 'others')) return send(res, 403, { error: 'Fremde Berichte bearbeiten nur Gruppen mit dem Recht „Fremde Inhalte“.' });
      if (method === 'PATCH') {
        const o = cleanReport(await readBody(req), true);
        if (o.cls && !canRead(u, o.cls)) return send(res, 403, { error: 'Diese Geheimhaltungsstufe darfst du nicht vergeben.' });
        histPush(cur, o, u, []);
        Object.assign(cur, o); cur.edited = fullDate(); logAct(u, 'Bericht geändert', cur.t + ' · ' + cur.cls + ': ' + cur.ti); bump();
        return send(res, 200, { ok: true });
      }
      if (method === 'DELETE') { dropFileDeclass((Array.isArray(cur.files) ? cur.files : []).map(function (x) { return x.id; })); logAct(u, 'Bericht gelöscht', cur.ti); Object.keys(db.declass).forEach(function (t) { if (db.declass[t].rid === rm[1] && dKind(db.declass[t]) === 'report') delete db.declass[t]; }); delete db.reports[rm[1]]; const rid = rm[1]; const undo = trashPut(u, 'Bericht „' + cur.ti + '“', function () { if (db.reports[rid]) return 'Diesen Bericht gibt es schon wieder.'; db.reports[rid] = cur; }); bump(); return send(res, 200, { ok: true, undo: undo }); }
    }
    if (p === '/api/ops' && method === 'POST') {
      const su = need(req, 'opsStart');
      if (Object.keys(db.ops).length >= 200) return send(res, 400, { error: 'Zu viele Operationen.' });
      const o = cleanOp(Object.assign({ p: 0, ph: 0 }, await readBody(req)), false);
      o.ts = Date.now();
      const id = newId();
      db.ops[id] = o; logAct(su, 'Operation gestartet', o.n + ' (' + o.c + ', ' + o.loc + ')'); bump();
      return send(res, 200, { id: id });
    }
    const om = /^\/api\/ops\/([A-Za-z0-9_-]{1,40})$/.exec(p);
    if (om) {
      const ou = need(req, 'opsManage');
      const cur = db.ops[om[1]];
      if (!cur || !canSee(ou, cur)) return send(res, 404, { error: 'Operation nicht gefunden.' });
      if (method === 'PATCH') {
        const o = cleanOp(await readBody(req), true), ch = [];
        if (o.n !== undefined && o.n !== cur.n) ch.push('umbenannt in „' + o.n + '“');
        if (o.p !== undefined && o.p !== cur.p) ch.push('Phase: ' + OP_PHASES[snapP(cur.p) / 25] + ' → ' + OP_PHASES[o.p / 25] + ' (' + o.p + ' %)');
        if (o.groups !== undefined && JSON.stringify(o.groups) !== JSON.stringify(cur.groups || [])) ch.push('Sichtbarkeit geändert');
        const before = cur.n;
        Object.assign(cur, o); if (ch.length) logAct(ou, 'Operation geändert', before + ': ' + ch.join(', ')); bump(); return send(res, 200, { ok: true });
      }
      if (method === 'DELETE') { logAct(ou, cur.p >= 100 ? 'Operation archiviert' : 'Operation abgebrochen', cur.n); delete db.ops[om[1]]; bump(); return send(res, 200, { ok: true }); }
    }
    if (p === '/api/config' && method === 'PUT') {
      const cfu = need(req, 'config');
      const c = cleanConfig(await readBody(req));
      Object.keys(db.persons).forEach(function (k) { const x = db.persons[k]; if (c.rr[x.r]) x.r = c.rr[x.r]; if (c.rs[x.s]) x.s = c.rs[x.s]; });
      Object.keys(db.reports).forEach(function (k) { const x = db.reports[k]; if (c.rt[x.t]) x.t = c.rt[x.t]; });
      if (db.map && db.map.nodes) db.map.nodes.forEach(function (n) { if (c.rs[n.s]) n.s = c.rs[n.s]; });
      db.config = {
        ranks: c.ranks.map(function (x) { return x.n; }),
        states: c.states.map(function (x) { return { name: x.n, color: x.color, threat: x.threat }; }),
        rtypes: c.rtypes.map(function (x) { return x.n; })
      };
      logAct(cfu, 'Anpassung geändert', 'Ränge: ' + db.config.ranks.join(', ') + ' | Labels: ' + db.config.states.map(function (x) { return x.name; }).join(', ') + ' | Berichtsarten: ' + db.config.rtypes.join(', '));
      bump();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/lockdown' && method === 'POST') {
      const me = need(req, 'lockdown');
      const b = await readBody(req);
      db.lockdown = b.active === true ? { active: true, by: me.name, ts: Date.now() } : { active: false };
      logAct(me, db.lockdown.active ? 'Notfall UMBRA ausgelöst' : 'Notfall UMBRA beendet', db.lockdown.active ? '/git ' + (me.sid || dispName(me)) + ' autorisiert Notfallprotokoll Umbra' : '');
      bump();
      return send(res, 200, { ok: true, lockdown: db.lockdown.active });
    }
    if (p === '/api/map' && method === 'PUT') {
      const mu = need(req, 'map');
      db.map = cleanMap(await readBody(req)); logAct(mu, 'Karte geändert', db.map.nodes.length + ' Systeme, ' + db.map.edges.length + ' Routen'); bump();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/prefs' && method === 'POST') {
      const u = need(req, 'viewer');
      u.prefs = cleanPrefs(await readBody(req)); bump();
      return send(res, 200, { ok: true, prefs: u.prefs });
    }
    if (p === '/api/password' && method === 'POST') {
      const u = need(req, 'viewer');
      const b = await readBody(req);
      if (!checkPw(String(b.current || ''), u.hash)) return send(res, 400, { error: 'Das aktuelle Passwort stimmt nicht.' });
      validPassword(b.next);
      if (checkPw(String(b.next), u.hash)) return send(res, 400, { error: 'Das neue Passwort muss sich vom bisherigen unterscheiden.' });
      const first = !!u.mustChange;
      const newHash = hashPw(b.next);
      u.hash = newHash; u.since = Date.now(); u.mustChange = false; logAct(u, first ? 'Eigenes Passwort gewählt (erste Anmeldung)' : 'Passwort geändert', ''); save();
      setCookie(res, req, makeToken(u.name), Math.floor(SESSION_MS / 1000));
      return send(res, 200, { ok: true, user: publicUser(u) });
    }
    if (p === '/api/logs' && method === 'GET') {
      need(req, 'logs');
      const lim = Math.max(1, Math.min(LOG_MAX, Number(url.searchParams.get('limit')) || 1000));
      return send(res, 200, { total: db.logs.length, logs: db.logs.slice(-lim).reverse() });
    }
    if (p === '/api/users' && method === 'GET') {
      const lu = need(req, 'viewer');
      if (!can(lu, 'accounts') && !can(lu, 'groups')) return send(res, 403, { error: 'Dafür fehlen dir die Rechte.' });
      return send(res, 200, { roles: rolesList(), storage: REMOTE ? (remoteOk ? 'remote' : 'remote-error') : 'file', users: !can(lu, 'accounts') ? [] : Object.keys(db.users).sort(function (a, b) { const ua = db.users[a], ub = db.users[b]; return !!ub.untouchable - !!ua.untouchable || (b === MAIN) - (a === MAIN) || rankOf(ub.role) - rankOf(ua.role) || String(dispName(ua)).localeCompare(String(dispName(ub)), 'de'); }).map(function (k) { const u = db.users[k]; return { name: u.name, display: dispName(u), sid: u.sid || '', role: u.role, roleLabel: (db.roles[u.role] || {}).label, created: u.created, expires: u.expires || 0, blocked: !!u.blocked, inv: !!u.inv, decl: !!u.decl, risx: !!u.risx, taskx: !!u.taskx, dc: !!u.discord, ris: !!u.ris, untouchable: !!u.untouchable, groupLabel: u.groupLabel || '', main: u.name === MAIN, mustChange: !!u.mustChange }; }) });
    }
    if (p === '/api/users' && method === 'POST') {
      const me = need(req, 'accounts');
      const b = await readBody(req);
      const display = cleanDisplay(b.username);
      const name = userKey(display);
      if (db.users[name]) return send(res, 400, { error: 'Diesen Namen gibt es schon.' });
      if (!db.roles[b.role]) return send(res, 400, { error: 'Ungültige Rolle.' });
      if (b.role === 'owner' && me.name !== MAIN) return send(res, 403, { error: 'Schatten-Leitungs-Konten legt nur das Haupt-Owner-Konto an.' });
      if (!b.ris && !canAssign(me, b.role)) return send(res, 403, { error: 'Du kannst nur Gruppen vergeben, deren Rechte du selbst hast.' });
      if (b.inv && me.role !== 'owner') return send(res, 403, { error: 'Die Ermittler-Freigabe vergibt nur die Schatten Leitung.' });
      const isRis = !!b.ris;
      if (isRis && b.inv) return send(res, 400, { error: 'RIS-Konten können keine Jedi Ermittler sein.' });
      if (isRis) b.role = 'viewer';
      let until = 0;
      if (b.until) { if (b.role === 'owner') return send(res, 400, { error: 'Schatten-Leitungs-Konten können nicht befristet werden.' }); until = cleanUntil(b.until); }
      const pw = genPassword();
      const sid = b.sid ? cleanSid(b.sid, null) : genSid();
      db.users[name] = { name: name, display: display, sid: sid, role: b.role, hash: hashPw(pw), created: new Date().toISOString(), since: Date.now(), mustChange: true };
      if (until) db.users[name].expires = until;
      if (b.inv) db.users[name].inv = true;
      if (isRis) db.users[name].ris = true;
      logAct(me, 'Konto angelegt', display + ' (' + sid + ', ' + ((db.roles[b.role] || {}).label || b.role) + (until ? ', befristet bis ' + untilTxt(until) : '') + (b.inv ? ', Jedi Ermittler' : '') + (isRis ? ', RIS-Konto' : '') + ')');
      const fpost = isRis ? null : forumQueue('join', { rank: (db.roles[b.role] || {}).label || b.role, name: display, reason: str(b.reason, 500) }, me);
      save();
      return send(res, 200, { ok: true, username: display, sid: sid, password: pw, forum: fpost && canForum(me) ? { id: fpost.id, ti: fpost.ti, html: fpost.html, thread: FORUM_THREAD } : undefined });
    }
  };
};
