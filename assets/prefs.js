/* agridoc – Farbschema pro Benutzer (0.15.0): window.FeldbuchPrefs */
( function () {
	'use strict';

	var LS_KEY = 'fb_scheme';
	var ORDER = [ 'standard', 'kornfeld', 'nacht', 'wald-rot', 'weinrot' ];
	// colors: Hintergrund, Hauptfarbe, Akzent, Tinte (nur Vorschau)
	var SCHEMES = {
		'standard': { label: 'Standard', colors: [ '#f6f1e7', '#2f5d3a', '#d9a441', '#1f2a22' ] },
		'kornfeld': { label: 'Kornfeld', colors: [ '#fbf6e6', '#7a5d0f', '#2f5d3a', '#2b2410' ] },
		'nacht': { label: 'Nacht', colors: [ '#131a15', '#7fbd6c', '#e0a458', '#e9efe6' ] },
		'wald-rot': { label: 'Wald & Rot', colors: [ '#f6f1e7', '#2f5d3a', '#b3342f', '#1f2a22' ] },
		'weinrot': { label: 'Weinrot', colors: [ '#f8f1ee', '#7b2231', '#a8801f', '#2a1d20' ] }
	};

	var current = 'standard';
	var uid = 0;

	function valid( key ) {
		return typeof key === 'string' && Object.prototype.hasOwnProperty.call( SCHEMES, key );
	}
	function appEl() {
		return document.getElementById( 'feldbuch-app' );
	}
	function readLocal() {
		try { return window.localStorage.getItem( LS_KEY ); } catch ( e ) { return null; }
	}
	function writeLocal( key ) {
		try { window.localStorage.setItem( LS_KEY, key ); } catch ( e ) { /* privater Modus: ignorieren */ }
	}
	function setAttr( key ) {
		var el = appEl();
		if ( el ) { el.setAttribute( 'data-fb-scheme', key ); return true; }
		return false;
	}

	function apply( key ) {
		if ( ! valid( key ) ) { key = 'standard'; }
		current = key;
		if ( ! setAttr( key ) && document.readyState === 'loading' ) {
			document.addEventListener( 'DOMContentLoaded', function () { setAttr( current ); } );
		}
		writeLocal( key );
		return key;
	}

	function init( C ) {
		var key = C && valid( C.scheme ) ? C.scheme : null;
		if ( ! key ) {
			var l = readLocal();
			key = valid( l ) ? l : 'standard';
		}
		return apply( key );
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
			if ( busy || key === current ) { mark( current ); return; }
			var prev = current;
			apply( key );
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
				apply( prev );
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
		mark( current );
		return wrap;
	}

	window.FeldbuchPrefs = { SCHEMES: SCHEMES, ORDER: ORDER, apply: apply, init: init, renderPicker: renderPicker, current: function () { return current; } };
}() );
