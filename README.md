# Wächter Datenbank

Node.js, keine Abhängigkeiten. Start: `node server.js` (Port aus `PORT`).

## Render
1. Alle Dateien dieses Ordners in das GitHub-Repo, direkt in die Wurzel (Dockerfile, server.js, package.json, public/ ...).
2. Render -> New -> Web Service -> Repo wählen.
3. Language/Runtime: **Node**, Build Command: leer oder `npm install`, Start Command: `node server.js`.
   (Alternativ Docker: das mitgelieferte Dockerfile wird dann gefunden.)
4. Optional unter Environment: `OWNER_PASSWORD` = dein eigenes Passwort (überschreibt das Standardpasswort).

## Login
Haupt-Owner: Benutzer `owner`. Passwort ändern unter "Konto".
Rollen: Schatten (nur lesen) < Phantom (Personen, Berichte, Operationen starten) < Spektral Rat (alle Inhalte inkl. Karte, Operationen verwalten) < Schatten Leitung (zusätzlich Konten verwalten).
Schatten-Leitungs-Konten legt nur das Haupt-Owner-Konto an und verwaltet sie auch allein.

## Neue Konten
Beim Anlegen erzeugt die Seite ein Passwort (einmalig sichtbar, mit Kopieren-Knopf). Bei der ersten Anmeldung muss der Nutzer ein eigenes wählen: mindestens 5 Zeichen mit Buchstaben und Zahlen. "Neues Passwort erzeugen" in der Kontenliste setzt ein Konto zurück.

## Dauerhafter Speicher (wichtig)
Render Free hat ein flüchtiges Dateisystem und schläft nach ca. 15 Minuten ohne Besuch ein. Beim nächsten Start sind alle Änderungen weg.
Kostenlose Lösung: Upstash Redis (upstash.com, Konto ohne Kreditkarte).
1. Upstash -> Create Database (Redis), Region EU -> Reiter "REST API".
2. Die Werte "UPSTASH_REDIS_REST_URL" und "UPSTASH_REDIS_REST_TOKEN" in Render unter Environment eintragen.
3. Speichern, Render startet neu. Im Log steht "Dauerspeicher aktiv", unter Konto "Speicher: dauerhaft".
Alternative: bezahlte Persistent Disk und `DATA_DIR` auf deren Pfad setzen.

## Berichte
Berichte, Orders und Dokumente schreibt man selbst (ab Phantom). Geheimhaltung: Offen = alle, Intern = ab Phantom, Vertraulich und Geheim = ab Spektral Rat.
Eigene Berichte bearbeiten/löschen; fremde nur Spektral Rat und Schatten Leitung.

## Operationen
Starten ab Phantom (Name und Einsatzgebiet frei wählbar). Umbenennen, vorantreiben, abbrechen, archivieren: ab Spektral Rat.

## Anpassung (ab Spektral Rat)
Unter "Konto" lassen sich Ränge, Labels (Zugehörigkeit: Republik, KUS, Neutral, Dunkle Machtpräsenz, mit Farbe und "Bedrohung"-Markierung) und Berichtsarten ändern. Umbenennen zieht alle bestehenden Einträge mit. Entfernen geht nur, wenn nichts mehr damit verknüpft ist.

## Notfall (UMBRA)
Spektral Rat und Schatten Leitung können das Notfallprotokoll auslösen und beenden. Solange es aktiv ist, sind alle Konten unterhalb des Spektral Rats gesperrt (Sperrbildschirm, der Server liefert keine Daten). Die Seite öffnet sich bei Ende von selbst wieder.

## Akten bei Personen
Im Personen-Register zeigt jede Person unten ihre Akten (neueste oben). Jede Akte hat Titel und freien Text. Anlegen ab dem Recht „Schreiben“; eigene Akten bearbeiten/löschen, fremde nur mit „Verwalten“.

## Gruppen und Rechte (Schatten Leitung)
Unter „Konto“ → „Gruppen und Rechte“ legt die Schatten Leitung pro Gruppe einzeln fest: Personen, Akten, Berichte (inkl. Anhänge), Operationen starten, Operationen steuern, Karte, Fremde Inhalte ändern, Anpassung, Notfall, Offen lesen, Intern lesen, Vertraulich lesen, Logs. Mit „Offen lesen“ legst du fest, wer Berichte der Stufe „Offen“ sehen darf (bestehende Gruppen behalten es zunächst). Alte Rechte „Schreiben“/„Verwalten“ werden beim ersten Start automatisch auf die passenden Einzelrechte umgestellt. Neue Gruppen lassen sich dort anlegen und danach Konten zuweisen. Grundgruppen bleiben bestehen, die Schatten Leitung hat immer alle Rechte. Eine Gruppe lässt sich nur entfernen, wenn kein Konto sie mehr nutzt.

## Sichtbarkeit nach Gruppen
Personen, Akten (bei Personen) und Operationen haben ein Feld „Sichtbar für“. Standard: alle Gruppen. Wählt man „Alle Gruppen“ ab, sehen nur die angehakten Gruppen den Eintrag; die anderen sehen ihn gar nicht (der Server liefert ihn nicht aus). Die Schatten Leitung sieht immer alles. Bei Operationen ändert man die Sichtbarkeit über den Knopf „Sichtbarkeit“ (ab Verwalten). Wird eine Gruppe gelöscht, bleiben ihre Einträge eingeschränkt (dann nur Schatten Leitung).

## Kontonamen und Wächter ID
Namen dürfen Leerzeichen und Großbuchstaben enthalten (z. B. „Nario Zeyscho“). Bei der Anmeldung ist die Schreibweise egal. Jedes Konto bekommt automatisch eine Wächter ID (z. B. SD-4821), die Schatten Leitung kann sie unter „Konto“ ändern. Beim Namen lässt sich nachträglich nur die Groß-/Kleinschreibung ändern.

## Farben
Labels können Weiß, Hellgrau, Silber, Mittelgrau, Rot, Dunkelrot, Orange, Gelb, Grün, Dunkelgrün, Hellblau, Blau, Dunkelblau, Lila oder Pink sein.

## Anhänge an Berichten
Jeder Bericht hat unten „Anhänge“ (Titel + freier Text, wie die Akten bei Personen), jeweils mit eigener Sichtbarkeit nach Gruppen. Hinzufügen mit dem Recht „Berichte“, fremde Anhänge ändern mit „Fremde Inhalte“.

## Logs
Menüpunkt „Logs“ (Recht „Logs“, standardmäßig nur Schatten Leitung): zeigt, wer wann was gemacht hat (Anmeldungen inkl. Fehlversuche, Personen, Akten, Berichte, Anhänge, Operationen, Karte, Anpassung, Notfall, Rechte, Konten). Gespeichert werden die letzten 3000 Aktionen. Filter: Suche, Konto, Bereich (z. B. Personen, Berichte, Konten), Aktion, Zeitraum (von/bis, Heute, 7 Tage, 30 Tage) und „Nur kritische“ (Fehlversuche, Löschungen, Notfall).

## Sortierung im Personenregister
Standard ist „Rang“: in der Reihenfolge der Ränge unter „Anpassung“ (oben = zuerst, mit ▲ ▼ verschiebbar), innerhalb eines Rangs das neueste zuletzt.

## Personen beschreiben
Jede Akte hat zusätzlich zu Name und Rang die Felder Spezies und Aussehen sowie beliebig viele eigene Felder (Bezeichnung + Beschreibung, bis 20, z. B. Herkunft, Waffen, Fähigkeiten). Sie stehen im Formular „Akte anlegen/bearbeiten“, erscheinen in der Detailansicht, die Spezies ist auch über die Suche findbar. Änderungen daran stehen im Log.

## Zugehörigkeit und Beschattung
Im Personenregister heißt das frühere „Status“ jetzt „Zugehörigkeit“. „Kontakt aufnehmen“ gibt es nicht mehr. Beschattete Personen sind sichtbar: rotes Label „● Beschattet“ und roter Balken in der Liste, Banner in der Detailansicht.

## Rechte „Konten“ und „Gruppen“
Unter „Gruppen und Rechte“ gibt es zwei neue Rechte. „Konten“: Konten anlegen, Gruppe zuweisen, Passwort zurücksetzen, löschen. „Gruppen“: Gruppen und ihre Rechte verwalten. Standardmäßig hat sie nur die Schatten Leitung. Wer sie ohne Schatten Leitung bekommt, kann keine Rechte erhöhen: Es lassen sich nur Gruppen vergeben, deren Rechte man selbst hat, nur eigene Rechte an Gruppen vergeben oder entziehen, und Konten oder Gruppen mit höheren Rechten, das eigene Konto sowie Schatten-Leitungs-Konten bleiben tabu. Schatten-Leitungs-Konten legt weiterhin nur das Haupt-Owner-Konto an.

## Temporäre Konten
Beim Anlegen eines Kontos (Recht „Konten“) lässt sich unter „Konto-Dauer“ eine Befristung wählen (1 Stunde bis 30 Tage oder ein eigenes Datum mit Uhrzeit). Nach Ablauf ist das Konto sofort gesperrt: bestehende Sitzungen enden, die Anmeldung zeigt „Konto abgelaufen“. Das Konto bleibt in der Liste (mit Label „abgelaufen“) und seine Einträge und Logs bleiben erhalten. In der Kontenliste lässt sich die Gültigkeit jederzeit verlängern oder auf „Unbefristet“ setzen, oder das Konto löschen. Schatten-Leitungs-Konten sind nicht befristbar. Das Anlegen, Verlängern und Entfristen steht im Log.

## Ränge für Gruppen
Jede Gruppe hat in der Tabelle „Gruppen und Rechte“ einen Rang von 1 bis 10 (Standard: Schatten 1, Phantom 2, Spektral Rat 3, neue Gruppen 1). Die Schatten Leitung steht über allen Rängen und ist nicht eingeschränkt. Alle anderen mit den Rechten „Konten“ oder „Gruppen“ dürfen nur Gruppen und Konten mit niedrigerem Rang verwalten: Eine Rang-4-Gruppe kann keine Rang-5-Gruppe bearbeiten, und eine Rang-5-Gruppe auch keine andere Rang-5-Gruppe. Das gilt fürs Anlegen, Umbenennen, Rechte ändern, Rang ändern und Entfernen von Gruppen sowie fürs Anlegen, Zuweisen, Zurücksetzen und Löschen von Konten. Neue oder geänderte Gruppen müssen ebenfalls einen niedrigeren Rang als die eigene haben. Die Regel „nur Rechte vergeben, die man selbst hat“ gilt zusätzlich. Wichtig: Vorhandene eigene Gruppen mit Konten-/Gruppenrecht haben zunächst Rang 1 und können deshalb erst etwas verwalten, wenn die Schatten Leitung ihnen einen höheren Rang gibt.

## Sortierung der Gruppen und Konten sperren
Gruppen stehen überall (Tabelle, Auswahllisten) sortiert: zuerst die Schatten Leitung, dann nach Rang von hoch nach niedrig, bei gleichem Rang alphabetisch. Neu angelegte Gruppen rutschen nach dem Speichern an ihre Stelle.
Konten lassen sich in der Kontenliste mit „Sperren“ deaktivieren (Recht „Konten“, Rangregeln wie oben). Ein gesperrtes Konto ist sofort ausgeloggt und kann sich nicht anmelden („Konto gesperrt“), bleibt aber mit allen Einträgen bestehen. „Entsperren“ hebt es auf. Das eigene Konto und das Haupt-Owner-Konto lassen sich nicht sperren. Sperren und Entsperren stehen im Log.

## Jedi Ermittler
Die Schatten Leitung kann Konten zu „Jedi Ermittler“ machen (beim Anlegen unter „Jedi Ermittler“ oder in der Kontenliste mit „Jedi Ermittler“ / „Ermittler entziehen“; das Haupt-Owner-Konto kann sich selbst freigeben). Nur diese Konten sehen den Reiter „Jedi Ermittler“, auch die Schatten Leitung nicht ohne Freigabe. Der Server liefert die Daten ausschließlich an freigegebene Konten und nie über die normalen Datenabfragen aus. Dort tragen sie ein: Tarnidentitäten (Tarnname, Status, Einsatzort, Legende, Notiz), Informanten (Name, Zuverlässigkeit, Status, Quelle, Kontaktweg, Ort, Notiz) und Gespräche (Betreff, Zeitpunkt, Gesprächspartner, Tarnidentität, Informant, Ort, Protokoll). Alle Ermittler sehen alle Einträge; eigene Einträge bearbeitet und löscht man selbst, fremde nur mit dem Recht „Fremde Inhalte“. Im Log steht nur, dass ein Eintrag angelegt, geändert oder gelöscht wurde, nie der Inhalt. Wird die Freigabe entzogen, ist der Reiter sofort weg; die Einträge bleiben erhalten.

## RIS Kooperation
Neuer Reiter „RIS Kooperation“ mit zwei Bereichen: „Berichts Austausch Wachen“ (Berichte der Wächter an das RIS) und „Berichts Austausch RIS“ (Berichte des RIS an die Wachen). Beide Seiten lesen beide Bereiche, schreiben aber nur in ihren eigenen. Berichte haben Titel, optional ein Aktenzeichen und den Text. „Berichts Austausch RIS“ bearbeiten und löschen nur RIS-Konten (alle RIS-Konten, auch fremde Berichte), „Berichts Austausch Wachen“ nur Konten der Wächter-Seite mit dem Recht „RIS Kooperation“ (auch die Schatten Leitung). Die jeweils andere Seite liest nur.
- **RIS-Konten:** Beim Anlegen eines Kontos unter „Konto-Typ“ „RIS-Konto“ wählen (Recht „Konten“). Ein RIS-Konto sieht und erreicht nur den Reiter „RIS Kooperation“ (plus Passwort ändern unter „Konto“). Der Server lehnt alle anderen Abfragen für dieses Konto ab (Personen, Berichte, Karte, Logs, Ermittler …). Es schreibt nur in „Berichts Austausch RIS“.
- **Wächter-Seite:** Neues Gruppenrecht „RIS Kooperation“ (unter „Gruppen und Rechte“): die Gruppe sieht den Reiter und schreibt in „Berichts Austausch Wachen“. Die Schatten Leitung hat das Recht immer.
- Anlegen, Ändern und Löschen stehen im Log (mit Titel). Bei UMBRA sind auch RIS-Konten gesperrt.

## Name
Die Seite heißt jetzt „Wächter Datenbank“ (Titel, Kopf, Anmeldung, Fußzeile).

## Phasen der Operationen und Sortierung der Konten
Operationen durchlaufen feste Phasen: 0 % Planung, 25 % Mitglieder Sammlung, 50 % Briefing, 75 % Durchführung, 100 % Abgeschlossen. Neue Operationen starten bei „Planung“, der Knopf „Weiter: …“ (ab dem Recht „Op. steuern“) setzt die nächste Phase. Bei „Abgeschlossen“ lässt sich die Operation archivieren. Bereits vorhandene Operationen werden beim Start auf die nächstniedrigere Phase gesetzt. Die Phasenwechsel stehen im Log.
Die Kontenliste ist nach Rang sortiert: zuerst unantastbare Konten, dann das Haupt-Owner-Konto, dann nach Rang der Gruppe von hoch nach niedrig, bei gleichem Rang alphabetisch.

## Unantastbare Konten
Unantastbare Konten sind fest im Code (`UNTOUCHABLE` in `server.js`) hinterlegt, aktuell „Mace Windu“ mit der Wächter ID RV-0000 und der Gruppenbezeichnung „Jedi Ratsvorsitz“ (technisch die Rechte der Schatten Leitung, also alle Rechte; die Gruppe „Schatten Leitung“ selbst heißt weiterhin so). Das Konto steht normal in der Kontenliste unter „Konten“, mit dem Label „Unantastbar“ und ohne Bearbeiten-Knöpfe, immer ganz oben (noch vor dem Haupt-Owner-Konto). Es kann von niemandem geändert werden, auch nicht vom Haupt-Owner: kein Löschen, Sperren, Befristen, Gruppenwechsel, Passwort-Reset und keine Umbenennung (der Server lehnt das ab). Nur das Konto selbst ändert sein Passwort unter „Konto“. Beim ersten Login muss das Startpasswort ersetzt werden. Wird das Konto in den Daten gelöscht, gesperrt oder herabgestuft, stellt der nächste Start es wieder her. Notfall-Zugang bei vergessenem Passwort: In Render die Umgebungsvariable `UNTOUCHABLE_PASSWORD_MACE_WINDU` setzen (dann gilt dieses Passwort ohne erzwungene Änderung). Weitere Konten: in `server.js` zur Liste `UNTOUCHABLE` ergänzen (Passwort-Hash mit `node server.js --hash "passwort"`).

## Archiv
Neuer Reiter „Archiv“ (SR-AR) mit zwei Bereichen, zwischen denen man oben umschaltet; beide haben eine Suche und zeigen die Einträge als Karten.
- **Machtfähigkeiten:** Karte mit Icon oben, darunter Name, darunter die Beschreibung. Das Icon lädt man als Bild hoch (PNG, JPEG, WebP, GIF); die Seite verkleinert es automatisch auf höchstens 128×128 Pixel. „Icon entfernen“ nimmt es wieder weg. Name und Beschreibung sind frei schreibbar.
- **Prüfungen:** Karte mit dem Prüfungsnamen als Kopfzeile, darunter eine Zeile „Prüfungs Leiter“ und darunter die Prüfungsbeschreibung. Die Leiter wählt man aus einer Liste aller Konten und aller Personen aus dem Register (die man sehen darf); mehrere sind möglich, mit × nimmt man einen wieder heraus. Umbenannte Konten oder Personen erscheinen automatisch mit dem neuen Namen.
Lesen dürfen alle normalen Konten (RIS-Konten nicht). Eintragen, ändern und löschen geht mit dem neuen Gruppenrecht „Archiv“ (unter „Gruppen und Rechte“); eigene Einträge bearbeitet man selbst, fremde nur mit „Fremde Inhalte“. Standardmäßig haben das Recht Phantom, Spektral Rat und die Schatten Leitung; bestehende eigene Gruppen bekommen es, wenn sie das Recht „Personen“ haben. Höchstens 300 Einträge pro Bereich. Anlegen, Ändern und Löschen stehen im Log (Bereich „Archiv“).

## RIS Kooperation: Akten und Berichte anhängen
Auf der Wächter-Seite („Berichts Austausch Wachen“) kann man beim Schreiben oder Bearbeiten eines Berichts bis zu 10 Akten (Personen aus dem Register) und Berichte von der Website anhängen. Die Auswahl erfolgt über eine Liste; angezeigt werden nur Akten und Berichte, die das schreibende Konto selbst sehen bzw. lesen darf. Der Server übernimmt beim Speichern eine Kopie (bei Akten Rang, Status, Gefahrenlevel, Ort, Aussehen, Notiz, weitere Felder und alle sichtbaren Akteneinträge, bei Berichten Text und Anhänge), damit auch RIS-Konten sie lesen können, ohne sonst Zugriff auf die Website zu haben. Spätere Änderungen an der Original-Akte erscheinen nicht in der Kopie. Der Berichtstext darf leer bleiben, wenn mindestens ein Anhang vorhanden ist. Das Anhängen steht im Log (Bereich „RIS“).

## KoS (Kill on Sight)
Im Personenregister lässt sich jede Person mit „KoS setzen“ (Recht „Personen“, mit Bestätigung) oder über das Häkchen „KoS“ im Formular als Kill on Sight markieren, „KoS aufheben“ nimmt es zurück. KoS-Personen erscheinen mit rotem „KoS“-Label und dunkelroter Zeile in der Liste, mit rotem Banner in der Detailansicht und als Zähler im Dashboard. Setzen und Aufheben stehen im Log.

## Notfall UMBRA (Dialogkette)
„Notfall vorbereiten“ öffnet drei Fenster: Hinweis (GITs nötig) → Bestätigung mit Wächter ID → Meldung „/git <ID> autorisiert Notfallprotokoll Umbra und sperrt die Wächter Datenbank …“. Erst bei „Sicher“ wird gesperrt. Die Scan-Funktion bei den Planeten wurde entfernt.

## Berichte deklassifizieren
- Die Schatten Leitung vergibt unter Konten den Knopf „Deklassifizieren erlauben“ (Schatten Leitung darf immer).
- Im Bericht: „Deklassifizieren“ → der Deklassifizierer legt ein Passwort (8–100 Zeichen) fest und erhält den Link `/d/<Token>`.
- Abruf nur mit Link UND Passwort (öffentliche Seite `public/d.html`, ohne Anhänge, Schwärzungen aufgehoben, Stand eingefroren). Widerruf jederzeit; beim Löschen des Berichts erlischt der Link. Falsche Versuche werden begrenzt, bei Notfall UMBRA ist der Abruf gesperrt. Passwörter stehen nie in den Logs.

**Schwärzungspflicht:** Wer nicht zur Schatten Leitung gehört, muss einen Bericht beim Deklassifizieren eigenhändig schwärzen (mindestens eine Stelle in [[doppelten Klammern]], Text sonst unverändert). Die geschwärzten Stellen erscheinen öffentlich als ████████. Nur die Schatten Leitung darf ohne Schwärzung deklassifizieren.

**RIS-Berichte:** „Berichts Austausch RIS“ zeigt Berichte im RIS-Dossier-Layout (Kopfzeile, Meta-Raster, nummerierte Abschnitte). Zusatzfelder: Rang, Planet / Ort, Beteiligtes Personal, Einheiten. Abschnitte im Text mit „## Überschrift“ beginnen.

**Karte:** Mausrad zoomt die Galaxis Karte (bis 8x) zum Mauszeiger, mit gedrückter Maus verschiebt man den Ausschnitt, Doppelklick setzt zurück. Bei normaler Größe scrollt das Rad weiter die Seite.
**Karte erweitern:** Herauszoomen (bis 0,25x) zeigt freien Raum rund um die Karte; im Bearbeitungsmodus lassen sich Systeme auch außerhalb des bisherigen Rahmens setzen (gestrichelter Rahmen = ursprünglicher Bereich).

**Dossier-Layout (Wächter):** Berichte, Berichts-Anhänge, Personenakten und der Wächter-Austausch erscheinen im grauen Wächter-Dossier-Layout (Kopf, Meta-Raster, nummerierte Abschnitte). Abschnitte im Text mit „## Überschrift“ beginnen.

**Akten-Nummer:** Jede Akte bzw. jeder Bericht im Wächter-Layout trägt eine Nummer „WA-“ plus 9 Zeichen (Buchstaben und Zahlen), die aus der internen ID erzeugt wird und gleich bleibt. Das Layout gilt auch für die Einträge der Jedi Ermittler.

**Aktive Aufträge:** Reiter mit den Tabs „Beschattungen“ und „KoS“. Er listet alle Personen aus dem Register, bei denen das gesetzt ist, mit einem Textfeld „Auftrag / Begründung“ (Recht „Personen“ zum Schreiben). Beenden geht direkt dort oder bei der Person.

**WiA (Wächter im Auftrag):** In „Aktive Aufträge“ kann jedes Konto einen laufenden Auftrag („Beschattung“ oder „KoS“) übernehmen und erscheint dann mit der vollständigen Wächter ID als „WiA SD-1234“ (auch in der Personenansicht). Mit dem Ende des Auftrags werden die Übernahmen gelöscht.

**Aufträge zuteilen:** Die Schatten Leitung teilt unter „Aktive Aufträge“ Konten einem Auftrag zu; zugeteilte Konten sind die Auftragsleitung (AL). Alle anderen Konten stellen mit „Übernahme anfragen“ eine Anfrage; die Auftragsleitung (und die Schatten Leitung) sieht die offenen Anfragen und kann sie „Akzeptieren“ oder „Ablehnen“. Erst akzeptierte Konten erscheinen als WiA.

**Sonstige Aufträge:** Tab in „Aktive Aufträge“ mit den Zeilen Titel, Zielperson / Zielobjekt, Grund und Beschreibung des Auftrags. Erstellen und Bearbeiten: Recht „Op. starten“ (fremde Aufträge: „Fremde Inhalte“). Zuteilen, Anfragen und Akzeptieren (WiA, Auftragsleitung) funktionieren wie bei Beschattung und KoS.

**Recht „Beschatten / KoS“ und Dokumentation:** Gruppen können unter Konto → Gruppen das Recht „Beschatten / KoS“ bekommen (Personen auf Beschattung oder KoS setzen, aufheben und den Auftrag schreiben, ohne Akten ändern zu dürfen). Mitglieder eines Auftrags (akzeptierte WiA, Auftragsleitung, Schatten Leitung) dokumentieren in „Aktive Aufträge“ Gespräche, Protokolle und Eliminierungen. Lesen dürfen nur Mitglieder und die Schatten Leitung; löschen kann der Verfasser oder die Auftragsleitung. Beim Beenden eines Auftrags bleibt die Dokumentation erhalten.

**Überwacher:** Konten der Gruppen „Spektral Rat“ und „Schatten Leitung“ können unter „Aktive Aufträge“ mit „Auftrag überwachen“ Überwacher eines Auftrags werden. Sie sehen die Dokumentation (Gespräche, Protokolle, Eliminierungen) nur lesend, sind aber keine WiA und keine Auftragsleitung. Entfernen kann nur die Schatten Leitung.

**Geheimhaltung der Dokumentation:** Gespräche, Protokolle und Eliminierungen sieht nur, wer Teil des Auftrags ist (akzeptierte WiA, Auftragsleitung oder Überwacher). Die Schatten Leitung sieht die Dokumentation aller Aufträge immer und weist Überwacher zu (Auswahl „Überwacher zuweisen“ bei jedem Auftrag).

**Einstellungen (pro Konto):** Der Reiter „Einstellungen“ steht immer ganz unten. Jedes Konto wählt für sich die Farbe (Vorgaben oder eigene), die Darstellung (Minimalistisch, Normal, Groß) sowie Reihenfolge und Sichtbarkeit der Reiter. Die Werte werden am Konto gespeichert und gelten auf jedem Gerät.

## Zusatzfelder bei Berichten
Beim Erstellen/Bearbeiten eines Berichts können bis zu 20 Zusatzfelder mit selbst gewähltem Titel hinzugefügt werden ("+ Zusatzfeld hinzufügen"). Sie erscheinen in der Akte unter den Kopfdaten. `[[...]]` wird auch dort geschwärzt. Bei Deklassifizierung werden Zusatzfelder nur veröffentlicht, wenn die Schatten Leitung deklassifiziert; bei anderen Deklassifizierenden werden sie nicht veröffentlicht.

### Schwärzen-Knopf & Zusatzfelder deklassifizieren
Im Deklassifizieren-Formular Text im Berichtstext oder in einem Zusatzfeld markieren und auf „▮ Schwärzen“ klicken (setzt `[[…]]`). „Schwärzung aufheben“ entfernt sie wieder. Zusatzfelder werden jetzt für alle Deklassifizierenden veröffentlicht, mit denselben Schwärzungen; ihr Inhalt darf dabei nicht verändert werden.

## Mehr Anpassungen (Einstellungen)
Pro Konto einstellbar: Farbwelt (Schwarz, Graphit, Nachtblau), hoher Kontrast, Schriftart (Chakra Petch, Systemschrift, Monospace), Größe 80–140 %, Ecken (eckig, normal, rund), Effekte einzeln (Sternenhimmel, Laufband, Scanlinien, Animationen reduzieren, volle Breite, Start-Animation überspringen), Startseite nach der Anmeldung, sowie „Alle Einstellungen zurücksetzen“. Gespeichert am Konto (`/api/prefs`).

### Freie Farben
Akzentfarbe (Farbfeld oder Hex-Wert) färbt jetzt Kopfzeilen, Knöpfe, Rahmen, Auswahlfelder und Schein; die Hintergrundfarbe ist frei wählbar (`bg`), Flächen und Rahmen leiten sich davon ab.

## RIS-Zugriff pro Konto
Die Schatten Leitung kann im Reiter „Konto“ einzelnen Konten über „RIS-Zugriff erteilen“ den Zugang zu „RIS Kooperation“ geben, unabhängig von der Gruppe (`risx`). Diese Konten sehen beide Austausch-Bereiche und schreiben im Bereich „Berichts Austausch Wachen“. Entziehen oder Sperren beendet den Zugriff sofort.

## Discord verbinden (Anmeldung ohne Passwort)
Konten können im Reiter „Konto“ mit Discord verbunden werden. Danach gibt es auf der Anmeldeseite „Mit Discord anmelden“. Es wird nur die Discord-Kennung und der Anzeigename gelesen (Scope `identify`). Ein Discord-Konto gehört zu genau einem Konto; die Schatten Leitung kann Verknüpfungen trennen.

Einrichtung (einmalig):
1. https://discord.com/developers/applications → „New Application“ → Reiter „OAuth2“.
2. Unter „Redirects“ eintragen: `https://DEINE-ADRESSE/api/discord/callback` (genau diese Adresse, z. B. die Render-URL).
3. „Client ID“ und „Client Secret“ kopieren und als Umgebungsvariablen setzen: `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`. Optional `PUBLIC_URL` (z. B. `https://deine-adresse.onrender.com`), falls die Adresse hinter einem Proxy nicht automatisch erkannt wird.
4. Neu starten. Ohne diese Variablen bleibt die Funktion unsichtbar.

## Aufgaben an Konten
Neuer Reiter „Aufgaben“. Konten mit dem Recht „Aufgaben zuweisen“ (Schatten Leitung immer, Spektral Rat standardmäßig, für andere Gruppen im Gruppen-Editor einstellbar) weisen einem oder mehreren Konten eine Aufgabe zu (Titel, Beschreibung, Frist: 1 Std. bis 7 Tage, eigene Zeit oder keine). Das Konto bekommt beim Anmelden (und sofort, wenn es online ist) ein Pop-up mit der Aufgabe und kann sie „Erledigt melden“ (optional mit Rückmeldung). Läuft die Frist ab, ohne dass die Aufgabe erledigt ist, bekommt der Ersteller ein Pop-up „Aufgabe nicht erfüllt“; bei Erledigung bekommt er „Aufgabe erledigt“. Aufgaben an höhere Ränge sind nicht möglich. Ersteller und Schatten Leitung können Aufgaben löschen.

### Aufgaben-Recht pro Konto
Die Schatten Leitung kann im Reiter „Konto“ einzelnen Konten mit „Aufgaben verteilen erlauben“ das Recht geben, Aufgaben zuzuweisen (`taskx`), unabhängig von der Gruppe. Entziehen wirkt sofort.

## RIS: Anfragen (für beide Seiten)
Im Reiter „RIS Kooperation“ gibt es oben den Bereich „Anfragen“. Wächter und RIS können sich gegenseitig Akten oder Informationen anfragen („+ Anfrage stellen“: Art, Betreff, Beschreibung). Die Gegenseite antwortet im Verlauf, setzt den Status (Beantwortet oder Abgelehnt) und kann als Wächter-Seite Akten und Berichte anhängen. Wer die Anfrage gestellt hat, kann Nachrichten schreiben, sie schließen (erledigt) und wieder öffnen. Löschen kann der Ersteller und die Schatten Leitung.

## RIS: Deklassifizierte Berichte senden
Im Reiter „RIS Kooperation“ gibt es den Bereich „Deklassifizierte Berichte“. Wer deklassifizieren darf und Zugriff auf die Kooperation hat, sendet dort eine bestehende Deklassifizierung an das RIS („+ Deklassifizierten Bericht senden“, dazu das Passwort der Deklassifizierung eingeben) oder setzt beim Deklassifizieren den Haken „Zusätzlich an das RIS senden“. Jeder gesendete Eintrag zeigt für beide Seiten immer Link und Passwort (mit Kopieren-Knöpfen) und den Status: Gültig, Passwort geändert (nach erneuter Deklassifizierung, bitte neu senden) oder Widerrufen. Das Passwort wird für diese Einträge im Klartext gespeichert, damit es angezeigt werden kann. Einträge entfernen kann, wer sie gesendet hat, und die Schatten Leitung.

## Akten deklassifizieren
Im Personenregister gibt es bei einer Akte (mit Deklassifizier-Freigabe) den Knopf „Deklassifizieren“. Es gilt dasselbe System wie bei Berichten: Link plus Passwort, „▮ Schwärzen“-Knopf, Pflicht zur eigenen Schwärzung für alle außer der Schatten Leitung, Widerrufen und Erneuern. Veröffentlicht werden Rang, Zugehörigkeit, Gefahrenlevel, Ort, Spezies, zuletzt gesehen, Aussehen, Notiz und die weiteren Felder. Beschattung, KoS, Aufträge, Dokumentation und Dateien der Akte werden nicht veröffentlicht. Mit dem Haken „Zusätzlich an das RIS senden“ oder über „RIS Kooperation → Deklassifiziertes senden“ lassen sich auch Akten an das RIS schicken (Link und Passwort bleiben dort sichtbar). Wird eine Akte gelöscht, wird ihr Link ungültig.

## Einzelne Akten und Anhänge deklassifizieren
Jede Akte einer Person und jeder an einen Bericht angeheftete Anhang hat (mit Deklassifizier-Freigabe) im aufgeklappten Eintrag den Knopf „Deklassifizieren“. Es gilt dasselbe System wie bei Berichten und Akten: Link plus Passwort, „▮ Schwärzen“, Pflicht zur eigenen Schwärzung (außer Schatten Leitung), Widerrufen, Erneuern und der Haken „Zusätzlich an das RIS senden“. Im Bereich „Deklassifizierte Berichte und Akten“ der RIS Kooperation lassen sich auch diese Einträge senden. Wird die Akte oder der Anhang (oder die Person bzw. der Bericht) gelöscht, wird der Link ungültig.


### RIS Kooperation: Akten und Einträge anhängen
Beim Anhängen einer Akte wird der Personenname nicht gesendet (nur die Aktennummer „WA-…“, Einträge zeigen nur die Wächter-ID-Ziffern). Unter dem Anhang lässt sich jeder Eintrag der Akte bzw. des Berichts per Haken abhängen, bevor gesendet wird.

Geteilte Akten und Berichte erscheinen im RIS-Austausch als Dossier (Kopf mit Aktennummer, Eckdaten, Datenzeilen, Einträge als nummerierte Abschnitte) statt als Rohtext.

## Wachen Register
Reiter für Konten mit dem Recht „Wachen Register“ (Spektral Rat ab Werk, in den Gruppen einstellbar). Alle angemeldeten Konten außer RIS-Konten, dem Haupt-Owner-Konto, den unantastbaren Konten (z. B. Mace Windu) und der Gruppe „Ratsmitglied“ erscheinen automatisch als Personalakte. An jede Akte lassen sich absolvierte Prüfungen aus dem Archiv (oder eigene) mit Datum und Bemerkung anhängen, bearbeiten und entfernen, dazu eine Notiz. Wird ein Konto gelöscht, verschwindet auch seine Akte.

## Neu: Suche, Verknüpfungen, Verlauf, Wachen-Akten
- **Globale Suche:** Knopf „Suche“ oben oder Strg K. Ab zwei Zeichen werden Personen (samt Akten), Berichte (samt Anhängen), Operationen, Aufträge, Archiv und – mit dem Recht „Wachen Register“ – Wächter durchsucht. Es erscheinen nur Treffer, die du sehen darfst.
- **Verknüpfungen:** In jedem Textfeld `@[` tippen, einen Namen wählen (Tab oder Enter). Die Verknüpfung wird zum Link auf die Person, den Bericht oder die Operation. Auf der Gegenseite steht unter „Erwähnt in“, wo sie verknüpft wurde.
- **Versionsverlauf:** Personen und Berichte merken sich die letzten 25 Änderungen mit dem alten Stand. Knopf „Versionsverlauf“ unter der Akte bzw. dem Bericht; Wiederherstellen sichert den heutigen Stand als neue Version.
- **Wachen Register:** Beförderungen, Verwarnungen, Suspendierungen, Degradierungen und Lob mit Datum und Begründung; Ausbilder (Spektral Rat, Leitung, Ratsmitglieder und per Haken ernannte Wächter) können als Prüfer an Prüfungen eingetragen werden; pro Konto „zuletzt aktiv“ und Hinweis ab 14 Tagen Inaktivität (Anmeldungen werden höchstens alle 5 Minuten gespeichert).

## Forenbeiträge (WoltLab)
Bei jeder Aufnahme (Konto angelegt, nicht für RIS-Konten), jedem Rauswurf (Konto gelöscht), jeder eingetragenen Fortbildung (Prüfung im Wachen Register) sowie jeder Beförderung und Verwarnung (Einträge im Wachen Register; Lob, Suspendierung, Degradierung und Sonstiges lösen keinen Beitrag aus) bereitet die Seite automatisch den Forenbeitrag als WoltLab-Quelltext vor. Forenbeiträge (Popup und Bereich im Wachen Register) sehen nur Ausbilder. Direkt nach der Aktion öffnet sich für sie ein Popup mit dem Beitrag zum Kopieren. Zusätzlich steht er im Wachen Register unter „Forenbeiträge“: Quelltext kopieren, im Forum im Quellcode-Modus einfügen, dann „Als gepostet markieren“. Beim Anlegen gibt es das Feld „Grund / Sonstiges“, beim Löschen fragt die Seite danach. Im Popup und im Bereich „Forenbeiträge“ führt ein Knopf direkt zum Forum-Thread (Standard: `https://www.einfach-gaming.de/forum/thread/36696-orden-der-schatten`, änderbar mit der Variable `FORUM_THREAD`). Das Banner-Bild lässt sich mit der Variable `FORUM_IMG` ändern.

## Rekrutierung
Jedes Konto (außer RIS-Konten und gesperrten Konten) findet links den Reiter „Rekrutierung“. Dort gibt man Vorschläge für Jedi ab, die man sich ansehen sollte oder die Wächter werden sollten (Name, optional Rang/Einheit, Begründung). Man sieht nur die eigenen Vorschläge samt Status und Anmerkung und kann offene Vorschläge löschen. Das Wachen Register sieht alle Vorschläge, setzt den Status (offen, in Prüfung, angenommen, abgelehnt), schreibt Anmerkungen und kann Vorschläge löschen.

## Galaxis Karte
Die Karte zeigt 40 aus den Klonkriegen bekannte Systeme (Republik, KUS, Neutral, Dunkle Machtpräsenz) mit Kurzinfo und vereinfachten Hyperraumrouten. Die Lage folgt dem offiziellen Galaxie-Raster (Buchstabe West→Ost, Zahl Nord→Süd, Coruscant = L-9). Systeme im selben Rasterfeld sind leicht versetzt, damit die Namen lesbar bleiben. Eine unveränderte frühere Standardkarte wird beim Start automatisch durch diese Karte ersetzt. Eine selbst bearbeitete Karte bleibt unangetastet: Dort lädt „Karte bearbeiten“ → „Klonkriege-Karte laden“ die Standardkarte in den Entwurf, übernommen wird sie erst mit „Speichern“.


## Entwicklung und Tests

- `npm test` startet für jeden Test einen eigenen Server mit leerer Datenbank (`test/helpers.js`) und prüft Forenbeiträge, Vorlagen und „Rückgängig“.
- Aufbau: `server.js` (Start, Hilfsfunktionen, Anmeldung, Datenhaltung), `routes/*.js` (Routen nach Bereich: `content` Personen/Berichte/Operationen/Einstellungen, `users`, `guards` mit Forum und Rekrutierung, `ris`, `invarch`, `search`, `tasks`), `lib/forum.js` (Forum-Vorlagen und Platzhalter), `public/index.html` (Seite), `public/style.css` und `public/app.js` (Oberfläche, werden unter `/assets/` ausgeliefert).

## Forum-Vorlagen bearbeiten

Unter Konto, „Forenbeiträge: Vorlagen“ (Recht „Anpassung“) lässt sich der Quelltext jeder Art ändern. Platzhalter: `{banner} {who} {rank} {name} {actor} {reason} {step} {from} {to} {ti}`. „Vorschau“ zeigt das Ergebnis mit Beispieldaten, „Zurücksetzen“ stellt die Standardvorlage wieder her.

## Rückgängig

Nach dem Löschen von Personen, Berichten, Akten, Wachen-Register-Einträgen, Rekrutierungs-Vorschlägen, RIS-Berichten und Forenbeiträgen erscheint 9 Sekunden lang ein Knopf „Rückgängig“. Der Papierkorb liegt im Arbeitsspeicher (10 Minuten, die letzten 30 Löschungen, nur für den Löschenden) und geht bei einem Neustart verloren. Speichern-Knöpfe werden während der Anfrage gesperrt.

## Bedienung

- Dashboard: Bereich „Heute“ mit offenen Aufgaben, Operationen, neuen Vorschlägen und offenen Forenbeiträgen (je nach Recht) sowie „Zuletzt angesehen“. An den Reitern stehen Zähler.
- „+ Neu“ oben (Taste `N`) legt Person, Bericht, Aufgabe oder Vorschlag an. `?` zeigt alle Kürzel, `G` dann `H` springt zum Dashboard.
- Konten: Filter-Chips (Gesperrt, Ermittler, …); auf schmalen Bildschirmen wird jede Zeile zur Karte.
- Wachen Register: Fortschrittsbalken „Prüfungen x von y“ pro Konto (y = Prüfungen im Archiv). Forenbeiträge werden beim Kopieren auf „in Arbeit“ gesetzt. Auf der Karte zeigt das System-Panel „Personen vor Ort“ (Ort der Person = Systemname).
