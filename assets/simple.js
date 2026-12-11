/* agridoc – Einfach-Stil (0.16.0): window.FeldbuchSimple */
( function () {
        'use strict';

        function appEl() {
                return document.getElementById( 'feldbuch-app' );
        }
        function isSimple() {
                var el = appEl();
                return !! el && el.getAttribute( 'data-fb-mode' ) === 'einfach';
        }
        function label( cell, text ) {
                if ( cell && text && ! cell.getAttribute( 'data-label' ) ) {
                        cell.setAttribute( 'data-label', text );
                }
        }
        function enhance( scope ) {
                scope = scope || appEl();
                if ( ! scope ) { return; }
                scope.querySelectorAll( 'table.fb-table' ).forEach( function ( table ) {
                        var head = table.querySelector( 'thead tr' );
                        if ( ! head ) { return; }
                        var names = Array.prototype.map.call( head.children, function ( th ) {
                                var text = th.getAttribute( 'data-label' ) || th.textContent || '';
                                return text.replace( /\s+/g, ' ' ).replace( /\s*[▲▼]\s*$/, '' ).trim();
                        } );
                        table.querySelectorAll( 'tbody tr' ).forEach( function ( tr ) {
                                Array.prototype.forEach.call( tr.children, function ( cell, i ) {
                                        label( cell, names[ i ] );
                                } );
                        } );
                } );
        }
        function init( scope ) {
                enhance( scope );
                if ( ! scope || typeof MutationObserver === 'undefined' ) { return; }
                var pending = false;
                var obs = new MutationObserver( function () {
                        if ( pending ) { return; }
                        pending = true;
                        ( window.requestAnimationFrame || function ( f ) { setTimeout( f, 16 ); } )( function () {
                                pending = false;
                                enhance( scope );
                        } );
                } );
                obs.observe( scope, { childList: true, subtree: true } );
        }

        window.FeldbuchSimple = { isSimple: isSimple, enhance: enhance, init: init };
}() );
