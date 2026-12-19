'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { start } = require('./helpers');

test('Rückgängig nach Löschen', async function (t) {
  const s = await start();
  t.after(s.stop);
  const o = await s.owner();
  const ed = await s.account(o, 'Ed Rat', 'editor');
  const other = await s.account(o, 'Anderer Rat', 'editor');

  await t.test('Person wiederherstellen, nur durch den Löschenden, nur einmal', async function () {
    const id = (await ed('POST', '/api/persons', { n: 'Testperson', r: (await ed('GET', '/api/data')).j.config.ranks[0], s: (await ed('GET', '/api/data')).j.config.states[0].name, p: 10, l: 'Ort' })).j.id;
    assert.ok(id);
    const d = await ed('DELETE', '/api/persons/' + id);
    assert.ok(d.j.undo);
    assert.ok(!(await ed('GET', '/api/data')).j.persons.some(function (x) { return x.id === id; }));
    assert.strictEqual((await other('POST', '/api/undo/' + d.j.undo)).s, 403);
    assert.strictEqual((await ed('POST', '/api/undo/' + d.j.undo)).s, 200);
    assert.ok((await ed('GET', '/api/data')).j.persons.some(function (x) { return x.id === id; }));
    assert.strictEqual((await ed('POST', '/api/undo/' + d.j.undo)).s, 404);
  });

  await t.test('Rekrutierungs-Vorschlag wiederherstellen', async function () {
    const id = (await ed('POST', '/api/recruits', { name: 'Kandidat', rank: 'Padawan', why: 'Gut' })).j.id;
    const d = await ed('DELETE', '/api/recruits/' + id);
    assert.ok(d.j.undo);
    assert.strictEqual((await ed('GET', '/api/recruits')).j.list.length, 0);
    await ed('POST', '/api/undo/' + d.j.undo);
    assert.strictEqual((await ed('GET', '/api/recruits')).j.list.length, 1);
  });

  await t.test('Unbekannte Undo-Id', async function () {
    assert.strictEqual((await ed('POST', '/api/undo/abcdef123456')).s, 404);
  });
});
