/* agridoc Service Worker. Platzhalter werden von class-pwa.php ersetzt.
 * Speichert statische Dateien unter assets/ (veraltet-neu-laden) und die zuletzt
 * geladene App-Seite als Offline-Hülle. REST-Antworten und Daten werden nie
 * zwischengespeichert; die Daten liegen in IndexedDB. */
'use strict';

var VERSION = '__FELDBUCH_VERSION__';
var ASSETS = '__FELDBUCH_ASSETS__';       // absolute URL von .../assets/
var SCOPE_PATH = '__FELDBUCH_SCOPE__';    // Pfad der App-Seite
var CACHE = 'feldbuch-static-' + VERSION;
var OFFLINE = ASSETS + 'offline.html';

self.addEventListener('install', function (e) {
	e.waitUntil(
		caches.open(CACHE).then(function (c) {
			return c.addAll([
                                OFFLINE,
                                ASSETS + 'icon-192.png',
                                ASSETS + 'agridoc-logo.svg',
                                ASSETS + 'help.html',
                                ASSETS + 'help.js',
                                ASSETS + 'help.css',
                                ASSETS + 'help-images/step-entry.svg',
                                ASSETS + 'help-images/step-field.svg',
                                ASSETS + 'help-images/step-pdf.svg'
                        ]);
		}).then(function () { return self.skipWaiting(); })
	);
});

/* Nach dem ersten Laden schickt die Seite ihre Hülle und die geladenen Dateien;
 * damit startet die App beim nächsten Mal auch ohne Netz. */
self.addEventListener('message', function (e) {
        var d = e.data || {};
        if (d.type !== 'cache-urls') { return; }
        var jobs = [];
        e.waitUntil(caches.open(CACHE).then(function (c) {
                if (d.shell) {
                        jobs.push(fetch(d.shell, { credentials: 'same-origin' }).then(function (res) {
                                if (res && res.ok) { return c.put(d.shell, res); }
                        }).catch(function () {}));
                }
                (d.urls || []).slice(0, 80).forEach(function (u) {
                        if (String(u).indexOf(ASSETS) !== 0) { return; }
                        jobs.push(c.match(u).then(function (hit) {
                                if (hit) { return; }
                                return fetch(u, { credentials: 'same-origin' }).then(function (res) {
                                        if (res && res.ok && res.type === 'basic') { return c.put(u, res); }
                                });
                        }).catch(function () {}));
                });
                return Promise.all(jobs);
        }));
});

self.addEventListener('activate', function (e) {
	e.waitUntil(
		caches.keys().then(function (keys) {
			return Promise.all(keys.filter(function (k) {
				return k.indexOf('feldbuch-') === 0 && k !== CACHE;
			}).map(function (k) { return caches.delete(k); }));
		}).then(function () { return self.clients.claim(); })
	);
});

function isStatic(url) {
	return url.indexOf(ASSETS) === 0;
}

self.addEventListener('fetch', function (e) {
	var req = e.request;
	if (req.method !== 'GET') { return; }
	var url = new URL(req.url);
	if (url.origin !== self.location.origin) { return; }

	// Navigation zur App-Seite: Netz zuerst, die zuletzt geladene Hülle offline ausliefern
	if (req.mode === 'navigate') {
		if (url.pathname.indexOf(SCOPE_PATH) === 0) {
			e.respondWith(fetch(req).then(function (res) {
				if (res && res.ok) {
					caches.open(CACHE).then(function (c) { return c.put(req, res.clone()); }).catch(function () {});
				}
				return res;
			}).catch(function () {
				return caches.open(CACHE).then(function (c) {
					return c.match(req, { ignoreSearch: true });
				}).then(function (hit) {
					return hit || caches.match(OFFLINE).then(function (r) {
						return r || new Response('Keine Verbindung', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
					});
				});
			}));
		}
		return;
	}

	// Statische Dateien: veraltet-neu-laden
	if (isStatic(req.url)) {
		e.respondWith(caches.open(CACHE).then(function (c) {
			return c.match(req).then(function (hit) {
				var net = fetch(req).then(function (res) {
					if (res && res.ok && res.type === 'basic') { c.put(req, res.clone()); }
					return res;
				}).catch(function () { return hit; });
				return hit || net;
			});
		}));
	}
	// alles andere (REST, Daten, Kartenkacheln, admin-ajax ...): unberührt, direkt ans Netz
});
