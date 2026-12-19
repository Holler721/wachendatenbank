'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { start } = require('./helpers');

test('Forenbeiträge und Vorlagen', async function (t) {
  const s = await start();
  t.after(s.stop);
  const o = await s.owner();
  const ed = await s.account(o, 'Ed Rat', 'editor');

  await t.test('Beförderung und Verwarnung erzeugen Beiträge, Lob nicht', async function () {
    await o('POST', '/api/users', { username: 'Neu Mann', role: 'agent' });
    const key = (await ed('GET', '/api/guards')).j.list.filter(function (x) { return /Neu/.test(x.display); })[0].key;
    const u = '/api/guards/' + encodeURIComponent(key) + '/events';
    let r = await ed('POST', u, { kind: 'Beförderung', from: 'Schatten', to: 'Phantom', note: 'Gut <i>x</i>' });
    assert.ok(r.j.forum.html.includes('von Schatten zum Phantom'));
    assert.ok(r.j.forum.html.includes('&lt;i&gt;'));
    r = await ed('POST', u, { kind: 'Verwarnung', ti: 'Zu spät', note: 'Zweites Mal' });
    assert.ok(r.j.forum.html.includes('Zu spät<br>Zweites Mal'));
    assert.ok(!(await ed('POST', u, { kind: 'Lob', ti: 'Top' })).j.forum);
  });

  await t.test('Status „in Arbeit“', async function () {
    const l = (await ed('GET', '/api/forum')).j.list;
    const id = l[0].id;
    assert.strictEqual((await ed('PATCH', '/api/forum/' + id, { status: 'bearbeitung' })).s, 200);
    assert.strictEqual((await ed('GET', '/api/forum')).j.list.filter(function (x) { return x.id === id; })[0].status, 'bearbeitung');
    assert.strictEqual((await ed('PATCH', '/api/forum/' + id, { status: 'unsinn' })).s, 200);
    assert.strictEqual((await ed('GET', '/api/forum')).j.list.filter(function (x) { return x.id === id; })[0].status, 'offen');
  });

  await t.test('Nur Ausbilder sehen Beiträge', async function () {
    assert.strictEqual((await o('GET', '/api/forum')).s, 403);
    assert.strictEqual((await ed('GET', '/api/forum')).s, 200);
  });

  await t.test('Vorlage ändern, Vorschau, zurücksetzen', async function () {
    const vw = await s.account(o, 'Nur Leser', 'viewer');
    assert.strictEqual((await vw('GET', '/api/forum-tpl')).s, 403);
    let r = await o('GET', '/api/forum-tpl');
    assert.strictEqual(r.s, 200);
    assert.strictEqual(r.j.kinds.length, 5);
    assert.ok(r.j.kinds.every(function (k) { return !k.custom; }));
    r = await o('POST', '/api/forum-tpl/join/preview', { tpl: '<p>{who} / {actor} / {reason}</p>' });
    assert.strictEqual(r.j.html, '<p>Phantom Beispiel Name / Beispiel Ausbilder / Beispielgrund<br>zweite Zeile</p>');
    assert.strictEqual((await o('PUT', '/api/forum-tpl/join', { tpl: '<p>HALLO {name} {unbekannt}</p>' })).j.custom, true);
    await o('POST', '/api/users', { username: 'Zweiter Mann', role: 'viewer' }); // Aufnahme-Beitrag, aber Haupt-Owner ist kein Ausbilder
    const list = (await ed('GET', '/api/forum')).j.list;
    const join = list.filter(function (x) { return x.kind === 'join'; })[0];
    assert.ok(!join || join.html.indexOf('{unbekannt}') >= 0);
    assert.strictEqual((await o('PUT', '/api/forum-tpl/join', { tpl: '' })).j.custom, false);
    assert.ok((await o('GET', '/api/forum-tpl')).j.kinds.every(function (k) { return !k.custom; }));
    assert.strictEqual((await o('PUT', '/api/forum-tpl/bogus', { tpl: 'x' })).s, 404);
  });
});
