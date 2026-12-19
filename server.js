'use strict';
/*
 * Wächter Datenbank: Server
 * Keine externen Pakete. Läuft mit Node.js 18 oder neuer.
 *   node server.js                 startet den Server
 *   node server.js --hash "pw"     erzeugt einen Passwort-Hash für owner.json
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const INDEX_FILE = path.join(__dirname, 'public', 'index.html');
const DECL_FILE = path.join(__dirname, 'public', 'd.html');
const TRUST_PROXY = process.env.TRUST_PROXY !== '0';
const SESSION_MS = 12 * 60 * 60 * 1000;
const COOKIE = 'sh_sess';

const ROLES = { viewer: 1, agent: 2, editor: 3, owner: 4 };
// Einzelrechte, pro Gruppe auf der Website (Konto -> Gruppen und Rechte) vergebbar
const PERMS = ['persons', 'files', 'reports', 'opsStart', 'opsManage', 'map', 'others', 'config', 'lockdown', 'open', 'intern', 'secret', 'logs', 'accounts', 'groups', 'ris', 'archive', 'mark', 'tasks', 'guards'];
const ALLP = {}; PERMS.forEach(function (x) { ALLP[x] = true; });
const PERM_LBL = { persons: 'Personen', files: 'Akten', reports: 'Berichte', opsStart: 'Op. starten', opsManage: 'Op. steuern', map: 'Karte', others: 'Fremde Inhalte', config: 'Anpassung', lockdown: 'Notfall', open: 'Offen lesen', intern: 'Intern lesen', secret: 'Vertraulich lesen', logs: 'Logs', accounts: 'Konten', groups: 'Gruppen', ris: 'RIS Kooperation', archive: 'Archiv', mark: 'Beschatten / KoS', tasks: 'Aufgaben zuweisen', guards: 'Wachen Register' };
const WRITE_PERMS = ['persons', 'files', 'reports', 'opsStart'];            // früher „Schreiben“
const MANAGE_PERMS = ['opsManage', 'map', 'others', 'config', 'lockdown'];  // früher „Verwalten“
const RANK_MAX = 10, RANK_OWNER = 11, BUILTIN_RANK = { viewer: 1, agent: 2, editor: 3, owner: RANK_OWNER };
function cleanRank(x, def) { const n = Math.round(Number(x)); return isFinite(n) && n >= 1 && n <= RANK_MAX ? n : def; }
const BUILTIN = {
  viewer: { label: 'Schatten', perms: { open: true } },
  agent: { label: 'Phantom', perms: { persons: true, files: true, archive: true, reports: true, opsStart: true, open: true, intern: true } },
  editor: { label: 'Spektral Rat', perms: { guards: true, tasks: true, mark: true, persons: true, files: true, archive: true, reports: true, opsStart: true, opsManage: true, map: true, others: true, config: true, lockdown: true, open: true, intern: true, secret: true } },
  owner: { label: 'Schatten Leitung', perms: ALLP }
};
function upgradePerms(pm) { // Gespeicherte Rechte älterer Versionen (write/manage) umstellen
  if (!pm || typeof pm !== 'object' || Array.isArray(pm)) return pm;
  if (('write' in pm || 'manage' in pm) && !('persons' in pm)) {
    const o = Object.assign({}, pm);
    WRITE_PERMS.forEach(function (x) { o[x] = !!pm.write; });
    MANAGE_PERMS.forEach(function (x) { o[x] = !!pm.manage; });
    o.logs = false;
    pm = o;
  }
  if (!('archive' in pm)) { pm = Object.assign({}, pm, { archive: !!pm.persons }); } // Archiv: wer Personen schreibt, darf auch ins Archiv schreiben
  if (!('guards' in pm)) { pm = Object.assign({}, pm, { guards: !!pm.opsManage }); } // Wachen Register: zunächst wer Operationen steuern darf (Spektral Rat)
  if (!('open' in pm)) { pm = Object.assign({}, pm, { open: true }); } // „Offen lesen“ war früher für alle erlaubt
  return pm;
}
/* ---------- Protokoll: wer hat wann was gemacht ---------- */
const LOG_MAX = 3000;
function logAct(u, a, t) {
  if (!Array.isArray(db.logs)) db.logs = [];
  db.logs.push({ ts: Date.now(), u: u ? u.name : '', n: u ? (u.display || u.name) : '', sid: u ? (u.sid || '') : '', a: String(a).slice(0, 80), t: String(t || '').slice(0, 300) });
  if (db.logs.length > LOG_MAX) db.logs.splice(0, db.logs.length - LOG_MAX);
}
const COLORS = ['cyan', 'red', 'amber', 'vio', 'darkred', 'orange', 'yellow', 'green', 'darkgreen', 'lightblue', 'blue', 'darkblue', 'purple', 'pink', 'white'];
const DEFAULT_CONFIG = {
  ranks: ['Schatten-Meister', 'Schatten', 'Adjutant', 'Informant', 'Zielperson'],
  states: [
    { name: 'Republik', color: 'cyan', threat: false },
    { name: 'KUS', color: 'red', threat: true },
    { name: 'Neutral', color: 'amber', threat: false },
    { name: 'Dunkle Machtpräsenz', color: 'vio', threat: true }
  ],
  rtypes: ['Report', 'Order', 'Dokument']
};
const OLD_STATES = { 'Verbündet': 'Republik', 'Dunkel': 'KUS', 'Unklar': 'Neutral' };
function rolePerms(u) { if (!u) return {}; if (u.role === 'owner') return ALLP; const r = db.roles[u.role]; return (r && r.perms) || {}; }
/* Konten- und Gruppenverwaltung ohne Schatten Leitung: nur innerhalb der eigenen Rechte (keine Rechte-Erhöhung) */
function rankOf(key) { const r = db.roles[key]; return r ? (r.rank || 1) : 0; }
function permsSubset(pm, mine) { return PERMS.every(function (x) { return !pm || !pm[x] || !!mine[x]; }); }
function canAssign(me, key) {
  const r = db.roles[key]; if (!r) return false;
  if (key === 'owner') return me.name === MAIN;
  return me.role === 'owner' || (rankOf(key) < rankOf(me.role) && permsSubset(r.perms, rolePerms(me)));
}
function canTouch(me, u) { // darf me das Konto u verwalten?
  if (u.name === MAIN) return me.name === MAIN;
  if (u.role === 'owner') return me.name === MAIN;
  if (me.role === 'owner') return true;
  return u.name !== me.name && rankOf(u.role) < rankOf(me.role) && permsSubset((db.roles[u.role] || {}).perms, rolePerms(me));
}
function can(u, perm) { return !!rolePerms(u)[perm] || (perm === 'ris' && !!u && !u.ris && !u.blocked && !!u.risx) || (perm === 'tasks' && !!u && !u.ris && !u.blocked && !!u.taskx); }
function canRead(u, cls) { return cls === 'Offen' ? can(u, 'open') : (cls === 'Intern' ? can(u, 'intern') : can(u, 'secret')); }
function rolesList() { return Object.keys(db.roles).sort(function (a, b) { const ra = a === 'owner' ? 99 : (db.roles[a].rank || 1), rb = b === 'owner' ? 99 : (db.roles[b].rank || 1); return rb - ra || String(db.roles[a].label).localeCompare(String(db.roles[b].label), 'de'); }).map(function (k) { return { key: k, label: db.roles[k].label, builtin: !!BUILTIN[k], rank: db.roles[k].rank || 1, perms: k === 'owner' ? ALLP : db.roles[k].perms }; }); }
/* Sichtbarkeit: leere Liste = alle Gruppen, sonst nur die genannten Gruppen (Schatten Leitung sieht immer alles) */
function canSee(u, it) { return !it || !Array.isArray(it.groups) || !it.groups.length || !!(u && (u.role === 'owner' || it.groups.indexOf(u.role) >= 0)); }
function cleanGroups(v) {
  if (!Array.isArray(v) || !v.length) return [];
  const out = [];
  v.forEach(function (k) { if (typeof k === 'string' && db.roles[k] && out.indexOf(k) < 0) out.push(k); });
  return out.length ? out : ['owner']; // eingeschränkt, aber keine gültige Gruppe: nur Schatten Leitung
}
function groupsList() { return Object.keys(db.roles).map(function (k) { return { key: k, label: db.roles[k].label }; }); }
/* Konten: Schlüssel = Name in Kleinbuchstaben, Anzeige = Name wie eingegeben (Groß/Klein, Leerzeichen) */
function userKey(n) { return String(n || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
function cleanDisplay(n) {
  const d = String(n || '').trim().replace(/\s+/g, ' ');
  if (d.length < 3 || d.length > 40 || !/^[\p{L}\p{N}][\p{L}\p{N} ._'-]*$/u.test(d)) {
    const e = new Error('Name: 3 bis 40 Zeichen aus Buchstaben, Zahlen, Leerzeichen, Punkt, Strich.'); e.status = 400; throw e;
  }
  return d;
}
function genSid() {
  const used = {}; Object.keys(db.users).forEach(function (k) { if (db.users[k].sid) used[db.users[k].sid] = 1; });
  for (;;) { const s = 'SD-' + crypto.randomInt(1000, 10000); if (!used[s]) return s; }
}
function cleanSid(v, self) {
  const s = String(v || '').trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(s)) { const e = new Error('Wächter ID: 2 bis 20 Zeichen aus A-Z, 0-9 und Strich.'); e.status = 400; throw e; }
  Object.keys(db.users).forEach(function (k) { if (db.users[k] !== self && db.users[k].sid === s) { const e = new Error('Diese Wächter ID ist schon vergeben.'); e.status = 400; throw e; } });
  return s;
}
function dispName(u) { return (u && (u.display || u.name)) || ''; }
function stateNames() { return db.config.states.map(function (s) { return s.name; }); }
const CLASSES = ['Offen', 'Intern', 'Vertraulich', 'Geheim']; // Stufe = Mindestrolle zum Lesen (1..4)

/* ---------- Passwörter ---------- */
const SCRYPT = { N: 16384, r: 8, p: 1 };
function hashPw(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(pw), salt, 64, SCRYPT);
  return 'scrypt$' + salt.toString('hex') + '$' + h.toString('hex');
}
function checkPw(pw, stored) {
  const p = String(stored || '').split('$');
  if (p.length !== 3 || p[0] !== 'scrypt') return false;
  const expected = Buffer.from(p[2], 'hex');
  const h = crypto.scryptSync(String(pw), Buffer.from(p[1], 'hex'), expected.length, SCRYPT);
  return h.length === expected.length && crypto.timingSafeEqual(h, expected);
}

if (process.argv[2] === '--hash') {
  if (!process.argv[3]) { console.error('Verwendung: node server.js --hash "DeinPasswort"'); process.exit(1); }
  console.log(hashPw(process.argv[3]));
  process.exit(0);
}

/* ---------- Datenhaltung (eine JSON-Datei) ---------- */
let db;
/* ---------- Dauerhafter Speicher (optional): Upstash Redis per REST ---------- */
const REMOTE_URL = (process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
const REMOTE_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || '';
const REMOTE = !!(REMOTE_URL && REMOTE_TOKEN);
const REMOTE_KEY = 'shadow:db';
let remoteBusy = false, remoteDirty = false, remoteOk = true;
async function remoteCmd(cmd) {
  const r = await fetch(REMOTE_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + REMOTE_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || ('HTTP ' + r.status));
  return j.result;
}
async function remoteFlush() {
  if (!REMOTE) return;
  if (remoteBusy) { remoteDirty = true; return; }
  remoteBusy = true;
  try {
    do { remoteDirty = false; await remoteCmd(['SET', REMOTE_KEY, JSON.stringify(db)]); remoteOk = true; } while (remoteDirty);
  } catch (e) { remoteOk = false; console.error('Dauerspeicher fehlgeschlagen:', e.message); setTimeout(remoteFlush, 5000); }
  remoteBusy = false;
}
async function remotePull() {
  if (!REMOTE) return;
  try {
    const val = await remoteCmd(['GET', REMOTE_KEY]);
    if (val) { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(DB_FILE, val, { mode: 0o600 }); console.log('Daten aus dem Dauerspeicher geladen.'); }
    else console.log('Dauerspeicher ist leer, starte mit Beispieldaten.');
  } catch (e) { console.error('Dauerspeicher nicht erreichbar:', e.message); }
}
function save() {
  remoteFlush();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db), { mode: 0o600 });
    fs.renameSync(tmp, DB_FILE);
  } catch (e) {
    console.error('Speichern fehlgeschlagen:', e.message);
  }
}
function ensureOwner() {
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'owner.json'), 'utf8'));
  const name = String(process.env.OWNER_USER || cfg.username).toLowerCase();
  MAIN = name;
  const u = db.users[name];
  if (!u) {
    db.users[name] = {
      name, display: name.charAt(0).toUpperCase() + name.slice(1), sid: genSid(), role: 'owner', created: new Date().toISOString(), since: Date.now(),
      hash: process.env.OWNER_PASSWORD ? hashPw(process.env.OWNER_PASSWORD) : cfg.hash
    };
  } else {
    u.role = 'owner';
    if (process.env.OWNER_PASSWORD && !checkPw(process.env.OWNER_PASSWORD, u.hash)) {
      u.hash = hashPw(process.env.OWNER_PASSWORD);
      u.since = Date.now();
    }
  }
}

/* Unantastbare Konten (untouchable.json): Schatten Leitung, nicht änderbar, nicht sperrbar, nicht löschbar, Passwort nur durch das Konto selbst */
const UNTOUCHABLE = [{ username: 'Mace Windu', group: 'Jedi Ratsvorsitz', sid: 'RV-0000', hash: 'scrypt$0047ab28be909767bc39e2f2c09517e3$8594a5532825b202f307e236607de462410c595f7af6eb8b54ba420e22bd020d63a6820bdfd63d1574d43c2fa787673c1f127ebf19995b960121e4792bf6e4d6' , once: { id: '2026-11-29', hash: 'scrypt$620a92b10d596e464fad917fd7347017$f07954ca0c06548012926d42717093f25b83c73b0b44e4884927921f3d9514c6caffac0510c112b9c5530511232ca9aa3f94481ea062e0f356bce416355309d2' } }]; // fest im Code: kein zusätzliches File nötig
function ensureUntouchable() {
  UNTOUCHABLE.forEach(function (a) {
    const display = a.username.trim().replace(/\s+/g, ' '), key = display.toLowerCase();
    const envPw = process.env[('UNTOUCHABLE_PASSWORD_' + key.replace(/[^a-z0-9]+/g, '_')).toUpperCase()];
    let u = db.users[key];
    if (!u) {
      u = db.users[key] = { name: key, display: display, sid: genSid(), role: 'owner', hash: envPw ? hashPw(envPw) : a.hash, created: new Date().toISOString(), since: Date.now(), mustChange: !envPw };
      logAct(null, 'Unantastbares Konto angelegt', display);
    } else if (envPw && !checkPw(envPw, u.hash)) { u.hash = hashPw(envPw); u.since = Date.now(); u.mustChange = false; }
    if (a.once && !envPw && u.onceId !== a.once.id) { u.hash = a.once.hash; u.since = Date.now(); u.mustChange = true; u.onceId = a.once.id; logAct(null, 'Einmal-Passwort gesetzt', display); } // Einmal-Passwort: muss nach der Anmeldung geändert werden
    Object.keys(db.users).forEach(function (k) { if (db.users[k] !== u && db.users[k].sid === a.sid) db.users[k].sid = genSid(); }); // RV-0000 gehört nur diesem Konto
    u.sid = a.sid;
    u.role = 'owner'; u.untouchable = true; u.groupLabel = a.group; delete u.blocked; delete u.expires; delete u.ris; delete u.inv;
    if (!u.display) u.display = display;
  });
}

/* ---------- Gespeicherte Daten auf das aktuelle Format bringen ---------- */
function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
function toMap(v, prefix) { // Objekt von Einträgen erzwingen (alte Stände konnten Listen sein), kaputte Einträge verwerfen
  const out = {};
  if (Array.isArray(v)) v.forEach(function (it, i) { if (isObj(it)) out[String(it.id || prefix + i).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 40)] = it; });
  else if (isObj(v)) Object.keys(v).forEach(function (k) { if (isObj(v[k])) out[k] = v[k]; });
  return out;
}
function cleanNames(arr, fallback) {
  const seen = {}, out = [];
  (Array.isArray(arr) ? arr : []).forEach(function (x) {
    const n = str(isObj(x) ? x.name || x.n : x, 30);
    if (n && !seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; out.push(n); }
  });
  return out.length ? out : fallback.slice();
}
function normalizeDb() {
  Object.keys(db.users || {}).forEach(function (k) { const x = db.users[k]; if (x && (x.hub || x.hubBlocked)) { delete x.hub; delete x.hubBlocked; } });
  db.users = isObj(db.users) ? db.users : {};
  db.persons = toMap(db.persons, 'p');
  db.reports = toMap(db.reports, 'r');
  db.ops = toMap(db.ops, 'o');
  if (typeof db.rev !== 'number' || !isFinite(db.rev)) db.rev = 1;
  const c = isObj(db.config) ? db.config : {};
  const seenS = {}, states = [];
  (Array.isArray(c.states) ? c.states : []).forEach(function (x) {
    const n = str(isObj(x) ? x.name || x.n : x, 30);
    if (!n || seenS[n.toLowerCase()]) return;
    seenS[n.toLowerCase()] = 1;
    states.push({ name: n, color: COLORS.indexOf(isObj(x) && x.color) >= 0 ? x.color : 'amber', threat: !!(isObj(x) && x.threat) });
  });
  db.config = {
    ranks: cleanNames(c.ranks, DEFAULT_CONFIG.ranks),
    states: states.length ? states : JSON.parse(JSON.stringify(DEFAULT_CONFIG.states)),
    rtypes: cleanNames(c.rtypes, DEFAULT_CONFIG.rtypes)
  };
  const rr = isObj(db.roles) ? db.roles : {}, roles = {};
  Object.keys(BUILTIN).forEach(function (k) { roles[k] = { label: str(rr[k] && rr[k].label, 30) || BUILTIN[k].label, perms: isObj(rr[k]) && isObj(rr[k].perms) ? upgradePerms(rr[k].perms) : Object.assign({}, BUILTIN[k].perms) }; });
  Object.keys(rr).forEach(function (k) { if (!roles[k] && /^r[a-f0-9]{6,12}$/.test(k) && isObj(rr[k]) && str(rr[k].label, 30)) roles[k] = { label: str(rr[k].label, 30), perms: isObj(rr[k].perms) ? upgradePerms(rr[k].perms) : {} }; });
  Object.keys(roles).forEach(function (k) { const o = {}; PERMS.forEach(function (x) { o[x] = k === 'owner' ? true : !!roles[k].perms[x]; }); roles[k].perms = o; roles[k].rank = k === 'owner' ? RANK_OWNER : cleanRank(isObj(rr[k]) ? rr[k].rank : undefined, BUILTIN_RANK[k] || 1); });
  db.roles = roles;
  Object.keys(db.users).forEach(function (k) {
    const u = db.users[k];
    if (!isObj(u)) { delete db.users[k]; return; }
    if (typeof u.display !== 'string' || userKey(u.display) !== k) u.display = u.name || k;
  });
  Object.keys(db.users).forEach(function (k) { if (!db.users[k].sid) db.users[k].sid = genSid(); });
  if (!isObj(db.lockdown)) db.lockdown = { active: false };
  if (!isObj(db.inv)) db.inv = {};
  if (!isObj(db.declass)) db.declass = {};
  if (!isObj(db.orders)) db.orders = {};
  ['covers', 'informants', 'talks'].forEach(function (k) { if (!isObj(db.inv[k])) db.inv[k] = {}; });
  if (!isObj(db.ris)) db.ris = {};
  ['wachen', 'ris', 'req', 'decl'].forEach(function (k) { if (!isObj(db.ris[k])) db.ris[k] = {}; });
  if (!isObj(db.archive)) db.archive = {};
  if (!isObj(db.tasks)) db.tasks = {};
  if (!isObj(db.notes)) db.notes = {};
  if (!isObj(db.guards)) db.guards = {};
  if (!isObj(db.forum)) db.forum = {};
  if (!Array.isArray(db.forum.posts)) db.forum.posts = [];
  if (!isObj(db.forum.tpl)) db.forum.tpl = {};
  if (!Array.isArray(db.recruits)) db.recruits = [];
  ['powers', 'tasks'].forEach(function (k) { if (!isObj(db.archive[k])) db.archive[k] = {}; });
  if (!Array.isArray(db.logs)) db.logs = [];
  if (!isObj(db.map)) db.map = { nodes: [], edges: [], rev: 1 };
  const keys = {};
  db.map.nodes = (Array.isArray(db.map.nodes) ? db.map.nodes : []).filter(function (n) {
    if (!isObj(n) || typeof n.k !== 'string' || keys[n.k]) return false;
    keys[n.k] = 1; return true;
  }).map(function (n) {
    return { k: n.k, id: str(n.id, 40) || n.k, x: isFinite(Number(n.x)) ? Math.max(-1.5, Math.min(2.5, Number(n.x))) : 0.5, y: isFinite(Number(n.y)) ? Math.max(-1.5, Math.min(2.5, Number(n.y))) : 0.5, s: n.s, i: str(n.i, 300) };
  });
  { // unveränderte alte Beispielkarte durch die Klonkriege-Karte ersetzen
    const OLD = ['Kel Varos', 'Corvane', 'Halden Reach', 'Tarsis Minor', 'Umbra Gate', 'Myrrh', 'Ossuary', 'Dren Station', 'Vell', 'Cinder'];
    const mapSig = crypto.createHash('sha1').update(JSON.stringify(db.map.nodes.map(function (n) { return [n.id, n.x, n.y]; }))).digest('hex').slice(0, 16);
    const OLD_SIGS = ['1f28f058eb58e5ac', '2d79d1dfd6bf7e86']; // frühere Standardkarte (Klonkriege v79), nur wenn unverändert
    if ((db.map.nodes.length === OLD.length && db.map.nodes.every(function (n, i) { return n.id === OLD[i]; })) || OLD_SIGS.indexOf(mapSig) >= 0) {
      try { const sd = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8')); if (sd.map && Array.isArray(sd.map.nodes)) {
        const sn = stateNames(); // Status-Namen können umbenannt sein
        db.map.nodes = sd.map.nodes.map(function (n) { return Object.assign({}, n, { s: sn.indexOf(n.s) >= 0 ? n.s : (sn.indexOf('Neutral') >= 0 ? 'Neutral' : sn[0]) }); });
        db.map.edges = sd.map.edges;
        Object.keys(keys).forEach(function (k) { delete keys[k]; }); db.map.nodes.forEach(function (n) { keys[n.k] = 1; });
      } } catch (e) { /* Seed fehlt: Karte bleibt */ }
    }
  }
  db.map.edges = (Array.isArray(db.map.edges) ? db.map.edges : []).filter(function (e) { return Array.isArray(e) && e.length === 2 && keys[e[0]] && keys[e[1]] && e[0] !== e[1]; });
}
function load() {
  try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch (e) { db = null; }
  if (!db) {
    const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
    db = { rev: 1, persons: {}, map: seed.map, users: {}, secret: crypto.randomBytes(32).toString('hex') };
    seed.persons.forEach(function (p, i) {
      db.persons['p' + String(i + 1).padStart(2, '0')] = Object.assign({}, p, { watch: false, ts: i + 1 });
    });
  }
  normalizeDb();
  Object.keys(db.ops).forEach(function (k) { const o = db.ops[k]; if (o && typeof o === 'object') { o.p = Number(o.p) >= 100 ? 100 : Math.floor((Number(o.p) || 0) / 25) * 25; o.ph = o.p / 25; } }); // alte Fortschrittswerte auf die festen Phasen umstellen
  if (!db.cfgV) { // einmalig: alte Statusnamen auf die neuen Labels umstellen
    Object.keys(db.persons).forEach(function (k) { const p = db.persons[k]; if (OLD_STATES[p.s]) p.s = OLD_STATES[p.s]; });
    if (db.map && Array.isArray(db.map.nodes)) db.map.nodes.forEach(function (n) { if (OLD_STATES[n.s]) n.s = OLD_STATES[n.s]; });
    db.cfgV = 1;
  }
  if (!db.purgedSeed) { // einmalig: frühere Beispieldaten (Akten p01.., Operationen o1..) entfernen
    Object.keys(db.persons).forEach(function (k) { if (/^p\d{2}$/.test(k)) delete db.persons[k]; });
    Object.keys(db.ops).forEach(function (k) { if (/^o\d$/.test(k)) delete db.ops[k]; });
    db.purgedSeed = true;
  }
  if (process.env.SESSION_SECRET) db.secret = process.env.SESSION_SECRET;
  if (!db.secret) db.secret = crypto.randomBytes(32).toString('hex');
  ensureOwner();
  ensureUntouchable();
  save();
}
function bump() { db.rev++; save(); }

/* ---------- Sitzungen (signierter Cookie) ---------- */
const b64 = function (s) { return Buffer.from(s).toString('base64url'); };
function sign(data) { return crypto.createHmac('sha256', db.secret).update(data).digest('base64url'); }
function makeToken(name) {
  const body = b64(JSON.stringify({ u: name, iat: Date.now(), exp: Date.now() + SESSION_MS }));
  return body + '.' + sign(body);
}
function sessionUser(req) {
  const m = /(?:^|;\s*)sh_sess=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const parts = m[1].split('.');
  if (parts.length !== 2) return null;
  const good = sign(parts[0]);
  const a = Buffer.from(parts[1]), b = Buffer.from(good);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let t;
  try { t = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); } catch (e) { return null; }
  if (!t || t.exp < Date.now()) return null;
  const u = db.users[t.u];
  if (!u || t.iat < (u.since || 0)) return null;
  if (u.expires && u.expires <= Date.now()) return null; // temporäres Konto abgelaufen
  if (u.blocked) return null; // Konto gesperrt
  return u;
}
function isHttps(req) {
  return !!req.socket.encrypted || (TRUST_PROXY && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https');
}
function setCookie(res, req, value, maxAge) {
  res.setHeader('Set-Cookie', COOKIE + '=' + value + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + maxAge + (isHttps(req) ? '; Secure' : ''));
}

/* ---------- Begrenzung falscher Anmeldungen ---------- */
const fails = new Map();
function clientIp(req) {
  if (TRUST_PROXY && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  return req.socket.remoteAddress || 'x';
}
function limited(key, max) {
  const e = fails.get(key);
  if (!e) return false;
  if (Date.now() - e.t > 15 * 60 * 1000) { fails.delete(key); return false; }
  return e.n >= max;
}
function fail(key) {
  const e = fails.get(key);
  if (!e || Date.now() - e.t > 15 * 60 * 1000) fails.set(key, { n: 1, t: Date.now() });
  else e.n++;
}
setInterval(function () {
  const now = Date.now();
  fails.forEach(function (v, k) { if (now - v.t > 15 * 60 * 1000) fails.delete(k); });
}, 5 * 60 * 1000).unref();

/* ---------- Prüfung der Eingaben ---------- */
function str(v, max) { return typeof v === 'string' ? v.trim().slice(0, max) : ''; }
/* Jedi Ermittler: Tarnidentitäten, Informanten, Gespräche (nur für Konten mit Ermittler-Freigabe) */
const INV_SPEC = {
  covers: { one: 'Tarnidentität', f: [
    { k: 'n', l: 'Tarnname', max: 60, req: 1 },
    { k: 'st', l: 'Status', max: 20, en: ['Aktiv', 'Ruhend', 'Verbrannt'], def: 'Aktiv' },
    { k: 'loc', l: 'Einsatzort', max: 60 },
    { k: 'bg', l: 'Legende', max: 2000 },
    { k: 'note', l: 'Notiz', max: 1000 }] },
  informants: { one: 'Informant', f: [
    { k: 'n', l: 'Name oder Deckname', max: 60, req: 1 },
    { k: 'rel', l: 'Zuverlässigkeit', max: 20, en: ['Unbekannt', 'Gering', 'Mittel', 'Hoch'], def: 'Unbekannt' },
    { k: 'st', l: 'Status', max: 20, en: ['Aktiv', 'Inaktiv', 'Abgeschaltet'], def: 'Aktiv' },
    { k: 'src', l: 'Zugang / Quelle', max: 120 },
    { k: 'contact', l: 'Kontaktweg', max: 120 },
    { k: 'loc', l: 'Ort', max: 60 },
    { k: 'note', l: 'Notiz', max: 1000 }] },
  talks: { one: 'Gespräch', f: [
    { k: 'ti', l: 'Betreff', max: 120, req: 1 },
    { k: 'when', l: 'Zeitpunkt', max: 30 },
    { k: 'with', l: 'Gesprächspartner', max: 80 },
    { k: 'cov', l: 'Tarnidentität', max: 60 },
    { k: 'inf', l: 'Informant', max: 60 },
    { k: 'loc', l: 'Ort', max: 60 },
    { k: 'text', l: 'Gesprächsprotokoll', max: 8000, req: 1 }] }
};
function needInv(req) {
  const u = need(req, 'viewer');
  if (!u.inv) { const e = new Error('Dieser Bereich ist nur für Jedi Ermittler freigegeben.'); e.status = 403; throw e; }
  return u;
}
function cleanInv(kind, b) {
  const o = {};
  if (!b || typeof b !== 'object') { const e = new Error('Ungültige Daten.'); e.status = 400; throw e; }
  INV_SPEC[kind].f.forEach(function (f) {
    let x = str(b[f.k], f.max);
    if (f.en) { if (x && f.en.indexOf(x) < 0) { const e = new Error('Ungültiger Wert bei „' + f.l + '“.'); e.status = 400; throw e; } if (!x) x = f.def; }
    if (f.req && !x) { const e = new Error('„' + f.l + '“ fehlt.'); e.status = 400; throw e; }
    o[f.k] = x;
  });
  return o;
}
/* Archiv: Machtfähigkeiten und Prüfungen (lesen alle normalen Konten, schreiben mit dem Recht „Archiv“) */
const ARC_ICON_MAX = 60000; // Zeichen des Data-URL-Icons (die Seite verkleinert Bilder vorher auf 128x128)
const ARC_SPEC = {
  powers: { one: 'Machtfähigkeit', f: [
    { k: 'icon', l: 'Icon', icon: 1 },
    { k: 'n', l: 'Name', max: 80, req: 1 },
    { k: 'desc', l: 'Beschreibung', max: 4000 }] },
  tasks: { one: 'Prüfung', f: [
    { k: 'ti', l: 'Prüfungsname', max: 120, req: 1 },
    { k: 'leaders', l: 'Prüfungs Leiter', leaders: 1 },
    { k: 'desc', l: 'Prüfungsbeschreibung', max: 4000 }] }
};
function cleanArc(kind, b, au) {
  const o = {};
  if (!b || typeof b !== 'object') { const e = new Error('Ungültige Daten.'); e.status = 400; throw e; }
  ARC_SPEC[kind].f.forEach(function (f) {
    if (f.leaders) {
      if (!(f.k in b)) return; // nicht mitgeschickt: vorhandene Leiter bleiben
      if (!Array.isArray(b[f.k]) || b[f.k].length > 30) { const e = new Error('Ungültige Prüfungs Leiter.'); e.status = 400; throw e; }
      const seen = {}, out = [];
      b[f.k].forEach(function (x) {
        const t = x && x.t, id = x && typeof x.id === 'string' ? x.id : '';
        let n = '';
        if (t === 'p' && db.persons[id] && canSee(au, db.persons[id])) n = db.persons[id].n;
        else if (t === 'u' && db.users[id]) n = dispName(db.users[id]);
        else { const e = new Error('Ein gewählter Leiter existiert nicht (mehr).'); e.status = 400; throw e; }
        if (seen[t + id]) return;
        seen[t + id] = 1; out.push({ t: t, id: id, n: str(n, 80) });
      });
      o[f.k] = out; return;
    }
    if (f.icon) {
      if (!(f.k in b)) return; // nicht mitgeschickt: vorhandenes Icon bleibt
      const v = typeof b[f.k] === 'string' ? b[f.k] : '';
      if (v && (v.length > ARC_ICON_MAX || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/]+=*$/.test(v))) { const e = new Error('Das Icon ist ungültig oder zu groß (PNG, JPEG oder WebP).'); e.status = 400; throw e; }
      o[f.k] = v; return;
    }
    let x = str(b[f.k], f.max);
    if (f.en) { if (x && f.en.indexOf(x) < 0) { const e = new Error('Ungültiger Wert bei „' + f.l + '“.'); e.status = 400; throw e; } if (!x) x = f.def; }
    if (f.req && !x) { const e = new Error('„' + f.l + '“ fehlt.'); e.status = 400; throw e; }
    o[f.k] = x;
  });
  return o;
}
function today() { const d = new Date(); return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.'; }
function cleanPerson(b, partial) {
  const o = {};
  const bad = function (m) { const e = new Error(m); e.status = 400; throw e; };
  if (!b || typeof b !== 'object') bad('Ungültige Daten.');
  if ('n' in b || !partial) { o.n = str(b.n, 60); if (!o.n) bad('Name fehlt.'); }
  if ('r' in b || !partial) { if (db.config.ranks.indexOf(b.r) < 0) bad('Ungültiger Rang.'); o.r = b.r; }
  if ('s' in b || !partial) { if (stateNames().indexOf(b.s) < 0) bad('Ungültiger Status.'); o.s = b.s; }
  if ('p' in b || !partial) { const p = Number(b.p); if (!isFinite(p)) bad('Ungültiges Gefahrenlevel.'); o.p = Math.max(0, Math.min(100, Math.round(p))); }
  if ('l' in b || !partial) { o.l = str(b.l, 40) || 'Unbekannt'; }
  if ('note' in b || !partial) { o.note = str(b.note, 300) || 'Keine Notiz.'; }
  if ('seen' in b || !partial) { o.seen = /^\d{2}\.\d{2}\.$/.test(b.seen) ? b.seen : today(); }
  if ('watch' in b || !partial) { o.watch = !!b.watch; }
  if ('kos' in b || !partial) { o.kos = !!b.kos; }
  if ('watchWhy' in b) { o.watchWhy = str(b.watchWhy, 2000); }
  if ('kosWhy' in b) { o.kosWhy = str(b.kosWhy, 2000); }
  if ('groups' in b || !partial) { o.groups = cleanGroups(b.groups); }
  if ('sp' in b || !partial) { o.sp = str(b.sp, 60); }
  if ('look' in b || !partial) { o.look = str(b.look, 2000); }
  if ('extra' in b || !partial) {
    const ex = Array.isArray(b.extra) ? b.extra : [];
    if (ex.length > 20) bad('Höchstens 20 weitere Felder.');
    o.extra = [];
    ex.forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      const k = str(x.k, 40), val = str(x.v, 1000);
      if (!k && !val) return;
      o.extra.push({ k: k || 'Feld', v: val });
    });
  }
  return o;
}
function fullDate() { const d = new Date(); return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear(); }
function cleanReport(b, partial) {
  const o = {};
  const bad = function (m) { const e = new Error(m); e.status = 400; throw e; };
  if (!b || typeof b !== 'object') bad('Ungültige Daten.');
  if ('ti' in b || !partial) { o.ti = str(b.ti, 120); if (!o.ti) bad('Der Titel fehlt.'); }
  if ('t' in b || !partial) { if (db.config.rtypes.indexOf(b.t) < 0) bad('Ungültige Art.'); o.t = b.t; }
  if ('cls' in b || !partial) { if (CLASSES.indexOf(b.cls) < 0) bad('Ungültige Geheimhaltungsstufe.'); o.cls = b.cls; }
  if ('body' in b || !partial) { o.body = str(b.body, 8000); if (!o.body) bad('Der Berichtstext fehlt.'); }
  if ('extra' in b || !partial) {
    const ex = Array.isArray(b.extra) ? b.extra : [];
    if (ex.length > 20) bad('Höchstens 20 Zusatzfelder.');
    o.extra = [];
    ex.forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      const k = str(x.k, 60), val = str(x.v, 2000);
      if (!k && !val) return;
      o.extra.push({ k: k || 'Feld', v: val });
    });
  }
  return o;
}
function clsLevel(c) { const i = CLASSES.indexOf(c); return i < 0 ? 4 : [1, 2, 3, 3][i]; } // Spektral Rat (editor) liest alles
const OP_SEED = [];
const RISKS = ['niedrig', 'mittel', 'hoch'];
const OP_PHASES = ['Planung', 'Mitglieder Sammlung', 'Briefing', 'Durchführung', 'Abgeschlossen']; // 0 / 25 / 50 / 75 / 100 %
function snapP(p) { return Math.max(0, Math.min(100, Math.round(Number(p) / 25) * 25)); }
function cleanOp(b, partial) {
  const o = {};
  const bad = function (m) { const e = new Error(m); e.status = 400; throw e; };
  if (!b || typeof b !== 'object') bad('Ungültige Daten.');
  if ('n' in b || !partial) { o.n = str(b.n, 60); if (!o.n) bad('Der Name fehlt.'); }
  if ('c' in b || !partial) { o.c = str(b.c, 40); if (!o.c) bad('Das Einsatzgebiet fehlt.'); }
  if ('loc' in b || !partial) { o.loc = str(b.loc, 40); if (!o.loc) bad('Der Ort fehlt.'); }
  if ('risk' in b || !partial) { if (RISKS.indexOf(b.risk) < 0) bad('Ungültiges Risiko.'); o.risk = b.risk; }
  if ('p' in b || 'ph' in b || !partial) {
    const p = 'p' in b ? Number(b.p) : ('ph' in b ? Number(b.ph) * 25 : 0);
    if (!isFinite(p)) bad('Ungültige Phase.');
    o.p = snapP(p); o.ph = o.p / 25; // Phasen: 0 Planung, 25 Mitglieder Sammlung, 50 Briefing, 75 Durchführung, 100 Abgeschlossen
  }
  if ('groups' in b || !partial) { o.groups = cleanGroups(b.groups); }
  return o;
}
function cleanConfig(b) {
  const bad = function (m) { const e = new Error(m); e.status = 400; throw e; };
  if (!b || typeof b !== 'object') bad('Ungültige Daten.');
  const cur = db.config;
  const prep = function (arr, curNames, label, max, withState) {
    if (!Array.isArray(arr) || arr.length < 1 || arr.length > max) bad(label + ': 1 bis ' + max + ' Einträge.');
    const names = {}, origs = {};
    return arr.map(function (it) {
      if (!it || typeof it !== 'object') bad('Ungültiger Eintrag.');
      const n = str(it.n, 30);
      if (!n) bad(label + ': Ein Name fehlt.');
      if (names[n.toLowerCase()]) bad(label + ': „' + n + '“ gibt es doppelt.');
      names[n.toLowerCase()] = 1;
      let o = null;
      if (typeof it.o === 'string' && it.o) {
        if (curNames.indexOf(it.o) < 0 || origs[it.o]) bad(label + ': Ungültiger Bezug.');
        origs[it.o] = 1; o = it.o;
      }
      const r = { o: o, n: n };
      if (withState) {
        if (COLORS.indexOf(it.color) < 0) bad('Ungültige Farbe.');
        r.color = it.color; r.threat = !!it.threat;
      }
      return r;
    });
  };
  const ranks = prep(b.ranks, cur.ranks, 'Ränge', 30, false);
  const states = prep(b.states, stateNames(), 'Labels', 12, true);
  const rtypes = prep(b.rtypes, cur.rtypes, 'Berichtsarten', 8, false);
  // Entfernte Einträge dürfen nirgends mehr verwendet werden
  const gone = function (list, curNames, count, label) {
    const kept = {}; list.forEach(function (x) { if (x.o) kept[x.o] = 1; });
    curNames.forEach(function (nm) {
      if (kept[nm]) return;
      const c = count(nm);
      if (c > 0) bad(label + ' „' + nm + '“ wird noch von ' + c + ' Einträgen verwendet. Weise zuerst etwas anderes zu oder benenne ihn um.');
    });
  };
  const nodes = (db.map && db.map.nodes) || [];
  gone(ranks, cur.ranks, function (nm) { return Object.keys(db.persons).filter(function (k) { return db.persons[k].r === nm; }).length; }, 'Rang');
  gone(states, stateNames(), function (nm) {
    return Object.keys(db.persons).filter(function (k) { return db.persons[k].s === nm; }).length + nodes.filter(function (n) { return n.s === nm; }).length;
  }, 'Label');
  gone(rtypes, cur.rtypes, function (nm) { return Object.keys(db.reports).filter(function (k) { return db.reports[k].t === nm; }).length; }, 'Berichtsart');
  const map = function (list) { const m = {}; list.forEach(function (x) { if (x.o && x.o !== x.n) m[x.o] = x.n; }); return m; };
  return { ranks: ranks, states: states, rtypes: rtypes, rr: map(ranks), rs: map(states), rt: map(rtypes) };
}
function cleanMap(b) {
  const bad = function (m) { const e = new Error(m); e.status = 400; throw e; };
  if (!b || !Array.isArray(b.nodes) || !Array.isArray(b.edges)) bad('Ungültige Karte.');
  if (b.nodes.length > 60) bad('Maximal 60 Systeme.');
  if (b.edges.length > 400) bad('Zu viele Routen.');
  const keys = {};
  const nodes = b.nodes.map(function (n) {
    if (!n || typeof n.k !== 'string' || !/^[A-Za-z0-9_-]{1,24}$/.test(n.k) || keys[n.k]) bad('Ungültiges System.');
    keys[n.k] = 1;
    const x = Number(n.x), y = Number(n.y);
    if (!isFinite(x) || !isFinite(y)) bad('Ungültige Position.');
    const id = str(n.id, 40);
    if (!id) bad('Jedes System braucht einen Namen.');
    if (stateNames().indexOf(n.s) < 0) bad('Ungültiger Status.');
    return { k: n.k, id: id, x: Math.max(-1.5, Math.min(2.5, x)), y: Math.max(-1.5, Math.min(2.5, y)), s: n.s, i: str(n.i, 300) };
  });
  const seen = {}, edges = [];
  b.edges.forEach(function (e) {
    if (!Array.isArray(e) || e.length !== 2 || !keys[e[0]] || !keys[e[1]] || e[0] === e[1]) return;
    const id = [e[0], e[1]].sort().join('|');
    if (seen[id]) return;
    seen[id] = 1;
    edges.push([e[0], e[1]]);
  });
  return { nodes: nodes, edges: edges, rev: Date.now() };
}



/* ---------- Papierkorb: gelöschte Einträge kurz wiederherstellbar (nur im Arbeitsspeicher) ---------- */
const TRASH_TTL = 10 * 60 * 1000, TRASH_MAX = 30, trash = [];
function trashPut(actor, label, restore) { // restore() stellt wieder her und liefert eine Fehlermeldung oder nichts
  const now = Date.now();
  while (trash.length && now - trash[0].ts > TRASH_TTL) trash.shift();
  const id = crypto.randomBytes(6).toString('hex');
  trash.push({ id: id, ts: now, bk: actor.name, label: label, restore: restore });
  while (trash.length > TRASH_MAX) trash.shift();
  return id;
}

/* ---------- Forenbeiträge (WoltLab-HTML) bei Aufnahme, Rauswurf und Fortbildung ---------- */
const forumLib = require('./lib/forum');
const FORUM_IMG_ORIGIN = (function () { try { return new URL(forumLib.FORUM_IMG).origin; } catch (e) { return ''; } })();
const FORUM_THREAD = forumLib.FORUM_THREAD, FORUM_IMG = forumLib.FORUM_IMG, hx = forumLib.hx;
function forumHtml(kind, v) { return forumLib.render(kind, v, db.forum.tpl); }
function forumQueue(kind, v, actor) { // legt einen Forenbeitrag zum Posten bereit
  const labels = { join: 'Aufnahme', leave: 'Rauswurf', exam: 'Fortbildung', promo: 'Beförderung', warn: 'Verwarnung' };
  const o = { id: crypto.randomBytes(6).toString('hex'), kind: kind, ts: Date.now(), status: 'offen', ti: labels[kind] + ': ' + v.rank + ' ' + v.name + (kind === 'exam' ? ' – ' + v.ti : (kind === 'promo' && v.to ? ' – ' + v.to : '')), by: actor ? dispName(actor) : '', html: forumHtml(kind, Object.assign({ actor: actor ? dispName(actor) : '' }, v)) };
  db.forum.posts.push(o);
  while (db.forum.posts.length > 300) db.forum.posts.shift();
  return o;
}

/* ---------- Versionsverlauf (Personen und Berichte) ---------- */
const HIST_MAX = 25;
const HIST_LBL = { persons: { n: 'Name', r: 'Rang', s: 'Zugehörigkeit', p: 'Gefahrenlevel', l: 'Ort', note: 'Notiz', seen: 'Zuletzt gesehen', groups: 'Sichtbarkeit', sp: 'Spezies', look: 'Aussehen', extra: 'Weitere Felder' }, reports: { ti: 'Titel', t: 'Art', cls: 'Geheimhaltung', body: 'Text', extra: 'Zusatzfelder' } };
function histVal(v) {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(function (x) { return x && typeof x === 'object' && 'k' in x ? x.k + ': ' + x.v : String(x); }).join('\n');
  return String(v);
}
function histPush(cur, o, u, skip) { // merkt sich die alten Werte aller geänderten Felder
  const old = {}; let any = false;
  Object.keys(o).forEach(function (k) {
    if (skip && skip.indexOf(k) >= 0) return;
    if (JSON.stringify(o[k]) !== JSON.stringify(cur[k])) { old[k] = cur[k] === undefined ? null : JSON.parse(JSON.stringify(cur[k])); any = true; }
  });
  if (!any) return;
  if (!Array.isArray(cur.hist)) cur.hist = [];
  cur.hist.push({ id: crypto.randomBytes(4).toString('hex'), ts: Date.now(), bk: u.name, old: old });
  while (cur.hist.length > HIST_MAX) cur.hist.shift();
}

/* ---------- HTTP ---------- */
function headers(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src https://fonts.gstatic.com; img-src 'self' data: " + FORUM_IMG_ORIGIN + "; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
}
function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req) {
  return new Promise(function (resolve, reject) {
    let size = 0; const chunks = [];
    req.on('data', function (c) {
      size += c.length;
      if (size > 100 * 1024) { const e = new Error('Anfrage zu groß.'); e.status = 413; reject(e); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', function () {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (e) { const err = new Error('Ungültiges JSON.'); err.status = 400; reject(err); }
    });
    req.on('error', reject);
  });
}
function need(req, perm) {
  const u = sessionUser(req);
  if (!u) { const e = new Error('Bitte melde dich an.'); e.status = 401; throw e; }
  { const nw = Date.now(); if (!u.seen || nw - u.seen > 300000) { u.seen = nw; save(); } } // zuletzt aktiv (höchstens alle 5 Minuten gespeichert)
  if (perm === 'owner' ? u.role !== 'owner' : (perm !== 'viewer' && !can(u, perm))) { const e = new Error('Dafür fehlen dir die Rechte.'); e.status = 403; throw e; }
  return u;
}
let MAIN = '';
function authorId(key, fb) { const u = db.users[key]; return (u && sidDigits(u.sid)) || fb || key || ''; }
function wiaList(x, kind) { // normalisiert: [{k, st: 'ok'|'req', lead}]
  if (!isObj(x.wia)) x.wia = {};
  if (!Array.isArray(x.wia[kind])) x.wia[kind] = [];
  const norm = x.wia[kind].map(function (e) { return typeof e === 'string' ? { k: e, st: 'ok', lead: false } : e; }).filter(function (e) { return e && db.users[e.k] && !db.users[e.k].ris; });
  x.wia[kind].splice(0, x.wia[kind].length);
  norm.forEach(function (e) { x.wia[kind].push(e); });
  return x.wia[kind];
}
function wiaLead(x, kind, u) { return !!u && (u.role === 'owner' || wiaList(x, kind).some(function (e) { return e.k === u.name && e.st === 'ok' && e.lead && !e.ov; })); }
function wiaMember(x, kind, u) { return !!u && (u.role === 'owner' || wiaList(x, kind).some(function (e) { return e.k === u.name && e.st === 'ok' && !e.ov; })); }
function wiaOverseer(x, kind, u) { return !!u && wiaList(x, kind).some(function (e) { return e.k === u.name && e.ov; }); }
function canOversee(u) { return !!u && !u.ris && (u.role === 'owner' || u.role === 'editor'); }
const DOC_TYPES = ['Gespräch', 'Protokoll', 'Eliminierung'];
function docsOut(x, me, kinds) {
  const o = {};
  kinds.forEach(function (k) {
    const mem = wiaMember(x, k, me);
    if (!mem && !wiaOverseer(x, k, me)) return;
    if (!mem) { if (!o.ro) o.ro = {}; o.ro[k] = true; }
    o[k] = ((isObj(x.docs) && Array.isArray(x.docs[k])) ? x.docs[k] : []).map(function (d) { return { id: d.id, type: d.type, title: d.title || '', text: d.text, by: authorId(d.bk, d.by), ts: d.ts, edited: d.edited || 0, mine: d.bk === me.name }; }).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
  });
  return o;
}
function wiaOut(x, me, kinds) {
  const o = { watch: [], kos: [], order: [], over: { watch: [], kos: [], order: [] }, lead: { watch: false, kos: false, order: false } };
  (kinds || ['watch', 'kos']).forEach(function (k) {
    if (k !== 'order' && !x[k]) return;
    const lead = wiaLead(x, k, me);
    o.lead[k] = lead;
    wiaList(x, k).forEach(function (e) {
      const u = db.users[e.k], mine = !!me && me.name === e.k;
      if (e.ov) { o.over[k].push({ sid: u.sid || dispName(u), mine: mine }); return; }
      if (e.st !== 'ok' && !lead && !mine) return;
      o[k].push({ sid: u.sid || dispName(u), mine: mine, st: e.st, lead: !!e.lead });
    });
  });
  return o;
}
function sidDigits(s) { return String(s || '').replace(/\D/g, ''); }
function canDecl(u) { return !!u && !u.ris && !u.blocked && (u.role === 'owner' || !!u.decl); }
const NAVKEYS = ['dashboard', 'register', 'berichte', 'karte', 'ops', 'auftraege', 'archiv', 'ris', 'ermittler', 'logs', 'konto', 'aufgaben'];
function cleanPrefs(b) {
  const o = { accent: '', density: 'normal', nav: [], hide: [], theme: 'dark', bg: '', font: 'display', radius: 'normal', scale: 100, contrast: 'normal', stars: true, ticker: true, scan: true, calm: false, noboot: false, wide: false, start: '' };
  if (!b || typeof b !== 'object') return o;
  if (typeof b.bg === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.bg)) o.bg = b.bg.toLowerCase();
  if (['dark', 'graphite', 'navy'].indexOf(b.theme) >= 0) o.theme = b.theme;
  if (['display', 'system', 'mono'].indexOf(b.font) >= 0) o.font = b.font;
  if (['square', 'normal', 'round'].indexOf(b.radius) >= 0) o.radius = b.radius;
  if (['normal', 'high'].indexOf(b.contrast) >= 0) o.contrast = b.contrast;
  if (typeof b.scale === 'number' && isFinite(b.scale)) o.scale = Math.max(80, Math.min(140, Math.round(b.scale)));
  ['stars', 'ticker', 'scan'].forEach(function (k) { if (typeof b[k] === 'boolean') o[k] = b[k]; });
  ['calm', 'noboot', 'wide'].forEach(function (k) { if (typeof b[k] === 'boolean') o[k] = b[k]; });
  if (typeof b.start === 'string' && NAVKEYS.indexOf(b.start) >= 0) o.start = b.start;
  if (typeof b.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.accent)) o.accent = b.accent.toLowerCase();
  if (['min', 'normal', 'big'].indexOf(b.density) >= 0) o.density = b.density;
  if (Array.isArray(b.nav)) b.nav.forEach(function (k) { if (NAVKEYS.indexOf(k) >= 0 && o.nav.indexOf(k) < 0) o.nav.push(k); });
  if (Array.isArray(b.hide)) b.hide.forEach(function (k) { if (NAVKEYS.indexOf(k) >= 0 && k !== 'konto' && o.hide.indexOf(k) < 0) o.hide.push(k); });
  return o;
}
function isRatUser(x) { return /^ratsmitglied(er)?$/.test(String(x.groupLabel || (db.roles[x.role] || {}).label || '').trim().toLowerCase()); }
function canForum(x) { return !!x && !x.ris && !x.blocked && !x.untouchable && x.name !== MAIN && !isRatUser(x) && (x.role === 'editor' || x.role === 'owner' || !!(db.guards[x.name] && db.guards[x.name].trainer)); }
function canRecruit(x) { return !!x && !x.ris && !x.blocked; } // Vorschläge abgeben darf jedes normale Konto (Prüfung: Recht „Wachen Register“)
function canRecruitReview(x) { return !!x && !x.ris && !x.blocked && !!rolePerms(x).guards; }
const RC_ST = ['offen', 'in Prüfung', 'angenommen', 'abgelehnt'];
function publicUser(u) { return { name: u.name, display: dispName(u), sid: u.sid || '', role: u.role, label: u.groupLabel || (db.roles[u.role] || {}).label || u.role, perms: u.ris ? {} : Object.assign({}, rolePerms(u), u.risx ? { ris: true } : {}, u.taskx ? { tasks: true } : {}), rank: rankOf(u.role), inv: !!u.inv && !u.ris, decl: canDecl(u), ris: !!u.ris, main: u.name === MAIN, fx: canForum(u), rc: canRecruit(u), rcr: canRecruitReview(u), mustChange: !!u.mustChange, expires: u.expires || 0, prefs: u.prefs || null, dc: u.discord ? { name: u.discord.name } : null }; }
function cleanUntil(x) {
  const n = Number(x), now = Date.now();
  if (!isFinite(n) || n < now + 60000 || n > now + 400 * 86400000) { const e = new Error('Das Ablaufdatum muss zwischen 1 Minute und 400 Tagen in der Zukunft liegen.'); e.status = 400; throw e; }
  return Math.round(n);
}
function untilTxt(t) { return new Date(t).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
function newId() { return crypto.randomBytes(6).toString('hex'); }
function validPassword(p) {
  if (typeof p !== 'string' || p.length < 5 || p.length > 200 || !/\p{L}/u.test(p) || !/[0-9]/.test(p)) {
    const e = new Error('Das Passwort braucht mindestens 5 Zeichen mit Buchstaben und Zahlen.'); e.status = 400; throw e;
  }
}
function genPassword() {
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz', D = '23456789', ALL = L + D;
  for (;;) {
    let s = '';
    for (let i = 0; i < 12; i++) s += ALL[crypto.randomInt(ALL.length)];
    if (/[A-Za-z]/.test(s) && /[0-9]/.test(s)) return s.replace(/(.{4})(?=.)/g, '$1-');
  }
}


/* ---------- Discord-Verknüpfung (OAuth2, nur Scope "identify") ---------- */
const DC_ID = String(process.env.DISCORD_CLIENT_ID || '').trim(), DC_SECRET = String(process.env.DISCORD_CLIENT_SECRET || '').trim();
const DC_API = (process.env.DISCORD_API || 'https://discord.com/api/v10').replace(/\/+$/, '');
const DC_AUTH = process.env.DISCORD_AUTHORIZE_URL || 'https://discord.com/oauth2/authorize';
const DC_ON = !!(DC_ID && DC_SECRET);
const dcStates = new Map();
function baseUrl(req) {
  if (process.env.PUBLIC_URL && process.env.PUBLIC_URL.trim()) { let pu = process.env.PUBLIC_URL.trim().replace(/\/+$/, ''); if (!/^https?:\/\//i.test(pu)) pu = 'https://' + pu; return pu; }
  const host = String((TRUST_PROXY && req.headers['x-forwarded-host']) || req.headers.host || 'localhost').split(',')[0].trim();
  return (isHttps(req) ? 'https://' : 'http://') + host;
}
function dcCleanStates() { const n = Date.now(); dcStates.forEach(function (s, k) { if (s.exp < n) dcStates.delete(k); }); }
async function dcFetch(url, opts) {
  const ac = new AbortController(), t = setTimeout(function () { ac.abort(); }, 10000);
  try { return await fetch(url, Object.assign({ signal: ac.signal }, opts)); } finally { clearTimeout(t); }
}
async function dcIdentify(code, redirect) {
  const tr = await dcFetch(DC_API + '/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: DC_ID, client_secret: DC_SECRET, grant_type: 'authorization_code', code: code, redirect_uri: redirect }).toString() });
  if (!tr.ok) throw new Error('token');
  const tj = await tr.json();
  if (!tj || typeof tj.access_token !== 'string') throw new Error('token');
  const mr = await dcFetch(DC_API + '/users/@me', { headers: { Authorization: 'Bearer ' + tj.access_token } });
  if (!mr.ok) throw new Error('me');
  const me = await mr.json();
  if (!me || !/^\d{5,25}$/.test(String(me.id))) throw new Error('me');
  return { id: String(me.id), name: str(me.global_name || me.username || 'Discord', 60) };
}
function dcRedirect(res, qs) { res.writeHead(302, { Location: '/?dc=' + qs, 'Cache-Control': 'no-store' }); res.end(); }


function shareDecl(u, tok, pw, note) {
  const e = db.declass[tok], id = newId();
  db.ris.decl[id] = { tok: tok, ti: e.ti, pw: pw, dts: e.ts, note: note || '', by: dispName(u), bk: u.name, ts: Date.now() };
  logAct(u, 'RIS: Deklassifizierung gesendet', e.ti); bump();
  return id;
}

/* ---------- Deklassifizierung: gemeinsame Hilfen für Berichte und Akten ---------- */
function dKind(e) { return e && (e.kind === 'person' || e.kind === 'file') ? e.kind : 'report'; }
function dropFileDeclass(ids) { Object.keys(db.declass).forEach(function (t) { if (db.declass[t].kind === 'file' && ids.indexOf(db.declass[t].rid) >= 0) delete db.declass[t]; }); }
function fileDc(me, f) { const t = declassOf('file', f.id); return t ? { by: sidDigits(db.declass[t].decSid) || db.declass[t].decName, ts: db.declass[t].ts, token: canDecl(me) ? t : undefined } : null; }
function declassOf(kind, id) { return Object.keys(db.declass).filter(function (t) { return db.declass[t].rid === id && dKind(db.declass[t]) === kind; })[0]; }
function personDText(p) {
  const rows = [['Rang', p.r], ['Zugehörigkeit', p.s], ['Gefahrenlevel', String(p.p)], ['Ort', p.l], ['Spezies', p.sp], ['Zuletzt gesehen', p.seen]]
    .filter(function (r) { return r[1] !== undefined && r[1] !== null && String(r[1]).trim() !== ''; }).map(function (r) { return r[0] + ': ' + r[1]; });
  const parts = [rows.join('\n')];
  if (p.look && String(p.look).trim()) parts.push('## Aussehen', String(p.look).trim());
  if (p.note && String(p.note).trim()) parts.push('## Notiz', String(p.note).trim());
  return parts.join('\n\n');
}
/* ---------- Aufgaben an Konten ---------- */
function addNote(user, o) {
  if (!db.users[user]) return;
  const l = db.notes[user] = Array.isArray(db.notes[user]) ? db.notes[user] : [];
  l.push(Object.assign({ id: newId(), ts: Date.now() }, o));
  if (l.length > 100) l.splice(0, l.length - 100);
}
function taskSweep() {
  const n = Date.now(); let ch = false;
  Object.keys(db.tasks).forEach(function (id) {
    const t = db.tasks[id];
    if (t.st === 'open' && t.due && t.due <= n && !t.late) { t.late = n; addNote(t.by, { kind: 'late', tid: id, ti: t.ti, to: t.to, toName: db.users[t.to] ? dispName(db.users[t.to]) : t.to, due: t.due }); ch = true; }
  });
  if (ch) save();
}
setInterval(function () { try { taskSweep(); } catch (e) { /* ignorieren */ } }, 20000);
function taskOut(id, t, full) {
  const tu = db.users[t.to], bu = db.users[t.by];
  return { id: id, ti: t.ti, text: t.text, due: t.due || 0, ts: t.ts, st: t.st, doneTs: t.doneTs || 0, reply: t.reply || '', late: !!t.late,
    by: authorId(t.by, t.byName), to: t.to, toName: tu ? dispName(tu) : t.to, toSid: tu ? (tu.sid || '') : '', byFull: full && bu ? dispName(bu) : undefined };
}
async function api(req, res, url) {
  const method = req.method, p = url.pathname;
  if (method !== 'GET') {
    if (req.headers['x-requested-with'] !== 'shadow-net' || !/^application\/json/.test(req.headers['content-type'] || (method === 'DELETE' ? 'application/json' : ''))) {
      return send(res, 400, { error: 'Ungültige Anfrage.' });
    }
  }
  if (p === '/api/discord/callback' && method === 'GET') {
    const ip = clientIp(req);
    dcCleanStates();
    const st = dcStates.get(url.searchParams.get('state') || '');
    if (st) dcStates.delete(url.searchParams.get('state'));
    if (!DC_ON || !st || st.exp < Date.now()) return dcRedirect(res, 'state');
    if (url.searchParams.get('error') || !url.searchParams.get('code')) return dcRedirect(res, 'denied');
    if (limited('dc:' + ip, 20)) return dcRedirect(res, 'limit');
    let id;
    try { id = await dcIdentify(String(url.searchParams.get('code')).slice(0, 200), baseUrl(req) + '/api/discord/callback'); }
    catch (e) { fail('dc:' + ip); return dcRedirect(res, 'error'); }
    const holder = Object.keys(db.users).map(function (k) { return db.users[k]; }).filter(function (x) { return x.discord && x.discord.id === id.id; })[0];
    if (st.mode === 'link') {
      const u = db.users[st.user];
      if (!u || u.blocked) return dcRedirect(res, 'error');
      if (holder && holder.name !== u.name) return dcRedirect(res, 'used');
      u.discord = { id: id.id, name: id.name, ts: Date.now() };
      logAct(u, 'Discord verbunden', id.name); save();
      return dcRedirect(res, 'linked');
    }
    if (!holder) { fail('dc:' + ip); return dcRedirect(res, 'unlinked'); }
    const u = holder;
    if (u.blocked) { logAct(u, 'Anmeldung abgelehnt', 'Konto gesperrt (Discord)'); save(); return dcRedirect(res, 'blocked'); }
    if (u.expires && u.expires <= Date.now()) { logAct(u, 'Anmeldung abgelehnt', 'Temporäres Konto abgelaufen (Discord)'); save(); return dcRedirect(res, 'expired'); }
    u.discord.name = id.name;
    setCookie(res, req, makeToken(u.name), Math.floor(SESSION_MS / 1000));
    logAct(u, 'Anmeldung', 'über Discord'); save();
    return dcRedirect(res, 'ok');
  }
  if (p === '/api/discord/start' && method === 'POST') {
    if (DC_ON && !/^\d{15,25}$/.test(DC_ID)) return send(res, 400, { error: 'DISCORD_CLIENT_ID ist ungültig: Es muss die reine Zahl (Application ID) aus dem Discord Developer Portal sein, ohne Leerzeichen oder Anführungszeichen.' });
    if (!DC_ON) return send(res, 400, { error: 'Discord ist auf diesem Server nicht eingerichtet.' });
    const b = await readBody(req), mode = b.mode === 'link' ? 'link' : 'login';
    let su = null;
    if (mode === 'link') { su = sessionUser(req); if (!su) return send(res, 401, { error: 'Bitte zuerst anmelden.' }); if (su.mustChange) return send(res, 403, { error: 'Bitte vergib zuerst ein eigenes Passwort.', code: 'must_change' }); }
    if (limited('dcs:' + clientIp(req), 30)) return send(res, 429, { error: 'Zu viele Versuche. Bitte warte etwas.' });
    fail('dcs:' + clientIp(req));
    dcCleanStates();
    if (dcStates.size > 2000) return send(res, 503, { error: 'Bitte später erneut versuchen.' });
    const state = crypto.randomBytes(24).toString('hex');
    dcStates.set(state, { mode: mode, user: su ? su.name : '', exp: Date.now() + 10 * 60 * 1000 });
    const q = new URLSearchParams({ client_id: DC_ID, response_type: 'code', scope: 'identify', redirect_uri: baseUrl(req) + '/api/discord/callback', state: state, prompt: 'consent' });
    return send(res, 200, { url: DC_AUTH + '?' + q.toString() });
  }
  if (p === '/api/discord/unlink' && method === 'POST') {
    const su = need(req, 'viewer');
    if (su.discord) { logAct(su, 'Discord getrennt', su.discord.name); delete su.discord; save(); }
    return send(res, 200, { ok: true });
  }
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
  if (p === '/api/public/declass' && method === 'POST') {
    const b = await readBody(req);
    const tok = typeof b.token === 'string' ? b.token.slice(0, 60) : '', pw = typeof b.password === 'string' ? b.password.slice(0, 100) : '';
    const ipk = 'dc:' + clientIp(req), tk = 'dct:' + tok;
    if (limited(ipk, 15) || limited(tk, 30)) return send(res, 429, { error: 'Zu viele Versuche. Bitte warte etwa 15 Minuten.' });
    if (db.lockdown.active) return send(res, 503, { error: 'Die Wächter Datenbank ist gerade gesperrt.' });
    const e = /^[a-f0-9]{30}$/.test(tok) ? db.declass[tok] : null;
    if (!e || !pw || !checkPw(pw, e.hash)) { fail(ipk); fail(tk); return send(res, 403, { error: 'Link oder Passwort ungültig.' }); }
    return send(res, 200, { ti: e.ti, t: e.t, d: e.d, byName: e.byName, body: e.body, extra: Array.isArray(e.extra) ? e.extra : [], decName: sidDigits(e.decSid) || e.decName, ts: e.ts });
  }
  if (db.lockdown.active && ['/api/session', '/api/login', '/api/logout'].indexOf(p) < 0) {
    const lu = sessionUser(req);
    if (lu && !can(lu, 'lockdown')) return send(res, 403, { error: 'Notfall: Die Seite ist für dein Konto gesperrt.', code: 'lockdown' });
  }
  if (['/api/session', '/api/login', '/api/logout', '/api/password', '/api/prefs', '/api/discord/start', '/api/discord/unlink'].indexOf(p) < 0 && !/^\/api\/ris(\/|$)/.test(p)) {
    const ru0 = sessionUser(req);
    if (ru0 && ru0.ris) return send(res, 403, { error: 'Dieses Konto hat nur Zugriff auf „RIS Kooperation“.', code: 'ris_only' });
  }
  if (['/api/session', '/api/login', '/api/logout', '/api/password'].indexOf(p) < 0) {
    const cu = sessionUser(req);
    if (cu && cu.mustChange) return send(res, 403, { error: 'Bitte vergib zuerst ein eigenes Passwort.', code: 'must_change' });
  }
  if (p === '/api/session' && method === 'GET') {
    const u = sessionUser(req);
    return send(res, 200, { user: u ? publicUser(u) : null, lockdown: !!db.lockdown.active, discord: DC_ON });
  }
  if (p === '/api/login' && method === 'POST') {
    const b = await readBody(req);
    const ip = clientIp(req), name = userKey(str(b.username, 60));
    if (limited('ip:' + ip, 8) || limited('u:' + name, 30)) return send(res, 429, { error: 'Zu viele Versuche. Bitte warte 15 Minuten.' });
    const u = db.users[name];
    const ok = u ? checkPw(String(b.password || ''), u.hash) : (checkPw('x', 'scrypt$00$00'), false);
    if (!ok) { fail('ip:' + ip); fail('u:' + name); logAct(u || null, 'Anmeldung fehlgeschlagen', u ? '' : 'Name: ' + name); save(); return send(res, 401, { error: 'Benutzername oder Passwort stimmt nicht.' }); }
    if (u.blocked) { logAct(u, 'Anmeldung abgelehnt', 'Konto gesperrt'); save(); return send(res, 401, { error: 'Dieses Konto ist gesperrt. Bitte wende dich an die Schatten Leitung.' }); }
    if (u.expires && u.expires <= Date.now()) { logAct(u, 'Anmeldung abgelehnt', 'Temporäres Konto abgelaufen'); save(); return send(res, 401, { error: 'Dieses temporäre Konto ist abgelaufen. Bitte die Schatten Leitung um eine Verlängerung.' }); }
    fails.delete('ip:' + ip); fails.delete('u:' + name);
    setCookie(res, req, makeToken(u.name), Math.floor(SESSION_MS / 1000));
    logAct(u, 'Anmeldung', ''); save();
    return send(res, 200, { user: publicUser(u), lockdown: !!db.lockdown.active });
  }
  if (p === '/api/logout' && method === 'POST') {
    const lo = sessionUser(req);
    if (lo) { logAct(lo, 'Abmeldung', ''); save(); }
    setCookie(res, req, '', 0);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/data' && method === 'GET') {
    need(req, 'viewer');
    const since = Number(url.searchParams.get('since'));
    if (since === db.rev) return send(res, 200, { same: true, rev: db.rev });
    const me = sessionUser(req);
    const persons = Object.keys(db.persons).filter(function (id) { return canSee(me, db.persons[id]); })
      .map(function (id) { const x = db.persons[id]; const dcT = declassOf('person', id); return Object.assign({ id: id }, x, { hist: undefined, hn: (x.hist || []).length, dc: dcT ? { by: sidDigits(db.declass[dcT].decSid) || db.declass[dcT].decName, ts: db.declass[dcT].ts, token: canDecl(me) ? dcT : undefined } : null, wia: wiaOut(x, me), docs: docsOut(x, me, ['watch', 'kos']), files: (Array.isArray(x.files) ? x.files : []).filter(function (f) { return canSee(me, f); }).map(function (f) { return Object.assign({}, f, { byName: authorId(f.by, f.byName), dc: fileDc(me, f) }); }) }); })
      .sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
    const reports = Object.keys(db.reports).map(function (id) { const x = db.reports[id]; const dcT = declassOf('report', id); return Object.assign({ id: id }, x, { hist: undefined, hn: (x.hist || []).length, byName: authorId(x.by, x.byName), dc: dcT ? { by: sidDigits(db.declass[dcT].decSid) || db.declass[dcT].decName, ts: db.declass[dcT].ts, token: canDecl(me) ? dcT : undefined } : null }, { files: (Array.isArray(x.files) ? x.files : []).filter(function (f) { return canSee(me, f); }).map(function (f) { return Object.assign({}, f, { byName: authorId(f.by, f.byName), dc: fileDc(me, f) }); }) }); })
      .filter(function (r) { return canRead(me, r.cls); })
      .sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    const orders = Object.keys(db.orders).map(function (id) { const x = db.orders[id]; return { id: id, ti: x.ti, target: x.target, why: x.why, desc: x.desc, by: authorId(x.bk, x.by), mine: x.bk === me.name, ts: x.ts, edited: x.edited || 0, wia: wiaOut(x, me, ['order']), docs: docsOut(x, me, ['order']) }; })
      .sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    return send(res, 200, { orders: orders, me: publicUser(me), groups: groupsList(), rev: db.rev, persons: persons, map: db.map, reports: reports, config: db.config, lockdown: !!db.lockdown.active,
      ops: Object.keys(db.ops).filter(function (id) { return canSee(me, db.ops[id]); }).map(function (id) { return Object.assign({ id: id }, db.ops[id]); }).sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); }) });
  }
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
  let m = /^\/api\/persons\/([A-Za-z0-9_-]{1,40})$/.exec(p);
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

  const guardOut = function (x) { // keine Akte: RIS, unantastbare Konten, Haupt-Owner und Gruppe „Ratsmitglied“
    const lbl = String(x.groupLabel || (db.roles[x.role] || {}).label || '').trim().toLowerCase();
    return !!(x.ris || x.untouchable || x.name === MAIN || /^ratsmitglied(er)?$/.test(lbl));
  };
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
  return send(res, 404, { error: 'Nicht gefunden.' });
}

const server = http.createServer(function (req, res) {
  headers(res);
  const url = new URL(req.url, 'http://x');
  if (url.pathname.indexOf('/api/') === 0) {
    api(req, res, url).catch(function (e) {
      if (!e.status) console.error('API-Fehler bei ' + req.method + ' ' + url.pathname + ':', e && e.stack || e);
      if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Serverfehler (' + String(e && e.message || e).slice(0, 160) + ').' });
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  if (url.pathname === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  if (/^\/d\/[a-f0-9]{30}$/.test(url.pathname)) {
    fs.readFile(DECL_FILE, function (err, buf) {
      if (err) { res.writeHead(500); return res.end('d.html fehlt'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
    return;
  }
  if (url.pathname === '/assets/style.css' || url.pathname === '/assets/app.js') {
    const isCss = url.pathname.endsWith('.css');
    fs.readFile(path.join(__dirname, 'public', isCss ? 'style.css' : 'app.js'), function (err, buf) {
      if (err) { res.writeHead(404); return res.end('Nicht gefunden'); }
      res.writeHead(200, { 'Content-Type': (isCss ? 'text/css' : 'application/javascript') + '; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
    return;
  }
  if (url.pathname === '/' || url.pathname === '/index.html') {
    fs.readFile(INDEX_FILE, function (err, buf) {
      if (err) { res.writeHead(500); return res.end('index.html fehlt'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      let page = buf.toString('utf8');
      res.end(req.method === 'HEAD' ? undefined : page);
    });
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Nicht gefunden');
});

remotePull().then(function () {
  load();
  server.listen(PORT, '0.0.0.0', function () {
    console.log('Wächter Datenbank läuft auf Port ' + PORT + ' (Daten: ' + DATA_DIR + (REMOTE ? ', Dauerspeicher aktiv' : ', FLÜCHTIG: ohne Dauerspeicher gehen Änderungen beim Neustart verloren') + ')');
  });
});
