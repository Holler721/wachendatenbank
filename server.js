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
  await routes.tasks(req, res, url, p, method);
  if (res.writableEnded) return;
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
  await routes.content(req, res, url, p, method);
  if (res.writableEnded) return;
  await routes.invarch(req, res, url, p, method);
  if (res.writableEnded) return;
  await routes.guards(req, res, url, p, method);
  if (res.writableEnded) return;
  await routes.search(req, res, url, p, method);
  if (res.writableEnded) return;
  await routes.ris(req, res, url, p, method);
  if (res.writableEnded) return;
  await routes.users(req, res, url, p, method);
  if (res.writableEnded) return;
  return send(res, 404, { error: 'Nicht gefunden.' });
}

function guardOut(x) { // keine Akte im Wachen Register: RIS, unantastbare Konten, Haupt-Owner und Gruppe „Ratsmitglied“
  const lbl = String(x.groupLabel || (db.roles[x.role] || {}).label || '').trim().toLowerCase();
  return !!(x.ris || x.untouchable || x.name === MAIN || /^ratsmitglied(er)?$/.test(lbl));
}
const ctx = {
  get MAIN() { return MAIN; },
  get db() { return db; },
  get remoteOk() { return remoteOk; },
  guardOut, ARC_SPEC, BUILTIN, DOC_TYPES, FORUM_THREAD, HIST_LBL, INV_SPEC, LOG_MAX, OP_PHASES, PERMS, PERM_LBL, RANK_OWNER, RC_ST, REMOTE, SESSION_MS, TRASH_TTL, addNote, authorId, baseUrl, bump, can, canAssign, canDecl, canForum, canOversee, canRead, canRecruit, canRecruitReview, canSee, canTouch, checkPw, cleanArc, cleanConfig, cleanDisplay, cleanGroups, cleanInv, cleanMap, cleanOp, cleanPerson, cleanPrefs, cleanRank, cleanReport, cleanSid, cleanUntil, crypto, dKind, declassOf, dispName, dropFileDeclass, fail, forumLib, forumQueue, fullDate, genPassword, genSid, hashPw, histPush, histVal, isObj, limited, logAct, makeToken, need, needInv, newId, permsSubset, personDText, publicUser, rankOf, readBody, rolePerms, rolesList, save, send, setCookie, shareDecl, snapP, str, taskOut, taskSweep, trash, trashPut, untilTxt, userKey, validPassword, wiaLead, wiaList, wiaMember
};
const routes = {};
routes.tasks = require('./routes/tasks')(ctx);
routes.content = require('./routes/content')(ctx);
routes.invarch = require('./routes/invarch')(ctx);
routes.guards = require('./routes/guards')(ctx);
routes.search = require('./routes/search')(ctx);
routes.ris = require('./routes/ris')(ctx);
routes.users = require('./routes/users')(ctx);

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
