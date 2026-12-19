'use strict';
/* Forenbeiträge (WoltLab-HTML): Standardvorlagen, Platzhalter, Ausgabe.
   Eigene Vorlagen liegen in db.forum.tpl und überschreiben die Standardvorlage je Art. */
const FORUM_THREAD = process.env.FORUM_THREAD || 'https://www.einfach-gaming.de/forum/thread/36696-orden-der-schatten';
const FORUM_IMG = process.env.FORUM_IMG || 'https://i.imgur.com/6ogxbYn.png';

function hx(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

const LABELS = { join: 'Aufnahme', leave: 'Rauswurf', exam: 'Fortbildung', promo: 'Beförderung', warn: 'Verwarnung' };
const KINDS = Object.keys(LABELS);
const PLACEHOLDERS = {
  banner: 'Bannerbild des Ordens (fertiger HTML-Block)',
  who: 'Rang und Name zusammen',
  rank: 'Rang', name: 'Name',
  actor: 'Wer die Aktion durchführt',
  reason: 'Grund / Begründung (Zeilenumbrüche bleiben erhalten)',
  step: 'Beförderungsschritt („ von A zum B“)',
  from: 'Alter Rang', to: 'Neuer Rang',
  ti: 'Titel der Fortbildung'
};

const BANNER = '<p class="text-center">\n    <a href="' + FORUM_IMG + '"><img src="' + FORUM_IMG + '" alt="6ogxbYn.png" width="1200" height="588"></a>\n</p>\n<p>\n    &nbsp;\n</p>\n';
const C = function (col, t) { return '<span style="color:' + col + ';">' + t + '</span>'; };
const SPOILER = function (label) { return '<woltlab-spoiler data-label="' + label + '">\n<p class="text-center">\n{reason}\n</p>\n</woltlab-spoiler>\n'; };

const DEFAULTS = {
  join: '{banner}<p class="text-center">\n    ' + C('hsl(120,75%,60%)', '[+] ') + C('rgb(153,77,230)', 'Jedi') + C('rgb(196,196,196)', ' ') + C('rgb(153,77,230)', '{who} ') + C('rgb(196,196,196)', 'wird durch {actor} in den Orden der Schatten Aufgenommen und Eingewiesen.') + '\n</p>\n' + SPOILER('Grund / Sonstiges'),
  promo: '{banner}<p class="text-center">\n    ' + C('hsl(120,75%,60%)', '[+] ') + C('rgb(153,77,230)', 'Jedi') + C('rgb(196,196,196)', ' ') + C('rgb(153,77,230)', '{who} ') + C('rgb(196,196,196)', 'wird durch {actor}{step} befördert.') + '\n    <br>\n    &nbsp;\n</p>\n' + SPOILER('Begründung / Sonstiges') + '<p>\n    &nbsp;\n</p>\n',
  warn: '{banner}<p class="text-center">\n    ' + C('hsl(45,90%,55%)', '[!] ') + C('rgb(153,77,230)', 'Jedi') + C('rgb(196,196,196)', ' ') + C('rgb(153,77,230)', '{who} ') + C('rgb(196,196,196)', 'erhält durch {actor} eine Verwarnung.') + '\n    <br>\n    &nbsp;\n</p>\n' + SPOILER('Grund / Sonstiges') + '<p>\n    &nbsp;\n</p>\n',
  leave: '{banner}<p class="text-center">\n    ' + C('rgb(230,77,77)', '[-]') + ' ' + C('rgb(153,77,230)', 'Jedi') + ' ' + C('rgb(153,77,230)', '{who} ') + 'wird dem Orden der Schatten Verwiesen und verliert all sein Wissen an diese.<br>\n    &nbsp;\n</p>\n' + SPOILER('Grund / Sonstiges') + '<p>\n    &nbsp;\n</p>\n',
  exam: "<p>\n    [legend='','#CFA63D']\n</p>\n<p class=\"text-center\">\n    <br>\n    <img src=\"" + FORUM_IMG + "\" alt=\"6ogxbYn.png\" width=\"1200\" height=\"588\">\n</p>\n<p>\n    &nbsp;\n</p>\n<p class=\"text-center\">\n    <span style=\"color:hsl(120,75%,60%);\">[+]</span> <span style=\"color:hsl(270,75%,60%);\">Jedi</span> {who} hat die {ti} - Fortbildung absolviert!\n</p>\n<p class=\"text-center\">\n    &nbsp;\n</p>\n<p>\n    &nbsp;\n</p>\n<p>\n    [/legend]\n</p>\n<p>\n    &nbsp;\n</p>\n"
};

function render(kind, v, custom) {
  const tpl = custom && typeof custom[kind] === 'string' && custom[kind].trim() ? custom[kind] : (DEFAULTS[kind] || DEFAULTS.exam);
  const vals = {
    banner: BANNER,
    who: hx(v.rank) + ' ' + hx(v.name), rank: hx(v.rank), name: hx(v.name), actor: hx(v.actor),
    reason: hx(v.reason || 'Kein Grund angegeben.').replace(/\r?\n/g, '<br>'),
    step: v.from && v.to ? ' von ' + hx(v.from) + ' zum ' + hx(v.to) : (v.to ? ' zum ' + hx(v.to) : ''),
    from: hx(v.from), to: hx(v.to), ti: hx(v.ti)
  };
  return tpl.replace(/\{(\w+)\}/g, function (all, k) { return Object.prototype.hasOwnProperty.call(vals, k) ? vals[k] : all; });
}

const SAMPLE = { rank: 'Phantom', name: 'Beispiel Name', actor: 'Beispiel Ausbilder', reason: 'Beispielgrund\nzweite Zeile', from: 'Schatten', to: 'Phantom', ti: 'Grundausbildung' };

module.exports = { FORUM_THREAD, FORUM_IMG, hx, LABELS, KINDS, PLACEHOLDERS, DEFAULTS, render, SAMPLE };
