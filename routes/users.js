'use strict';
/* Routen: users */
module.exports = function (ctx) {
  return async function (req, res, url, p, method) {
    const { FORUM_THREAD, MAIN, canAssign, canForum, canTouch, cleanDisplay, cleanSid, cleanUntil, db, dispName, forumQueue, genPassword, hashPw, logAct, need, readBody, save, send, str, untilTxt, userKey } = ctx;
    let m;
    m = /^\/api\/users\/([^/]{1,200})$/.exec(p);
    if (m) {
      const me = need(req, 'accounts');
      let key = '';
      try { key = userKey(decodeURIComponent(m[1])); } catch (e) { return send(res, 400, { error: 'Ungültiger Name.' }); }
      const u = db.users[key];
      if (!u) return send(res, 404, { error: 'Konto nicht gefunden.' });
      if (u.untouchable) return send(res, 403, { error: 'Dieses Konto ist unantastbar und kann von niemandem geändert, gesperrt, zurückgesetzt oder gelöscht werden.' });
      if (u.role === 'owner' && u.name !== MAIN && me.name !== MAIN) return send(res, 403, { error: 'Schatten-Leitungs-Konten verwaltet nur das Haupt-Owner-Konto.' });
      if (u.name !== MAIN && !canTouch(me, u)) return send(res, 403, { error: 'Dieses Konto hat mehr Rechte als du oder ist dein eigenes. Es lässt sich nur von der Schatten Leitung verwalten.' });
      // Haupt-Owner: nur Schreibweise des Namens und Wächter ID, und nur durch sich selbst
      if (u.name === MAIN && (method !== 'PATCH' || me.name !== MAIN)) return send(res, 400, { error: 'Das Haupt-Owner-Konto kann hier nicht geändert werden.' });
      if (method === 'PATCH') {
        const b = await readBody(req);
        if (u.name === MAIN && ('role' in b || b.reset === true)) return send(res, 400, { error: 'Rolle und Passwort des Haupt-Owner-Kontos sind hier nicht änderbar.' });
        const uch = [];
        if ('display' in b) {
          const d = cleanDisplay(b.display);
          if (userKey(d) !== u.name) return send(res, 400, { error: 'Beim Namen lässt sich nur die Groß- und Kleinschreibung ändern. Für einen anderen Namen lege ein neues Konto an.' });
          if (d !== dispName(u)) uch.push('Name: ' + dispName(u) + ' → ' + d);
          u.display = d;
        }
        if ('sid' in b) { const ns = cleanSid(b.sid, u); if (ns !== u.sid) uch.push('Wächter ID: ' + (u.sid || '-') + ' → ' + ns); u.sid = ns; }
        if ('role' in b && u.name !== MAIN) {
          if (!db.roles[b.role]) return send(res, 400, { error: 'Ungültige Rolle.' });
          if (b.role === 'owner' && me.name !== MAIN) return send(res, 403, { error: 'Schatten-Leitungs-Konten legt nur das Haupt-Owner-Konto an.' });
          if (!canAssign(me, b.role)) return send(res, 403, { error: 'Du kannst nur Gruppen vergeben, deren Rechte du selbst hast.' });
          if (b.role !== u.role) uch.push('Gruppe: ' + ((db.roles[u.role] || {}).label || u.role) + ' → ' + ((db.roles[b.role] || {}).label || b.role));
          u.role = b.role;
        }
        if ('until' in b && u.name !== MAIN) {
          if (!b.until) { if (u.expires) { delete u.expires; uch.push('unbefristet'); } }
          else {
            if (u.role === 'owner' || b.role === 'owner') return send(res, 400, { error: 'Schatten-Leitungs-Konten können nicht befristet werden.' });
            u.expires = cleanUntil(b.until); uch.push('befristet bis ' + untilTxt(u.expires));
          }
        }
        if ('blocked' in b && u.name !== MAIN) {
          const nb = !!b.blocked;
          if (nb && u.name === me.name) return send(res, 400, { error: 'Du kannst dein eigenes Konto nicht sperren.' });
          if (nb !== !!u.blocked) { if (nb) { u.blocked = true; u.since = Date.now(); } else delete u.blocked; uch.push(nb ? 'gesperrt' : 'entsperrt'); }
        }
        if ('inv' in b) {
          if (me.role !== 'owner') return send(res, 403, { error: 'Die Ermittler-Freigabe vergibt nur die Schatten Leitung.' });
          const ni = !!b.inv;
          if (ni && u.ris) return send(res, 400, { error: 'RIS-Konten können keine Jedi Ermittler sein.' });
          if (ni !== !!u.inv) { if (ni) u.inv = true; else delete u.inv; uch.push(ni ? 'Jedi Ermittler freigegeben' : 'Ermittler-Freigabe entzogen'); }
        }
        if ('decl' in b) {
          if (me.role !== 'owner') return send(res, 403, { error: 'Die Deklassifizierungs-Freigabe vergibt nur die Schatten Leitung.' });
          const nd = !!b.decl;
          if (nd && u.ris) return send(res, 400, { error: 'RIS-Konten können nicht deklassifizieren.' });
          if (nd !== !!u.decl) { if (nd) u.decl = true; else delete u.decl; uch.push(nd ? 'darf Berichte deklassifizieren' : 'Deklassifizierungs-Recht entzogen'); }
        }
        if ('risx' in b) {
          if (me.role !== 'owner') return send(res, 403, { error: 'Den RIS-Zugriff für einzelne Konten vergibt nur die Schatten Leitung.' });
          const nx = !!b.risx;
          if (nx && u.ris) return send(res, 400, { error: 'RIS-Konten haben bereits ihren eigenen RIS-Zugang.' });
          if (nx !== !!u.risx) { if (nx) u.risx = true; else delete u.risx; uch.push(nx ? 'RIS-Kooperation freigegeben' : 'RIS-Zugriff entzogen'); }
        }
        if (b.dcUnlink === true && u.discord) {
          if (me.role !== 'owner') return send(res, 403, { error: 'Die Discord-Verknüpfung anderer Konten trennt nur die Schatten Leitung.' });
          delete u.discord; uch.push('Discord-Verknüpfung getrennt');
        }
        if ('taskx' in b) {
          if (me.role !== 'owner') return send(res, 403, { error: 'Das Recht, Aufgaben zu verteilen, vergibt nur die Schatten Leitung.' });
          const nt = !!b.taskx;
          if (nt && u.ris) return send(res, 400, { error: 'RIS-Konten können keine Aufgaben verteilen.' });
          if (nt !== !!u.taskx) { if (nt) u.taskx = true; else delete u.taskx; uch.push(nt ? 'darf Aufgaben verteilen' : 'Aufgaben-Recht entzogen'); }
        }
        let pw = null;
        if (b.reset === true && u.name !== MAIN) { pw = genPassword(); u.hash = hashPw(pw); u.since = Date.now(); u.mustChange = true; uch.push('neues Passwort erzeugt'); }
        if (uch.length) logAct(me, 'Konto geändert', dispName(u) + ': ' + uch.join(', '));
        save();
        return send(res, 200, { ok: true, username: dispName(u), password: pw });
      }
      if (method === 'DELETE') { logAct(me, 'Konto gelöscht', dispName(u) + ' (' + (u.sid || '-') + ')'); let fpost = null; if (!u.ris) fpost = forumQueue('leave', { rank: u.groupLabel || (db.roles[u.role] || {}).label || u.role, name: dispName(u), reason: str(url.searchParams.get('reason'), 500) }, me); delete db.users[key]; delete db.guards[key]; save(); return send(res, 200, { ok: true, forum: fpost && canForum(me) ? { id: fpost.id, ti: fpost.ti, html: fpost.html, thread: FORUM_THREAD } : undefined }); }
    }
  };
};
