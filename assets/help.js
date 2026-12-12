/* agridoc – lokale Kurzhilfe (0.16.0): window.FeldbuchHelp */
( function () {
        'use strict';

        function el( tag, cls, text ) {
                var n = document.createElement( tag );
                if ( cls ) { n.className = cls; }
                if ( text != null ) { n.textContent = text; }
                return n;
        }
        function safeUrl( value ) {
                value = String( value || '' ).trim();
                if ( ! value ) { return ''; }
                try {
                        var u = new URL( value, window.location.href );
                        if ( u.protocol === 'http:' || u.protocol === 'https:' || u.protocol === 'mailto:' ) { return u.href; }
                } catch ( e ) { /* ignorieren */ }
                return '';
        }
        function platform() {
                var ua = navigator.userAgent || '';
                if ( /iPad|Tablet/i.test( ua ) || ( /Android/i.test( ua ) && ! /Mobile/i.test( ua ) ) ) { return 'Tablet'; }
                if ( /iPhone|Android.*Mobile|Mobile/i.test( ua ) ) { return 'Handy'; }
                if ( /Windows/i.test( ua ) ) { return 'Windows-PC'; }
                if ( /Macintosh|Mac OS X/i.test( ua ) ) { return 'Mac'; }
                if ( /Linux|X11/i.test( ua ) ) { return 'Linux-PC'; }
                return 'Gerät';
        }
        function supportText( opts, includeFarm ) {
                var roles = { owner: 'Betriebsleitung', manager: 'Verwaltung', worker: 'Mitarbeit', recorder: 'Erfasser', viewer: 'Nur lesen' };
                var lines = [
                        'agridoc Support',
                        'Plugin: ' + ( opts.version || '–' ),
                        'Theme: ' + ( opts.themeVersion || '–' ),
                        'Darstellung: ' + ( opts.mode === 'einfach' ? 'Einfach' : 'Normal' ),
                        'Plattform: ' + platform(),
                        'Rolle: ' + ( roles[ opts.role ] || opts.role || '–' )
                ];
                if ( includeFarm && opts.farmLabel ) { lines.push( 'Betriebskennung: ' + opts.farmLabel ); }
                return lines.join( '\n' );
        }

        function render( container, opts ) {
                if ( ! container ) { return null; }
                opts = opts || {};
                var assets = opts.assets || '';
                container.textContent = '';
                var wrap = el( 'div', 'fb-help' );

                var head = el( 'div', 'fb-help-head' );
                if ( typeof opts.onBack === 'function' ) {
                        var back = el( 'button', 'fb-btn sec fb-help-back', '‹ Zurück' );
                        back.type = 'button';
                        back.addEventListener( 'click', function () { opts.onBack(); } );
                        head.appendChild( back );
                } else if ( opts.standalone ) {
                        var b2 = el( 'button', 'fb-btn sec fb-help-back', '‹ Zurück' );
                        b2.type = 'button';
                        b2.addEventListener( 'click', function () { if ( history.length > 1 ) { history.back(); } } );
                        head.appendChild( b2 );
                }
                var title = el( 'h1', 'fb-help-title', 'Hilfe' );
                title.id = 'fb-help-title';
                title.tabIndex = -1;
                head.appendChild( title );
                wrap.appendChild( head );
                wrap.appendChild( el( 'p', 'fb-help-intro', 'So geht’s in drei Schritten. Die Kurzhilfe funktioniert nach der Installation auch ohne Netz.' ) );

                var steps = [
                        [ 'step-entry.svg', 'Formular mit Fläche, Datum und Speichern', 'Eintrag machen', 'Wähle die Arbeit, tippe die Fläche an, prüfe Datum und Uhrzeit und speichere.' ],
                        [ 'step-field.svg', 'Grundstück auf der Karte wählen und übernehmen', 'Fläche anlegen', 'Wähle das Grundstück auf der Karte, prüfe die Angaben und übernimm es als Fläche.' ],
                        [ 'step-pdf.svg', 'Zeitraum wählen und PDF öffnen', 'PDF exportieren', 'Wähle den Zeitraum und öffne das PDF. CSV und JSON gehen genauso.' ]
                ];
                var grid = el( 'div', 'fb-help-steps' );
                steps.forEach( function ( s ) {
                        var art = el( 'article', 'fb-help-step' );
                        var img = el( 'img', 'fb-help-img' );
                        img.src = assets + 'help-images/' + s[ 0 ];
                        img.alt = s[ 1 ];
                        img.width = 320;
                        img.height = 200;
                        img.loading = 'lazy';
                        art.appendChild( img );
                        art.appendChild( el( 'h2', null, s[ 2 ] ) );
                        art.appendChild( el( 'p', null, s[ 3 ] ) );
                        grid.appendChild( art );
                } );
                wrap.appendChild( grid );

                if ( opts.readOnly ) {
                        wrap.appendChild( el( 'p', 'fb-help-note', 'Nur lesen: Du siehst Einträge und Flächen. Zum Anlegen oder Ändern frage den Inhaber des Betriebs.' ) );
                }

                var more = el( 'details', 'fb-help-more' );
                more.appendChild( el( 'summary', null, 'Zeitangaben, Berichtigung und nachträgliche Erfassung' ) );
                var body = el( 'div', 'fb-help-more-body' );
                [ 'Durchgeführt am/um: Wann die Arbeit gemacht wurde. Die Uhrzeit ist bei allen Tätigkeiten optional.',
                  'Erfasst am/um: Wann der Eintrag gespeichert wurde. Diese Zeit kommt vom Server und lässt sich nicht ändern.',
                  'Berichtigung: Ein Fehler wird mit einem neuen Eintrag berichtigt. Der alte Eintrag bleibt sichtbar und wird ausgegraut.',
                  'Nachträglich erfasst: Der Eintrag wurde mehr als die eingestellte Frist (Standard 3 Kalendertage) nach der Durchführung gespeichert. Das ist nur ein Hinweis, keine Sperre.' ].forEach( function ( t ) {
                        body.appendChild( el( 'p', null, t ) );
                } );
                more.appendChild( body );
                wrap.appendChild( more );

                var zettel = el( 'details', 'fb-help-more' );
                zettel.appendChild( el( 'summary', null, 'Zettel lesen (Foto vom gedruckten Zettel)' ) );
                var zbody = el( 'div', 'fb-help-more-body' );
                [ 'Im Formular „Neuer Eintrag“ auf „Zettel lesen“ tippen und ein Foto machen. Das Foto bleibt auf dem Gerät und wird nicht hochgeladen.',
                  'Erkannt werden Datum, Mittel, Zulassungsnummer, Menge und Fläche. Was unsicher ist, wird rot markiert. Bitte prüfen und ergänzen.',
                  'Gespeichert wird erst mit „Eintrag speichern“. „Übernehmen“ füllt nur das Formular.',
                  'Nur gedruckter Text. Handschrift wird nicht erkannt.',
                  'Einmal mit Internet laden (Knopf „Jetzt laden“), danach funktioniert es auch ohne Netz.' ].forEach( function ( t ) {
                        zbody.appendChild( el( 'p', null, t ) );
                } );
                zettel.appendChild( zbody );
                wrap.appendChild( zettel );

                var ext = el( 'div', 'fb-help-links' );
                var help = safeUrl( opts.helpUrl );
                if ( help ) {
                        var a = el( 'a', 'fb-btn sec', 'Ausführliche Hilfe' );
                        a.href = help;
                        a.target = '_blank';
                        a.rel = 'noopener';
                        a.appendChild( el( 'small', null, ' (braucht Internet)' ) );
                        ext.appendChild( a );
                }
                var support = safeUrl( opts.supportUrl );
                if ( support ) {
                        var s = el( 'a', 'fb-btn sec', 'Problem melden' );
                        s.href = support;
                        if ( support.indexOf( 'mailto:' ) !== 0 ) {
                                s.target = '_blank';
                                s.rel = 'noopener';
                                s.appendChild( el( 'small', null, ' (braucht Internet)' ) );
                        }
                        ext.appendChild( s );
                }
                if ( ext.children.length ) { wrap.appendChild( ext ); }

                var box = el( 'section', 'fb-help-support' );
                box.appendChild( el( 'h2', null, 'Angaben für den Support' ) );
                box.appendChild( el( 'p', null, 'Diese Angaben helfen bei der Fehlersuche. Es werden keine Tokens, Namen, E-Mail-Adressen, Einträge oder Standorte übernommen. Nichts wird automatisch gesendet.' ) );
                var lab = el( 'label', 'fb-help-check' );
                var cb = el( 'input' );
                cb.type = 'checkbox';
                lab.appendChild( cb );
                lab.appendChild( el( 'span', null, ' Betriebskennung einschließen (optional)' ) );
                box.appendChild( lab );
                var ta = el( 'textarea', 'fb-help-support-text' );
                ta.readOnly = true;
                ta.rows = 7;
                ta.value = supportText( opts, false );
                box.appendChild( ta );
                cb.addEventListener( 'change', function () { ta.value = supportText( opts, cb.checked ); } );
                var copy = el( 'button', 'fb-btn sec', 'Angaben kopieren' );
                copy.type = 'button';
                var status = el( 'p', 'fb-help-status' );
                status.setAttribute( 'role', 'status' );
                status.setAttribute( 'aria-live', 'polite' );
                copy.addEventListener( 'click', function () {
                        var text = ta.value;
                        var ok = function () { status.textContent = 'Kopiert.'; };
                        var fail = function () { ta.focus(); ta.select(); status.textContent = 'Bitte den Text von Hand kopieren.'; };
                        if ( navigator.clipboard && navigator.clipboard.writeText ) {
                                navigator.clipboard.writeText( text ).then( ok, fail );
                        } else {
                                fail();
                        }
                } );
                box.appendChild( copy );
                box.appendChild( status );
                wrap.appendChild( box );

                wrap.appendChild( el( 'p', 'fb-help-offline', 'Hilfe ohne Netz: Diese Seite wird beim Installieren der App mitgespeichert. Mit verbundenem Gerät lassen sich Einträge offline erfassen; sie werden automatisch gesendet, sobald wieder Verbindung besteht. Externe Links brauchen Internet.' ) );
                container.appendChild( wrap );
                setTimeout( function () { title.focus(); }, 0 );
                return wrap;
        }

        window.FeldbuchHelp = { render: render, supportText: supportText };
}() );
