/* agridoc – Lade-Anzeigen (0.16.0): window.FeldbuchBusy */
( function () {
        'use strict';

        var active = 0;
        var showTimer = null;
        var hideTimer = null;
        var longTimer = null;
        var visibleAt = 0;
        var statusEl = null;

        function app() {
                return document.getElementById( 'feldbuch-app' );
        }
        function ensure() {
                if ( statusEl && document.body.contains( statusEl ) ) { return statusEl; }
                statusEl = document.createElement( 'div' );
                statusEl.id = 'fb-busy';
                statusEl.className = 'fb-busy';
                statusEl.hidden = true;
                statusEl.setAttribute( 'role', 'status' );
                statusEl.setAttribute( 'aria-live', 'polite' );
                var ring = document.createElement( 'span' );
                ring.className = 'fb-busy-ring';
                ring.setAttribute( 'aria-hidden', 'true' );
                var text = document.createElement( 'span' );
                text.className = 'fb-busy-text';
                text.textContent = 'Lädt …';
                statusEl.appendChild( ring );
                statusEl.appendChild( text );
                ( app() || document.body ).appendChild( statusEl );
                return statusEl;
        }
        function show() {
                var el = ensure();
                el.hidden = false;
                el.classList.add( 'on' );
                visibleAt = Date.now();
        }

        function begin( opts ) {
                opts = opts || {};
                ++active;
                clearTimeout( hideTimer );
                hideTimer = null;
                document.body.classList.add( 'fb-busy' );
                var el = ensure();
                var text = el.querySelector( '.fb-busy-text' );
                var simple = document.getElementById('feldbuch-app') && document.getElementById('feldbuch-app').getAttribute('data-fb-mode') === 'einfach';
                text.textContent = simple ? 'Moment' : ( opts.text || ( opts.long ? 'Einen Moment …' : 'Lädt …' ) );
                clearTimeout( showTimer );
                if ( el.hidden ) {
                        showTimer = setTimeout( show, 250 );
                }
                clearTimeout( longTimer );
                longTimer = setTimeout( function () {
                        if ( active > 0 ) {
                                text.textContent = 'Das dauert länger als üblich';
                                show();
                        }
                }, 15000 );

                var oldCancel = el.querySelector( '.fb-busy-cancel' );
                if ( oldCancel ) { oldCancel.parentNode.removeChild( oldCancel ); }
                var cancelBtn = null;
                if ( typeof opts.onCancel === 'function' ) {
                        cancelBtn = document.createElement( 'button' );
                        cancelBtn.type = 'button';
                        cancelBtn.className = 'fb-busy-cancel';
                        cancelBtn.textContent = 'Abbrechen';
                        cancelBtn.addEventListener( 'click', function () { opts.onCancel(); } );
                        el.appendChild( cancelBtn );
                }

                var area = opts.area || app() || document.body;
                area.setAttribute( 'aria-busy', 'true' );

                var btn = opts.button || null;
                var oldHtml = null, oldDisabled = null, oldPointer = null, oldAria = null, wasFocused = false;
                if ( btn ) {
                        wasFocused = document.activeElement === btn;
                        oldHtml = btn.innerHTML;
                        oldDisabled = 'disabled' in btn ? btn.disabled : null;
                        oldPointer = btn.style.pointerEvents;
                        oldAria = btn.getAttribute( 'aria-disabled' );
                        btn.classList.add( 'is-busy' );
                        btn.setAttribute( 'aria-disabled', 'true' );
                        if ( 'disabled' in btn ) { btn.disabled = true; }
                        btn.style.pointerEvents = 'none';
                        btn.textContent = '';
                        var ring = document.createElement( 'span' );
                        ring.className = 'fb-busy-ring';
                        ring.setAttribute( 'aria-hidden', 'true' );
                        var label = document.createElement( 'span' );
                        label.textContent = opts.text || 'Speichern …';
                        btn.appendChild( ring );
                        btn.appendChild( label );
                }

                var ended = false;
                function end() {
                        if ( ended ) { return; }
                        ended = true;
                        active = Math.max( 0, active - 1 );
                        if ( cancelBtn && cancelBtn.parentNode === el ) { el.removeChild( cancelBtn ); }
                        if ( btn ) {
                                btn.classList.remove( 'is-busy' );
                                btn.innerHTML = oldHtml;
                                if ( 'disabled' in btn && null !== oldDisabled ) { btn.disabled = oldDisabled; }
                                btn.style.pointerEvents = oldPointer || '';
                                if ( null === oldAria ) { btn.removeAttribute( 'aria-disabled' ); } else { btn.setAttribute( 'aria-disabled', oldAria ); }
                                if ( wasFocused && btn.focus ) { btn.focus(); }
                        }
                        if ( active === 0 ) {
                                clearTimeout( showTimer );
                                clearTimeout( longTimer );
                                area.removeAttribute( 'aria-busy' );
                                document.body.classList.remove( 'fb-busy' );
                                var wait = Math.max( 0, 400 - ( Date.now() - visibleAt ) );
                                hideTimer = setTimeout( function () {
                                        if ( active === 0 ) {
                                                el.hidden = true;
                                                el.classList.remove( 'on' );
                                        }
                                }, wait );
                        }
                }
                return { end: end };
        }

        function attach() {
                if ( active === 0 ) { return; }
                var el = ensure();
                el.hidden = false;
                el.classList.add( 'on' );
                visibleAt = Date.now();
        }

        function wrap( promise, opts ) {
                var handle = begin( opts );
                return Promise.resolve( promise ).finally( function () { handle.end(); } );
        }

        window.FeldbuchBusy = { begin: begin, wrap: wrap, attach: attach, active: function () { return active; } };
}() );
