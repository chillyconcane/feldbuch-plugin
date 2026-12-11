/* agridoc – Farbschema und Darstellung pro Benutzer (0.15.0/0.16.0): window.FeldbuchPrefs */
( function () {
        'use strict';

        var LS_SCHEME = 'fb_scheme';
        var LS_MODE = 'fb_mode';
        var ORDER = [ 'standard', 'kornfeld', 'nacht', 'wald-rot', 'weinrot' ];
        var MODES = { normal: 'Normal', einfach: 'Einfach' };
        // colors: Hintergrund, Hauptfarbe, Akzent, Tinte (nur Vorschau)
        var SCHEMES = {
                'standard': { label: 'Standard', colors: [ '#f6f1e7', '#2f5d3a', '#d9a441', '#1f2a22' ] },
                'kornfeld': { label: 'Kornfeld', colors: [ '#fbf6e6', '#7a5d0f', '#2f5d3a', '#2b2410' ] },
                'nacht': { label: 'Nacht', colors: [ '#131a15', '#7fbd6c', '#e0a458', '#e9efe6' ] },
                'wald-rot': { label: 'Wald & Rot', colors: [ '#f6f1e7', '#2f5d3a', '#b3342f', '#1f2a22' ] },
                'weinrot': { label: 'Weinrot', colors: [ '#f8f1ee', '#7b2231', '#a8801f', '#2a1d20' ] }
        };

        var currentScheme = 'standard';
        var currentMode = 'normal';
        var uid = 0;
        var identity = '';

        function validScheme( key ) {
                return typeof key === 'string' && Object.prototype.hasOwnProperty.call( SCHEMES, key );
        }
        function validMode( key ) {
                return typeof key === 'string' && Object.prototype.hasOwnProperty.call( MODES, key );
        }
        function appEl() {
                return document.getElementById( 'feldbuch-app' );
        }
        function storageKey( base ) {
                return identity ? base + ':' + identity : '';
        }
        function readLocal( base ) {
                var key = storageKey( base );
                if ( ! key ) { return null; }
                try { return window.localStorage.getItem( key ); } catch ( e ) { return null; }
        }
        function writeLocal( base, value ) {
                var key = storageKey( base );
                if ( ! key ) { return; }
                try { window.localStorage.setItem( key, value ); } catch ( e ) { /* privater Modus: ignorieren */ }
        }
        function clearLocal() {
                if ( ! identity ) { return; }
                try {
                        window.localStorage.removeItem( LS_MODE + ':' + identity );
                        window.localStorage.removeItem( LS_SCHEME + ':' + identity );
                } catch ( e ) { /* ignorieren */ }
        }
        function setAttr( name, value ) {
                var el = appEl();
                if ( el ) { el.setAttribute( name, value ); return true; }
                return false;
        }

        function applyScheme( key ) {
                if ( ! validScheme( key ) ) { key = 'standard'; }
                currentScheme = key;
                if ( ! setAttr( 'data-fb-scheme', key ) && document.readyState === 'loading' ) {
                        document.addEventListener( 'DOMContentLoaded', function () { setAttr( 'data-fb-scheme', currentScheme ); } );
                }
                writeLocal( LS_SCHEME, key );
                return key;
        }

        function applyMode( mode ) {
                if ( ! validMode( mode ) ) { mode = 'normal'; }
                currentMode = mode;
                if ( ! setAttr( 'data-fb-mode', mode ) && document.readyState === 'loading' ) {
                        document.addEventListener( 'DOMContentLoaded', function () { setAttr( 'data-fb-mode', currentMode ); } );
                }
                writeLocal( LS_MODE, mode );
                return mode;
        }

        function init( C ) {
                identity = C && C.install && C.userId ? String( C.install ) + ':' + String( C.userId ) : '';
                var scheme = C && validScheme( C.scheme ) ? C.scheme : null;
                if ( ! scheme ) {
                        var ls = readLocal( LS_SCHEME );
                        if ( ! ls && identity ) {
                                // Einmalige Übernahme des alten, nicht benutzerspezifischen Werts.
                                try { ls = window.localStorage.getItem( LS_SCHEME ); } catch ( e ) { ls = null; }
                        }
                        scheme = validScheme( ls ) ? ls : 'standard';
                }
                var mode = C && validMode( C.mode ) ? C.mode : null;
                if ( ! mode ) {
                        var lm = readLocal( LS_MODE );
                        mode = validMode( lm ) ? lm : 'normal';
                }
                if ( ! identity ) { scheme = 'standard'; mode = 'normal'; }
                applyScheme( scheme );
                applyMode( mode );
                return { scheme: scheme, mode: mode };
        }

        function el( tag, cls, text ) {
                var n = document.createElement( tag );
                if ( cls ) { n.className = cls; }
                if ( text != null ) { n.textContent = text; }
                return n;
        }

        function renderPicker( container, saveFn ) {
                if ( ! container ) { return null; }
                var id = 'fb-prefs-' + ( ++uid );
                var timer = null;
                var busy = false;
                container.textContent = '';
                var wrap = el( 'div', 'fb-prefs' );
                var group = el( 'fieldset', 'fb-prefs-group' );
                group.setAttribute( 'role', 'radiogroup' );
                var legend = el( 'legend', 'fb-prefs-legend', 'Mein Farbschema' );
                group.appendChild( legend );
                var status = el( 'p', 'fb-prefs-status' );
                status.setAttribute( 'role', 'status' );
                status.setAttribute( 'aria-live', 'polite' );
                var inputs = {};

                function mark( key ) {
                        ORDER.forEach( function ( k ) {
                                inputs[ k ].checked = ( k === key );
                                inputs[ k ].parentNode.classList.toggle( 'is-on', k === key );
                        } );
                }
                function say( msg, isErr, autoHide ) {
                        clearTimeout( timer );
                        status.textContent = msg;
                        status.classList.toggle( 'err', !! isErr );
                        if ( autoHide ) { timer = setTimeout( function () { status.textContent = ''; }, 2500 ); }
                }

                function choose( key ) {
                        if ( busy || key === currentScheme ) { mark( currentScheme ); return; }
                        var prev = currentScheme;
                        applyScheme( key );
                        mark( key );
                        if ( typeof saveFn !== 'function' ) { say( 'Gespeichert', false, true ); return; }
                        busy = true;
                        wrap.classList.add( 'busy' );
                        say( 'Speichere …' );
                        var p;
                        try { p = Promise.resolve( saveFn( key ) ); } catch ( e ) { p = Promise.reject( e ); }
                        p.then( function () {
                                say( 'Gespeichert', false, true );
                        }, function ( e ) {
                                applyScheme( prev );
                                mark( prev );
                                var m = e && ( e.message || ( typeof e === 'string' ? e : '' ) );
                                say( 'Nicht gespeichert' + ( m ? ': ' + m : '. Bitte versuche es noch einmal.' ), true );
                        } ).then( function () {
                                busy = false;
                                wrap.classList.remove( 'busy' );
                        } );
                }

                ORDER.forEach( function ( key ) {
                        var s = SCHEMES[ key ];
                        var label = el( 'label', 'fb-prefs-opt' );
                        var input = el( 'input', 'fb-prefs-input' );
                        input.type = 'radio';
                        input.name = id;
                        input.value = key;
                        input.addEventListener( 'change', function () { if ( input.checked ) { choose( key ); } } );
                        var card = el( 'span', 'fb-prefs-card' );
                        var sw = el( 'span', 'fb-prefs-swatches' );
                        sw.setAttribute( 'aria-hidden', 'true' );
                        s.colors.forEach( function ( c ) {
                                var b = el( 'span', 'fb-prefs-swatch' );
                                b.style.background = c;
                                sw.appendChild( b );
                        } );
                        var name = el( 'span', 'fb-prefs-name' );
                        name.appendChild( el( 'span', 'fb-prefs-label', s.label ) );
                        var chk = el( 'span', 'fb-prefs-check', '✓' );
                        chk.setAttribute( 'aria-hidden', 'true' );
                        name.appendChild( chk );
                        card.appendChild( sw );
                        card.appendChild( name );
                        label.appendChild( input );
                        label.appendChild( card );
                        group.appendChild( label );
                        inputs[ key ] = input;
                } );

                wrap.appendChild( group );
                wrap.appendChild( status );
                container.appendChild( wrap );
                mark( currentScheme );
                return wrap;
        }

        function renderModePicker( container, saveFn ) {
                if ( ! container ) { return null; }
                var id = 'fb-mode-' + ( ++uid );
                var timer = null;
                var busy = false;
                container.textContent = '';
                var wrap = el( 'div', 'fb-prefs fb-mode-prefs' );
                var group = el( 'fieldset', 'fb-prefs-group' );
                group.setAttribute( 'role', 'radiogroup' );
                group.appendChild( el( 'legend', 'fb-prefs-legend', 'Meine Darstellung' ) );
                var status = el( 'p', 'fb-prefs-status' );
                status.setAttribute( 'role', 'status' );
                status.setAttribute( 'aria-live', 'polite' );
                var inputs = {};

                function mark( mode ) {
                        Object.keys( MODES ).forEach( function ( k ) {
                                inputs[ k ].checked = ( k === mode );
                                inputs[ k ].parentNode.classList.toggle( 'is-on', k === mode );
                        } );
                }
                function say( msg, isErr, autoHide ) {
                        clearTimeout( timer );
                        status.textContent = msg;
                        status.classList.toggle( 'err', !! isErr );
                        if ( autoHide ) { timer = setTimeout( function () { status.textContent = ''; }, 2500 ); }
                }

                function choose( mode ) {
                        if ( busy || mode === currentMode ) { mark( currentMode ); return; }
                        var prev = currentMode;
                        applyMode( mode );
                        mark( mode );
                        if ( typeof saveFn !== 'function' ) { say( 'Gespeichert', false, true ); return; }
                        busy = true;
                        wrap.classList.add( 'busy' );
                        say( 'Speichere …' );
                        var p;
                        try { p = Promise.resolve( saveFn( mode ) ); } catch ( e ) { p = Promise.reject( e ); }
                        p.then( function () {
                                say( 'Gespeichert', false, true );
                        }, function ( e ) {
                                applyMode( prev );
                                mark( prev );
                                var m = e && ( e.message || ( typeof e === 'string' ? e : '' ) );
                                say( 'Nicht gespeichert' + ( m ? ': ' + m : '. Bitte versuche es noch einmal.' ), true );
                        } ).then( function () {
                                busy = false;
                                wrap.classList.remove( 'busy' );
                        } );
                }

                [ [ 'normal', 'Normal', 'Gewohnte Ansicht mit allen Angaben.' ], [ 'einfach', 'Einfach', 'Große Schriften, große Knöpfe und Karten statt Tabellen.' ] ].forEach( function ( m ) {
                        var label = el( 'label', 'fb-prefs-opt fb-mode-opt' );
                        var input = el( 'input', 'fb-prefs-input' );
                        input.type = 'radio';
                        input.name = id;
                        input.value = m[ 0 ];
                        input.addEventListener( 'change', function () { if ( input.checked ) { choose( m[ 0 ] ); } } );
                        var card = el( 'span', 'fb-prefs-card' );
                        card.appendChild( el( 'span', 'fb-prefs-name', m[ 1 ] ) );
                        card.appendChild( el( 'span', 'fb-mode-desc', m[ 2 ] ) );
                        label.appendChild( input );
                        label.appendChild( card );
                        group.appendChild( label );
                        inputs[ m[ 0 ] ] = input;
                } );

                wrap.appendChild( group );
                wrap.appendChild( status );
                container.appendChild( wrap );
                mark( currentMode );
                return wrap;
        }

        window.FeldbuchPrefs = {
                SCHEMES: SCHEMES,
                ORDER: ORDER,
                MODES: MODES,
                apply: applyScheme,
                applyScheme: applyScheme,
                applyMode: applyMode,
                clearLocal: clearLocal,
                init: init,
                renderPicker: renderPicker,
                renderModePicker: renderModePicker,
                current: function () { return currentScheme; },
                currentScheme: function () { return currentScheme; },
                currentMode: function () { return currentMode; },
                isSimple: function () { return currentMode === 'einfach'; }
        };
}() );
