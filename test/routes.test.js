'use strict';
/* Rauchtest für alle Routen-Module: jede Gruppe wird einmal durchlaufen. */
const test = require('node:test');
const assert = require('node:assert');
const { start } = require('./helpers');

test('Routen', async function (t) {
  const s = await start();
  t.after(s.stop);
  const o = await s.owner();
  const ed = await s.account(o, 'Ed Rat', 'editor');
  const ag = await s.account(o, 'Phan Tom', 'agent');
  const cfg = (await o('GET', '/api/data')).j.config;

  await t.test('Personen, Akten, Berichte, Operationen', async function () {
    const pid = (await ag('POST', '/api/persons', { n: 'Test Person', r: cfg.ranks[0], s: cfg.states[0].name, p: 30, l: 'Coruscant' })).j.id;
    assert.ok(pid);
    assert.strictEqual((await ag('PATCH', '/api/persons/' + pid, { p: 40 })).s, 200);
    const fid = (await ag('POST', '/api/persons/' + pid + '/files', { title: 'Akte', text: 'Text' })).j.id;
    assert.ok(fid);
    assert.strictEqual((await ag('GET', '/api/persons/' + pid + '/history')).s, 200);
    assert.strictEqual((await ag('DELETE', '/api/persons/' + pid + '/files/' + fid)).s, 200);
    const rid = (await ag('POST', '/api/reports', { t: cfg.rtypes[0], cls: 'Offen', ti: 'Bericht', body: 'x' })).j.id;
    assert.ok(rid);
    assert.strictEqual((await ag('DELETE', '/api/reports/' + rid)).s, 200);
    const op = await ag('POST', '/api/ops', { n: 'Op Test', c: 'Sektor', loc: 'Coruscant', risk: 'niedrig', p: 0 });
    assert.strictEqual(op.s, 200);
    assert.strictEqual((await ag('DELETE', '/api/persons/' + pid)).s, 200);
  });

  await t.test('Aufgaben', async function () {
    const r = await ed('POST', '/api/tasks', { ti: 'Auftrag', text: 'Bitte erledigen', to: ['Phan Tom'] });
    assert.strictEqual(r.s, 200);
    const mine = (await ag('GET', '/api/tasks')).j.mine;
    assert.strictEqual(mine.length, 1);
    assert.strictEqual((await ag('POST', '/api/tasks/' + mine[0].id + '/done', { reply: 'ok' })).s, 200);
  });

  await t.test('Archiv und Ermittler', async function () {
    assert.strictEqual((await ed('POST', '/api/archive/tasks', { ti: 'Grundausbildung', text: 'x' })).s, 200);
    assert.strictEqual((await ed('GET', '/api/archive')).s, 200);
    assert.strictEqual((await ag('GET', '/api/inv')).s, 403, 'ohne Freigabe kein Zugriff');
  });

  await t.test('Wachen Register, Suche, Rekrutierung', async function () {
    const g = await ed('GET', '/api/guards');
    assert.strictEqual(g.s, 200);
    assert.ok(g.j.list.some(function (x) { return /Phan/.test(x.display); }));
    assert.strictEqual((await ed('GET', '/api/search?q=Phan')).s, 200);
    assert.strictEqual((await ag('POST', '/api/recruits', { name: 'Kandidat', rank: 'Padawan', why: 'Gut' })).s, 200);
  });

  await t.test('RIS', async function () {
    const r = await o('GET', '/api/ris');
    assert.strictEqual(r.s, 200);
    const w = await o('POST', '/api/ris/wachen', { ti: 'Austausch', text: 'Text' });
    assert.strictEqual(w.s, 200);
    assert.strictEqual((await o('DELETE', '/api/ris/wachen/' + w.j.id)).s, 200);
  });

  await t.test('Konten', async function () {
    const l = await o('GET', '/api/users');
    assert.strictEqual(l.s, 200);
    assert.ok(l.j.users.length >= 3);
    const c = await o('POST', '/api/users', { username: 'Loesch Mich', role: 'viewer' });
    assert.strictEqual(c.s, 200);
    assert.strictEqual((await o('PATCH', '/api/users/' + encodeURIComponent('loesch mich'), { blocked: true })).s, 200);
    assert.strictEqual((await o('DELETE', '/api/users/' + encodeURIComponent('loesch mich'))).s, 200);
    assert.strictEqual((await o('GET', '/api/logs')).s, 200);
  });
});
