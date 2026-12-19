'use strict';
/* Startet den Server mit leerer Datenbank und liefert einen kleinen HTTP-Client. */
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

let nextPort = 4100 + Math.floor(Math.random() * 500);
const OWNER_PW = 'Testpass123';

async function start() {
  const port = nextPort++;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdb-'));
  const srv = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..'), env: Object.assign({}, process.env, { PORT: String(port), DATA_DIR: dir, OWNER_PASSWORD: OWNER_PW }) });
  await new Promise(function (ok, fail) {
    let tries = 0;
    (function ping() {
      const q = http.get({ port: port, path: '/healthz' }, function (r) { r.resume(); ok(); });
      q.on('error', function () { if (++tries > 50) fail(new Error('Server startet nicht')); else setTimeout(ping, 100); });
    })();
  });
  function client() {
    let ck = '';
    return function (method, p, body) {
      return new Promise(function (resolve) {
        const q = http.request({ port: port, path: p, method: method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'shadow-net', Cookie: ck } }, function (res) {
          let d = '';
          (res.headers['set-cookie'] || []).forEach(function (c) { ck = c.split(';')[0]; });
          res.on('data', function (x) { d += x; });
          res.on('end', function () { let j; try { j = JSON.parse(d); } catch (e) { j = d; } resolve({ s: res.statusCode, j: j }); });
        });
        if (body) q.write(JSON.stringify(body));
        q.end();
      });
    };
  }
  async function owner() { const c = client(); await c('POST', '/api/login', { username: 'owner', password: OWNER_PW }); return c; }
  /* legt ein Konto an, meldet es an und setzt ein eigenes Passwort */
  async function account(o, name, role) {
    const r = await o('POST', '/api/users', { username: name, role: role });
    const pw = r.j.password, c = client();
    await c('POST', '/api/login', { username: name, password: pw });
    await c('POST', '/api/password', { current: pw, next: 'NeuesPasswort123' });
    return c;
  }
  return { port: port, client: client, owner: owner, account: account, stop: function () { srv.kill(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} } };
}
module.exports = { start: start };
