# Skillpath

[Skillpath öffnen](https://phenks.github.io/skillpath/) · [Veröffentlichungen](https://github.com/Phenks/skillpath/actions)

Bei jedem Push auf main prüft GitHub Actions den Katalog und die Trainingslogik und veröffentlicht den Angular-Build aus dist/browser auf GitHub Pages. Für die Google-Anmeldung muss im OAuth-Webclient die JavaScript-Quelle https://phenks.github.io ohne Pfad eingetragen sein. Lokale Daten sind an Browser und Website gebunden. Zum Umzug über „Mein Konto“ eine Sicherung exportieren und auf dem Zielgerät wiederherstellen oder den gleichen Drive-Stand laden.

## Trainingsziele

- **Neues lernen** wählt die ersten offenen Skills mit gelernten Vorstufen und wechselt mit Wiederholungen ab. Der Plan enthält bis zu drei neue Skills. Bei 15 Minuten übst du normalerweise zwei neue Skills mit einem Wiederholungsblock dazwischen.
- **Gelerntes festigen** wiederholt gelernte Skills. Fällige kommen zuerst, danach die niedrigeren Wiederholungsfächer. Ohne gelernte Skills wird ein Grundlagenplan angeboten.
- **Grundlagen** rotiert zwischen Rhythmus, Fußarbeit und Seilführung. Das optionale Feld `basicOrder` in src/skills.json bestimmt Auswahl und Reihenfolge.

Der optionale Fokus priorisiert einen bestimmten Skill. Die Tests laufen mit `node --experimental-strip-types --test planner.test.mjs review.test.mjs`.

Die gewünschte Übungszeit wird gleichmäßig auf ungefähr fünfminütige Blöcke verteilt. Der Timer für die Pause zwischen den Blöcken ist von 5 bis 120 Sekunden einstellbar. Die Auswahl bleibt auf dem Gerät pro Profil gespeichert. Ohne Eingabe startet der nächste Block automatisch. Wer einen Wert auswählt oder ein Eingabefeld öffnet, kann in Ruhe fertig schreiben und mit „Speichern & weiter“ starten. Den letzten Block schließt du selbst ab.

Kompatible gelernte Schritte bilden Schleifen aus zwei oder drei Skills. Eine gemeinsame Bewertung zählt für jeden beteiligten Skill. Die Rundenzahl lässt sich im Tagebuch nachschlagen. Bestleistungen für Kombinationen vergleichen dieselbe Reihenfolge und volle Blockzeit. Jeder dritte Wiederholungsblock außerhalb des Grundlagenplans ist ein einzelner Rekordversuch. Ein niedrigerer Wert bleibt im Tagebuch und verändert den Rekord nicht.

Angular 20, PrimeNG und statische Dateien. Mit Node 22.23 getestet.

- `npm ci --legacy-peer-deps` installiert die Pakete.
- `npm start` startet http://localhost:4200.
- `npm run build` erzeugt die Website in dist/browser. Den Inhalt im Stammverzeichnis eines statischen Hosts veröffentlichen.
- `node smoke.mjs` testet nach dem Build mit lokal installiertem Edge in einem temporären Profil. Externe Videos werden beim Test blockiert.

## Skills pflegen

Nur src/skills.json bearbeiten und neu bauen. Reihenfolge im Array = Lernreihenfolge. Der erste noch offene, verfügbare Skill ist der vorgeschlagene Fokus. Bestehende numerische IDs immer beibehalten, niemals neu vergeben. ID 0 ist bei einem neuen Profil bereits gelernt. Beispiel für einen neuen Eintrag

```json
{
  "id": 128,
  "level": 1,
  "name": "Side Swing links",
  "desc": "Das Seil links neben dem Körper schwingen.",
  "goal": "10 am Stück",
  "unit": "Wiederholungen",
  "url": "",
  "parents": [5],
  "sources": []
}
```

Für zeitbasierte Rekorde als unit „Sekunden“ eintragen. url kann leer sein, ein YouTube-Link (watch, shorts oder playlist) oder ein externer Link. Optionales Feld `"requires": {"id": 11, "record": 20}` setzt einen Rekord im genannten Skill für den Trainingsplan voraus. Neue Stufen am Ende von src/catalog.json unter levels ergänzen. level ist der nullbasierte Index. dances enthält die Startauswahl neuer Profile.

## Google-Anmeldung und optionaler Drive-Abgleich

Der öffentliche OAuth-Webclient für Worldshaper ist in src/drive.ts konfiguriert. Für weitere Hosts die JavaScript-Quelle inklusive Port in der Google Cloud Console eintragen. Keine Client-Secrets ins Projekt kopieren.

Über das Profil oben rechts „Mit Google anmelden“ auswählen. Die App ruft das Profil über Google UserInfo ab und trennt lokale Daten nach Konto-ID. Gastdaten lassen sich beim ersten Anmelden kopieren. Lokale Daten sind für Nutzer desselben Browserprofils zugänglich.

Für geräteübergreifenden Abgleich zusätzlich die Google Drive API aktivieren und im Profil „Mit Google Drive synchronisieren“ wählen. Dafür wird drive.appdata angefordert. Die Datei skillpath.json liegt im verborgenen App-Ordner.

Die Autorisierung gilt für die aktuelle Seite bis zum Ablauf des Tokens. Nach einem Neuladen erneut verbinden. Nur ein Gerät gleichzeitig bearbeiten. Ganze Speicherstände werden ersetzt, es gibt keine Zusammenführung.

[Google Token-Modell](https://developers.google.com/identity/oauth2/web/guides/use-token-model) und [Drive App Data](https://developers.google.com/workspace/drive/api/guides/appdata).

## Recherche und Reihenfolge der Seilsprung-Skills

Die zehn Lernstufen ordnen Einzelübungen mit einem Seil nach dem vorausgesetzten Bewegungsrepertoire, der Zahl der Seildrehungen, eingeschränkten Armpositionen und kombinierten Bewegungen. Die Reihenfolge und Übungsziele sind Vorschläge fürs Training. Eine Freestyle-Kombination kann beliebig erweitert werden. Partnerübungen, Double Dutch und akrobatische Salti sind hier ausgeklammert.

- [IJRU Single Rope Difficulty](https://rules.ijru.sport/judging-manual/freestyle/single-rope/difficulty/) beschreibt die Wertung für Multiples, Seilführung, Kraft und Gymnastik.
- [Skipping Australia](https://www.skippingaustralia.org.au/freestyle-skills) gruppiert Einzelübungen nach Können und Technik.
- [Footwork](https://www.youtube.com/watch?v=FGBKPyvFewI), [Wraps und Stalls](https://www.youtube.com/watch?v=k5PupFMHD-Y), [Mic-Variationen](https://www.youtube.com/watch?v=HuLazSDvTvw) und [Double-Under-Varianten](https://www.youtube.com/watch?v=Wc6BgFYCifY) enthalten mehrere Abschnitte. Der Link im jeweiligen Skill ist die Videoquelle.
- Das optionale Feld `"demo": true` kennzeichnet kurze Vorführungen. Eine Startzeit in ganzen Sekunden am Ende einer YouTube-URL wie `&t=796s` öffnet auch den eingebetteten Player an dieser Stelle.
- Die IDs 0 bis 26 bleiben erhalten. ID 23 entspricht dem bisherigen Lernziel AS Double Under. Neue Einträge ab ID 128 ergänzen. Die ersten 27 IDs müssen nicht an den ersten 27 Positionen stehen.

## Wiederholungen und Projektpflege

[LEARNING.md](LEARNING.md) vergleicht Lernsysteme und begründet den Trainingsplan. [AGENTS.md](AGENTS.md) enthält die Projektregeln.

Die optionale Eigenschaft `reviews` im Fortschrittsprofil ordnet jeder Skill-ID das Fach (box, 0 bis 4), den letzten Wertungstag (last) und den nächsten Fälligkeitstag (due) zu. Tageswerte sind lokale Kalenderdaten als ganze Tage seit 1970-01-01. Gelernte Skills ohne Eintrag sind beim nächsten Training fällig. Frühes Wiederholen verlängert das Intervall nicht. „Schwierig“ verkürzt es auf einen Tag. Die Übersicht unter „Fällig“ zeigt noch ausstehende Wiederholungen.

Tests für die Zeitplanung mit `node --experimental-strip-types --test review.test.mjs` ausführen. Für den Browsertest zuerst `npm run build`, dann `node smoke.mjs`.

## Lernkarte

Unter Roadmap → Lernkarte öffnet sich die Karte des gewählten Skills. „Stufe“ zeigt die gesamte Stufe mit direkten Vorstufen, auch aus früheren Stufen. „Mein Lernweg“ folgt allen Vorstufen bis zum Start und zeigt direkte Folgeübungen. Die Pfeile sind Lernempfehlungen. Nur das Feld `requires` sperrt Übungen im Trainingsplan.

In src/skills.json enthält `parents` die IDs der empfohlenen direkten Vorstufen. Jeder Verweis muss auf ein früheres Element im Array zeigen, damit keine Kreise entstehen. Folgeübungen werden automatisch berechnet. `sources` enthält ergänzende Links zu Technik und Übungsfolgen. Leere Listen bedeuten, dass der Pfad aus den Bewegungen abgeleitet wurde. Eine Quelle kann nur einen Teil einer Kombination beschreiben.

Dagre ordnet die Knoten bei Änderungen automatisch an. Nach Katalogänderungen mit `node catalog.test.mjs` prüfen. Für Layoutprüfungen nach dem Build `node layout.test.mjs` ausführen.

## Training und Fortschritt

- „Startklar“ zeigt offene Skills, deren direkte Vorstufen gelernt sind und deren Rekordvoraussetzungen erfüllt sind. Neue automatische Vorschläge folgen dieser Auswahl. Im Fokusfeld kannst du weiter nach anderen Übungen suchen.
- „Später weiter“ merkt sich die laufende Einheit lokal je Profil. Bei einem Neuladen kannst du im gleichen Browserprofil fortsetzen. Für ein Google-Profil zuerst wieder anmelden. Der aktive Timer wird etwa alle fünf Sekunden gesichert und startet bei Wiederaufnahme pausiert. Die Leertaste schaltet die Pause um, solange der Fokus auf der Seite liegt.
- „Ohne Wertung überspringen“ lässt den Block aus. Es gibt keinen Tagebucheintrag und keine geänderte Fälligkeit für diesen Block.
- Das Tagebuch gruppiert Blöcke nach Einheit. Der Suchtext berücksichtigt Namen, Notizen und Datum. Über die Bestleistungen gelangst du zum Skill zurück.
- Unter „Mein Konto“ lässt sich der gespeicherte Fortschritt als JSON-Datei sichern. Die Datei enthält persönliche Notizen und sollte privat bleiben. Für die lokale Wiederherstellung zuerst Drive trennen. Nach Prüfung und Vorschau ersetzt die Bestätigung den lokalen Fortschritt. Die pausierte Einheit und ungespeicherte Notizentwürfe sind nicht Teil eines Backups.
