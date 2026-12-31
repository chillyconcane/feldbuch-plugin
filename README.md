# agridoc – Feldbuch (WordPress-Plugin)

_Dokumentation leicht gemacht._ Das Portal heißt agridoc (agridoc.help), das Plugin behält den Namen/Slug `feldbuch` und das Shortcode `[feldbuch]`.

Betriebsdokumentation für die Landwirtschaft (DACH): Flächen (Schläge, Rieden, Parzellen) per Satellitenkarte einzeichnen oder importieren, Arbeiten protokollieren (Pflanzenschutz, Düngung, Bodenbearbeitung, Aussaat, Ernte), Protokoll als PDF exportieren.

## Installation
1. Ordner `feldbuch` nach `wp-content/plugins/` kopieren (oder als ZIP hochladen), aktivieren.
2. Einstellungen → Feldbuch: Betrieb anlegen, ggf. Community-Anmeldung erlauben.
3. Auf einer Seite den Shortcode `[feldbuch]` einfügen. Nutzung nur für angemeldete Benutzer.

## Planung, Erträge, Land und Bio
- **Planung:** mehrjährige Kulturplanung je Fläche (5 Jahre sichtbar), Hinweis auf Selbstfolge. Die Plan-Kultur wird im Eintragsformular vorgeschlagen.
- **Erträge:** Menge und Ertrag je Hektar je Fläche und Jahr, aus den Ernte-Einträgen, mit Vergleich zum Vorjahr.
- **Land je Fläche** (auch EU-Ausland) und **Bio-Status je Fläche** (konventionell, Umstellung, Bio, mit Datum). Betrieb: Land und Kennungen (Betriebsnummer, UID, Bio-Kontrollnummer je Land).

## Betriebsarten (gleiches Modell)
- **Eigene Installation:** Ein Betrieb, wenige Benutzer. Admin legt den Betrieb an.
- **Community / zentral:** „Angemeldete Benutzer dürfen selbst einen Betrieb anlegen“ aktivieren. Daten sind strikt je Betrieb getrennt (Tabelle `farm_user`); jede REST-Abfrage prüft die Mitgliedschaft.
- Rollen je Betrieb: `owner` (alles), `worker` (anlegen/erfassen), `recorder` (nur neue Einträge), `viewer` (nur lesen).

## Struktur
- `includes/class-db.php` Tabellen: farm, farm_user, field, entry
- `includes/class-rest.php` REST-API `/wp-json/feldbuch/v1/...`
- `includes/class-geo.php` Geometrie-Prüfung und Flächenberechnung (serverseitig)
- `includes/class-pdf.php` PDF-Export (FPDF, A4 quer)
- `assets/app.js` Browser-App (Leaflet, Leaflet.draw, shpjs – lokal gebündelt, keine CDN-Aufrufe)

## Wichtig vor Produktivbetrieb
- **Ortssuche** in der Flächen-Karte nutzt Nominatim (openstreetmap.org): der Suchtext und die IP-Adresse werden dorthin übertragen, Nutzungsbedingungen und Datenschutzerklärung prüfen.
- **Kartenkacheln** kommen von Drittanbietern (Esri, basemap.at, OSM): Nutzungsbedingungen und Datenschutzerklärung prüfen (IP-Übertragung an den Kartenanbieter). Alternativ eigenen Tile-Dienst verwenden.
- **Rechtliche Details** (Pflichtfelder je Land und Sparte, Aufbewahrungsfristen) in `analyse/ANFORDERUNGEN.md` – noch zu verifizieren.
- Einträge werden nie gelöscht (siehe 0.12.0): „Löschen“ graut sie aus, Fehler werden mit einer Berichtigung korrigiert.
- Import: GeoJSON (WGS84) oder Shapefile-ZIP (mit .prj, wird umgerechnet). Max. 500 Flächen je Import.

## Lizenz
GPL-2.0-or-later. FPDF (lib/fpdf) siehe `lib/fpdf/license.txt`; Leaflet (BSD-2), Leaflet.draw (MIT), shpjs (MIT).

## PSM-Assistent (Österreich)

Im Formular „Neuer Eintrag" (Tätigkeit Pflanzenschutz) steht über „Mittel / Produkt" der Link „Assistent: zugelassenes Mittel finden". Er fragt das Pflanzenschutzmittel-Register des BAES live ab (Kultur, optional Schädling) und übernimmt Name, Zulassungsnummer und Wartefrist. Nichts wird dauerhaft importiert, Antworten werden nur kurz zwischengespeichert. Maßgeblich sind Etikett und Register. Ist die Fläche Bio/Umstellung, wird automatisch nach „Bio-Produkt laut BAES" gefiltert (abschaltbar).

## Kartenansichten

Satellit (Esri), OpenStreetMap, basemap.at (Standard, Grau, Orthofoto; Datenquelle: basemap.at, CC BY 4.0) und als Überlagerung die Katastralmappe des BEV (Grundstücke, ab Zoomstufe 13; © BEV, CC BY 4.0). Die Karten-Kacheln werden direkt vom Browser der Nutzer bei den Anbietern geladen (siehe Datenschutzhinweis).

### Etikett-Foto (lokale Texterkennung)

Im PSM-Assistenten liest „Etikett fotografieren" Zulassungsnummer und Handelsnamen direkt im Browser (Tesseract, Apache-2.0, ca. 5 MB, wird erst bei Bedarf geladen). Das Foto wird nicht übertragen. Die erkannten Angaben werden im BAES-Register gesucht, der Nutzer bestätigt das Mittel. Lizenzen: `assets/vendor/tesseract/`.

### Kennung je Fläche, Werkzeugleiste

Jede Fläche kann an eine Kennung des Betriebs (Betriebsnummer, ersatzweise Bio-Kontrollnummer) gehängt werden. Gibt es für das Land nur eine, wird sie automatisch verwendet und nicht angezeigt. Auf der App-Seite ist die WordPress-Werkzeugleiste für alle ausgeblendet (abschaltbar mit `add_filter( 'feldbuch_hide_admin_bar_on_app', '__return_false' )`); auf anderen Seiten sehen Administratoren sie weiterhin. Administratoren finden den Weg ins Backend im Kontomenü der App unter „WordPress-Verwaltung“.

## 1.0.1 – Zettel lesen (gedruckter Text, lokal)

- **Ablauf:** Im Formular „Neuer Eintrag“ gibt es „Zettel lesen“. Foto aufnehmen oder wählen, die Texterkennung läuft auf dem Gerät (Tesseract, deutsche Sprachdaten), das Ergebnis erscheint als Liste mit Datum, Mittel, Zulassungsnummer, Menge und Fläche. „Übernehmen“ füllt nur das Formular; gespeichert wird erst mit „Eintrag speichern“.
- **Datenschutz:** Das Foto verlässt das Gerät nicht und wird nach dem Übernehmen verworfen. Es gibt keinen Upload und kein Foto-Archiv.
- **Markierung:** Was unsicher ist, wird rot umrandet und in der Übernahme genannt. Nichts wird stillschweigend gesetzt.
- **Grenzen:** Nur gedruckter Text; Handschrift wird nicht erkannt. Ein Foto je Vorgang, keine Mehrseiten.
- **Offline:** Nach einmaligem Laden (Knopf „Jetzt laden“, ca. 5 MB) arbeitet die Erkennung ohne Netz. Der Service Worker legt die OCR-Dateien nach dem ersten Gebrauch in den Cache.
- **Offline-Hülle:** Die App-Seite und die beim ersten Öffnen geladenen Dateien werden jetzt nach dem ersten Besuch gespeichert (Nachricht an den Service Worker). Vorher lag die Hülle erst nach dem zweiten Besuch im Cache.
- **Hilfe:** Neuer Abschnitt „Zettel lesen“ in der Kurzhilfe.
- **Wortwahl:** Auf der Betrieb-Seite heißt der Abschnitt jetzt „Personen“, der Knopf „Person hinzufügen“ und die Aktion „Person einladen“. Rollen, Rechte und technische Bezeichner (`member`, `farm_user`) bleiben unverändert.
- **Geräte-Kachel:** Die Kachel trennt Bestand und Wartungsstand, z. B. „1 Gespann · 2 Maschinen“ mit „Keine Wartung oder Prüfung fällig“ darunter. Vorher stand dort die Zahl der fälligen Arbeiten, die wie eine Geräteanzahl aussah. Gespanne werden wie in der Geräteübersicht gruppiert, jede Maschine zählt einmal.
- **Flächen-Übersicht:** Jede Fläche hat in der Liste „Übersicht“: reine Leseansicht mit Flächendaten, Karte auf die Fläche zentriert und den letzten 25 Einträgen, ohne Bearbeiten, Berichtigen oder Löschen. Mit Schreibrecht steht daneben ein Stiftsymbol „Fläche bearbeiten“, das das vorhandene Formular öffnet.
- Keine Änderung an Datenbank, REST, Rollen, PSM-Register, Lizenz und PDF.

## 1.0.0 – Free-Grenzen pro Betrieb und Gerätezuordnung

- **Free-Plan pro Betrieb:** 1 Benutzer, 2 aktive Gerätezugänge und 3 Plätze (Benutzer plus Geräte). Die Grenzen gelten serverseitig bei Einladung, Beitritt, Mitgliederverwaltung, Geräteeinrichtung und Geräteregistrierung. Zählung und Vergabe des letzten Platzes laufen je Betrieb unter einem Datenbank-Lock.
- **Portal-Modus:** Für agridoc.help in Einstellungen → agridoc einschalten. Ohne Portal-Modus (eigene Installation) bleiben die Grenzen aus.
- **Gerätezuordnung:** `client.farm_id` ordnet jeden Gerätezugang genau einem Betrieb zu. Einrichtungsschlüssel merken sich den Betrieb; die Geräteliste zeigt nur Geräte dieses Betriebs. Bei mehreren Mitgliedschaften zählt ein Gerät für den Betrieb, in dem es eingerichtet wurde.
- **Vorhandene Zugänge:** Geräte ohne Betrieb werden beim Update einmalig dem ersten Betrieb des Benutzers zugeordnet (Inhaber zuerst). Sie bleiben nutzbar; die Free-Grenze gilt danach für neue Geräte.
- **Anzeige:** Startseite und Betrieb zeigen Benutzer- und Gerätezähler. Volle Aktionen sind gesperrt und nennen die Free-Grenze.
- **Datenbank:** Version 16 ergänzt `client.farm_id`. Vor dem Update Datenbank sichern.

## 0.17.1 – Versionsgleichstand

Keine Plugin-Änderung. Theme und Plugin tragen dieselbe Versionsnummer; 0.17.1 liefert die Einzelbeitrag-Vorlage des Themes mit Beitragsbild und sichtbarer Hinweisbox.

## 0.17.0 – Offline-Einträge, Synchronisation und „Hier bin ich“

- **Offline starten:** Die installierte App (verbundenes Gerät) öffnet nach dem ersten Online-Laden auch ohne Netz. Sie zeigt den letzten gespeicherten Stand aus IndexedDB: Flächen mit Geometrie, Geräte, Einstellungen, Planung, Kennungen, Erträge und die letzten 500 Einträge. Die Kopfzeile zeigt „Offline“ und „N Einträge warten“.
- **Offline erfassen:** Nur Geräte-Token dürfen offline Einträge anlegen. Cookie-Nutzer lesen offline, sehen aber den Hinweis „Zum Erfassen App einrichten“. Offline sind keine Flächen-, Geräte- oder Planungsänderungen, keine Berichtigung und kein Ausgrauen möglich. Mehrere Flächen werden in je einen Warteschlangen-Eintrag zerlegt.
- **Warteschlange:** Jeder Eintrag liegt in IndexedDB mit einer `client_uuid`; der Server speichert sie und lehnt Duplikate ab. Automatischer Versand bei App-Start, beim Ereignis `online` und über „Jetzt senden“. Netzfehler bleiben in der Warteschlange; HTTP 400 bleibt mit Fehlermeldung stehen; HTTP 401 stoppt den Versand und verlangt eine Neueinrichtung.
- **Zeiten:** `captured_at` ist die Erfassungszeit am Gerät (Ortszeit), `created_utc` bleibt die Ankunft am Server, `time_status=client_captured`. `is_late()` und „nachträglich erfasst“ rechnen mit `captured_at`, wenn vorhanden. Liste, PDF und CSV zeigen „am Gerät erfasst“; `am_geraet_erfasst` ist in CSV/JSON gefüllt.
- **„Hier bin ich“:** In der Kartenleiste zentriert der Knopf die Karte auf die GPS-Position und zeigt Marker, Genauigkeitskreis, „±X m“ und Uhrzeit. Im Eintragsformular übernimmt „Hier bin ich“ die Position in `capture_lat`, `capture_lng` und `capture_accuracy_m`; sichtbar ist nur „Standort übernommen“. Ohne Freigabe wird der Eintrag ohne Position gespeichert. Koordinaten erscheinen nicht in Liste, PDF oder CSV, nur im JSON-Export.
- **PSM/Export offline:** Der PSM-Assistent zeigt „Register offline nicht verfügbar“; Produkt und Zulassungsnummer können von Hand eingegeben werden, zuletzt verwendete Produkte bleiben als Vorschlag. PDF/CSV zeigen offline einen klaren Hinweis.
- **Datenbank:** DB-Version 15 ergänzt `client_uuid`, `capture_lat`, `capture_lng`, `capture_accuracy_m` und den eindeutigen Schlüssel `(farm_id, client_uuid)`. Keine neuen Pflichtfelder; Online-Einträge bleiben unverändert (`captured_at=NULL`, `server_utc`).
- **Vor dem Update:** Datenbank sichern. Bestehende Einträge, Rollen und Online-Funktionen bleiben unverändert.

## 0.16.7 – Rolle Erfasser und Geräteblöcke

- **Rolle Erfasser:** Neue Einträge anlegen und eigene sowie fremde Einträge lesen. Keine Berichtigung, kein Ausgrauen, keine Flächen, Pläne, Geräte oder Einstellungen ändern. Der Pflanzenschutz-Assistent bleibt nutzbar. Inhaber und Mitarbeiter arbeiten unverändert.
- **Eintrag machen:** Die Startseite zeigt für Erfasser nur „Eintrag machen“, „Einträge ansehen“ und „Hilfe“. Im Formular stehen Tätigkeit, Datum und Fläche zuerst; Gerät, Betriebsstunden, Kultur, Grund, Anwender, Witterung und Bemerkung liegen unter „Weitere Angaben“. Pflichtfelder bleiben sichtbar.
- **Nach dem Speichern:** Eine große Bestätigung mit Tätigkeit, Fläche und Datum; „Nächster Eintrag“ öffnet das leere Formular. Es gibt keinen Weg zu Berichtigung oder Löschen.
- **Einfach-Stil:** Wird beim Beitritt als Erfasser einmalig voreingestellt, wenn die Person noch keine Darstellung gewählt hat. „Meine Darstellung“ kann jederzeit umstellen; andere Rollen erhalten keine Vorgabe.
- **Geräte:** Fest verbundene Geräte stehen in einem Block, das Zusatzgerät eingerückt darunter. Ein entferntes Ziel oder ein Verbindungskreis bleibt sichtbar und wird mit einem Hinweis zum Lösen der Verbindung gezeigt. Screenreader hören die Verbindung.
- **Vor dem Update:** keine Datenbankänderung, keine Migration. Bestehende Rollen und Rechte bleiben gleich; „Erfasser“ ist neu.

## 0.16.6 – Flächen-Seite und mobiles Menü

- **Mobiles Menü:** Die neun Bereiche stehen am Handy in zwei bis drei Zeilen untereinander, jeweils mit Symbol und kurzer Beschriftung. Kein seitliches Scrollen mehr; der aktive Bereich ist hervorgehoben, die Ziele sind mindestens 44 px hoch.
- **Flächen-Seite:** Die Flächenliste bleibt ganz oben. Suchleiste, Karte und Formular „Neue Fläche“ liegen darunter in einem Akkordeon. Es startet zugeklappt, wenn schon Flächen vorhanden sind, und offen, wenn noch keine Fläche existiert.
- **Karte und Formular:** Beim Öffnen wird die Karte neu berechnet, damit keine graue Fläche entsteht. Zeichnen und „Grundstück wählen“ halten das Akkordeon offen; Schließen verwirft keine Eingaben.
- **Vor dem Update:** keine Datenbank-, REST- oder Rechteänderung.

## 0.16.5 – Dezente Löschbuttons

- **Einheitlich:** Löschen, Entfernen und Widerrufen nutzen eine ruhige Fläche mit Linie, ein lokales Symbol und eine sichtbare Beschriftung. Der rote Standardbutton entfällt; die Warnfarbe erscheint erst bei Hover/Fokus und im vorhandenen Bestätigungsdialog.
- **Symbol und Name:** Papierkorb für Löschen/Entfernen, Zurück-Pfeil für Widerrufen. Wo nur das Symbol Platz hat, trägt der Button einen zugänglichen Namen, z. B. „Kennung löschen“ oder „Mitglied entfernen“. „Widerrufen“, „Entfernen“, „Berichtigen“ und „Entlöschen“ behalten ihre Bedeutung; es gibt keine neue Löschmöglichkeit und keine geänderten Rechte.
- **Einfach-Stil:** sichtbare Beschriftung und mindestens 72 × 72 px große Ziele; sonst mindestens 44 px. Tastaturfokus bleibt sichtbar.
- **Vor dem Update:** keine Datenbankänderung, keine Migration nötig.

## 0.16.0 – Einfach-Stil, Hilfe und Lade-Anzeigen

- **Meine Darstellung:** Konto-Menü → „Meine Darstellung“: Normal oder Einfach pro Benutzer. Einfach zeigt 20 px Schrift, Textkontrast mindestens 7:1, mindestens 72 × 72 px große Ziele, eine Startseite mit Kacheln, unten Start/Einträge/Flächen/Mehr und Tabellen als beschriftete Karten. Umschalten geschieht ohne Neuladen; ungespeicherte Formularwerte bleiben erhalten. Die lokale Kopie ist je Installation und Benutzer getrennt; online gewinnt der Serverwert, bei Speicherfehler wird zurückgerollt.
- **Hilfe:** Konto-Menü und Theme-Kopfzeile zeigen „Hilfe“ direkt vor „Abmelden“. Die lokale Kurzhilfe erklärt Eintrag, Fläche und PDF in drei bebilderten Schritten, dazu Zeitangaben, Berichtigung, Nur-lesen und eine Support-Vorschau ohne Tokens, Namen, Einträge oder Standorte. `help.html` funktioniert nach der Installation auch offline; der Service Worker lädt die Hilfe-Dateien vor. `feldbuch_url_help` und `feldbuch_url_support` sind optional im Admin.
- **Lade-Anzeigen:** Ring in der Kopfzeile nach 250 ms, mindestens 400 ms sichtbar; Fortschritts-Mauszeiger; der betätigte Schreibknopf wird gesperrt und zeigt „Speichern …“. Export, Import und Etikett-Erkennung zeigen „Einen Moment …“, nach 15 s den Hinweis „Das dauert länger als üblich“. Lange Vorgänge lassen sich über „Abbrechen“ in der Lade-Anzeige beenden. REST-Anfragen brechen nach 60 s ab, die lokale Erkennung nach 120 s. Bei einem Schreib-Timeout heißt es „Speicherstand unklar. Bitte Einträge neu laden.“; es gibt keine automatische Wiederholung.
- **Vor dem Update:** Datenbank sichern. Es gibt keine neuen Pflichtfelder; Rechte und vorhandene Daten bleiben unverändert.

## 0.15.6 – Durchgeführt und erfasst getrennt

- **Zwei Zeitangaben je Eintrag:** „Durchgeführt am/um“ ist Datum und optionale Uhrzeit der Arbeit (beides vom Nutzer). „Erfasst am/um“ ist der serverseitige Zeitpunkt der Eintragung samt Name; er ist nicht bearbeitbar. Liste und PDF verwenden dieselben Begriffe.
- **Uhrzeit optional:** Die Uhrzeit der Maßnahme ist bei allen Tätigkeiten optional, auch bei Pflanzenschutz. Bei einem neuen Eintrag mit heutigem Datum wird die aktuelle Uhrzeit einmal beim Öffnen vorbelegt; sie bleibt änderbar und löschbar. Wechselt das Datum in die Vergangenheit, wird nur eine automatisch vorbelegte Uhrzeit geleert; eine bewusst eingegebene bleibt. Eine leere Uhrzeit bleibt leer (kein Ersatz durch die Erfassungszeit).
- **Nachträglich erfasst:** Liegen mehr als die eingestellte Zahl an Kalendertagen zwischen Durchführung und Erfassung, wird der Eintrag gekennzeichnet (Standard 3 Tage, Admin-Einstellung „Hinweis nach … Tagen“, 0–365). Das ist nur ein Hinweis, keine Sperre und keine Aussage über eine gesetzliche Frist. Beispiel bei 3 Tagen: durchgeführt 1.12., erfasst 4.12. = kein Hinweis; erfasst 5.12. = Hinweis.
- **Serverzeit maßgeblich:** Neue Einträge erhalten `created_utc` aus der Serverzeit (UTC); `created_at` bleibt für Kompatibilität in der Website-Zeitzone. Vom Client gesendete Zeiten und Erstellerangaben werden ignoriert. Die Website-Zeitzone gilt auch für die Tagesgrenze.
- **Migration alter Einträge:** Die DB-Version 14 ergänzt `created_utc`, `captured_at` (bleibt in 0.15.6 leer) und `time_status`. Alte Einträge werden in Stapeln aus `created_at` und der beim Start gespeicherten Website-Zeitzone umgerechnet. Ist eine Zeit fehlt, ungültig oder eine Sommerzeit-Stunde mehrdeutig/nicht vorhanden, bleibt `created_utc` leer; die Anzeige sagt dann „historische Ortszeit; Zeitzone nicht eindeutig“. Originalwerte bleiben erhalten. Der Fortschritt steht im Admin unter agridoc („Zeiten-Migration …“).
- **Export:** PDF zeigt „Durchgeführt“, „Erfasst“ (mit Name, bei Berichtigung/verspäteter Erfassung mit Hinweis) und die Zeitzone. CSV/JSON behalten `datum`, `uhrzeit` und `erfasst_am` (alte Ortszeit). Neu (am Ende der CSV angehängt): `durchgefuehrt_am`, `durchgefuehrt_um`, `erfasst_am_iso` (ISO 8601 mit Offset, leer bei ungeklärten Altzeiten), `nachtraeglich` (0/1), `zeitstatus` (`server_utc`, `historisch_abgeleitet`, `historisch_ungeklaert`), `received_at` und `am_geraet_erfasst` (beide nullable; Gerätezeit bleibt leer). Neue Verbraucher sollen `erfasst_am_iso` verwenden.
- **Vor dem Update:** Datenbank sichern (z. B. `wp db export` oder Backup-Plugin). Wiederherstellung: Sicherung zurückspielen, Plugin-Ordner auf 0.15.5 zurückstellen. Die Migration ändert keine Originalwerte und kann nach einer Wiederherstellung erneut laufen.

## 0.15.5 – Grundstücksnummer an Flächen, Werkzeugleiste

- **KG/GNR an Flächen:** Beim Übernehmen eines Grundstücks aus der Karte (Wahlmodus oder Rechtsklick) werden Katastralgemeinde (KG) und Grundstücksnummer (GNR) fest an der Fläche gespeichert (Tabelle `field_parcel`, Zuordnungen werden nur mit `removed_at` beendet). Der Name der Fläche bleibt frei änderbar, die Schlag-/Feldstücksnummer (`ref_nr`) bleibt davon unabhängig.
- **Doppelte Grundstücke:** Ist das Grundstück schon als Fläche angelegt, zeigt die Auswahlleiste eine Warnung mit „Fläche öffnen“ und „Trotzdem als Teilfläche anlegen“. Ohne Auswahl wird nichts übernommen; direkte Duplikate lehnt der Server mit HTTP 409 ab.
- **Anzeige und Entfernen:** Die Flächenliste zeigt „KG 12345 · Gst 123/1“ (bei mehreren „+N weitere“). Im Flächenformular steht die schreibgeschützte Zuordnung mit „Entfernen“ (nur Inhaber); die Fläche bleibt bestehen.
- **Export:** PDF zeigt die Grundstücke bei der Fläche. CSV/JSON enthalten zusätzlich `kg`, `gnr` (mehrere mit Semikolon, im JSON als Liste) und `schlag_feldstuecksnr`; das JSON enthält außerdem eine Flächenübersicht (`flaechen`).
- **Werkzeugleiste:** Auf der App-Seite ist die WordPress-Werkzeugleiste für alle ausgeblendet, auch für Administratoren (Filter `feldbuch_hide_admin_bar_on_app`, Standard `true`). Auf anderen Seiten bleibt das bisherige Verhalten. Administratoren erreichen das Backend über „WordPress-Verwaltung“ im Kontomenü der App.
- Nur Österreich (BEV). Kein Zusammenführen/Teilen-Dialog, kein Import von KG/GNR, kein nachträgliches Zuordnen für Bestandsflächen.

## 0.15.0 – App installieren, Geräte verbinden, Farbschema

- **PWA:** agridoc lässt sich als App installieren (Chrome/Edge, Android, iPhone: Teilen → Zum Home-Bildschirm). Manifest `?feldbuch_manifest=1`, Service Worker `?feldbuch_sw=1`. Es werden statische Dateien und die zuletzt geladene App-Seite zwischengespeichert, nie Daten oder REST-Antworten. Ohne Netz erscheint nach dem ersten Laden der letzte Stand; vorher eine Hinweisseite.
- **Verbundene Handys, Tablets und PCs** (Tab Betrieb, Tabelle `client`, nicht zu verwechseln mit den Maschinen im Tab Geräte): Ein Gerät bekommt ein widerrufbares Zugangs-Token (nur Hash gespeichert, wirkt nur auf `feldbuch/v1`, 1 Jahr, verlängert sich bei Nutzung, keine IP-Adressen). Einrichtung per QR-Code oder Adresse + 12-stelligem Schlüssel (10 Minuten, einmalig), am PC auch direkt mit „Diese App auf diesem Gerät einrichten“. Inhaber richten Geräte für Mitglieder ein und sehen deren Zugänge. Widerruf wirkt sofort. Registrierung ist auf 10 Versuche pro Stunde je IP begrenzt.
- **Einrichtungsdialog** mit Kamera-Scan (BarcodeDetector, sonst jsQR, Apache-2.0, nur im Gerät) und Post-it „Du bist jetzt bereit!“ mit Installieren-Knopf.
- **Farbschema pro Benutzer:** Standard, Kornfeld, Nacht, Wald & Rot, Weinrot. Gespeichert am Benutzer und im Gerät, wirkt sofort, nur in der App.
- **Layouts:** Handy, Tablet quer und PC ohne seitliches Scrollen, Touch-Ziele ab 44 px.
- **Erweiterungspunkte (Filter):** `feldbuch_device_setup_allowed` (Standard: Inhaber eines Betriebs oder WP-Administrator; Argumente: erlaubt, Benutzer-ID, Ziel-Benutzer-ID, Betriebs-ID) und `feldbuch_max_clients_per_user` (Standard 20).
- Offline-Einträge und „Hier bin ich“ sind mit 0.17.0 verfügbar.

## 0.14.0 – Einladung per QR-Code, Grundstück wählen

- **Einladung:** Inhaber erstellen im Tab Betrieb eine Einladung (Rolle Mitarbeiter oder „Nur lesen“, 1 oder 3 Tage gültig, höchstens 3 Tage, optional nur einmal gültig) und zeigen den QR-Code oder teilen den Link. Die Person scannt, meldet sich an oder erstellt direkt auf der Beitrittsseite ein Konto (nur mit gültiger Einladung, Rolle Abonnent ohne Backend-Zugriff) und tritt bei oder lehnt ab. Offene Einladungen lassen sich widerrufen. Der Link steht nur beim Erstellen im Klartext zur Verfügung, in der Datenbank liegt nur der Hash. Beitritt und Konto-Erstellung sind auf 10 Versuche pro Stunde begrenzt. Der QR-Code wird lokal im Browser erzeugt (qrcode-generator, MIT).
- **Karte:** Neuer Knopf „Grundstück wählen“: Modus einschalten, auf ein Grundstück tippen oder klicken, „Übernehmen“. Auch am Handy und Tablet nutzbar. Rechtsklick übernimmt weiter direkt, Linksklick im normalen Modus nichts.
- **Erweiterungspunkte (Filter):** `feldbuch_max_owned_farms` (Standard 1, Argumente: Standardwert, Benutzer-ID; ersetzt `feldbuch_max_farms_per_user`, der als Vorgabewert weiter gilt) und `feldbuch_allow_multiple_owners` (Standard `false`, Argument Betriebs-ID; bei `true` darf eine Einladung die Rolle Inhaber haben). Mit den Standardwerten ändert sich nichts.

## 0.13.0 – Betriebe, Mitglieder, Karte, Planung

- **Versionen:** Plugin und Theme tragen ab jetzt immer dieselbe Nummer.
- **Betriebe:** Der Administrator kann in den agridoc-Einstellungen einen Betrieb samt allen Daten löschen (mit Sicherheitsabfrage) und Mitglieder zuordnen, Rolle ändern oder entfernen. Normale Nutzer legen höchstens einen eigenen Betrieb an (nur bei aktiver Community-Anmeldung).
- **Mitglieder:** Inhaber verwalten die Mitglieder ihres Betriebs im Tab Betrieb (hinzufügen per E-Mail, Rolle ändern, entfernen). Der letzte Inhaber bleibt geschützt.
- **Karte:** Ein Grundstück (Österreich, BEV) wird per Rechtsklick übernommen, am Handy mit langem Drücken oder dem Knopf „Grundstück in der Mitte“. Linksklick übernimmt nichts.
- **Planung:** Kultur-Kacheln eckig. Erweiterte (vorläufige) Kulturliste mit EPPO-Code, der Code wird im Plan gespeichert und im Eintrag vorbelegt.
- **Einträge:** Filter und Sortierung sitzen im Tabellenkopf.

## 0.12.1 – Update-Fenster bricht nicht mehr ab

Das Update muss nicht mehr zweimal ausgeführt werden: Die installierte Version wird von der Platte gelesen, nicht aus dem noch laufenden alten Code. Während eines Plugin-Updates wird nicht mehr bei GitHub nachgefragt (kürzere Wartezeit, Zwischenspeicher bleibt erhalten). Dadurch läuft das Update bis zur Erfolgsmeldung durch.

## 0.12.0 – Dokumentationspflichten

- **Pflanzenschutz (EU-DVO 2023/564, seit 1.1.2026):** Zulassungsnummer und EPPO-Code der Kultur sind Pflicht (EPPO wird aus der Kultur vorgeschlagen). Zusätzlich BBCH-Stadium, Uhrzeit und Art der Anwendung. Die Lage der Fläche (Geometrie) wird beim Eintrag mitgespeichert.
- **Export CSV/JSON** (Tab Export): alle Angaben je Eintrag, maschinenlesbar (Pflicht ab 1.1.2027), inklusive Status und Berichtigungsbezug. Das PDF zeigt zusätzlich EPPO, BBCH, Uhrzeit, Anwendungsart und Lage.
- **Stickstoff-Jahresrechnung** (Tab Stickstoff): Bedarf je Fläche (selbst eingetragen) gegen ausgebrachten Stickstoff (Düngung in „kg N/ha“), Wirtschaftsdünger-Angaben, PDF. Abschluss bis 31. Jänner, Aufbewahrung 7 Jahre (NAPV). Aufzeichnungshilfe, keine Rechtsberatung.
- **Einträge werden nie gelöscht:** „Löschen“ graut aus (Entlöschen möglich), „Berichtigen“ legt einen neuen, vorbefüllten Eintrag an und graut den alten aus. Inhalte lassen sich nie ändern. Der Inhalt bleibt als Nachweis (Pflanzenschutz mind. 3 Jahre, Düngung 7 Jahre).
- **Impressum und Datenschutz:** Links in den Einstellungen (Einstellungen > agridoc), Anzeige unten in der App, Hinweis zu Drittanbietern.
- Rechtsstand und offene Punkte: nicht verbindlich, Umsetzung 2027 in den Ländern und Bio-Fristen noch klären.
