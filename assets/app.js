(function () {
	'use strict';
	var C = window.FELDBUCH, root = document.getElementById('feldbuch-app');
	if (!C || !root) return;
	L.Icon.Default.imagePath = C.leafletImgs;

	var state = { farms: [], farm: null, fields: [], entries: [], devices: [], plans: [], idents: [], yields: [], settings: { region: '', country: 'AT', regions: [] }, planFrom: new Date().getFullYear() - 1, ertFrom: new Date().getFullYear() - 2, selPlan: null, tab: 'eintraege', sel: null, fieldRead: null, selDev: null, nYear: new Date().getFullYear(), corr: null, openEntry: false, offline: !navigator.onLine, pending: [], syncing: false, capture: null };
	var map, fovMap, drawn, fieldLayer, tmpGeo = null, tmpParcels = [], tmpAllowDup = false;

	var TYPES = { pflanzenschutz: 'Pflanzenschutz', pflanzenstaerkung: 'Pflanzenstärkung/Biologika', duengung: 'Düngung', bewaesserung: 'Bewässerung', bodenbearbeitung: 'Bodenbearbeitung', beikraut: 'Beikrautregulierung', aussaat: 'Aussaat', pflanzung: 'Pflanzung', schnitt: 'Schnitt/Laubarbeit', mahd: 'Mahd/Mulchen', beweidung: 'Beweidung', rodung: 'Rodung/Entnahme', bodenprobe: 'Bodenprobe/Analyse', kontrolle: 'Kontrolle/Monitoring', ernte: 'Ernte', sonstiges: 'Sonstiges' };
	var CFG = {
		pflanzenschutz: { prod: 'Mittel / Produkt', units: ['l/ha', 'kg/ha', 'g/ha', 'ml/ha'], ps: true, reason: 'Schadorganismus / Anwendungsgrund', dev: 'spritze' },
		pflanzenstaerkung: { prod: 'Mittel / Produkt', units: ['l/ha', 'kg/ha', 'g/ha'], reason: 'Zweck / Bemerkung', dev: 'spritze' },
		duengung: { prod: 'Dünger', units: ['kg/ha', 'kg N/ha', 'm³/ha', 't/ha', 'l/ha'], reason: 'Zweck / Bemerkung', dev: 'streuer' },
		bewaesserung: { prod: null, units: ['mm', 'm³/ha', 'l/ha'], reason: 'Verfahren / Wasserquelle', dev: 'bewaesserung' },
		bodenbearbeitung: { prod: 'Verfahren', units: [], reason: 'Zweck', dev: 'bodenbearbeitung', procs: ['Pflügen', 'Grubbern', 'Fräsen', 'Eggen', 'Walzen'] },
		beikraut: { prod: 'Verfahren', units: [], reason: 'Zweck / Bemerkung', dev: 'hacke', procs: ['Hacken', 'Striegeln', 'Fräsen', 'Abflammen', 'Mulchen', 'Handarbeit'] },
		aussaat: { prod: 'Saatgut / Sorte', units: ['kg/ha', 'Körner/m²', 'g/ha'], reason: 'Bemerkung (Beize, Zwischenfrucht ...)', dev: 'saemaschine' },
		pflanzung: { prod: 'Sorte / Unterlage', units: ['Stk/ha'], reason: 'Bemerkung' },
		schnitt: { prod: 'Arbeit', units: [], reason: 'Bemerkung', dev: 'entlauber' },
		mahd: { prod: 'Verfahren', units: ['Schnitt'], reason: 'Bemerkung', dev: 'mulcher' },
		beweidung: { prod: 'Tierart', units: ['GVE/ha', 'Stk/ha'], reason: 'Dauer / Bemerkung' },
		rodung: { prod: 'Verfahren', units: [], reason: 'Bemerkung' },
		bodenprobe: { prod: 'Labor / Parameter', units: [], reason: 'Ergebnis / Bemerkung' },
		kontrolle: { prod: null, units: [], reason: 'Befund (Schädlinge, Krankheiten, Wuchsstadium)' },
		ernte: { prod: 'Erntegut', units: ['dt/ha', 't/ha', 'kg/ha', 'hl/ha'], reason: 'Qualität / Bemerkung', dev: 'vollernter' },
		sonstiges: { prod: 'Bezeichnung', units: ['kg/ha', 'l/ha'], reason: 'Bemerkung' }
	};
	var APPTYPES = { spritzen: 'Spritzen', spruehen: 'Sprühen / Nebeln', streuen: 'Streuen', giessen: 'Gießen / Angießen', beizen: 'Beizen', sonstige: 'Sonstige' };
	/* Vorschlag für den EPPO-Code aus der Kultur (immer prüfen; Codes nachschlagen: gd.eppo.int) */
	var CROPS = [
		['Winterweizen', 'TRZAX'],
		['Sommerweizen', 'TRZAX'],
		['Durum', 'TRZDU'],
		['Dinkel', 'TRZSX'],
		['Wintergerste', 'HORVX'],
		['Sommergerste', 'HORVX'],
		['Roggen', 'SECCE'],
		['Hafer', 'AVESA'],
		['Triticale', 'TTLSP'],
		['Mais', 'ZEAMX'],
		['Körnermais', 'ZEAMX'],
		['Silomais', 'ZEAMX'],
		['Raps', 'BRSNN'],
		['Sonnenblume', 'HELAN'],
		['Soja', 'GLXMA'],
		['Kartoffel', 'SOLTU'],
		['Zuckerrübe', 'BEAVA'],
		['Futterrübe', 'BEAVA'],
		['Ackerbohne', 'VICFX'],
		['Erbse', 'PIBSX'],
		['Körnererbse', 'PIBSX'],
		['Lupine', 'LUPSS'],
		['Luzerne', 'MEDSA'],
		['Rotklee', 'TRFPR'],
		['Kleegras', 'TRFSS'],
		['Wiesenschwingel', 'FESPR'],
		['Grünland', 'GRAMA'],
		['Wiese', 'GRAMA'],
		['Weide', 'GRAMA'],
		['Hopfen', 'HUMLU'],
		['Wein', 'VITVI'],
		['Apfel', 'MABSD'],
		['Birne', 'PYUCO'],
		['Kirsche', 'PRNAV'],
		['Marille', 'PRNAR'],
		['Pfirsich', 'PRNPS'],
		['Zwetschke', 'PRNDO'],
		['Pflaume', 'PRNDO'],
		['Nuss', 'JUGRE'],
		['Holunder', 'SAMNI'],
		['Erdbeere', 'FRAAN'],
		['Himbeere', 'RUBID'],
		['Heidelbeere', 'VACCO'],
		['Tomate', 'LYPES'],
		['Gurke', 'CUMSA'],
		['Paprika', 'CPSAN'],
		['Karotte', 'DAUCS'],
		['Zwiebel', 'ALLCE'],
		['Knoblauch', 'ALLSA'],
		['Lauch', 'ALLPO'],
		['Salat', 'LACSA'],
		['Spinat', 'SPQOL'],
		['Kohl', 'BRSOL'],
		['Kraut', 'BRSOC'],
		['Kürbis', 'CUUPE'],
		['Zucchini', 'CUUPE'],
		['Sellerie', 'APUGR'],
		['Rote Rübe', 'BEAVV'],
		['Radieschen', 'RAPSR'],
		['Senf', 'SINAL'],
		['Phacelia', 'PHAAE'],
		['Buchweizen', 'FAGES'],
		['Hanf', 'CVSSA'],
		['Lein', 'LIUUT'],
		['Mohn', 'PAPSO'],
		['Brache', '']
	];
	/* Vorschlag für den EPPO-Code aus der Kultur (provisorische Liste, immer prüfen; Codes nachschlagen: gd.eppo.int) */
	var EPPO = { weizen: 'TRZAX', erdapfel: 'SOLTU', rebe: 'VITVI', trauben: 'VITVI', 'möhre': 'DAUCS', zuckerrube: 'BEAVA', aprikose: 'PRNAR', sojabohne: 'GLXMA', gerste: 'HORVX' };
	CROPS.forEach(function (c) { if (c[1]) EPPO[c[0].toLowerCase()] = c[1]; });
	function eppoFor(crop) {
		var c = String(crop || '').toLowerCase();
		if (EPPO[c]) return EPPO[c];
		var best = '', code = '';
		for (var k in EPPO) { if (c.indexOf(k) >= 0 && k.length > best.length) { best = k; code = EPPO[k]; } }
		return code;
	}
	var DKINDS = { traktor: 'Traktor / Geräteträger', hacke: 'Hacke', striegel: 'Striegel', fraese: 'Fräse / Kreiselegge', bodenbearbeitung: 'Pflug / Grubber / Egge', spritze: 'Spritze / Sprühgerät', streuer: 'Streuer', mulcher: 'Mulcher', maehwerk: 'Mähwerk', saemaschine: 'Sämaschine / Pflanzmaschine', entlauber: 'Entlauber / Laub- / Ausdünngerät', vollernter: 'Vollernter', bewaesserung: 'Bewässerung', sonstiges: 'Sonstiges' };
	var COUNTRIES = { AT: 'Österreich', DE: 'Deutschland', CH: 'Schweiz', LI: 'Liechtenstein', IT: 'Italien', SI: 'Slowenien', HU: 'Ungarn', CZ: 'Tschechien', SK: 'Slowakei', HR: 'Kroatien', FR: 'Frankreich', ES: 'Spanien', PL: 'Polen', RO: 'Rumänien', BG: 'Bulgarien', GR: 'Griechenland', PT: 'Portugal' };
	var ORGANIC = { konv: 'konventionell', umstellung: 'in Umstellung', bio: 'Bio' };
	var PSTATUS = { geplant: 'geplant', angebaut: 'angebaut', abgeschlossen: 'abgeschlossen' };
	var IDKINDS = { betriebsnr: 'Betriebsnummer', uid: 'UID (Umsatzsteuer)', bio: 'Bio-Kontrollnummer', sonstige: 'Sonstige' };
	var KINDS = { schlag: 'Schlag', ried: 'Ried', parzelle: 'Parzelle', 'grünland': 'Grünland', sonstiges: 'Sonstiges' };

	function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
	function fbIcon(k) {
		var p = {
			trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
			pencil: '<path d="M4 20h4L18 10l-4-4L4 16z"/><path d="M14 6l4 4"/>',
                        undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h9a6 6 0 1 1 0 12h-2"/>'
		}[k] || '';
		return '<svg class="fb-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
	}
	function $(sel, el) { return (el || root).querySelector(sel); }
	function siteParts(opts) {
                try {
                        var o = {}, parts = new Intl.DateTimeFormat('en-GB', opts).formatToParts(new Date());
                        parts.forEach(function (p) { o[p.type] = p.value; });
                        return o;
                } catch (e) { return null; }
        }
        function captureHere(ok, fail) {
                if (!navigator.geolocation) { fail(new Error('Standort ist auf diesem Gerät nicht verfügbar.')); return; }
                navigator.geolocation.getCurrentPosition(ok, fail, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
        }
        function today() {
                var p = siteParts({ timeZone: C.timeZone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' });
                if (p && p.year) return p.year + '-' + p.month + '-' + p.day;
                if (C.today) return C.today;
                var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
        }
        function nowTime() {
                var p = siteParts({ timeZone: C.timeZone || undefined, hour: '2-digit', minute: '2-digit', hour12: false });
                if (p && p.hour) return (p.hour === '24' ? '00' : p.hour) + ':' + p.minute;
                return C.nowTime || '';
        }
	function fmtDate(s) { var p = s.split('-'); return p[2] + '.' + p[1] + '.' + p[0]; }
	function fmtNum(n, d) { return n == null || n === '' ? '' : Number(n).toLocaleString('de-AT', { maximumFractionDigits: d == null ? 3 : d }); }
	function userMenu() {
		if (!C.loggedIn) return '';
		return '<details class="fb-user"><summary>Konto</summary><div class="fb-user-menu">' +
			(C.isAdmin ? '<a href="' + esc(C.adminUrl) + '">WordPress-Verwaltung</a>' : '') +
			'<a href="#" id="u-mode">Meine Darstellung</a>' +
                        '<a href="#hilfe" id="u-help">Hilfe</a>' +
                        '<a href="' + esc(C.logoutUrl) + '" id="u-logout">Abmelden</a></div></details>';
	}

	/* Zugangs-Token dieses Geräts (installierte App, Handy/Tablet/PC verbinden). */
	function getTok() { try { return localStorage.getItem('fb_token') || ''; } catch (e) { return ''; } }
	function setTok(t) { try { if (t) localStorage.setItem('fb_token', t); else localStorage.removeItem('fb_token'); } catch (e) {} }

	/* Lokaler Speicher: letzter Datenstand und Warteschlange in IndexedDB. */
	var fbStore = (function () {
		var dbp = null;
		function open() {
			if (dbp) return dbp;
			dbp = new Promise(function (ok, fail) {
				if (!window.indexedDB) { fail(new Error('Der lokale Speicher ist nicht verfügbar.')); return; }
				var r = indexedDB.open('feldbuch', 1);
				r.onupgradeneeded = function () {
					var db = r.result;
					if (!db.objectStoreNames.contains('cache')) db.createObjectStore('cache');
					if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'client_uuid' });
				};
				r.onsuccess = function () { ok(r.result); };
				r.onerror = function () { fail(r.error || new Error('Der lokale Speicher ist nicht verfügbar.')); };
			});
			return dbp;
		}
		function run(store, mode, fn) {
			return open().then(function (db) {
				return new Promise(function (ok, fail) {
					var t = db.transaction(store, mode), req = fn(t.objectStore(store)), out;
					if (req) { req.onsuccess = function () { out = req.result; }; }
					t.oncomplete = function () { ok(out); };
					t.onerror = function () { fail(t.error); };
					t.onabort = function () { fail(t.error); };
				});
			});
		}
		return {
			get: function (k) { return run('cache', 'readonly', function (s) { return s.get(k); }); },
			put: function (k, v) { return run('cache', 'readwrite', function (s) { return s.put(v, k); }); },
			del: function (k) { return run('cache', 'readwrite', function (s) { return s.delete(k); }); },
			queue: function () { return run('queue', 'readonly', function (s) { return s.getAll(); }); },
			queuePut: function (v) { return run('queue', 'readwrite', function (s) { return s.put(v); }); },
			queueDel: function (k) { return run('queue', 'readwrite', function (s) { return s.delete(k); }); },
			cacheClear: function () { return run('cache', 'readwrite', function (s) { return s.clear(); }); },
			clear: function () { return Promise.all([run('cache', 'readwrite', function (s) { return s.clear(); }), run('queue', 'readwrite', function (s) { return s.clear(); })]); }
		};
	})();
	function uuid() {
		if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
		var b = new Uint8Array(16); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach(function (_, i) { b[i] = Math.floor(Math.random() * 256); });
		b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
		var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
		return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
	}
	function stamp() {
		var d = new Date(), p = function (n) { return ('0' + n).slice(-2); };
		return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
	}
	function isNetErr(e) { return !navigator.onLine || (e && (e.name === 'TypeError' || /Failed to fetch|NetworkError|Load failed/i.test(e.message || ''))); }
	function cachePut(k, v) { return fbStore.put(k, v).catch(function (e) { state.storeError = e.message || 'Lokaler Speicher nicht verfügbar.'; }); }
	function api(path, opts) {
                opts = opts || {};
                var tok = getTok();
                var o = { method: opts.method || 'GET', headers: { 'X-WP-Nonce': C.nonce || '' }, credentials: 'same-origin' };
                if (tok) o.headers['X-Feldbuch-Token'] = tok;
                if (opts.body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(opts.body); }
                var write = o.method !== 'GET' && o.method !== 'HEAD';
                var ctrl = null, timer = null, timedOut = false, aborted = false;
                if (window.AbortController) {
                        ctrl = new AbortController();
                        o.signal = ctrl.signal;
                        timer = setTimeout(function () { timedOut = true; ctrl.abort(); }, 60000);
                }
                var busyOpts = opts.busy || {};
                if ( ctrl && ! busyOpts.onCancel ) { busyOpts.onCancel = function () { aborted = true; ctrl.abort(); }; }
                var handle = (!opts.noBusy && window.FeldbuchBusy) ? window.FeldbuchBusy.begin(busyOpts) : { end: function () {} };
                function finish() {
                        if (timer) { clearTimeout(timer); timer = null; }
                        handle.end();
                }
                function fail(e) {
                        if (aborted) {
                                var aerr = new Error(write ? 'Abgebrochen. Bitte Einträge prüfen.' : 'Abgebrochen.');
                                aerr.cancelled = true;
                                throw aerr;
                        }
                        if (timedOut || (e && e.name === 'AbortError')) {
                                var err = new Error(write ? 'Speicherstand unklar. Bitte Einträge neu laden.' : 'Das dauert zu lange. Bitte noch einmal versuchen.');
                                err.uncertain = write;
                                throw err;
                        }
                        throw e;
                }
                var p;
                try {
                        p = fetch(C.rest + path, o).then(function (r) {
                        if (r.status === 204) { return {}; }
                        return r.json().catch(function () { return null; }).then(function (j) {
                                if (r.status === 401 && tok && !opts.noRetry) { /* Token widerrufen oder abgelaufen */
                                        setTok('');
                                        if (C.loggedIn) return api(path, opts);
                                        needSetup();
                                        var te = new Error('Dieses Gerät ist nicht mehr verbunden.');
                                        te.status = 401;
                                        throw te;
                                }
                                if (!r.ok) { var ae = new Error(j && j.message ? j.message : 'Fehler ' + r.status); ae.status = r.status; throw ae; }
                                if (null === j) throw new Error('Unerwartete Antwort vom Server.');
                                return j;
                        });
                });
                } catch (e) { finish(); throw e; }
                return p.then(function (v) { finish(); return v; }, function (e) { finish(); return fail(e); });
        }
        function needSetup() {
		if (!window.FeldbuchSetup) return;
		window.FeldbuchSetup.run(root, C, function () { root.innerHTML = '<p>agridoc wird geladen …</p>'; start(); });
	}
	function msg(text, err) {
		var m = $('#fb-msg'); if (!m) return;
		m.className = 'fb-msg' + (err ? ' err' : ''); m.textContent = text; m.style.display = text ? '' : 'none';
	}

	/* ---------- Start ---------- */
	function start(prefId) {
		api('/farms').then(function (f) {
			state.farms = f;
			state.offline = false;
			cachePut('farms', f);
			var pick = prefId && f.filter(function (x) { return x.id === prefId; })[0];
			if (f.length) { state.farm = pick || f[0]; load().then(function () { if (navigator.onLine && state.pending.length) syncQueue(true); }); } else renderNoFarm();
		}).catch(function (e) {
			if (e.status === 401 || e.status === 403) { fbStore.cacheClear().catch(function () {}); root.innerHTML = '<p>' + esc(e.message) + '</p>'; return; }
			fbStore.get('farms').then(function (f) {
				if (!f || !f.length) throw e;
				state.farms = f; state.offline = true;
				var pick = prefId && f.filter(function (x) { return x.id === prefId; })[0];
				state.farm = pick || f[0];
				load();
			}).catch(function () { root.innerHTML = '<p>' + esc(e.message) + '</p>'; });
		});
	}
	if (window.FeldbuchPrefs) {
		window.FeldbuchPrefs.init(C);
		if (window.FeldbuchPrefs.isSimple()) { state.tab = 'start'; }
	}
	if (window.FeldbuchSimple) { window.FeldbuchSimple.init(root); }
	state.wantHelp = location.hash === '#hilfe';
	document.addEventListener('keydown', function (e) {
		if (e.key !== 'Escape') { return; }
		var m = document.getElementById('fb-more');
		if (m && !m.hidden) {
			m.hidden = true;
			var b = document.getElementById('fb-more-btn');
			if (b) { b.setAttribute('aria-expanded', 'false'); }
		}
		var d = document.querySelector('.fb-user[open]');
		if (d) { d.open = false; }
	});
	window.addEventListener('hashchange', function () {
		if (location.hash === '#hilfe') { openHelp(); return; }
		var v = document.getElementById('fb-help-view');
		if (v) { var b = v.querySelector('.fb-help-back'); if (b) { b.click(); } }
	});
	window.addEventListener('online', function () {
			if (state.farm) syncQueue(true); else start();
	});
	window.addEventListener('offline', function () { state.offline = true; updateNet(); if (state.farm) render(); });
	if (C.join) renderJoin();
	else if (C.pwa && !getTok()) needSetup();
	else start();

	/* ---------- Beitritt per Einladung (QR/Link) ---------- */
	function joinCard(inner) { root.innerHTML = '<div class="fb-join">' + (C.icon ? '<img class="fb-join-logo" src="' + esc(C.icon) + '" alt="agridoc">' : '') + inner + '</div>'; }
	function renderJoin() {
		joinCard('<p>Einladung wird geprüft …</p>');
		api('/invites/' + encodeURIComponent(C.join)).then(function (inv) {
			var who = '<h2>Einladung zu ' + esc(inv.farm) + '</h2><p>Du wurdest als <strong>' + esc(MROLES[inv.role] || inv.role) + '</strong> eingeladen.</p>';
			if (C.loggedIn) {
				if (inv.member) { joinCard(who + '<p>Du gehörst bereits zu diesem Betrieb. Es wird nichts geändert.</p><a class="fb-btn" href="' + esc(C.appUrl) + '">Zu agridoc</a>'); return; }
				joinCard(who + '<div id="fb-msg" class="fb-msg" style="display:none"></div><div class="fb-join-btns"><button class="fb-btn" id="j-yes">Beitreten</button><button class="fb-btn sec" id="j-no">Ablehnen</button></div>');
				$('#j-yes').onclick = function () {
					this.disabled = true;
					api('/invites/' + encodeURIComponent(C.join) + '/accept', { method: 'POST' }).then(function (r) {
						history.replaceState(null, '', C.appUrl); C.join = ''; root.innerHTML = '<p>agridoc wird geladen …</p>'; start(r.farm_id);
					}).catch(function (e) { $('#j-yes').disabled = false; msg(e.message, true); });
				};
				$('#j-no').onclick = function () { history.replaceState(null, '', C.appUrl); C.join = ''; root.innerHTML = '<p>agridoc wird geladen …</p>'; start(); };
				return;
			}
			joinCard(who + '<div id="fb-msg" class="fb-msg" style="display:none"></div>' +
				'<a class="fb-btn" href="' + esc(C.loginUrl) + '">Anmelden</a>' +
				'<hr><strong>Noch kein Konto?</strong><label>Name</label><input id="j-name" autocomplete="name"><label>E-Mail</label><input id="j-mail" type="email" autocomplete="email"><label>Passwort (mindestens 10 Zeichen)</label><input id="j-pw" type="password" autocomplete="new-password">' +
				'<button class="fb-btn" id="j-reg">Konto erstellen und beitreten</button>');
			$('#j-reg').onclick = function () {
				var b = this; b.disabled = true;
				api('/invites/' + encodeURIComponent(C.join) + '/register', { method: 'POST', body: { name: $('#j-name').value, email: $('#j-mail').value, password: $('#j-pw').value } })
					.then(function () { location.reload(); })
					.catch(function (e) { b.disabled = false; msg(e.message, true); });
			};
		}).catch(function (e) {
			joinCard('<h2>Einladung</h2><p>' + esc(e.message) + '</p>' + (C.loggedIn ? '<a class="fb-btn" href="' + esc(C.appUrl) + '">Zu agridoc</a>' : ''));
		});
	}

	function renderNoFarm() {
		root.innerHTML = '<div class="fb-msg">Du bist noch keinem Betrieb zugeordnet.</div>' + (C.canCreate
			? '<label>Betriebsname</label><input id="fb-fn"><label>Betriebsnummer (optional)</label><input id="fb-fnr"><button class="fb-btn" id="fb-mk">Betrieb anlegen</button>'
			: '<p>Bitte wende dich an die Administration, um einem Betrieb zugeordnet zu werden.</p>');
		var b = $('#fb-mk');
		if (b) b.onclick = function () {
			api('/farms', { method: 'POST', body: { name: $('#fb-fn').value, betriebsnummer: $('#fb-fnr').value } })
				.then(function () { location.reload(); }).catch(function (e) { alert(e.message); });
		};
	}

	function applyData(d) {
		state.fields = d.fields || []; state.entries = d.entries || []; state.devices = d.devices || [];
		state.settings = d.settings || { region: '', country: 'AT', regions: [] };
		state.plans = d.plans || []; state.idents = d.idents || []; state.yields = d.yields || [];
	}
	function refreshPending() {
		return fbStore.queue().then(function (a) {
			state.pending = (a || []).sort(function (x, y) { return (x.created_at || 0) - (y.created_at || 0); });
			updateNet();
		}).catch(function (e) {
			state.pending = [];
			if (!state.storeError) { state.storeError = e.message; msg(e.message, true); }
		});
	}
	function netHtml() {
		if (!state.offline && !state.pending.length) return '';
		var bits = [];
		if (state.offline) bits.push('Offline');
		if (state.pending.length) bits.push(state.pending.length + (state.pending.length === 1 ? ' Eintrag wartet' : ' Einträge warten'));
		return '<span class="fb-net-status' + (state.offline ? ' off' : '') + '" role="status" aria-live="polite">' + esc(bits.join(' · ')) + '</span>' +
			(state.pending.length ? '<button type="button" class="fb-net-send" id="fb-send"' + (state.syncing ? ' disabled' : '') + '>' + (state.syncing ? 'Sendet …' : 'Jetzt senden') + '</button>' : '');
	}
	function updateNet() {
		var el = $('#fb-net'); if (!el) return;
		el.innerHTML = netHtml();
		var b = $('#fb-send'); if (b) b.onclick = function () { syncQueue(false); };
	}
	function queueMany(items) {
		return items.reduce(function (p, it) { return p.then(function () { return fbStore.queuePut(it); }); }, Promise.resolve());
	}
	function syncQueue(silent) {
		if (state.syncing || !navigator.onLine || !state.farm) return Promise.resolve();
		return fbStore.queue().then(function (items) {
			state.pending = (items || []).sort(function (x, y) { return (x.created_at || 0) - (y.created_at || 0); });
			if (!state.pending.length) { updateNet(); return state.offline ? load() : Promise.resolve(); }
			state.syncing = true; updateNet();
			var i = 0;
			function step() {
				if (i >= state.pending.length) return Promise.resolve();
				var it = state.pending[i];
				return api('/farms/' + state.farm.id + '/entries', { method: 'POST', body: it.body, noBusy: true, noRetry: true }).then(function () {
					return fbStore.queueDel(it.client_uuid).then(function () { i++; return step(); });
				}).catch(function (e) {
					if (e.status === 401 || e.status === 403) throw e;
					if (e.status && e.status >= 400 && e.status < 500) {
						it.error = e.message;
						return fbStore.queuePut(it).then(function () { i++; return step(); });
					}
					throw e;
				});
			}
			return step().then(function () { return fbStore.queue(); }).then(function (a) {
				state.pending = a || []; state.syncing = false; updateNet();
				return load();
			}).catch(function (e) {
				state.syncing = false;
				if (e.status === 401 || e.status === 403) { fbStore.cacheClear().catch(function () {}); }
				if (isNetErr(e)) { state.offline = true; }
				refreshPending();
				if (!silent) msg(e.status === 401 || e.status === 403 ? 'Das Gerät ist nicht mehr verbunden. Bitte neu einrichten.' : (e.message || 'Senden gerade nicht möglich.'), true);
				throw e;
			});
		});
	}
	function load() {
		var f = '/farms/' + state.farm.id, key = 'farm:' + state.farm.id;
		return Promise.all([api(f + '/fields'), api(f + '/entries'), api(f + '/devices'), api(f + '/settings'), api(f + '/plans'), api(f + '/idents'), api(f + '/yields')]).then(function (r) {
			applyData({ fields: r[0], entries: r[1], devices: r[2], settings: r[3], plans: r[4], idents: r[5], yields: r[6] });
			state.offline = false;
			cachePut(key, { at: Date.now(), data: { fields: state.fields, entries: state.entries.slice(0, 500), devices: state.devices, settings: state.settings, plans: state.plans, idents: state.idents, yields: state.yields } });
			cachePut('farms', state.farms);
			return refreshPending().then(render);
		}).catch(function (e) {
			if (e.status === 401 || e.status === 403) { fbStore.cacheClear().catch(function () {}); root.innerHTML = '<p>' + esc(e.message) + '</p>'; return; }
			if (!isNetErr(e) && !state.offline) { root.innerHTML = '<p>' + esc(e.message) + '</p>'; return; }
			return fbStore.get(key).then(function (c) {
				if (!c || !c.data) throw e;
				applyData(c.data); state.offline = true;
				return refreshPending().then(function () {
					render();
					msg('Offline: letzter gespeicherter Stand. Neue Einträge werden lokal vorgemerkt.');
				});
			});
		}).catch(function (e) { root.innerHTML = '<p>' + esc(e.message) + '</p>'; });
	}

	function isRecorder() { return !!state.farm && state.farm.role === 'recorder'; }
	function canWrite() { return !!state.farm && !state.offline && (state.farm.role === 'owner' || state.farm.role === 'worker'); }
	function canEntry() { return !!state.farm && (state.farm.role === 'owner' || state.farm.role === 'worker' || state.farm.role === 'recorder'); }

	function render() {
                if (map) { map.remove(); map = null; }
                if (fovMap) { fovMap.remove(); fovMap = null; }
                var farmSel = state.farms.length > 1 ? '<select id="fb-farm">' + state.farms.map(function (f) { return '<option value="' + f.id + '"' + (f.id === state.farm.id ? ' selected' : '') + '>' + esc(f.name) + '</option>'; }).join('') + '</select>' : '<strong>' + esc(state.farm.name) + '</strong>';
                var ICO = {
                        start: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
                        mehr: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
                        hilfe: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-.9.7-1.5 1.2-1.5 2.5"/><path d="M12 17h.01"/>',
                        flaechen: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
                        eintraege: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
                        geraete: '<circle cx="7" cy="17" r="3"/><circle cx="18" cy="18" r="2"/><path d="M10 17h6M4 14V8h8l3 4h4v6"/>',
                        stickstoff: '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
                        export: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
                        planung: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
                        ertraege: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
                        betrieb: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'
                };
                function svg(k) { return '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (ICO[k] || '') + '</svg>'; }
                var tabs = [ 'start:Start', 'eintraege:Einträge', 'planung:Planung', 'flaechen:Flächen', 'ertraege:Erträge', 'stickstoff:Stickstoff', 'geraete:Geräte', 'export:Export', 'betrieb:Betrieb' ];
                var moreTabs = [ [ 'planung', 'Planung' ], [ 'ertraege', 'Erträge' ], [ 'stickstoff', 'Stickstoff' ], [ 'geraete', 'Geräte' ], [ 'export', 'Export' ], [ 'betrieb', 'Betrieb' ] ];
                var moreOpen = moreTabs.some(function (m) { return m[0] === state.tab; });
                function bottomBtn(tab, label, icon) {
                        return '<button type="button" data-t="' + tab + '"' + (state.tab === tab ? ' aria-current="page"' : '') + '>' + svg(icon) + '<span>' + esc(label) + '</span></button>';
                }
                var bottom = '<nav class="fb-bottom" aria-label="Bereiche">' +
                        bottomBtn('start', 'Start', 'start') + bottomBtn('eintraege', 'Einträge', 'eintraege') + bottomBtn('flaechen', 'Flächen', 'flaechen') +
                        '<button type="button" id="fb-more-btn" aria-expanded="false" aria-controls="fb-more"' + (moreOpen ? ' aria-current="page"' : '') + '>' + svg('mehr') + '<span>Mehr</span></button>' +
                        '</nav><div id="fb-more" class="fb-more" hidden>' +
                        moreTabs.map(function (m) { return '<button type="button" data-t="' + m[0] + '"' + (state.tab === m[0] ? ' aria-current="page"' : '') + '>' + svg(m[0]) + '<span>' + esc(m[1]) + '</span></button>'; }).join('') +
                        '<button type="button" data-help="1">' + svg('hilfe') + '<span>Hilfe</span></button></div>';
                root.innerHTML = '<div class="fb-head"><div class="fb-logo"><img src="' + esc(FELDBUCH.icon || '') + '" alt="agridoc"></div><div><small>agridoc</small>' + farmSel + '</div><div id="fb-net" class="fb-net">' + netHtml() + '</div>' + userMenu() + '</div><div class="fb-shell"><div class="fb-tabs">' +
                        tabs.map(function (t) { var p = t.split(':'); return '<button data-t="' + p[0] + '" class="' + (state.tab === p[0] ? 'on' : '') + '">' + svg(p[0]) + '<span>' + p[1] + '</span></button>'; }).join('') +
                        '</div><div class="fb-main"><div id="fb-msg" class="fb-msg" style="display:none"></div><div id="fb-body"></div></div></div>' + bottom + legalHtml();
                root.querySelectorAll('.fb-tabs button').forEach(function (b) { b.onclick = function () { state.tab = b.dataset.t; state.fieldRead = null; render(); }; });
                var fs = $('#fb-farm'); if (fs) fs.onchange = function () { state.farm = state.farms.filter(function (f) { return f.id == fs.value; })[0]; load(); };
                var uh = $('#u-help'); if (uh) { uh.onclick = function (e) { e.preventDefault(); openHelp(); }; }
                var um = $('#u-mode'); if (um) { um.onclick = function (e) { e.preventDefault(); openPrefs(); }; }
                var ul = $('#u-logout'); if (ul) { ul.onclick = function (e) {
                        e.preventDefault();
                        if (state.pending.length && !confirm(state.pending.length + ' Eintrag/Einträge warten noch. Beim Abmelden werden sie vom Gerät gelöscht. Trotzdem abmelden?')) return;
                        if (window.FeldbuchPrefs && window.FeldbuchPrefs.clearLocal) { window.FeldbuchPrefs.clearLocal(); }
                        setTok('');
                        fbStore.clear().then(function () { location.href = C.logoutUrl; }, function () { location.href = C.logoutUrl; });
                }; }
                root.querySelectorAll('.fb-bottom [data-t]').forEach(function (b) { b.onclick = function () { state.tab = b.dataset.t; state.fieldRead = null; render(); }; });
                var mb = $('#fb-more-btn'), more = $('#fb-more');
                function closeMore() {
                        if (!more) { return; }
                        more.hidden = true;
                        if (mb) { mb.setAttribute('aria-expanded', 'false'); }
                }
                if (mb && more) {
                        mb.onclick = function () {
                                var open = more.hidden;
                                more.hidden = !open;
                                mb.setAttribute('aria-expanded', open ? 'true' : 'false');
                                if (open) { var first = more.querySelector('button'); if (first) { first.focus(); } }
                        };
                        more.querySelectorAll('[data-t]').forEach(function (b) { b.onclick = function () { closeMore(); state.tab = b.dataset.t; state.fieldRead = null; render(); }; });
                        var mh = more.querySelector('[data-help]');
                        if (mh) { mh.onclick = function () { closeMore(); openHelp(); }; }
                }
                var views = { start: viewStart, flaechen: state.fieldRead ? viewFieldRead : viewFields, eintraege: viewEntries, planung: viewPlan, ertraege: viewYields, stickstoff: viewNitrogen, geraete: viewDevices, export: viewExport, betrieb: viewFarm };
                if (!views[state.tab]) { state.tab = 'eintraege'; }
                views[state.tab]();
                updateNet();
                if (state.storeError) msg(state.storeError, true);
                if (window.FeldbuchSimple) { window.FeldbuchSimple.enhance(root); }
                if (window.FeldbuchBusy && window.FeldbuchBusy.attach) { window.FeldbuchBusy.attach(); }
                if (state.wantHelp) { state.wantHelp = false; setTimeout(openHelp, 0); }
        }

        /* ---------- Start ---------- */
        function viewStart() {
                var cy = new Date().getFullYear();
                var fields = state.fields || [], entries = state.entries || [], devices = state.devices || [],
                        plans = state.plans || [];
                var active = entries.filter(function (e) { return !e.voided_at; });
                var yearEntries = active.filter(function (e) { return String(e.entry_date || '').slice(0, 4) === String(cy); });
                var ha = fields.reduce(function (a, f) { return a + (parseFloat(f.area_ha) || 0); }, 0);
                var planned = plans.filter(function (p) { return +p.year === cy; }).length;
                var harvested = yearEntries.filter(function (e) { return e.type === 'ernte'; }).length;
                var fertilized = yearEntries.filter(function (e) { return e.type === 'duengung'; }).length;
                var due = devices.filter(function (d) {
                        return d.maint_status === 'faellig' || d.maint_status === 'bald' || (d.insp && (d.insp.status === 'abgelaufen' || d.insp.status === 'bald'));
                }).length;
                var gespanne = deviceGroups().filter(function (g) { return g.children.length > 0; }).length;
                var bestand = (function () {
                        if (!devices.length) { return { figure: '0', sum: 'Noch keine Geräte' }; }
                        var teile = [];
                        if (gespanne) { teile.push(gespanne + (gespanne === 1 ? ' Gespann' : ' Gespanne')); }
                        teile.push(devices.length + (devices.length === 1 ? ' Maschine' : ' Maschinen'));
                        var summe = due === 0 ? 'Keine Wartung oder Prüfung fällig' : (due === 1 ? '1 Wartung oder Prüfung fällig' : due + ' Wartungen oder Prüfungen fällig');
                        return { figure: teile.join(' · '), sum: summe };
                })();
                var pending = (state.pending || []).length;
                var mem = +state.farm.members || 0, cli = +state.farm.clients || 0;
                var mu = +state.farm.max_users || 0, mc = +state.farm.max_clients || 0;
                var seatSum = (mu ? mem + '/' + mu + ' Benutzer' : 'Benutzer') + ' · ' + (mc ? cli + '/' + mc + ' Geräte' : 'Geräte');
                var w = canWrite(), ce = canEntry(), canNew = ce && !(state.offline && !getTok());
                var tiles = isRecorder() ? [
                        { tab: 'eintraege', title: 'Eintrag machen', figure: yearEntries.length, sum: 'Einträge in ' + cy, icon: 'eintraege', entry: true },
                        { tab: 'eintraege', title: 'Einträge ansehen', figure: active.length, sum: 'Einträge gesamt', icon: 'eintraege' },
                        { tab: 'help', title: 'Hilfe', figure: '3', sum: 'Schritte – auch ohne Netz', icon: 'hilfe', help: true }
                ] : [
                        { tab: 'eintraege', title: 'Einträge', figure: active.length, sum: yearEntries.length + ' in ' + cy + (pending ? ' · ' + pending + ' warten' : ''), icon: 'eintraege', action: canNew ? { act: 'new-entry', label: 'Eintrag anlegen' } : null },
                        { tab: 'flaechen', title: 'Flächen', figure: fmtNum(ha, 1) + ' ha', sum: fields.length ? fields.length + (fields.length === 1 ? ' Fläche' : ' Flächen') : 'Noch keine Fläche', icon: 'flaechen', action: w ? { act: 'new-field', label: 'Fläche anlegen' } : null },
                        { tab: 'planung', title: 'Planung', figure: planned, sum: 'Kulturen ' + cy, icon: 'planung', action: w ? { act: 'new-plan', label: 'Kultur planen' } : null },
                        { tab: 'ertraege', title: 'Erträge', figure: harvested, sum: 'Ernten ' + cy, icon: 'ertraege' },
                        { tab: 'stickstoff', title: 'Stickstoff', figure: fertilized, sum: 'Düngungen ' + cy, icon: 'stickstoff' },
                        { tab: 'geraete', title: 'Geräte', figure: bestand.figure, small: true, sum: bestand.sum, icon: 'geraete', action: w ? { act: 'new-device', label: 'Gerät anlegen' } : null },
                        { tab: 'export', title: 'Export', figure: active.length, sum: 'Einträge für PDF, CSV, JSON', icon: 'export' },
                        { tab: 'betrieb', title: 'Betrieb', figure: mem + cli, sum: seatSum, icon: 'betrieb', action: (state.farm.role === 'owner' && !state.offline && (!mu || mem < mu)) ? { act: 'new-invite', label: 'Person einladen' } : null },
                        { tab: 'help', title: 'Hilfe', figure: '3', sum: 'Schritte – auch ohne Netz', icon: 'hilfe', help: true }
                ];
                function icon(k) { return '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ( { start: '', eintraege: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>', flaechen: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>', planung: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', ertraege: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>', stickstoff: '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>', geraete: '<circle cx="7" cy="17" r="3"/><circle cx="18" cy="18" r="2"/><path d="M10 17h6M4 14V8h8l3 4h4v6"/>', export: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>', betrieb: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>', hilfe: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-.9.7-1.5 1.2-1.5 2.5"/><path d="M12 17h.01"/>' }[ k ] || '' ) + '</svg>'; }
                function tile(t) {
                        var action = t.action ? '<button type="button" class="fb-tile-action" data-act="' + t.action.act + '">+ ' + esc(t.action.label) + '</button>' : '';
                        return '<div class="fb-tile"><button type="button" class="fb-tile-main" data-t="' + t.tab + '"' + (t.entry ? ' data-entry="1"' : '') + (t.help ? ' data-help="1"' : '') + '>' +
                                '<span class="fb-tile-icon">' + icon(t.icon) + '</span><strong>' + esc(t.title) + '</strong>' +
                                '<span class="fb-tile-figure' + (t.small ? ' fb-tile-figure-sm' : '') + '">' + esc(String(t.figure)) + '</span><span class="fb-tile-sum">' + esc(t.sum) + '</span></button>' + action + '</div>';
                }
                $('#fb-body').innerHTML = '<h2 class="fb-start-title">Willkommen bei ' + esc(state.farm.name) + '</h2><p class="fb-ahint">' + (isRecorder() ? 'Eintrag machen, Einträge ansehen oder Hilfe öffnen. Weitere Bereiche findest du unter „Mehr“.' : 'Was steht an? Die Kacheln zeigen den Stand deines Betriebs.') + '</p><div class="fb-start' + (isRecorder() ? ' fb-start-recorder' : '') + '">' + tiles.map(tile).join('') + '</div>';
                root.querySelectorAll('.fb-tile-main').forEach(function (b) {
                        b.onclick = function () {
                                if (b.dataset.help) { openHelp(); return; }
                                if (b.dataset.entry) { state.openEntry = true; }
                                state.tab = b.dataset.t; state.fieldRead = null; render();
                        };
                });
                root.querySelectorAll('.fb-tile-action').forEach(function (b) {
                        b.onclick = function () {
                                var act = b.dataset.act;
                                if (act === 'new-entry') { state.openEntry = true; state.tab = 'eintraege'; }
                                else if (act === 'new-field') { state.openField = true; state.tab = 'flaechen'; }
                                else if (act === 'new-device') { state.selDev = 0; state.openDevice = true; state.tab = 'geraete'; }
                                else if (act === 'new-plan') { state.tab = 'planung'; }
                                else if (act === 'new-invite') { state.focusInvite = true; state.tab = 'betrieb'; }
                                render();
                        };
                });
        }

        /* ---------- Hilfe und Darstellung ---------- */
        function openHelp() {
                if (document.getElementById('fb-help-view')) { return; }
                if (!window.FeldbuchHelp || !window.FeldbuchHelp.render) { return; }
                var main = $('.fb-main') || root;
                var body = $('#fb-body');
                var active = document.activeElement;
                var view = document.createElement('section');
                view.id = 'fb-help-view';
                view.className = 'fb-help-view';
                view.tabIndex = -1;
                if (body) { body.style.display = 'none'; }
                main.appendChild(view);
                var base = location.pathname + location.search;
                try { history.replaceState(null, '', base + '#hilfe'); } catch (e) {}
                var onkey = function (e) { if (e.key === 'Escape') { close(); } };
                document.addEventListener('keydown', onkey);
                function close() {
                        document.removeEventListener('keydown', onkey);
                        if (view.parentNode) { view.parentNode.removeChild(view); }
                        if (body) { body.style.display = ''; }
                        try { history.replaceState(null, '', base); } catch (e) {}
                        if (active && active.focus) { active.focus(); }
                }
                window.FeldbuchHelp.render(view, {
                        assets: C.assets || '',
                        version: C.version || '',
                        themeVersion: C.themeVersion || '',
                        helpUrl: C.helpUrl || '',
                        supportUrl: C.supportUrl || '',
                        role: state.farm ? state.farm.role : '',
                        mode: window.FeldbuchPrefs && window.FeldbuchPrefs.isSimple && window.FeldbuchPrefs.isSimple() ? 'einfach' : 'normal',
                        readOnly: !canEntry(),
                        farmLabel: state.farm ? (state.farm.betriebsnummer || '') : '',
                        onBack: close
                });
        }
        function openPrefs() {
                if (document.getElementById('fb-prefs-modal')) { return; }
                if (!window.FeldbuchPrefs) { return; }
                var m = document.createElement('div');
                m.id = 'fb-prefs-modal';
                m.className = 'fb-modal';
                m.innerHTML = '<div class="fb-mbox" role="dialog" aria-modal="true" aria-labelledby="fb-prefs-title"><button type="button" class="fb-mclose" aria-label="Schließen">×</button><h2 id="fb-prefs-title" class="fb-mtitle">Meine Darstellung</h2><div id="fb-mode-box"></div><div id="fb-scheme-box"></div></div>';
                root.appendChild(m);
                var active = document.activeElement;
                var close = function () { if (m.parentNode) { m.parentNode.removeChild(m); } document.removeEventListener('keydown', onkey); if (active && active.focus) { active.focus(); } };
                var onkey = function (e) { if (e.key === 'Escape') { close(); } };
                document.addEventListener('keydown', onkey);
                m.onclick = function (e) { if (e.target === m) { close(); } };
                m.querySelector('.fb-mclose').onclick = close;
                if (window.FeldbuchPrefs) {
                        window.FeldbuchPrefs.renderModePicker($('#fb-mode-box'), function (mode) { return api('/me/prefs', { method: 'POST', body: { mode: mode } }); });
                        window.FeldbuchPrefs.renderPicker($('#fb-scheme-box'), function (key) { return api('/me/prefs', { method: 'POST', body: { scheme: key } }); });
                }
                var first = m.querySelector('input'); if (first) { first.focus(); }
        }

        /* ---------- Flächen ---------- */
	function viewFields() {
		var w = canWrite();
		var list = '<ul class="fb-list" id="fb-flist">' + state.fields.map(function (f) { return '<li data-id="' + f.id + '"' + (state.sel === f.id ? ' class="on"' : '') + '><span>' + esc(f.name) + '<br><small>' + esc(KINDS[f.kind] || f.kind) + (f.crop ? ' · ' + esc(f.crop) : '') + (f.country ? ' · ' + esc(f.country) : '') + identTxt(f) + '</small>' + parcelTxt(f) + '</span><span>' + fmtNum(f.area_ha, 2) + ' ha' + (f.organic && f.organic !== 'konv' ? '<br>' + chip(ORGANIC[f.organic], f.organic === 'bio' ? 'good' : 'warn') : '') + '</span>' +
                                '<span class="fb-factions"><button type="button" class="fb-btn sec fb-fov" data-id="' + f.id + '">Übersicht</button>' +
                                (w ? '<button type="button" class="fb-btn sec icon fb-fedit" data-id="' + f.id + '" aria-label="Fläche bearbeiten" title="Fläche bearbeiten">' + fbIcon('pencil') + '</button>' : '') +
                                '</span></li>'; }).join('') + '</ul>' +
			(state.fields.length ? '<small>Summe: ' + fmtNum(state.fields.reduce(function (a, f) { return a + f.area_ha; }, 0), 2) + ' ha</small>' : '<p>Noch keine Flächen. ' + (w ? 'Zeichne in der Karte ein Polygon (Symbol links in der Karte) oder importiere deine Flächen.' : '') + '</p>');
		var mapbar = '<div class="fb-mapbar"><div class="fb-search"><input id="fb-q" type="search" placeholder="Ort oder Adresse suchen …" autocomplete="off"><button type="button" class="fb-btn sec" id="fb-qgo">Suchen</button><ul id="fb-qres" class="fb-qres" hidden></ul></div>' +
			'<div class="fb-base" id="fb-base"><button type="button" data-b="sat" class="on">Satellit</button><button type="button" data-b="osm">Karte (OSM)</button><button type="button" data-b="bm">basemap.at</button><button type="button" data-b="grau">Grau</button><button type="button" data-b="ortho">Orthofoto AT</button><button type="button" id="fb-kat" title="Grundstücksgrenzen und Nutzungsflächen (Katastralmappe, BEV), ab Zoomstufe 13">Grundstücke</button><button type="button" id="fb-loc" title="Karte auf die aktuelle GPS-Position zentrieren">Hier bin ich</button>' + (w ? '<button type="button" id="fb-parcel" title="Schaltet den Wahlmodus ein: Tippe oder klicke auf ein Grundstück, dann „Übernehmen“. Rechtsklick übernimmt das Grundstück direkt.">Grundstück wählen</button>' : '') + '</div>' +
			(w ? '<div id="fb-pick" class="fb-pick" style="display:none"><span id="fb-pick-info">Tippe auf ein Grundstück (nur Österreich).</span><span id="fb-pick-warn" class="fb-pick-warn" hidden></span><button type="button" class="fb-btn" id="fb-pick-ok" disabled>Übernehmen</button><button type="button" class="fb-btn" id="fb-pick-open" hidden>Fläche öffnen</button><button type="button" class="fb-btn" id="fb-pick-dup" hidden>Trotzdem als Teilfläche anlegen</button><button type="button" class="fb-btn sec" id="fb-pick-no">Abbrechen</button></div>' : '') + '</div>';
		var form = w ? '<div class="fb-row fb-below"><div class="fb-col"><div id="fb-form">' +
			'<label>Name</label><input id="f-name"><div class="fb-grid2"><div><label>Art</label><select id="f-kind">' + opt(KINDS) + '</select></div><div><label>Kultur</label><input id="f-crop"></div></div>' +
			'<label>Schlag-/Feldstücksnr. (optional)</label><input id="f-ref">' +
			'<div class="fb-grid3"><div><label>Land</label><select id="f-country">' + countryOpts(true) + '</select></div><div><label>Bio-Status</label><select id="f-org">' + opt(ORGANIC) + '</select></div><div><label>Bio seit</label><input type="date" id="f-orgs"></div></div>' +
			'<div id="f-identbox" style="display:none"><label>Kennung des Betriebs</label><select id="f-ident"></select></div>' +
			'<div id="f-parcels" class="fb-parcels" style="display:none"></div>' +
			'<button class="fb-btn" id="f-save">Fläche speichern</button> <button class="fb-btn del" id="f-del" style="display:none">' + fbIcon('trash') + '<span>Löschen</span></button></div>' +
			'</div><div class="fb-col"><label>Import (GeoJSON oder Shapefile als .zip)</label><input type="file" id="f-imp" accept=".geojson,.json,.zip"></div></div>' : '';
		$('#fb-body').innerHTML = '<div class="fb-col fb-above">' + list + '</div>' +
			'<details class="fb-acc fb-newfield" id="fb-newfield"' + (state.fields.length && !state.openField ? '' : ' open') + '><summary>Neue Fläche</summary><div class="fb-accbody">' +
			'<p><small>Polygon in der Karte einzeichnen oder ein Grundstück mit „Grundstück wählen“ oder per Rechtsklick übernehmen (Österreich), dann Daten ergänzen.</small></p>' +
			mapbar + '<div id="fb-map" class="fb-map"></div>' + form + '</div></details>';
		initMap(w);
		var nf = $('#fb-newfield');
		if (nf) {
			nf.addEventListener('toggle', function () { if (nf.open && map) setTimeout(function () { map.invalidateSize(); }, 0); });
			if (nf.open && map) setTimeout(function () { map.invalidateSize(); }, 0);
		}
		if (state.openField) {
			state.openField = false;
			if (nf) {
				nf.open = true;
				nf.scrollIntoView({ behavior: 'smooth', block: 'start' });
				var first = nf.querySelector('#f-name') || nf.querySelector('input,select');
				if (first) first.focus();
			}
		}
		$('#fb-flist').querySelectorAll('li').forEach(function (li) { li.onclick = function () { selectField(+li.dataset.id); }; });
                $('#fb-flist').querySelectorAll('.fb-fov').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); state.fieldRead = +b.dataset.id; render(); }; });
                $('#fb-flist').querySelectorAll('.fb-fedit').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); selectField(+b.dataset.id); }; });
		if (w) {
			$('#f-save').onclick = saveField;
			$('#f-country').onchange = function () { refreshIdent(); }; refreshIdent();
			renderFieldParcels(state.sel ? state.fields.filter(function (x) { return x.id === state.sel; })[0] : null);
			$('#f-imp').onchange = importFile;
			$('#f-del').onclick = delField;
		}
	}
        /* Leseansicht einer Fläche: Daten, Karte, letzte Einträge. Ohne Bearbeiten, Berichtigen oder Löschen. */
        function viewFieldRead() {
                var f = state.fields.filter(function (x) { return x.id === state.fieldRead; })[0];
                if (!f) { state.fieldRead = null; return viewFields(); }
                var zeilen = [ [ 'Größe', fmtNum(f.area_ha, 2) + ' ha' ], [ 'Art', KINDS[f.kind] || f.kind ] ];
                if (f.crop) { zeilen.push([ 'Kultur', f.crop ]); }
                if (f.ref_nr) { zeilen.push([ 'Schlagnummer', f.ref_nr ]); }
                if (f.ident_id) {
                        var ident = state.idents.filter(function (x) { return x.id === f.ident_id; })[0];
                        if (ident) { zeilen.push([ 'Kennung des Betriebs', ident.number ]); }
                }
                (f.parcels || []).forEach(function (p, n) {
                        zeilen.push([ (f.parcels.length > 1 ? 'Grundstück ' + (n + 1) : 'Grundstück'), 'KG ' + p.kg + ' · Gst ' + p.gnr ]);
                });
                if (f.organic && f.organic !== 'konv') { zeilen.push([ 'Bio-Status', ORGANIC[f.organic] ]); }
                if (f.country) { zeilen.push([ 'Land', f.country ]); }

                var eintraege = state.entries.filter(function (e) { return e.field_id === f.id; })
                        .sort(function (a, b) {
                                return (String(b.entry_date) + ' ' + String(b.entry_time || '')).localeCompare(String(a.entry_date) + ' ' + String(a.entry_time || ''));
                        })
                        .slice(0, 25);
                var liste = eintraege.map(function (e) {
                        var teile = [];
                        if (e.product) { teile.push(esc(e.product)); }
                        if (e.amount_per_ha) { teile.push(fmtNum(e.amount_per_ha) + ' ' + esc(e.unit) + '/ha'); }
                        if (e.total_amount) { teile.push('gesamt ' + fmtNum(e.total_amount) + ' ' + esc(e.unit)); }
                        if (e.notes) { teile.push(esc(e.notes)); }
                        return '<li' + (e.voided_at ? ' class="fb-void"' : '') + '><span><strong>' + esc(TYPES[e.type] || e.type) + '</strong>' +
                                (teile.length ? '<br><small>' + teile.join(' · ') + '</small>' : '') + '</span>' +
                                '<span>' + fmtDate(e.entry_date) + (e.entry_time ? '<br><small>' + esc(e.entry_time) + ' Uhr</small>' : '') + '</span></li>';
                }).join('');

                $('#fb-body').innerHTML = '<p><button type="button" class="fb-btn sec" id="fov-back">' + fbIcon('undo') + '<span>Zur Flächenliste</span></button></p>' +
                        '<h2 class="fb-start-title">' + esc(f.name) + '</h2>' +
                        '<table class="fb-table fb-fov-data"><tbody>' + zeilen.map(function (z) { return '<tr><th scope="row">' + esc(z[0]) + '</th><td>' + esc(z[1]) + '</td></tr>'; }).join('') + '</tbody></table>' +
                        (f.geometry ? '<div id="fb-fov-map" class="fb-map fb-fov-map"></div>' : '<p><small>Für diese Fläche ist kein Umriss gespeichert. Eine Karte kann deshalb nichts zeigen.</small></p>') +
                        '<h3>Letzte Einträge</h3>' + (eintraege.length ? '<ul class="fb-list fb-fov-entries">' + liste + '</ul>' : '<p><small>Noch keine Einträge.</small></p>');

                $('#fov-back').onclick = function () { state.fieldRead = null; render(); };
                if (f.geometry) {
                        fovMap = L.map('fb-fov-map', { scrollWheelZoom: false });
                        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Tiles © Esri' }).addTo(fovMap);
                        var umriss = L.geoJSON(f.geometry, { style: { color: '#ffd23f', weight: 3, fillOpacity: 0.18 } }).addTo(fovMap);
                        fovMap.fitBounds(umriss.getBounds().pad(0.25));
                }
        }

	function opt(o) { return Object.keys(o).map(function (k) { return '<option value="' + k + '">' + esc(o[k]) + '</option>'; }).join(''); }

	/* Ortssuche über Nominatim (OpenStreetMap). Die Eingabe wird dafür an nominatim.openstreetmap.org gesendet. */
	function initSearch() {
		var q = $('#fb-q'), res = $('#fb-qres');
		function go() {
			var t = q.value.trim();
			if (t.length < 3) return;
			res.hidden = false; res.innerHTML = '<li>Suche …</li>';
			fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=de&q=' + encodeURIComponent(t))
				.then(function (r) { return r.json(); })
				.then(function (a) {
					if (!a.length) { res.innerHTML = '<li>Nichts gefunden.</li>'; return; }
					res.innerHTML = a.map(function (x, i) { return '<li data-i="' + i + '">' + esc(x.display_name) + '</li>'; }).join('');
					res.querySelectorAll('li').forEach(function (li) {
						li.onclick = function () {
							var x = a[+li.dataset.i], bb = x.boundingbox;
							if (bb) map.fitBounds([[+bb[0], +bb[2]], [+bb[1], +bb[3]]], { maxZoom: 17 }); else map.setView([+x.lat, +x.lon], 16);
							res.hidden = true;
						};
					});
				})
				.catch(function () { res.innerHTML = '<li>Suche nicht erreichbar.</li>'; });
		}
		$('#fb-qgo').onclick = go;
		q.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } };
	}

	function initMap(w) {
		var sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Tiles © Esri' });
		var bmA = 'Datenquelle: <a href="https://basemap.at" target="_blank" rel="noopener">basemap.at</a>';
		var bm = function (l, ext) { return L.tileLayer('https://mapsneu.wien.gv.at/basemap/' + l + '/normal/google3857/{z}/{y}/{x}.' + ext, { maxZoom: 19, attribution: bmA }); };
		var ortho = bm('bmaporthofoto30cm', 'jpeg');
		var osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
		var kat = L.tileLayer.wms('https://data.bev.gv.at/geoserver/BEVdataKAT/wms', { layers: 'KAT_DKM_GST-NFL', format: 'image/png', transparent: true, version: '1.3.0', minZoom: 13, maxZoom: 19, attribution: '© <a href="https://www.bev.gv.at" target="_blank" rel="noopener">BEV</a> (CC BY 4.0)' });
		map = L.map('fb-map', { layers: [sat] }).setView([47.5, 13.5], 7);
		var bases = { sat: sat, osm: osm, ortho: ortho, bm: bm('geolandbasemap', 'png'), grau: bm('bmapgrau', 'png') }, curBase = 'sat';
		$('#fb-kat').onclick = function () {
			var on = !map.hasLayer(kat);
			if (on) { kat.addTo(map); if (map.getZoom() < 13) msg('Grundstücksgrenzen erscheinen ab Zoomstufe 13 (näher heranzoomen).'); } else map.removeLayer(kat);
			this.classList.toggle('on', on);
		};
		$('#fb-base').querySelectorAll('button[data-b]').forEach(function (b) {
			b.onclick = function () {
				map.removeLayer(bases[curBase]); curBase = b.dataset.b; map.addLayer(bases[curBase]); bases[curBase].bringToBack();
				$('#fb-base').querySelectorAll('button[data-b]').forEach(function (x) { x.classList.toggle('on', x === b); });
			};
		});
		initSearch();
		var locLayer = L.featureGroup().addTo(map);
		var locBtn = $('#fb-loc');
		if (locBtn) locBtn.onclick = function () {
			locBtn.disabled = true;
			captureHere(function (pos) {
				locBtn.disabled = false;
				locLayer.clearLayers();
				var ll = [pos.coords.latitude, pos.coords.longitude], acc = pos.coords.accuracy || 0;
				var t = new Date().toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' });
				L.circle(ll, { radius: acc, color: '#2f5d3a', weight: 1, fillOpacity: 0.08 }).addTo(locLayer);
				L.circleMarker(ll, { radius: 7, color: '#fff', weight: 2, fillColor: '#2f5d3a', fillOpacity: 1 }).addTo(locLayer)
					.bindPopup('Hier bin ich<br>±' + Math.round(acc) + ' m · ' + t + ' Uhr').openPopup();
				map.setView(ll, Math.max(map.getZoom(), 16));
			}, function () { locBtn.disabled = false; msg('Standort nicht freigegeben oder Zeitüberschreitung.', true); });
		};
		fieldLayer = L.featureGroup().addTo(map);
		state.fields.forEach(function (f) {
			if (!f.geometry) return;
			var lyr = L.geoJSON(f.geometry, { style: { color: '#ffd23f', weight: 2, fillOpacity: 0.15 } }).bindTooltip(f.name, { sticky: true });
			lyr.on('click', function () { selectField(f.id); }); lyr._fid = f.id; fieldLayer.addLayer(lyr);
		});
		if (fieldLayer.getLayers().length) map.fitBounds(fieldLayer.getBounds().pad(0.1));
		/* Auf den Standort zentrieren (Browser fragt nach). Ohne Freigabe bleiben Flächen bzw. Österreich-Ansicht. */
		if (navigator.geolocation && !state.sel) {
			var m0 = map;
			navigator.geolocation.getCurrentPosition(function (pos) {
				if (state.tab !== 'flaechen' || m0 !== map || state.sel) return;
				try { m0.setView([pos.coords.latitude, pos.coords.longitude], 15); } catch (e) {}
			}, function () {}, { timeout: 8000, maximumAge: 600000 });
		}
		if (!w) return;
		drawn = new L.FeatureGroup().addTo(map);
		map.addControl(new L.Control.Draw({
			edit: { featureGroup: drawn },
			draw: { polygon: { allowIntersection: false, showArea: true, metric: ['ha'] }, polyline: false, rectangle: true, circle: false, marker: false, circlemarker: false }
		}));
		map.on(L.Draw.Event.CREATED, function (e) { drawn.clearLayers(); drawn.addLayer(e.layer); tmpGeo = e.layer.toGeoJSON().geometry; });
		map.on(L.Draw.Event.EDITED, function () { drawn.eachLayer(function (l) { tmpGeo = l.toGeoJSON().geometry; }); });
		map.on(L.Draw.Event.DELETED, function () { if (!drawn.getLayers().length) tmpGeo = null; });
		tmpGeo = null;
		initParcelPick();
	}

	/* Grundstück aus dem Kataster übernehmen: Wahlmodus (Tippen/Klicken, dann Übernehmen) oder Rechtsklick direkt. */
	function initParcelPick() {
		var btn = $('#fb-parcel'), bar = $('#fb-pick'); if (!btn || !bar) return;
		var on = false, pick = null, layer = null, seq = 0, mapEl = map.getContainer();
		var info = $('#fb-pick-info'), warn = $('#fb-pick-warn'), ok = $('#fb-pick-ok'), openBtn = $('#fb-pick-open'), dupBtn = $('#fb-pick-dup');
		function resetBar() {
			warn.hidden = true; warn.textContent = '';
			info.hidden = false; info.textContent = 'Tippe auf ein Grundstück (nur Österreich).';
			ok.hidden = false; ok.disabled = true;
			openBtn.hidden = true; dupBtn.hidden = true;
		}
		function clearPick() { if (layer) { map.removeLayer(layer); layer = null; } pick = null; ok.disabled = true; }
		function setMode(v) {
			on = v; btn.classList.toggle('on', v); bar.style.display = v ? '' : 'none'; mapEl.style.cursor = v ? 'crosshair' : '';
			if (!v) { clearPick(); resetBar(); }
		}
		function lookup(ll) {
			var n = ++seq;
			return api('/farms/' + state.farm.id + '/parcel?lat=' + ll.lat + '&lng=' + ll.lng).then(function (r) { return n === seq ? r : null; });
		}
		function showExisting(r) {
			var ex = r.existing || [];
			var txt = 'Dieses Grundstück ist schon als Fläche »' + ex[0].name + '« angelegt.';
			if (ex.length > 1) txt += ' (und ' + (ex.length - 1) + ' weitere)';
			warn.textContent = txt; warn.hidden = false;
			info.hidden = true;
			ok.hidden = true; ok.disabled = true;
			openBtn.hidden = false; dupBtn.hidden = false;
		}
		function select(r) {
			if (!r) return;
			clearPick(); pick = r;
			layer = L.geoJSON(r.geometry, { style: { color: '#e8710a', weight: 3, fillOpacity: 0.25 }, interactive: false }).addTo(map);
			if (r.existing && r.existing.length) { showExisting(r); return; }
			info.hidden = false;
			info.textContent = 'Grundstück KG ' + r.kg + ' · GNr ' + r.gnr + ' ausgewählt.';
			ok.hidden = false; ok.disabled = false;
			openBtn.hidden = true; dupBtn.hidden = true; warn.hidden = true;
		}
		function take(r, allowDup) {
			if (!r) return;
			drawn.clearLayers();
			var g = L.geoJSON(r.geometry, { style: { color: '#3388ff', weight: 3 } }); drawn.addLayer(g);
			tmpGeo = r.geometry;
			tmpParcels = (r.kg || r.gnr) ? [{ kg: r.kg, gnr: r.gnr }] : [];
			tmpAllowDup = !!allowDup;
			state.sel = null;
			var sb = $('#f-save'); if (sb) sb.textContent = 'Fläche speichern';
			var db = $('#f-del'); if (db) db.style.display = 'none';
			renderFieldParcels(null);
			var nm = $('#f-name'); if (nm && !nm.value && (r.kg || r.gnr)) nm.value = 'KG ' + r.kg + ' · GNr ' + r.gnr;
			map.fitBounds(g.getBounds().pad(0.2));
			msg(allowDup ? 'Als Teilfläche übernommen. Daten ergänzen und speichern.' : 'Grundstück übernommen. Daten ergänzen und speichern.');
		}
		btn.onclick = function () { setMode(!on); };
		$('#fb-pick-no').onclick = function () { setMode(false); };
		ok.onclick = function () { if (pick) { var r = pick; setMode(false); take(r); } };
		openBtn.onclick = function () {
			if (!pick || !pick.existing || !pick.existing.length) return;
			var id = pick.existing[0].id; setMode(false); selectField(id);
		};
		dupBtn.onclick = function () { if (pick) { var r = pick; setMode(false); take(r, true); } };
		map.on('click', function (e) {
			if (!on) return; /* im normalen Modus übernimmt ein Linksklick nichts */
			info.hidden = false; info.textContent = 'Suche Grundstück …'; ok.disabled = true;
			lookup(e.latlng).then(select).catch(function (er) { clearPick(); resetBar(); info.textContent = er.message; });
		});
		map.on('contextmenu', function (e) {
			lookup(e.latlng).then(function (r) {
				if (!r) return;
				if (r.existing && r.existing.length) { setMode(true); select(r); } else take(r);
			}).catch(function (er) { msg(er.message, true); });
		});
	}

	/* Kennung (Betriebsnummer) der Fläche: nur zur Auswahl anzeigen, wenn es mehrere passende gibt; bei genau einer wird sie automatisch verwendet. */
	function identCands(cc) {
		var l = state.idents.filter(function (i) { return i.country === cc && i.kind === 'betriebsnr'; });
		return l.length ? l : state.idents.filter(function (i) { return i.country === cc && i.kind === 'bio'; });
	}
	function refreshIdent(want) {
		var cc = $('#f-country').value || state.settings.country || 'AT', c = identCands(cc), box = $('#f-identbox'), sel = $('#f-ident');
		if (!box) return;
		sel.innerHTML = c.map(function (i) { return '<option value="' + i.id + '">' + esc(IDKINDS[i.kind] || i.kind) + ' ' + esc(i.number) + '</option>'; }).join('');
		if (want && c.some(function (i) { return i.id === want; })) sel.value = String(want);
		box.style.display = c.length > 1 ? '' : 'none';
	}
	function identValue() {
		var sel = $('#f-ident'); return sel && sel.options.length ? +sel.value : null;
	}
	function identTxt(f) {
		if (!f.ident_id) return '';
		var i = state.idents.filter(function (x) { return x.id === f.ident_id; })[0];
		return i ? ' · ' + esc(i.number) : '';
	}
	function parcelTxt(f) {
		var p = f.parcels || [];
		if (!p.length) return '';
		var t = 'KG ' + esc(p[0].kg) + ' · Gst ' + esc(p[0].gnr);
		if (p.length > 1) t += ' +' + (p.length - 1) + ' weitere';
		return '<br><small class="fb-parcel-nr">' + t + '</small>';
	}
	function renderFieldParcels(f) {
		var box = $('#f-parcels'); if (!box) return;
		if (!f || !f.parcels || !f.parcels.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
		var own = state.farm.role === 'owner';
		box.innerHTML = '<label>Grundstück(e)</label>' + f.parcels.map(function (p) {
			return '<div class="fb-parcel-row"><span>KG ' + esc(p.kg) + ' · Gst ' + esc(p.gnr) + '</span>' + (own ? '<button type="button" class="fb-btn del fb-parcel-del" data-id="' + p.id + '">' + fbIcon('trash') + '<span>Entfernen</span></button>' : '') + '</div>';
		}).join('');
		box.style.display = '';
		box.querySelectorAll('.fb-parcel-del').forEach(function (b) {
			b.onclick = function () {
				if (!confirm('Zuordnung dieses Grundstücks beenden? Die Fläche bleibt bestehen.')) return;
				api('/farms/' + state.farm.id + '/fields/' + f.id + '/parcels/' + b.dataset.id, { method: 'DELETE' }).then(load).catch(function (e) { msg(e.message, true); });
			};
		});
	}
	function selectField(id) {
		state.sel = id;
		var f = state.fields.filter(function (x) { return x.id === id; })[0]; if (!f) return;
		$('#fb-flist').querySelectorAll('li').forEach(function (li) { li.classList.toggle('on', +li.dataset.id === id); });
		fieldLayer.eachLayer(function (l) { if (l._fid === id) map.fitBounds(l.getBounds().pad(0.3)); });
		var nf = $('#fb-newfield');
		if (nf && !nf.open) { nf.open = true; if (map) setTimeout(function () { map.invalidateSize(); }, 0); }
		if (!canWrite()) return;
		$('#f-name').value = f.name; $('#f-kind').value = f.kind; $('#f-crop').value = f.crop || ''; $('#f-ref').value = f.ref_nr || ''; $('#f-country').value = f.country || ''; $('#f-org').value = f.organic || 'konv'; $('#f-orgs').value = f.organic_since || '';
		refreshIdent(f.ident_id);
		renderFieldParcels(f);
		$('#f-save').textContent = 'Änderungen speichern'; $('#f-del').style.display = '';
	}

	function saveField() {
		var body = { name: $('#f-name').value, kind: $('#f-kind').value, crop: $('#f-crop').value, ref_nr: $('#f-ref').value, country: $('#f-country').value, organic: $('#f-org').value, organic_since: $('#f-orgs').value, ident_id: identValue() };
		var f = state.fields.filter(function (x) { return x.id === state.sel; })[0];
		var p;
		if (f) {
			if (tmpGeo) body.geometry = tmpGeo;
			p = api('/farms/' + state.farm.id + '/fields/' + f.id, { method: 'POST', body: body, busy: { button: $('#f-save'), text: 'Speichern …' } });
		} else {
			if (tmpGeo) body.geometry = tmpGeo;
			if (tmpParcels.length) { body.parcels = tmpParcels; if (tmpAllowDup) body.allow_duplicate = 1; }
			p = api('/farms/' + state.farm.id + '/fields', { method: 'POST', body: body, busy: { button: $('#f-save'), text: 'Speichern …' } });
		}
		p.then(function () { state.sel = null; tmpGeo = null; tmpParcels = []; tmpAllowDup = false; load(); }).catch(function (e) { msg(e.message, true); });
	}

	function delField() {
		if (!state.sel || !confirm('Fläche löschen? Hat sie schon Einträge, wird sie nur archiviert.')) return;
		api('/farms/' + state.farm.id + '/fields/' + state.sel, { method: 'DELETE' }).then(function () { state.sel = null; load(); }).catch(function (e) { msg(e.message, true); });
	}

	function importFile(ev) {
                var file = ev.target.files[0]; if (!file) return;
                var cancelled = false;
                var h = window.FeldbuchBusy ? window.FeldbuchBusy.begin({ long: true, text: 'Importiere …', onCancel: function () { cancelled = true; done(); msg('Import abgebrochen.'); } }) : null;
                function done() { if (h) { h.end(); } }
                var reader = new FileReader();
                reader.onerror = function () { done(); msg('Die Datei konnte nicht gelesen werden.', true); };
                reader.onload = function () {
                        var p;
                        try {
                                p = /\.zip$/i.test(file.name) ? shp(reader.result) : Promise.resolve(JSON.parse(new TextDecoder().decode(reader.result)));
                        } catch (e) {
                                done();
                                msg('Die Datei ist kein gültiges GeoJSON.', true);
                                return;
                        }
                        var chain = p.then(function (gj) {
                                if (cancelled) { return; }
                                var arr = Array.isArray(gj) ? gj : [gj], feats = [];
                                arr.forEach(function (c) { (c.features || (c.type === 'Feature' ? [c] : [])).forEach(function (f) { feats.push(f); }); });
                                var out = [];
                                feats.forEach(function (f, i) {
                                        if (!f.geometry || ['Polygon', 'MultiPolygon'].indexOf(f.geometry.type) < 0) return;
                                        var pr = f.properties || {};
                                        var name = pr.name || pr.NAME || pr.SNAR_BEZEI || pr.FS_KENNZEI || pr.SCHLAG || pr.bezeichnung || ('Fläche ' + (i + 1));
                                        out.push({ name: String(name), crop: String(pr.crop || pr.KULTUR || pr.SNAR_BEZEI || ''), ref_nr: String(pr.FS_KENNZEI || pr.ref_nr || pr.SCHLAG_NR || ''), geometry: f.geometry });
                                });
                                if (cancelled) { return; }
                                if (!out.length) throw new Error('Keine Polygone gefunden. Erwartet wird WGS84 (EPSG:4326). Shapefiles mit .prj werden automatisch umgerechnet.');
                                if (!confirm(out.length + ' Flächen importieren?')) return;
                                return api('/farms/' + state.farm.id + '/fields/import', { method: 'POST', body: { features: out }, noBusy: true }).then(function (r) { if (cancelled) { return; } state.tab = 'flaechen'; load(); setTimeout(function () { msg(r.imported + ' importiert, ' + r.skipped + ' übersprungen.'); }, 400); });
                        }).catch(function (e) { if (!cancelled) { msg(e.message || 'Import fehlgeschlagen.', true); } });
                        Promise.race([chain, new Promise(function (_, fail) { setTimeout(function () { fail(new Error('Der Import dauert zu lange. Bitte erneut versuchen.')); }, 120000); })]).catch(function (e) { if (!cancelled) { msg(e.message, true); } }).then(done, done);
                };
                reader.readAsArrayBuffer(file);
        }

        /* ---------- Einträge ---------- */
	function viewEntries() {
		var offlineNoToken = state.offline && !getTok();
		var w = canEntry() && !offlineNoToken;
		var dc = deviceChoices();
		state.corr = null;
		state.capture = null;
		var form = w ? '<details class="fb-acc" id="e-new"' + ((!state.entries.length || state.openEntry) ? ' open' : '') + '><summary>+ Neuer Eintrag</summary><div id="e-corr" class="fb-msg" style="display:none;grid-column:1/-1;margin-top:14px"></div><div class="fb-accbody fb-eform">' +
			'<div class="fb-ecol"><div class="fb-grid3"><div><label>Tätigkeit</label><select id="e-type">' + opt(TYPES) + '</select></div><div><label>Durchgeführt am</label><input type="date" id="e-date" value="' + today() + '"></div><div><label>Uhrzeit (optional)</label><input type="time" id="e-time"></div></div>' +
			                        '<div class="fb-loc"><button type="button" class="fb-btn sec" id="e-loc">Hier bin ich</button> <button type="button" class="fb-btn sec" id="e-zettel" title="Gedruckten Text vom Foto übernehmen">Zettel lesen</button> <span id="e-loc-state" class="fb-ahint" role="status"></span></div>' +
			'<label>Flächen</label><div class="fb-checks">' + (state.fields.map(function (f) { return '<label><input type="checkbox" class="e-f" value="' + f.id + '"' + (state.fields.length === 1 ? ' checked' : '') + '> ' + esc(f.name) + ' (' + fmtNum(f.area_ha, 2) + ' ha)</label>'; }).join('') || '<small>Zuerst Flächen anlegen.</small>') + '</div>' +
			'</div><div class="fb-ecol"><div id="e-ps"><div id="e-assist" class="fb-assist"></div><label id="e-prodlbl">Mittel / Produkt</label><input id="e-product" list="e-prodlist"><datalist id="e-prodlist">' + knownProducts() + '</datalist>' +
			'<div id="e-pshint" class="fb-ahint"></div><div class="fb-grid2" id="e-psx"><div><label id="e-reglbl">Zulassungsnr. *</label><input id="e-reg"></div><div><label>Wartefrist (Tage)</label><input id="e-wait" inputmode="numeric"></div></div>' +
			'<div id="e-psx2"><div class="fb-grid2"><div><label>EPPO-Code der Kultur *</label><input id="e-eppo" maxlength="10" style="text-transform:uppercase"></div><div><label>Art der Anwendung</label><select id="e-apptype">' + opt(APPTYPES) + '</select></div></div>' +
			'<div class="fb-grid2"><div><label>BBCH-Stadium</label><input id="e-bbch" inputmode="numeric" maxlength="3"></div></div>' +
			'<div class="fb-ahint">Pflicht seit 1.1.2026: Zulassungsnummer und EPPO-Code. BBCH-Stadium nur, wenn das Mittel dafür Einschränkungen hat (z. B. Bienenschutz). Die Uhrzeit der Maßnahme ist bei allen Tätigkeiten optional. Der EPPO-Code wird aus der Kultur vorgeschlagen, bitte prüfen (<a href="https://gd.eppo.int" target="_blank" rel="noopener">gd.eppo.int</a>). Die Lage der Fläche wird automatisch gespeichert.</div></div></div>' +
			'<div class="fb-grid2 fb-mid"><div id="e-amtbox"><label>Menge</label><input id="e-amt" inputmode="decimal"><label>Einheit</label><select id="e-unit"></select></div>' +
			'<div id="e-devbox"><label>Gerät (optional)</label><select id="e-dev"><option value="">kein Gerät</option>' + dc.pairs.map(function (p) { return '<option value="pair:' + p.main.id + ':' + p.second.id + '">' + esc('Verschränkung: ' + p.second.name + ' + ' + p.main.name) + '</option>'; }).join('') + dc.singles.map(function (d) { return '<option value="' + d.id + '">' + esc(d.name + (d.linked_id ? ' (Verbindung fehlt)' : '')) + '</option>'; }).join('') + (isRecorder() || state.offline ? '' : '<option value="__new">Neues Gerät anlegen …</option>') + '</select>' +
			'<div id="e-dev2box" style="display:none"><label>Verbunden mit (z. B. Traktor)</label><select id="e-dev2"></select></div>' +
			'<div id="e-newdev" style="display:none"><label>Name des neuen Geräts</label><input id="e-devname"><label>Art</label><select id="e-devkind">' + opt(DKINDS) + '</select></div>' +
			'<label>Betriebsstunden</label><input id="e-hours" inputmode="decimal"></div></div>' +
			'</div><div class="fb-ecol fb-efull"><div id="e-optional"><div class="fb-grid2"><div><label>Kultur (leer = von Fläche)</label><input id="e-crop"></div><div><label id="e-reasonlbl">Grund</label><input id="e-reason"></div></div>' +
			'<div class="fb-grid2"><div><label>Anwender</label><input id="e-op"></div><div><label>Witterung</label><input id="e-wx"></div></div>' +
			'<label>Bemerkung</label><textarea id="e-notes" rows="2"></textarea></div><button class="fb-btn" id="e-save">Eintrag speichern</button></div></div></details>' : '';
		if (offlineNoToken) form = '<div class="fb-msg">Offline kannst du lesen, aber nicht erfassen. Zum Erfassen die App einrichten (Gerät verbinden).</div>';
		$('#fb-body').innerHTML = (state.offline ? '<div class="fb-msg">Offline: letzter Stand. Erfassen ist mit verbundenem Gerät möglich.</div>' : '') + form + '<p><small id="ef-count"></small></p><div style="overflow:auto"><table class="fb-table"><thead class="fb-fhead">' + efHead() + '</thead><tbody id="e-rows"></tbody></table></div>';
		if (isRecorder() && $('#e-new')) {
			var more = document.createElement('details');
			more.className = 'fb-acc';
			more.id = 'e-more';
			more.innerHTML = '<summary>Weitere Angaben (optional)</summary><div class="fb-accbody"></div>';
			var mb = more.querySelector('.fb-accbody');
			['e-devbox', 'e-optional'].forEach(function (id) { var el = $('#' + id); if (el) { mb.appendChild(el); } });
			var saveBtn = $('#e-save');
			if (saveBtn && saveBtn.parentNode) { saveBtn.parentNode.insertBefore(more, saveBtn); }
		}
		if (state.openEntry) {
			var ne = $('#e-new');
			if (ne) {
				ne.open = true;
				ne.scrollIntoView({ behavior: 'smooth', block: 'start' });
				var first = ne.querySelector('input,select');
				if (first) first.focus();
			}
		}
		state.openEntry = false;
		bindEfilter();
		entryRows();
		if (!w) return;
		var typ = $('#e-type');
		typ.onchange = function () {
			var c = CFG[typ.value] || {};
			$('#e-ps').style.display = c.prod ? '' : 'none';
			if (c.prod) $('#e-prodlbl').textContent = c.prod;
			$('#e-psx').style.display = c.ps ? '' : 'none';
			$('#e-psx2').style.display = c.ps ? '' : 'none';
			$('#e-amtbox').style.display = c.units && c.units.length ? '' : 'none';
			$('#e-unit').innerHTML = (c.units || []).map(function (u) { return '<option>' + esc(u) + '</option>'; }).join('');
			$('#e-reasonlbl').textContent = c.reason || 'Bemerkung';
			var pl = $('#e-prodlist'); pl.innerHTML = (c.procs ? c.procs.map(function (p) { return '<option value="' + esc(p) + '">'; }).join('') : knownProducts());
			$('#e-devkind').value = c.dev || 'sonstiges';
			assistLinks();
		};
		$('#e-dev').onchange = function () {
			var v = this.value;
			$('#e-newdev').style.display = v === '__new' ? '' : 'none';
			var box = $('#e-dev2box'), sel = $('#e-dev2');
			if (!v || v === '__new' || v.indexOf('pair:') === 0) { box.style.display = 'none'; return; }
			var d = state.devices.filter(function (x) { return String(x.id) === v; }, this)[0];
			if (!d) { box.style.display = 'none'; return; }
			var linked = deviceChoices().linked;
			var opts = state.devices.filter(function (x) { return x.id !== d.id && !linked[x.id]; });
			sel.innerHTML = '<option value="">kein zweites Gerät</option>' + opts.map(function (x) { return '<option value="' + x.id + '">' + esc(x.name) + '</option>'; }).join('');
			sel.value = '';
			box.style.display = opts.length ? '' : 'none';
		};
		typ.onchange();
		var locBtn = $('#e-loc');
		if (locBtn) locBtn.onclick = function () {
			var st = $('#e-loc-state');
			if (st) st.textContent = 'Standort wird gesucht …';
			captureHere(function (p) {
				state.capture = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
				if (st) st.textContent = 'Standort übernommen';
			}, function () { if (st) st.textContent = 'Standort nicht freigegeben oder Zeitüberschreitung'; });
		};
		var zettelBtn = $('#e-zettel');
		if (zettelBtn) zettelBtn.onclick = zettelDialog;
		var tEl = $('#e-time');
		if (tEl) {
			tEl.oninput = function () { tEl.dataset.auto = ''; };
			if (!state.corr && $('#e-date').value === today() && !tEl.value) { tEl.value = nowTime(); tEl.dataset.auto = '1'; }
		}
		var sug = function () {
			var ids = Array.prototype.map.call(root.querySelectorAll('.e-f:checked'), function (c) { return +c.value; }), c = $('#e-crop'), y = +($('#e-date').value || '').slice(0, 4);
			var pc = ids.length === 1 ? planCropForEntry(ids[0], y) : '';
			if (c.value === (c.dataset.sug || '')) c.value = '';
			c.dataset.sug = pc; c.placeholder = pc ? 'Plan ' + y + ': ' + pc : '';
			if (pc && !c.value) c.value = pc;
			eppoSuggest();
		};
		var eppoSuggest = function () {
			var el = $('#e-eppo'); if (!el) return;
			var crop = $('#e-crop').value;
			if (!crop) { var first = root.querySelector('.e-f:checked'); var fl = first && state.fields.filter(function (f) { return String(f.id) === first.value; })[0]; crop = fl ? fl.crop : ''; }
			var code = eppoFor(crop);
			var fc = root.querySelectorAll('.e-f:checked');
			if (fc.length === 1 && (!$('#e-crop').value || $('#e-crop').value === (($('#e-crop').dataset.sug) || ''))) {
				var pl = planForEntry(+fc[0].value, +($('#e-date').value || '').slice(0, 4));
				if (pl && pl.eppo_code) code = pl.eppo_code;
			}
			if (el.value === '' || el.value === (el.dataset.auto || '')) { el.value = code; el.dataset.auto = code; }
		};
		$('#e-crop').oninput = eppoSuggest;
		root.querySelectorAll('.e-f').forEach(function (b) { b.onchange = sug; });
		$('#e-date').onchange = function () {
			var t = $('#e-time');
			if (t && t.dataset.auto === '1' && $('#e-date').value < today()) { t.value = ''; t.dataset.auto = ''; }
			sug();
		};
		sug();
		$('#e-save').onclick = saveEntry;
	}

	/* ---------- Filter & Sortierung der Eintragsliste ---------- */
	var EF = { from: '', to: '', field: '', type: '', dev: '', crop: '', q: '', sort: 'date', dir: 'desc' };
	var efOpen = false;
	function sortIcon() {
		return '<svg class="fb-sorticon" viewBox="0 0 12 16" aria-hidden="true" focusable="false">' +
			'<path class="down" d="M3.5 2v10M1.5 10l2 2 2-2"/>' +
			'<path class="up" d="M8.5 14V4M6.5 6l2-2 2 2"/>' +
		'</svg>';
	}
	function ftIcon(k) {
		var p = k === 'filter' ? '<path d="M3 6h18M6 12h12M10 18h4"/>' : '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4.5-4.5"/>';
		return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + p + '</svg>';
	}
	function efHead() {
		var crops = {}; state.entries.forEach(function (e) { if (e.crop) crops[e.crop] = 1; });
		var sel = function (id, items) { return '<select id="' + id + '"><option value="">alle</option>' + items + '</select>'; };
		var th = function (key, label) {
			var on = EF.sort === key, dir = on ? EF.dir : '';
			return '<th class="fb-sort' + (on ? ' on ' + dir : '') + '" aria-sort="' + (on ? (EF.dir === 'asc' ? 'ascending' : 'descending') : 'none') + '"><button type="button" data-sort="' + key + '" title="Sortieren">' + label + sortIcon() + '</button></th>';
		};
		var tools = '<th class="fb-ftools"><button type="button" class="fb-ftool' + (efActive() ? ' on' : '') + '" id="ef-filter-toggle" aria-expanded="' + (efOpen ? 'true' : 'false') + '" aria-controls="ef-filters">Filter' + ftIcon('filter') + '</button><span class="fb-ftools-sep" aria-hidden="true"></span><button type="button" class="fb-ftool" id="ef-search">Suchen' + ftIcon('search') + '</button></th>';
		return '<tr>' + th('date', 'Durchgeführt') + th('field', 'Fläche') + th('type', 'Tätigkeit') + th('product', 'Mittel / Menge') + tools + '</tr>' +
			'<tr class="fb-filters" id="ef-filters"' + (efOpen ? '' : ' hidden') + '><th><input type="date" id="ef-from" title="Von"><input type="date" id="ef-to" title="Bis"><div class="fb-quick"><button type="button" data-q="year">Jahr</button><button type="button" data-q="30">30 Tage</button></div></th>' +
			'<th>' + sel('ef-field', state.fields.map(function (f) { return '<option value="' + f.id + '">' + esc(f.name) + '</option>'; }).join('')) + '</th>' +
			'<th>' + sel('ef-type', Object.keys(TYPES).map(function (k) { return '<option value="' + k + '">' + esc(TYPES[k]) + '</option>'; }).join('')) + '</th>' +
			'<th><input id="ef-q" type="search" placeholder="Suche (Mittel, Zul.-Nr., Bemerkung)">' + sel('ef-crop', Object.keys(crops).sort().map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('')).replace('alle', 'Kultur: alle') + sel('ef-dev', state.devices.map(function (d) { return '<option value="' + d.id + '">' + esc(d.name) + '</option>'; }).join('')).replace('alle', 'Gerät: alle') + '</th>' +
			'<th><button type="button" id="ef-reset" title="Filter zurücksetzen">Zurücksetzen</button><button type="button" id="ef-pdf" title="Gefilterte Liste als PDF">PDF</button></th></tr>';
	}
	function efActive() { return !!(EF.from || EF.to || EF.field || EF.type || EF.dev || EF.crop || EF.q); }
	function efFiltered() {
		var q = EF.q.toLowerCase();
		var r = state.entries.filter(function (e) {
			if (EF.from && e.entry_date < EF.from) return false;
			if (EF.to && e.entry_date > EF.to) return false;
			if (EF.field && String(e.field_id) !== EF.field) return false;
			if (EF.type && e.type !== EF.type) return false;
			if (EF.dev && String(e.device_id) !== EF.dev && String(e.device2_id) !== EF.dev) return false;
			if (EF.crop && e.crop !== EF.crop) return false;
			if (q && [e.product, e.reg_nr, e.notes, e.reason, e.crop].join(' ').toLowerCase().indexOf(q) < 0) return false;
			return true;
		});
		var key = { date: function (e) { return e.entry_date + ' ' + String(e.entry_time || ''); }, field: function (e) { return (e.field_name || '').toLowerCase(); }, type: function (e) { return (TYPES[e.type] || e.type).toLowerCase(); }, product: function (e) { return (e.product || '').toLowerCase(); } }[EF.sort] || function (e) { return e.entry_date; };
		var m = EF.dir === 'asc' ? 1 : -1;
		return r.sort(function (a, b) { var x = key(a), y = key(b); return x < y ? -m : x > y ? m : 0; });
	}
	function bindEfilter() {
		var map = { 'ef-from': 'from', 'ef-to': 'to', 'ef-field': 'field', 'ef-type': 'type', 'ef-dev': 'dev', 'ef-crop': 'crop', 'ef-q': 'q', 'ef-sort': 'sort', 'ef-dir': 'dir' };
		Object.keys(map).forEach(function (id) {
			var el = $('#' + id); if (!el) return;
			el.value = EF[map[id]];
			el.oninput = el.onchange = function () { EF[map[id]] = el.value; entryRows(); };
		});
		var ft = $('#ef-filter-toggle'), fr = $('#ef-filters');
		if (ft && fr) {
			ft.onclick = function () {
				efOpen = fr.hidden;
				fr.hidden = !efOpen;
				ft.setAttribute('aria-expanded', efOpen ? 'true' : 'false');
				if (efOpen) { var first = $('#ef-from'); if (first) first.focus(); }
			};
		}
		var fs = $('#ef-search');
		if (fs) fs.onclick = function () {
			efOpen = true;
			if (fr) fr.hidden = false;
			if (ft) ft.setAttribute('aria-expanded', 'true');
			var q = $('#ef-q');
			if (q) { q.scrollIntoView({ behavior: 'smooth', block: 'center' }); q.focus(); }
		};
		root.querySelectorAll('.fb-fhead [data-sort]').forEach(function (b) {
			b.onclick = function () {
				if (EF.sort === b.dataset.sort) EF.dir = EF.dir === 'asc' ? 'desc' : 'asc'; else { EF.sort = b.dataset.sort; EF.dir = EF.sort === 'date' ? 'desc' : 'asc'; }
				$('.fb-fhead').innerHTML = efHead(); bindEfilter(); entryRows();
			};
		});
		root.querySelectorAll('.fb-fhead [data-q]').forEach(function (b) {
			b.onclick = function () {
				var t = today();
				EF.to = t;
				EF.from = b.dataset.q === 'year' ? t.slice(0, 4) + '-01-01' : new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
				$('#ef-from').value = EF.from; $('#ef-to').value = EF.to; entryRows();
			};
		});
		$('#ef-reset').onclick = function () { EF = { from: '', to: '', field: '', type: '', dev: '', crop: '', q: '', sort: 'date', dir: 'desc' }; $('.fb-fhead').innerHTML = efHead(); bindEfilter(); entryRows(); };
		$('#ef-pdf').onclick = function () { openPdf({ from: EF.from, to: EF.to, field_id: EF.field, type: EF.type, device_id: EF.dev, crop: EF.crop, q: EF.q }, null, this); };
	}
	function openPdf(p, sub, btn) {
		if (state.offline || !navigator.onLine) { msg('PDF und CSV sind offline nicht verfügbar. Bitte später mit Verbindung erneut öffnen.', true); return; }
		var q = Object.keys(p).map(function (k) { return k + '=' + encodeURIComponent(p[k] || ''); });
		q.push('_wpnonce=' + encodeURIComponent(C.nonce));
		var h = window.FeldbuchBusy ? window.FeldbuchBusy.begin({ button: btn || null, long: true, text: 'Einen Moment …' }) : null;
		var w = window.open(C.rest + '/farms/' + state.farm.id + '/' + (sub || 'pdf') + '?' + q.join('&'), '_blank');
		if (!w) { msg('Bitte Pop-ups für diese Seite erlauben, damit der Export geöffnet werden kann.', true); }
		setTimeout(function () { if (h) { h.end(); } }, 600);
	}
	function entryRows() {
		var list = efFiltered(), tb = $('#e-rows'); if (!tb) return;
		var ft = $('#ef-filter-toggle'); if (ft) ft.classList.toggle('on', efActive());
		var byId = {}, newer = {};
		state.entries.forEach(function (x) { byId[x.id] = x; if (x.corrects_id) newer[x.corrects_id] = x; });
		var w = canWrite() && !state.offline, own = state.farm.role === 'owner' && !state.offline;
		var btn = 'style="margin:3px 4px 0 0;padding:5px 10px;font-size:.85rem"';
		var pend = state.pending.filter(function (it) {
			var b = it.body || {}, fid = (b.field_ids || [])[0];
			if (EF.from && it.entry_date < EF.from) return false;
			if (EF.to && it.entry_date > EF.to) return false;
			if (EF.field && String(fid) !== EF.field) return false;
			if (EF.type && it.type !== EF.type) return false;
			if (EF.dev && String(b.device_id) !== EF.dev && String(b.device2_id) !== EF.dev) return false;
			if (EF.crop && b.crop !== EF.crop) return false;
			if (EF.q && [b.product, b.reg_nr, b.notes, b.reason, b.crop].join(' ').toLowerCase().indexOf(EF.q.toLowerCase()) < 0) return false;
			return true;
		});
		var pendHtml = pend.map(function (it) {
			var b = it.body || {};
			return '<tr class="fb-pending"><td>' + fmtDate(it.entry_date) + (b.entry_time ? '<br><small>' + esc(b.entry_time) + ' Uhr</small>' : '') + '<br><small>wartet auf Verbindung</small></td><td>' + esc(it.field_name) + '</td><td>' + esc(TYPES[it.type] || it.type) + '</td><td>' + esc(b.product || '') + (it.error ? '<br><small class="fb-aerr">' + esc(it.error) + '</small>' : '') + '</td><td>' + chip('offline erfasst', 'warn') + '</td></tr>';
		}).join('');
		tb.innerHTML = pendHtml + list.map(function (e) {
			var voided = !!e.voided_at, meta = [];
			if (e.eppo_code) meta.push('EPPO ' + e.eppo_code);
			if (e.bbch) meta.push('BBCH ' + e.bbch);
			if (e.app_type) meta.push(APPTYPES[e.app_type] || e.app_type);
			var state_ = '';
			if (voided) {
				var nw = newer[e.id];
				state_ = '<br>' + chip(e.superseded_by ? 'berichtigt' : 'storniert', 'warn') + '<small> ' + fmtDate(String(e.voided_at).slice(0, 10)) + (e.voided_by ? ' · ' + esc(e.voided_by) : '') + (e.superseded_by ? ' · ersetzt durch ' + (nw ? 'Eintrag vom ' + fmtDate(nw.entry_date) : 'neueren Eintrag') : '') + '</small>';
			}
			if (e.corrects_id) { var old = byId[e.corrects_id]; state_ += '<br><small>Berichtigung zu ' + (old ? 'Eintrag vom ' + fmtDate(old.entry_date) : 'früherem Eintrag') + '</small>'; }
			var b = '';
			if (w && !e.superseded_by) b += '<button class="fb-btn sec e-corr" ' + btn + ' data-id="' + e.id + '">' + (voided ? 'Berichtigung hinzufügen' : 'Berichtigen') + '</button>';
			if (own && !voided) b += '<button class="fb-btn del e-void" ' + btn + ' data-id="' + e.id + '">' + fbIcon('trash') + '<span>Löschen</span></button>';
			if (own && voided && !e.superseded_by) b += '<button class="fb-btn sec e-unvoid" ' + btn + ' data-id="' + e.id + '">Entlöschen</button>';
			var recv = e.received_display || (e.created_at ? String(e.created_at).slice(0, 16) : '');
			var recvBy = e.creator_name || e.user_name || '';
			var recvTitle = 'Erfasst am/um (ISO): ' + (e.received_at || 'nicht eindeutig') + (C.timeZone ? ' · Zeitzone ' + C.timeZone : '');
			var recvLine = /^nicht erfasst/.test(recv) ? recv : 'erfasst ' + recv;
			return '<tr' + (voided ? ' class="fb-void"' : '') + '><td>' + fmtDate(e.entry_date) + (e.entry_time ? '<br><small>' + esc(e.entry_time) + ' Uhr</small>' : '') + '<br><small title="' + esc(recvTitle) + '">' + esc(recvLine) + (recvBy ? ' · ' + esc(recvBy) : '') + '</small>' + (e.captured_display ? '<br><small>am Gerät erfasst ' + esc(e.captured_display) + '</small>' : '') + (e.nachtraeglich ? '<br><span title="' + esc(e.late_note || '') + '">' + chip('nachträglich erfasst', 'warn') + '</span>' : '') + '</td><td>' + esc(e.field_name) + '</td><td>' + esc(TYPES[e.type] || e.type) + state_ + '</td><td>' + esc(e.product) + (e.reg_nr ? ' <small>(' + esc(e.reg_nr) + ')</small>' : '') + (meta.length ? '<br><small>' + esc(meta.join(' · ')) + '</small>' : '') + (e.device_name ? '<br><small>Gerät: ' + esc(e.device_name) + (e.device2_name ? ' + ' + esc(e.device2_name) : '') + (e.hours ? ' · ' + fmtNum(e.hours, 2) + ' h' : '') + '</small>' : '') + (e.amount_per_ha ? '<br><small>' + fmtNum(e.amount_per_ha) + ' ' + esc(e.unit) + ' · gesamt ' + fmtNum(e.total_amount) + '</small>' : '') + (e.reason ? '<br><small>' + esc(e.reason) + '</small>' : '') + '</td><td>' + b + '</td></tr>';
		}).join('') || '<tr><td colspan="5">' + (state.entries.length ? 'Keine Einträge für diese Filter.' : 'Noch keine Einträge.') + '</td></tr>';
		var c = $('#ef-count'); if (c) c.textContent = '· ' + (list.length + pend.length) + (list.length === state.entries.length ? '' : ' von ' + state.entries.length) + ' Einträge' + (pend.length ? ' (' + pend.length + ' warten)' : '');
		var find = function (b) { return state.entries.filter(function (x) { return String(x.id) === b.dataset.id; })[0]; };
		tb.querySelectorAll('.e-void').forEach(function (b) { b.onclick = function () { if (confirm('Eintrag ausgrauen? Er wird nicht gelöscht, bleibt sichtbar und kann mit „Entlöschen“ wieder eingeblendet werden.')) api('/farms/' + state.farm.id + '/entries/' + b.dataset.id + '/void', { method: 'POST' }).then(load).catch(function (e) { msg(e.message, true); }); }; });
		tb.querySelectorAll('.e-unvoid').forEach(function (b) { b.onclick = function () { api('/farms/' + state.farm.id + '/entries/' + b.dataset.id + '/unvoid', { method: 'POST' }).then(load).catch(function (e) { msg(e.message, true); }); }; });
		tb.querySelectorAll('.e-corr').forEach(function (b) { b.onclick = function () { startCorrection(find(b)); }; });
	}

	/* Berichtigung: Formular mit den Werten des alten Eintrags vorbefüllen. Der alte Eintrag wird nach dem Speichern automatisch ausgegraut. */
	function startCorrection(e) {
		if (!e || !$('#e-new')) return;
		$('#e-new').open = true;
		var typ = $('#e-type'); typ.value = e.type; typ.onchange();
		$('#e-date').value = e.entry_date;
		root.querySelectorAll('.e-f').forEach(function (c) { c.checked = +c.value === e.field_id; });
		var set = function (id, v) { var el = $('#' + id); if (el) el.value = v == null ? '' : v; };
		set('e-product', e.product); set('e-reg', e.reg_nr); set('e-wait', e.waiting_days);
		if ($('#e-amtbox').style.display !== 'none') { set('e-amt', e.amount_per_ha); if (e.unit) set('e-unit', e.unit); }
		set('e-crop', e.crop); set('e-reason', e.reason); set('e-op', e.operator); set('e-wx', e.weather); set('e-notes', e.notes); set('e-hours', e.hours);
		set('e-eppo', e.eppo_code); set('e-bbch', e.bbch); set('e-time', e.entry_time); var te = $('#e-time'); if (te) te.dataset.auto = ''; if (e.app_type) set('e-apptype', e.app_type);
		if (e.device_id) setEntryDevices(e.device_id, e.device2_id);
		state.corr = e;
		var bn = $('#e-corr');
		bn.style.display = ''; bn.innerHTML = 'Berichtigung zu Eintrag vom ' + esc(fmtDate(e.entry_date)) + ' (' + esc(e.field_name) + (e.product ? ', ' + esc(e.product) : '') + '). Nach dem Speichern wird der alte Eintrag ausgegraut. <a href="#" id="e-corr-x">Abbrechen</a>';
		$('#e-corr-x').onclick = function (ev) { ev.preventDefault(); state.corr = null; bn.style.display = 'none'; };
		$('#e-new').scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	/* ---------- Assistenten im Eintragsformular (erweiterbar: weitere Einträge in ASSISTANTS) ---------- */
	var ASSISTANTS = [
		{ id: 'psm', label: 'Mittel im Register suchen', types: ['pflanzenschutz'], when: function () { return (state.settings.country || 'AT') === 'AT'; }, open: assistPsm }
	];
	function assistLinks() {
		var box = $('#e-assist'); if (!box) return;
		var t = $('#e-type').value;
		if (state.offline || !navigator.onLine) {
			box.innerHTML = '<span class="fb-ahint">Register offline nicht verfügbar. Produkt und Zulassungsnummer von Hand eintragen.</span>';
			return;
		}
		var list = ASSISTANTS.filter(function (a) { return a.types.indexOf(t) >= 0 && a.when(); });
		box.innerHTML = list.map(function (a) { return '<a href="#" class="fb-alink" data-a="' + a.id + '">✦ ' + esc(a.label) + '</a>'; }).join(' ');
		box.querySelectorAll('.fb-alink').forEach(function (l) {
			l.onclick = function (ev) {
				ev.preventDefault();
				var a = ASSISTANTS.filter(function (x) { return x.id === l.dataset.a; })[0];
				var m = document.createElement('div'); m.className = 'fb-modal';
				m.innerHTML = '<div class="fb-mbox" role="dialog" aria-modal="true"><button type="button" class="fb-mclose" aria-label="Schließen">×</button><div class="fb-mbody"></div></div>';
				root.appendChild(m);
				var onkey = function (e) { if (e.key === 'Escape') close(); };
				var close = function () { document.removeEventListener('keydown', onkey); if (m.parentNode) m.parentNode.removeChild(m); };
				document.addEventListener('keydown', onkey);
				m.onclick = function (e) { if (e.target === m) close(); };
				m.querySelector('.fb-mclose').onclick = close;
				a.open(m.querySelector('.fb-mbody'), close);
			};
		});
	}
	/* Lokale Texterkennung (Tesseract im Browser, Foto verlässt das Gerät nicht); wird erst bei Bedarf geladen (ca. 5 MB). */
	var ocrWorker = null;
	function loadScript(src) {
		return new Promise(function (ok, fail) { var t = document.createElement('script'); t.src = src; t.onload = ok; t.onerror = function () { fail(new Error('Texterkennung konnte nicht geladen werden.')); }; document.head.appendChild(t); });
	}
	function getOcr(onStatus) {
		if (ocrWorker) return ocrWorker;
		var u = FELDBUCH.ocr;
		ocrWorker = (window.Tesseract ? Promise.resolve() : loadScript(u + 'tesseract.min.js')).then(function () {
			onStatus('Texterkennung wird geladen (einmalig, ca. 5 MB) …');
			return window.Tesseract.createWorker('deu', 1, { workerPath: u + 'worker.min.js', corePath: u + 'tesseract-core-simd-lstm.wasm.js', langPath: u, workerBlobURL: false, gzip: true });
		});
		ocrWorker.catch(function () { ocrWorker = null; });
		return ocrWorker;
	}
	function shrinkImage(file) {
		return new Promise(function (ok, fail) {
			var img = new Image(), url = URL.createObjectURL(file);
			img.onload = function () {
				var k = Math.min(1, 2000 / Math.max(img.width, img.height)), c = document.createElement('canvas');
				c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
				c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
				c.toBlob(function (b) { ok(b); }, 'image/jpeg', 0.9);
			};
			img.onerror = function () { URL.revokeObjectURL(url); fail(new Error('Das Bild konnte nicht gelesen werden.')); };
			img.src = url;
		});
	}
	/* Aus dem erkannten Text nur Zulassungsnummern (z. B. 4183-0) und mögliche Handelsnamen herausholen. */
	function labelHints(text) {
		var regs = [], names = [], m, re = /(\d{3,5})\s*[-–—]\s*(\d{1,2})(?!\d)/g;
		while ((m = re.exec(text)) && regs.length < 4) { var r = m[1] + '-' + m[2]; if (regs.indexOf(r) < 0) regs.push(r); }
		text.split(/\r?\n/).forEach(function (l) {
			l = l.replace(/[^A-Za-zÄÖÜäöüß0-9 \-]/g, ' ').replace(/\s+/g, ' ').trim();
			if (l.length >= 4 && l.length <= 30 && /[A-Za-zÄÖÜäöü]{4}/.test(l) && !/^\d+$/.test(l) && names.length < 3 && names.indexOf(l) < 0) names.push(l);
		});
		return { regs: regs, names: names };
	}

	        /* ---------- Zettel lesen: gedruckten Text lokal erkennen und das Formular vorbefüllen ---------- */
        function pad2(n) { return (n < 10 ? '0' : '') + n; }
        function normText(s) {
                return String(s == null ? '' : s).toLowerCase()
                        .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
                        .replace(/[^a-z0-9]+/g, ' ').trim();
        }
        function parseZettelDate(text) {
                var m = text.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/), d, mo, y, t;
                if (m) {
                        d = +m[1]; mo = +m[2]; y = +m[3]; t = new Date(y, mo - 1, d);
                        if (t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === d) { return { value: y + '-' + pad2(mo) + '-' + pad2(d), sure: true }; }
                }
                m = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
                if (m) {
                        y = +m[1]; mo = +m[2]; d = +m[3]; t = new Date(y, mo - 1, d);
                        if (t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === d) { return { value: y + '-' + pad2(mo) + '-' + pad2(d), sure: true }; }
                }
                m = text.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{2})\b/);
                if (m) {
                        d = +m[1]; mo = +m[2]; y = +m[3] < 70 ? 2000 + +m[3] : 1900 + +m[3]; t = new Date(y, mo - 1, d);
                        if (t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === d) { return { value: y + '-' + pad2(mo) + '-' + pad2(d), sure: false }; }
                }
                return null;
        }
        function parseZettelAmount(text) {
                /* Tesseract liest das kleine l gern als I, 1 oder |. */
                var t = text.replace(/\|/g, '/').replace(/([Il1])\s*\/\s*ha\b/g, 'l/ha');
                var m = t.match(/(\d{1,4}(?:[.,]\d{1,3})?)\s*(ml|kg|g|l|lt|liter)\s*(?:\/|pro|je)\s*ha\b/i);
                if (!m) { return null; }
                var u = m[2].toLowerCase();
                return { value: m[1].replace(',', '.'), unit: u === 'kg' ? 'kg/ha' : (u === 'g' ? 'g/ha' : (u === 'ml' ? 'ml/ha' : 'l/ha')), sure: false };
        }
        function parseZettelReg(text) {
                var m = text.match(/(\d{3,5})\s*[-–—]\s*(\d{1,2})(?!\d)/);
                return m ? { value: m[1] + '-' + m[2], sure: true } : null;
        }
        /* Zwei Schreibweisen: mit ae/oe/ue und ohne, damit OCR-Reste wie "Sud" für "Süd" zählen. */
        function zettelVariants(s) {
                var a = normText(s);
                return [a, a.replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')];
        }
        function zettelClose(a, b) {
                if (a === b) { return true; }
                if (a.length >= 4 && b.length >= 4 && (a.indexOf(b) === 0 || b.indexOf(a) === 0)) { return true; }
                if (Math.abs(a.length - b.length) > 1 || a.length < 5) { return false; }
                var i = 0, j = 0, diff = 0;
                while (i < a.length && j < b.length) {
                        if (a[i] === b[j]) { i++; j++; continue; }
                        if (++diff > 1) { return false; }
                        if (a.length > b.length) { i++; } else if (b.length > a.length) { j++; } else { i++; j++; }
                }
                return diff + (a.length - i) + (b.length - j) <= 1;
        }
        /* Bestes bekanntes Wort im Text: ganze Treffer schlagen Teiltreffer, mindestens 70 % der Wörter müssen vorkommen. */
        function zettelPick(text, cands) {
                var toks = (' ' + normText(text) + ' ').split(' ').filter(Boolean), best = null;
                cands.forEach(function (c) {
                        var v = c.value || c;
                        if (normText(v).length < 3) { return; }
                        var score = 0;
                        zettelVariants(v).forEach(function (n) {
                                var parts = n.split(' ').filter(Boolean), hit = 0;
                                parts.forEach(function (k) {
                                        if (toks.some(function (x) { return zettelClose(x, k); })) { hit++; }
                                });
                                var sc = parts.length ? hit / parts.length : 0;
                                if (toks.join(' ').indexOf(' ' + n + ' ') >= 0) { sc = Math.max(sc, 0.95); }
                                score = Math.max(score, sc);
                        });
                        if (score >= 0.7 && (!best || score > best.score)) { best = { value: v, score: score, cand: c }; }
                });
                return best;
        }
        function parseZettel(text) {
                var plist = [], dl = $('#e-prodlist');
                if (dl) { Array.prototype.forEach.call(dl.options, function (o) { if (o.value) { plist.push({ value: o.value }); } }); }
                state.entries.forEach(function (e) { if (e.product && !plist.some(function (x) { return x.value === e.product; })) { plist.push({ value: e.product }); } });
                var fp = zettelPick(text, state.fields.map(function (f) { return { value: f.name, field: f }; }));
                return {
                        date: parseZettelDate(text),
                        amount: parseZettelAmount(text),
                        reg: parseZettelReg(text),
                        product: zettelPick(text, plist),
                        field: fp ? { id: fp.cand.field.id, name: fp.cand.field.name, crop: fp.cand.field.crop || '', score: fp.score } : null
                };
        }
        function zettelMark(el, unsure) { if (el) { el.classList.toggle('fb-check', !!unsure); } }
        /* Füllt nur Felder; gespeichert wird erst mit "Eintrag speichern". */
        function zettelApply(p) {
                var done = [], unsure = [];
                if (p.date) {
                        $('#e-date').value = p.date.value;
                        zettelMark($('#e-date'), !p.date.sure);
                        done.push('Datum ' + fmtDate(p.date.value));
                        if (!p.date.sure) { unsure.push('Datum'); }
                }
                if (p.product) {
                        var pr = $('#e-product');
                        pr.value = p.product.value;
                        pr.dispatchEvent(new Event('input', { bubbles: true }));
                        zettelMark(pr, p.product.score < 0.95);
                        done.push('Mittel ' + p.product.value);
                        if (p.product.score < 0.95) { unsure.push('Mittel'); }
                }
                if (p.reg) { $('#e-reg').value = p.reg.value; done.push('Zul.-Nr. ' + p.reg.value); }
                if (p.amount && $('#e-amtbox').style.display !== 'none') {
                        var uo = Array.prototype.filter.call($('#e-unit').options, function (o) { return o.value.toLowerCase() === p.amount.unit.toLowerCase(); })[0];
                        $('#e-amt').value = p.amount.value.replace('.', ',');
                        if (uo) { $('#e-unit').value = uo.value; }
                        zettelMark($('#e-amt'), true);
                        zettelMark($('#e-unit'), !uo);
                        done.push('Menge ' + p.amount.value.replace('.', ',') + ' ' + (uo ? uo.value : p.amount.unit));
                        unsure.push('Menge');
                }
                if (p.field) {
                        root.querySelectorAll('.e-f').forEach(function (c) { c.checked = String(c.value) === String(p.field.id); });
                        if (p.field.crop) { $('#e-crop').value = p.field.crop; zettelMark($('#e-crop'), true); }
                        done.push('Fläche ' + p.field.name);
                        if (p.field.score < 0.95) { unsure.push('Fläche'); }
                }
                if (!done.length) { return false; }
                msg('Aus dem Zettel übernommen: ' + done.join(', ') + '. Bitte prüfen und dann speichern.' + (unsure.length ? ' Markiert: ' + unsure.join(', ') + '.' : ''));
                return true;
        }
        function zettelResult(text, res, st, close) {
                var p = parseZettel(text), rows = [];
                function row(label, val, unsure) {
                        rows.push('<li>' + esc(label) + ': <span class="fb-zval">' + (val ? esc(val) : 'nicht erkannt') + '</span>' + (unsure ? ' ' + chip('bitte prüfen', 'warn') : '') + '</li>');
                }
                row('Datum', p.date ? fmtDate(p.date.value) : '', p.date && !p.date.sure);
                row('Mittel', p.product ? p.product.value : '', p.product && p.product.score < 0.95);
                row('Zulassungsnummer', p.reg ? p.reg.value : '');
                row('Menge', p.amount ? p.amount.value.replace('.', ',') + ' ' + p.amount.unit : '', !!p.amount);
                row('Fläche', p.field ? p.field.name : '', p.field && p.field.score < 0.95);
                var any = !!(p.date || p.product || p.reg || p.amount || p.field);
                res.innerHTML = '<ul class="fb-zlist">' + rows.join('') + '</ul>' +
                        '<details><summary>Erkannter Text</summary><div class="fb-ztext">' + esc(text.trim()) + '</div></details>' +
                        '<div class="fb-zactions"><button type="button" class="fb-btn" id="zt-apply"' + (any ? '' : ' disabled') + '>' + (any ? 'Übernehmen' : 'Nichts erkannt') + '</button> <button type="button" class="fb-btn sec" id="zt-again">Anderes Foto</button></div>' +
                        '<p class="fb-ahint">Nichts wird gespeichert. „Übernehmen“ füllt nur das Formular, gespeichert wird erst mit „Eintrag speichern“. Handschrift wird nicht erkannt.</p>';
                $('#zt-apply').onclick = function () {
                        if (zettelApply(p)) { close(); } else { st.textContent = 'Es konnte nichts übernommen werden.'; }
                };
                $('#zt-again').onclick = function () { res.innerHTML = ''; $('#zt-prev').innerHTML = ''; $('#zt-file').click(); };
        }
        function zettelDialog() {
                var m = document.createElement('div'), objUrl = '';
                m.className = 'fb-modal';
                m.innerHTML = '<div class="fb-mbox" role="dialog" aria-modal="true" aria-labelledby="zt-title">' +
                        '<button type="button" class="fb-mclose" aria-label="Schließen">×</button>' +
                        '<div class="fb-mbody">' +
                        '<h3 class="fb-mtitle" id="zt-title">Zettel lesen</h3>' +
                        '<p class="fb-ahint">Gedruckter Text, zum Beispiel ein Lieferschein oder eine Notiz. Das Foto bleibt auf dem Gerät und wird nach dem Übernehmen verworfen. Handschrift wird nicht erkannt.</p>' +
                        '<label class="fb-btn sec fb-photo" title="Das Foto wird nur auf deinem Gerät ausgewertet">Foto aufnehmen oder wählen<input type="file" id="zt-file" accept="image/*" capture="environment" hidden></label>' +
                        '<div id="zt-prev" class="fb-zprev"></div>' +
                        '<div id="zt-status" class="fb-ahint" role="status"></div>' +
                        '<div id="zt-res"></div>' +
                        '<p class="fb-ahint" id="zt-off">Für Offline: Texterkennung einmal laden (ca. 5 MB). <button type="button" class="fb-btn sec" id="zt-load">Jetzt laden</button></p>' +
                        '</div></div>';
                root.appendChild(m);
                var onkey = function (e) { if (e.key === 'Escape') { close(); } };
                function close() {
                        document.removeEventListener('keydown', onkey);
                        if (objUrl) { URL.revokeObjectURL(objUrl); }
                        if (m.parentNode) { m.parentNode.removeChild(m); }
                }
                document.addEventListener('keydown', onkey);
                m.onclick = function (e) { if (e.target === m) { close(); } };
                m.querySelector('.fb-mclose').onclick = close;

                $('#zt-load').onclick = function () {
                        var b = this, st = $('#zt-status'), u = FELDBUCH.ocr;
                        var files = ['tesseract.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'deu.traineddata.gz'];
                        b.disabled = true;
                        b.textContent = 'Lädt …';
                        files.reduce(function (pr, f) {
                                return pr.then(function () { st.textContent = 'Lade ' + f + ' …'; return fetch(u + f, { cache: 'reload' }).then(function (r) { if (!r.ok) { throw new Error('Laden fehlgeschlagen: ' + f); } }); });
                        }, Promise.resolve()).then(function () { st.textContent = 'Texterkennung ist jetzt offline verfügbar.'; b.textContent = 'Geladen'; })
                                .catch(function (e) { st.textContent = e.message; b.disabled = false; b.textContent = 'Jetzt laden'; });
                };

                $('#zt-file').onchange = function () {
                        var file = this.files && this.files[0]; if (!file) { return; }
                        var prev = $('#zt-prev'), st = $('#zt-status'), res = $('#zt-res');
                        res.innerHTML = '';
                        if (objUrl) { URL.revokeObjectURL(objUrl); }
                        objUrl = URL.createObjectURL(file);
                        prev.innerHTML = '<img alt="Vorschau des Fotos" src="' + objUrl + '">';
                        st.textContent = 'Foto wird vorbereitet …';
                        var cancelled = false;
                        var h = window.FeldbuchBusy ? window.FeldbuchBusy.begin({ long: true, text: 'Zettel wird gelesen …', onCancel: function () { cancelled = true; st.textContent = 'Abgebrochen.'; } }) : null;
                        var chain = shrinkImage(file).then(function (blob) {
                                return getOcr(function (t) { st.textContent = t; }).then(function (w) { st.textContent = 'Text wird gelesen …'; return w.recognize(blob); });
                        }).then(function (out) {
                                if (cancelled) { return; }
                                var text = (out.data && out.data.text) || '';
                                if (!text.trim()) { st.textContent = 'Kein Text erkannt. Bitte näher, gerade und mit gutem Licht fotografieren.'; return; }
                                st.textContent = '';
                                zettelResult(text, res, st, close);
                        });
                        Promise.race([chain, new Promise(function (_, fail) { setTimeout(function () { fail(new Error('Die Texterkennung dauert zu lange. Bitte erneut versuchen.')); }, 120000); })])
                                .then(function () { if (h) { h.end(); } }, function (e) { if (h) { h.end(); } if (!cancelled) { st.textContent = e.message || 'Die Texterkennung ist fehlgeschlagen.'; } });
                };
        }

        function assistPsm(p, close) {
		var base = '/farms/' + state.farm.id + '/psm/';
		var fids = Array.prototype.map.call(root.querySelectorAll('.e-f:checked'), function (c) { return +c.value; });
		var isBio = function (f) { return f.organic && f.organic !== 'konv'; };
		var sel = state.fields.filter(function (f) { return fids.indexOf(f.id) >= 0; });
		var why = sel.some(isBio) ? 'Fläche ist Bio/Umstellung' : (!sel.length && state.fields.some(isBio) ? 'Betrieb hat Bio-Flächen' : '');
		var bioFld = !!why;
		p.innerHTML = '<div class="fb-apanel"><h3 class="fb-mtitle">Zugelassenes Mittel finden</h3><p class="fb-ahint">Fragt das Pflanzenschutzmittel-Register des BAES ab. Namen bitte aus der Vorschlagsliste wählen.</p>' +
			'<div class="fb-grid2"><div><label>Kultur</label><input id="as-crop" list="as-crops" autocomplete="off" placeholder="z. B. Wein, Kartoffel"><datalist id="as-crops"></datalist></div>' +
			'<div><label>Schädling / Krankheit / Unkraut (optional)</label><input id="as-pest" list="as-pests" autocomplete="off" placeholder="z. B. Mehltau"><datalist id="as-pests"></datalist></div></div>' +
			'<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="as-bio" style="width:auto"' + (bioFld ? ' checked' : '') + '> nur Bio-Produkte laut BAES' + (bioFld ? ' <small>(voreingestellt: ' + esc(why) + '; Haken entfernen zum Abschalten)</small>' : '') + '</label>' +
			'<button type="button" class="fb-btn sec" id="as-go">Mittel suchen</button> <label class="fb-btn sec fb-photo" title="Das Foto wird nur auf deinem Gerät ausgewertet">Etikett fotografieren<input type="file" id="as-photo" accept="image/*" capture="environment" hidden></label>' +
			'<div id="as-ocr" class="fb-ahint"></div><div id="as-res"></div></div>';
		function sugg(inp, list, type) {
			var t; inp.oninput = function () {
				clearTimeout(t); var q = inp.value.trim(); if (q.length < 2) return;
				t = setTimeout(function () { api(base + 'suggest?type=' + type + '&q=' + encodeURIComponent(q)).then(function (r) { list.innerHTML = r.items.map(function (i) { return '<option value="' + esc(i) + '">'; }).join(''); }).catch(function () {}); }, 300);
			};
		}
		sugg($('#as-crop'), $('#as-crops'), 'crop'); sugg($('#as-pest'), $('#as-pests'), 'pest');
		var cur = $('#e-crop').value; if (cur) { $('#as-crop').value = cur; $('#as-crop').oninput(); }
		var res = $('#as-res');

		/* Mittel in das Eintragsformular übernehmen (Wartefrist und Menge nur mit Kultur). */
		function pick(m, crop, pest, b) {
			if (b) { b.disabled = true; b.textContent = '…'; }
			var go = crop ? api(base + 'detail?reg=' + encodeURIComponent(m.reg_nr) + '&crop=' + encodeURIComponent(crop) + '&pest=' + encodeURIComponent(pest)) : Promise.resolve(null);
			go.then(function (d) {
				$('#e-product').value = m.name; $('#e-reg').value = m.reg_nr;
				var note = [], filled = false;
				if (d) {
					if (d.wait_days !== null && d.wait_days !== undefined) $('#e-wait').value = d.wait_days;
					if (pest && !$('#e-reason').value) $('#e-reason').value = pest;
					if (!$('#e-crop').value) $('#e-crop').value = crop;
					if (d.rate_amount !== null && d.rate_amount !== undefined && d.rate_unit) {
						var uo = Array.prototype.filter.call($('#e-unit').options, function (o) { return o.value.toLowerCase() === d.rate_unit.toLowerCase(); })[0];
						if (uo && $('#e-amtbox').style.display !== 'none') { $('#e-unit').value = uo.value; $('#e-amt').value = String(d.rate_amount); filled = true; }
					}
				}
				note.push(esc(m.name) + ' übernommen (Zul.-Nr. ' + esc(m.reg_nr) + ').');
				if (!d) note.push('Für Wartefrist und Aufwandmenge im Assistenten zuerst die Kultur wählen und das Mittel suchen.');
				else note.push(d.wait_days != null ? 'Wartefrist ' + d.wait_days + ' Tage.' : 'Keine Wartefrist im Register gefunden – bitte Etikett prüfen.');
				if (d && d.rate) note.push('Aufwandmenge laut Register: ' + esc(d.rate) + (d.water ? ', Wasser ' + esc(d.water) : '') + (filled ? ' – Menge als Vorschlag eingetragen, bitte prüfen.' : ' – bitte selbst eintragen.'));
				if (d && d.conditions && d.conditions.length) note.push('Auflage: ' + esc(d.conditions.join(' · ')));
				var ph = $('#e-pshint'); if (ph) ph.innerHTML = note.join(' ');
				close();
			}).catch(function (e) { if (b) { b.disabled = false; b.textContent = 'Übernehmen'; } msg(e.message, true); });
		}
		function showResults(r, heading, crop, pest) {
			var stand = String(r.at || '').replace(/^(\d+)-(\d+)-(\d+) (\d+:\d+).*$/, '$3.$2.$1 $4 Uhr');
			var h = '<p><strong>' + heading + ' (Stand ' + esc(stand) + '):</strong></p>';
			if (!r.items.length) h += '<p>Keine freigegebenen Mittel gefunden. Prüfe die Schreibweise oder lass den Schädling weg.</p>';
			else h += '<ul class="fb-alist">' + r.items.map(function (m, i) {
				return '<li><div><strong>' + esc(m.name) + '</strong> <small>Zul.-Nr. ' + esc(m.reg_nr) + (m.actives.length ? ' · ' + esc(m.actives.join(', ')) : '') + (m.expiry ? ' · bis ' + esc(m.expiry) : '') + '</small>' + (m.bio ? ' ' + chip('Bio-Produkt laut BAES', 'good') : '') + '</div><button type="button" class="fb-btn sec" data-i="' + i + '">Übernehmen</button></li>';
			}).join('') + '</ul>' + (r.total > r.items.length ? '<p><small>' + r.total + ' Treffer, die ersten ' + r.items.length + ' werden angezeigt. Bitte Suche einschränken.</small></p>' : '');
			h += '<p class="fb-ahint">Quelle: <a href="' + esc(r.register) + '" target="_blank" rel="noopener">' + esc(r.source) + '</a>. Maßgeblich sind Etikett und Register, bitte dort die Anwendung prüfen.</p>';
			res.innerHTML = h;
			res.querySelectorAll('button[data-i]').forEach(function (b) { b.onclick = function () { pick(r.items[+b.dataset.i], crop, pest, b); }; });
		}
		$('#as-go').onclick = function () {
			var crop = $('#as-crop').value.trim(), pest = $('#as-pest').value.trim();
			if (!crop) { res.innerHTML = '<p class="fb-aerr">Bitte eine Kultur wählen.</p>'; return; }
			res.innerHTML = '<p>Abfrage läuft …</p>';
			api(base + 'search', { method: 'POST', body: { crop: crop, pest: pest, bio: $('#as-bio').checked }, busy: { button: this, text: 'Suche …' } })
				.then(function (r) { showResults(r, 'Laut BAES sind für ' + esc(crop) + (pest ? ' und ' + esc(pest) : '') + ' freigegeben', crop, pest); })
				.catch(function (e) { res.innerHTML = '<p class="fb-aerr">' + esc(e.message) + '</p>'; });
		};
		$('#as-photo').onchange = function () {
                        var file = this.files && this.files[0], st = $('#as-ocr'); if (!file) return;
                        res.innerHTML = '';
                        st.textContent = 'Foto wird vorbereitet …';
                        var cancelled = false;
                        var h = window.FeldbuchBusy ? window.FeldbuchBusy.begin({ long: true, text: 'Etikett wird gelesen …', onCancel: function () { cancelled = true; st.textContent = 'Abgebrochen.'; done(); } }) : null;
                        function done() { if (h) { h.end(); } }
                        var chain = shrinkImage(file).then(function (blob) {
                                return getOcr(function (t) { st.textContent = t; }).then(function (w) { st.textContent = 'Text wird gelesen …'; return w.recognize(blob); });
                        }).then(function (out) {
                                if (cancelled) { return; }
                                var hints = labelHints(out.data.text || ''), tries = hints.regs.concat(hints.names);
                                if (!tries.length) { st.textContent = 'Auf dem Foto wurde keine Zulassungsnummer oder kein Name erkannt. Bitte näher und gerade fotografieren, oder per Suche arbeiten.'; return; }
                                st.textContent = 'Suche im Register nach: ' + tries.join(', ');
                                var crop = $('#as-crop').value.trim(), pest = $('#as-pest').value.trim();
                                var seen = {}, items = [], last = null;
                                return tries.reduce(function (pr, q) {
                                        return pr.then(function () { return api(base + 'search', { method: 'POST', body: { q: q }, noBusy: true }).then(function (r) { last = r; r.items.forEach(function (m) { if (!seen[m.reg_nr] && items.length < 10) { seen[m.reg_nr] = 1; items.push(m); } }); }).catch(function () {}); });
                                }, Promise.resolve()).then(function () {
                                        if (!last) { st.textContent = 'Das Register ist gerade nicht erreichbar. Bitte später erneut versuchen.'; return; }
                                        st.textContent = 'Erkannt: ' + tries.join(', ') + '. Bitte das richtige Mittel bestätigen.';
                                        showResults({ items: items, total: items.length, at: last.at, register: last.register, source: last.source }, 'Passende Mittel zum Etikett', crop, pest);
                                });
                        }).catch(function (e) { if (!cancelled) { st.textContent = e.message || 'Die Texterkennung ist fehlgeschlagen.'; } });
                        Promise.race([chain, new Promise(function (_, fail) { setTimeout(function () { fail(new Error('Die Texterkennung dauert zu lange. Bitte erneut versuchen.')); }, 120000); })]).then(done, done);
                };
        }
        function knownProducts() {
		var seen = {}; state.entries.forEach(function (e) { if (e.product) seen[e.product] = 1; });
		return Object.keys(seen).map(function (p) { return '<option value="' + esc(p) + '">'; }).join('');
	}
	function entrySaved(body, r, pending) {
		var names = (body.field_ids || []).map(function (id) { var f = state.fields.filter(function (x) { return x.id === id; })[0]; return f ? f.name : ''; }).filter(Boolean).join(', ');
		var m = document.createElement('div');
		m.className = 'fb-modal fb-saved';
		m.innerHTML = '<div class="fb-mbox" role="dialog" aria-modal="true" aria-labelledby="fb-saved-title"><h2 id="fb-saved-title" class="fb-saved-title">' + (pending ? 'Wartet auf Verbindung' : 'Gespeichert') + '</h2><p class="fb-saved-sum">' + esc(TYPES[body.type] || body.type) + ' · ' + esc(names || 'Fläche') + ' · ' + esc(fmtDate(body.entry_date)) + '</p>' + (pending ? '<p class="fb-ahint">Der Eintrag liegt auf diesem Gerät und wird automatisch gesendet, sobald wieder Verbindung besteht.</p>' : '') + (r && r.warnings && r.warnings.length ? '<p class="fb-aerr">' + esc(r.warnings.join(' ')) + '</p>' : '') + '<div class="fb-saved-actions"><button type="button" class="fb-btn" id="fb-saved-next">Nächster Eintrag</button><button type="button" class="fb-btn sec" id="fb-saved-close">Schließen</button></div></div>';
		root.appendChild(m);
		var close = function () { if (m.parentNode) { m.parentNode.removeChild(m); } document.removeEventListener('keydown', onkey); };
		var onkey = function (e) { if (e.key === 'Escape') { close(); } };
		document.addEventListener('keydown', onkey);
		m.querySelector('#fb-saved-close').onclick = close;
		m.querySelector('#fb-saved-next').onclick = function () { close(); state.tab = 'eintraege'; state.openEntry = true; render(); };
		m.querySelector('#fb-saved-next').focus();
	}

	function saveEntry() {
		var ids = Array.prototype.map.call(root.querySelectorAll('.e-f:checked'), function (c) { return +c.value; });
		if (!ids.length) { msg('Bitte mindestens eine Fläche wählen.', true); return; }
		var common = { type: $('#e-type').value, entry_date: $('#e-date').value, entry_time: $('#e-time') ? $('#e-time').value : '', product: $('#e-product').value, reg_nr: $('#e-reg').value, waiting_days: $('#e-wait').value, unit: $('#e-amtbox').style.display === 'none' ? '' : $('#e-unit').value, amount_per_ha: $('#e-amtbox').style.display === 'none' ? '' : $('#e-amt').value, crop: $('#e-crop').value, reason: $('#e-reason').value, operator: $('#e-op').value, weather: $('#e-wx').value, notes: $('#e-notes').value };
		if (!common.crop) delete common.crop;
		if ($('#e-psx2').style.display !== 'none') { common.eppo_code = $('#e-eppo').value; common.bbch = $('#e-bbch').value; common.app_type = $('#e-apptype').value; }
		var dv = $('#e-dev').value;
		if (dv === '__new') {
			common.device_name = $('#e-devname').value; common.device_kind = $('#e-devkind').value;
		} else if (dv.indexOf('pair:') === 0) {
			var pp = dv.split(':');
			common.device_id = +pp[1];
			common.device2_id = +pp[2];
		} else if (dv) {
			common.device_id = +dv;
			if ($('#e-dev2')) common.device2_id = +($('#e-dev2').value || 0);
		}
		common.hours = $('#e-hours').value;
		if (state.corr) {
			if (!navigator.onLine || state.offline) { msg('Berichtigungen sind offline nicht möglich.', true); return; }
			var cb = {}; for (var k in common) cb[k] = common[k];
			cb.field_ids = ids; cb.corrects_id = state.corr.id;
			api('/farms/' + state.farm.id + '/entries', { method: 'POST', body: cb, busy: { button: $('#e-save'), text: 'Speichern …' } }).then(function (r) {
				state.corr = null; state.capture = null;
				load().then(function () { if (isRecorder()) entrySaved(cb, r); else msg(r.created + ' Eintrag gespeichert.', false); });
			}).catch(function (e) { msg(e.message, true); });
			return;
		}
		var addCapture = function (body) {
			if (state.capture) { body.capture_lat = state.capture.lat; body.capture_lng = state.capture.lng; body.capture_accuracy_m = Math.round(state.capture.accuracy); }
		};
		if (navigator.onLine && !state.offline) {
			var online = {}; for (var ok in common) online[ok] = common[ok];
			online.field_ids = ids; addCapture(online);
			api('/farms/' + state.farm.id + '/entries', { method: 'POST', body: online, busy: { button: $('#e-save'), text: 'Speichern …' } }).then(function (r) {
				state.corr = null; state.capture = null;
				load().then(function () {
					if (isRecorder()) entrySaved(online, r);
					else setTimeout(function () { msg(r.created + ' Eintrag/Einträge gespeichert.' + (r.warnings && r.warnings.length ? ' Hinweis: ' + r.warnings.join(' ') : ''), !!(r.warnings && r.warnings.length)); }, 400);
				});
			}).catch(function (e) { msg(e.message, true); });
			return;
		}
		var items = ids.map(function (fid) {
			var body = {}; for (var k in common) body[k] = common[k];
			body.field_ids = [fid]; body.client_uuid = uuid(); body.captured_at = stamp(); addCapture(body);
			var f = state.fields.filter(function (x) { return x.id === fid; })[0];
			return { client_uuid: body.client_uuid, body: body, field_name: f ? f.name : '', type: body.type, entry_date: body.entry_date, created_at: Date.now(), error: '' };
		});
		var display = {}; for (var dk in common) display[dk] = common[dk]; display.field_ids = ids;
		var done = function (pending) {
			state.corr = null; state.capture = null;
			render();
			if (isRecorder()) { entrySaved(display, { warnings: [] }, pending); return; }
			setTimeout(function () { msg(pending ? 'Eintrag wartet auf Verbindung. ' + state.pending.length + ' in der Warteschlange.' : 'Eintrag/Einträge gespeichert.', false); }, 300);
		};
		queueMany(items).then(refreshPending).then(function () {
			if (!navigator.onLine) { state.offline = true; done(true); return; }
			return syncQueue(true).then(function () { done(state.pending.length > 0); }).catch(function () { done(true); });
		}).catch(function (e) { msg(e.message, true); });
	}

	/* ---------- Planung ---------- */
	function countryOpts(empty) {
		return (empty ? '<option value="">wie Betrieb (' + esc(state.settings.country || 'AT') + ')</option>' : '') + Object.keys(COUNTRIES).map(function (c) { return '<option value="' + c + '">' + esc(COUNTRIES[c]) + '</option>'; }).join('');
	}
	function planYear(p) { var y = p.harvest_date ? parseInt(String(p.harvest_date).slice(0, 4), 10) : 0; return y || p.year; }
	function planOf(fid, y) { return state.plans.filter(function (p) { return p.field_id === fid && planYear(p) === y; }); }
	function planCrop(fid, y) { var p = planOf(fid, y)[0]; return p ? p.crop : ''; }
	function planForEntry(fid, y) {
		var p = planOf(fid, y)[0];
		if (!p) {
			p = state.plans.filter(function (x) {
				var sy = x.sow_date ? parseInt(String(x.sow_date).slice(0, 4), 10) : 0;
				var py = x.plan_year || x.year;
				return x.field_id === fid && (py === y || sy === y);
			})[0];
		}
		return p || null;
	}
	function planCropForEntry(fid, y) { var p = planForEntry(fid, y); return p ? p.crop : ''; }
	function viewPlan() {
		var w = canWrite(), y0 = state.planFrom, years = [y0, y0 + 1, y0 + 2, y0 + 3, y0 + 4], cy = new Date().getFullYear();
		var head = '<tr><th>Fläche</th>' + years.map(function (y) { return '<th' + (y === cy ? ' class="fb-cur"' : '') + '>' + y + '</th>'; }).join('') + '</tr>';
		var rows = state.fields.map(function (f) {
			return '<tr><th scope="row">' + esc(f.name) + '<br><small>' + fmtNum(f.area_ha, 2) + ' ha' + (f.organic && f.organic !== 'konv' ? ' · ' + esc(ORGANIC[f.organic]) : '') + '</small></th>' + years.map(function (y) {
				var ps = planOf(f.id, y), prev = planCrop(f.id, y - 1), prev2 = planCrop(f.id, y - 2), warn = '';
				if (ps[0] && prev && ps[0].crop.toLowerCase() === prev.toLowerCase()) warn = prev2 && prev2.toLowerCase() === prev.toLowerCase() ? 'bad' : 'warn';
				var inner = ps.length ? ps.map(function (p) { return '<div class="fb-pc ' + esc(p.status) + '">' + esc(p.crop) + (p.variety ? '<br><small>' + esc(p.variety) + '</small>' : '') + '</div>'; }).join('') + (warn ? chip(warn === 'bad' ? 'Selbstfolge 3 Jahre' : 'Selbstfolge', warn) : '') : (w ? '<span class="fb-plus">+</span>' : '');
				return '<td class="fb-cell" data-f="' + f.id + '" data-y="' + y + '">' + inner + '</td>';
			}).join('') + '</tr>';
		}).join('') || '<tr><td colspan="6">Zuerst Flächen anlegen.</td></tr>';
		$('#fb-body').innerHTML = '<div class="fb-mapbar"><div class="fb-base"><button type="button" id="p-prev">‹ früher</button><button type="button" id="p-next">später ›</button></div><small>Fruchtfolge über 5 Jahre. Die Spalte ist das Erntejahr; die Aussaat kann im Vorjahr liegen. Klick auf ein Feld, um die Kultur zu planen. Hinweise zu Selbstfolge sind allgemein, Vorgaben je Land und Programm prüfen.</small></div>' +
			'<div style="overflow:auto"><table class="fb-table fb-plan"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div><div id="p-form"></div>';
		$('#p-prev').onclick = function () { state.planFrom--; viewPlan(); };
		$('#p-next').onclick = function () { state.planFrom++; viewPlan(); };
		root.querySelectorAll('.fb-cell').forEach(function (td) { td.onclick = function () { planForm(+td.dataset.f, +td.dataset.y); }; });
		if (state.selPlan) planForm(state.selPlan.f, state.selPlan.y, state.selPlan.id);
	}
	function planForm(fid, y, pid) {
		state.selPlan = { f: fid, y: y, id: pid || null };
		var w = canWrite(), f = state.fields.filter(function (x) { return x.id === fid; })[0]; if (!f) return;
		var ps = planOf(fid, y), p = pid ? ps.filter(function (x) { return x.id === pid; })[0] : (ps.length ? null : null);
		p = p || { crop: '', variety: '', status: 'geplant', sow_date: '', harvest_date: '', notes: '' };
		var list = ps.length ? '<p><small>Bereits geplant: ' + ps.map(function (x) { return '<a href="#" class="fb-pe" data-id="' + x.id + '">' + esc(x.crop) + '</a>'; }).join(', ') + '</small></p>' : '';
		$('#p-form').innerHTML = '<div class="fb-col" style="margin-top:16px;max-width:720px"><strong>' + esc(f.name) + ' · ' + y + (p.id ? '' : ' · neue Kultur') + '</strong>' + list +
			'<div class="fb-grid2"><div><label>Kultur</label><input id="p-crop" list="p-croplist" value="' + esc(p.crop) + '"><datalist id="p-croplist">' + knownCrops() + '</datalist></div><div><label>Sorte</label><input id="p-var" value="' + esc(p.variety) + '"></div></div>' +
			'<div class="fb-grid2"><div><label>EPPO-Code</label><input id="p-eppo" maxlength="10" style="text-transform:uppercase" value="' + esc(p.eppo_code || '') + '"></div><div><small>Wird aus der Kultur vorgeschlagen (Liste vorläufig, bitte prüfen: <a href="https://gd.eppo.int" target="_blank" rel="noopener">gd.eppo.int</a>).</small></div></div>' +
			'<div class="fb-grid3"><div><label>Aussaat / Pflanzung</label><input type="date" id="p-sow" value="' + esc(p.sow_date || '') + '"></div><div><label>Ernte</label><input type="date" id="p-har" value="' + esc(p.harvest_date || '') + '"></div><div><label>Status</label><select id="p-st">' + opt(PSTATUS) + '</select></div></div>' +
			'<label>Bemerkung</label><input id="p-notes" value="' + esc(p.notes || '') + '">' +
			(w ? '<button class="fb-btn" id="p-save">Speichern</button> ' + (p.id ? '<button class="fb-btn del" id="p-del">' + fbIcon('trash') + '<span>Löschen</span></button> ' : '') + '<button class="fb-btn sec" id="p-close">Schließen</button>' : '') + '</div>';
		$('#p-st').value = p.status;
		var pe = $('#p-eppo'); pe.dataset.auto = p.eppo_code ? '' : eppoFor(p.crop);
		$('#p-crop').oninput = function () { var c = eppoFor(this.value); if (pe.value === '' || pe.value === (pe.dataset.auto || '')) { pe.value = c; pe.dataset.auto = c; } };
		root.querySelectorAll('.fb-pe').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); planForm(fid, y, +a.dataset.id); }; });
		var sv = $('#p-save'); if (!sv) return;
		var fin = function () { state.selPlan = null; load(); };
		sv.onclick = function () {
			var har = $('#p-har').value, saveYear = har ? (parseInt(har.slice(0, 4), 10) || y) : y;
			api('/farms/' + state.farm.id + '/plans', { method: 'POST', body: { plan_id: p.id || 0, field_id: fid, year: saveYear, crop: $('#p-crop').value, variety: $('#p-var').value, eppo_code: $('#p-eppo').value, sow_date: $('#p-sow').value, harvest_date: har, status: $('#p-st').value, notes: $('#p-notes').value }, busy: { button: sv, text: 'Speichern …' } }).then(fin).catch(function (e) { msg(e.message, true); });
		};
		$('#p-close').onclick = function () { state.selPlan = null; $('#p-form').innerHTML = ''; };
		var dl = $('#p-del'); if (dl) dl.onclick = function () { if (confirm('Planung löschen?')) api('/farms/' + state.farm.id + '/plans/' + p.id, { method: 'DELETE' }).then(fin); };
	}
	function knownCrops() {
		var seen = {}, out = [];
		state.plans.map(function (p) { return p.crop; }).concat(state.fields.map(function (f) { return f.crop; })).concat(state.entries.map(function (e) { return e.crop; })).forEach(function (c) { if (c && !seen[c.toLowerCase()]) { seen[c.toLowerCase()] = 1; out.push(c); } });
		CROPS.forEach(function (c) { if (!seen[c[0].toLowerCase()]) { seen[c[0].toLowerCase()] = 1; out.push(c[0]); } });
		return out.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('');
	}

	/* ---------- Erträge ---------- */
	function viewYields() {
		var y0 = state.ertFrom, y1 = y0 + 2, rows = state.yields.filter(function (r) { return r.year >= y0 && r.year <= y1; });
		function prev(r) { var m = state.yields.filter(function (x) { return x.field_id === r.field_id && x.year === r.year - 1 && x.unit === r.unit; })[0]; return m && m.per_ha != null ? m.per_ha : null; }
		var body = rows.map(function (r) {
			var pv = prev(r), d = pv != null && r.per_ha != null ? r.per_ha - pv : null;
			return '<tr><td>' + r.year + '</td><td>' + esc(r.field_name) + '</td><td>' + esc(r.crop || planCrop(r.field_id, r.year) || '–') + '</td><td>' + (r.total != null ? fmtNum(r.total, 2) + ' ' + esc((r.unit || '').replace(/\/ha$/, '')) : '–') + '</td><td>' + (r.per_ha != null ? fmtNum(r.per_ha, 2) + ' ' + esc(r.unit) : '–') + '</td><td>' + (d != null ? '<span class="' + (d >= 0 ? 'fb-up' : 'fb-down') + '">' + (d >= 0 ? '+' : '') + fmtNum(d, 2) + '</span>' : '') + '</td></tr>';
		}).join('') || '<tr><td colspan="6">Keine Ernte-Einträge in diesem Zeitraum. Erfasse Ernten unter „Einträge“ (Tätigkeit „Ernte“) mit Menge und Einheit.</td></tr>';
		$('#fb-body').innerHTML = '<div class="fb-mapbar"><div class="fb-base"><button type="button" id="y-prev">‹ früher</button><button type="button" id="y-next">später ›</button></div><small>Erträge ' + y0 + ' bis ' + y1 + ' aus den Ernte-Einträgen (Menge je Fläche).</small></div>' +
			'<div style="overflow:auto"><table class="fb-table"><thead><tr><th>Jahr</th><th>Fläche</th><th>Kultur</th><th>Menge gesamt</th><th>Ertrag je ha</th><th>zum Vorjahr</th></tr></thead><tbody>' + body + '</tbody></table></div>';
		$('#y-prev').onclick = function () { state.ertFrom--; viewYields(); };
		$('#y-next').onclick = function () { state.ertFrom++; viewYields(); };
	}

	/* ---------- Betrieb ---------- */
	function syncFarmLimits() {
		var mu = +state.farm.max_users || 0, mc = +state.farm.max_clients || 0, mem = +state.farm.members || 0, cli = +state.farm.clients || 0;
		[['m-add', mu && mem >= mu], ['v-new', mu && mem >= mu], ['c-new', mc && cli >= mc], ['c-self', mc && cli >= mc]].forEach(function (p) {
			var b = document.getElementById(p[0]); if (!b) return;
			b.disabled = !!p[1]; b.title = p[1] ? 'Free-Grenze erreicht' : '';
		});
		var m = document.getElementById('b-memcount'); if (m) m.textContent = mem;
		var c = document.getElementById('c-clicount'); if (c) c.textContent = cli;
	}
	function viewFarm() {
		var own = state.farm.role === 'owner' && !state.offline;
		var mu = +state.farm.max_users || 0, mc = +state.farm.max_clients || 0, mem = +state.farm.members || 0, cli = +state.farm.clients || 0;
		var list = state.idents.map(function (i) { return '<li style="cursor:default"><span>' + esc(COUNTRIES[i.country] || i.country) + ' · ' + esc(IDKINDS[i.kind] || i.kind) + '<br><strong style="font-weight:600">' + esc(i.number) + '</strong></span>' + (own ? '<button class="fb-btn del icon" data-id="' + i.id + '" aria-label="Kennung löschen" title="Kennung löschen">' + fbIcon('trash') + '</button>' : '') + '</li>'; }).join('');
		$('#fb-body').innerHTML = '<div class="fb-betrieb"><section class="fb-sec"><strong>' + esc(state.farm.name) + '</strong>' +
			'<p><small>Betriebsnummer laut Anlage: ' + esc(state.farm.betriebsnummer || '–') + '</small></p>' +
			'<label>Land des Betriebs</label>' + (own ? '<select id="b-country">' + countryOpts(false) + '</select>' : '<input disabled value="' + esc(COUNTRIES[state.settings.country] || state.settings.country) + '">') +
			'<hr><strong>Kennungen</strong><p><small>Betriebsnummer, UID oder Bio-Kontrollnummer je Land. Für Flächen im Ausland trage die dortige Nummer ein.</small></p>' +
			'<ul class="fb-list">' + (list || '<li style="cursor:default">Noch keine Kennungen.</li>') + '</ul>' +
			(own ? '<div class="fb-grid3"><div><label>Land</label><select id="i-country">' + countryOpts(false) + '</select></div><div><label>Art</label><select id="i-kind">' + opt(IDKINDS) + '</select></div><div><label>Nummer</label><input id="i-num"></div></div><button class="fb-btn" id="i-add">Kennung hinzufügen</button>' : '') +
			'</section>' + (own ? '<section class="fb-sec"><strong>Personen</strong><p><small>Inhaber dürfen alles. Mitarbeiter erfassen und ändern, aber nichts löschen. Erfasser erfassen nur neue Einträge, ohne Berichtigung und ohne Geräte. „Nur lesen“ sieht alles, ändert nichts. Die Person braucht bereits ein Konto.</small></p>' + (mu ? '<p><small><strong>Free: <span id="b-memcount">' + mem + '</span> von ' + mu + ' Benutzerplätzen belegt.</strong></small></p>' : '') + '<div id="b-members">…</div>' +
				'<div class="fb-grid3"><div><label>E-Mail</label><input id="m-mail" type="email"></div><div><label>Rolle</label><select id="m-role"><option value="recorder">Erfasser</option><option value="worker">Mitarbeiter</option><option value="viewer">Nur lesen</option></select></div></div><button class="fb-btn" id="m-add">Person hinzufügen</button>' +
				'</section><section class="fb-sec"><strong>Einladung per QR-Code oder Link</strong><p><small>Die Person scannt den Code, meldet sich an (oder erstellt ein Konto) und gehört danach zum Betrieb. Eine Einladung gilt höchstens 3 Tage.</small></p>' +
				'<div class="fb-grid3"><div><label>Rolle</label><select id="v-role"><option value="recorder">Erfasser</option><option value="worker">Mitarbeiter</option><option value="viewer">Nur lesen</option></select></div><div><label>Gültig</label><select id="v-days"><option value="3">3 Tage</option><option value="1">1 Tag</option></select></div><div><label>&nbsp;</label><label style="display:flex;gap:6px;align-items:center;font-weight:400"><input type="checkbox" id="v-once" style="width:auto"> nur einmal gültig</label></div></div>' +
				'<button class="fb-btn" id="v-new">Einladung erstellen</button><div id="v-out"></div><div id="v-list"></div></section>' : '') +
			'<section class="fb-sec fb-sec-wide fb-clients"><strong>Verbundene Handys, Tablets und PCs</strong><p><small>Ein verbundenes Gerät nutzt agridoc ohne Anmeldung und mit deinen Rechten. Jedes Gerät lässt sich jederzeit widerrufen.</small></p>' + (mc ? '<p><small><strong>Free: <span id="c-clicount">' + cli + '</span> von ' + mc + ' Geräteplätzen belegt.</strong></small></p>' : '') + '<div id="c-list">…</div>' +
				(state.offline ? '<p><small>Offline: Geräte lassen sich nur mit Verbindung ändern.</small></p>' : '<div id="c-new-box"><label>Name des neuen Geräts</label><input id="c-name" value="' + esc(defaultClientName()) + '">' + (own ? '<div id="c-userbox"></div>' : '') +
				'<div class="fb-join-btns"><button class="fb-btn" id="c-new" type="button">Neues Gerät einrichten</button><button class="fb-btn sec" id="c-self" type="button">Diese App auf diesem Gerät einrichten</button>' + (getTok() ? '<button class="fb-btn sec" id="c-disc" type="button">Dieses Gerät trennen</button>' : '') + '</div></div>') + '<div id="c-out"></div></section>' +
			'<section class="fb-sec fb-prefs-box"><p><small>Gilt nur in der App und für dich auf allen deinen Geräten.</small></p><div id="p-mode"></div><div id="p-box"></div></section></div>';
		clientsInit(own);
		syncFarmLimits();
		if (window.FeldbuchPrefs) {
                        window.FeldbuchPrefs.renderModePicker($('#p-mode'), function (mode) { return api('/me/prefs', { method: 'POST', body: { mode: mode } }); });
                        window.FeldbuchPrefs.renderPicker($('#p-box'), function (key) { return api('/me/prefs', { method: 'POST', body: { scheme: key } }); });
                }
		if (!own) { state.focusInvite = false; return; }
		memberList(); inviteList();
		if (state.focusInvite) {
			state.focusInvite = false;
			var inv = $('#v-new');
			if (inv) { inv.scrollIntoView({ behavior: 'smooth', block: 'center' }); inv.focus(); }
		}
		$('#v-new').onclick = function () {
			var b = this; b.disabled = true;
			api('/farms/' + state.farm.id + '/invites', { method: 'POST', body: { role: $('#v-role').value, days: +$('#v-days').value, single_use: $('#v-once').checked } }).then(function (r) {
				b.disabled = false; showInvite(r); inviteList();
			}).catch(function (e) { b.disabled = false; msg(e.message, true); });
		};
		$('#m-add').onclick = function () { api('/farms/' + state.farm.id + '/members', { method: 'POST', body: { email: $('#m-mail').value, role: $('#m-role').value } }).then(function (r) { $('#m-mail').value = ''; msg(r.message || 'Gespeichert.'); memberList(); }).catch(function (e) { msg(e.message, true); }); };
		$('#b-country').value = state.settings.country || 'AT'; $('#i-country').value = state.settings.country || 'AT';
		$('#b-country').onchange = function () { api('/farms/' + state.farm.id + '/settings', { method: 'POST', body: { country: this.value } }).then(load); };
		$('#i-add').onclick = function () { api('/farms/' + state.farm.id + '/idents', { method: 'POST', body: { country: $('#i-country').value, kind: $('#i-kind').value, number: $('#i-num').value } }).then(load).catch(function (e) { msg(e.message, true); }); };
		root.querySelectorAll('.fb-btn.del').forEach(function (b) { b.onclick = function () { if (confirm('Kennung entfernen?')) api('/farms/' + state.farm.id + '/idents/' + b.dataset.id, { method: 'DELETE' }).then(load); }; });
	}

	/* ---------- Verbundene Handys, Tablets und PCs ---------- */
	function defaultClientName() {
		var ua = navigator.userAgent || '';
		var kind = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) ? 'Tablet' : (/iPhone|Android.*Mobile|Mobile/i.test(ua) ? 'Handy' : 'PC');
		return 'Mein ' + kind;
	}
	function fmtDay(s) { return s ? fmtDate(String(s).slice(0, 10)) : '–'; }
	function clientsInit(own) {
		var q = own ? '?farm_id=' + state.farm.id : '';
		function list() {
			var box = $('#c-list'); if (!box) return;
			api('/clients' + q).then(function (r) {
				if (own) { state.farm.clients = r.clients.length; syncFarmLimits(); }
				box.innerHTML = r.clients.length ? '<ul class="fb-list">' + r.clients.map(function (c) {
					return '<li style="cursor:default"><span><strong>' + esc(c.name) + '</strong><br><small>' + esc(c.user_name || '') + (c.platform ? ' · ' + esc(c.platform) : '') + ' · zuletzt aktiv ' + esc(fmtDay(c.last_used || c.created_at)) + '</small></span><button class="fb-btn del c-del" data-id="' + c.id + '" type="button">' + fbIcon('undo') + '<span>Widerrufen</span></button></li>';
				}).join('') + '</ul>' : '<p><small>Noch keine Geräte verbunden.</small></p>';
				box.querySelectorAll('.c-del').forEach(function (b) { b.onclick = function () { if (confirm('Dieses Gerät widerrufen? Es muss danach neu eingerichtet werden.')) api('/clients/' + b.dataset.id, { method: 'DELETE' }).then(list).catch(function (e) { msg(e.message, true); }); }; });
			}).catch(function (e) { box.textContent = state.offline ? 'Geräte sind offline nicht verfügbar.' : e.message; });
		}
		list();
		if (own) api('/farms/' + state.farm.id + '/members').then(function (r) {
			state.farm.members = r.members.length;
			var box = $('#c-userbox'); if (!box) return;
			box.innerHTML = '<label>Für wen?</label><select id="c-user">' + r.members.map(function (m) { return '<option value="' + m.user_id + '"' + (m.user_id === r.me ? ' selected' : '') + '>' + esc(m.name) + (m.user_id === r.me ? ' (ich)' : '') + '</option>'; }).join('') + '</select>';
			box.dataset.me = r.me;
		}).catch(function () {});
		var cnew = $('#c-new');
		if (cnew) cnew.onclick = function () {
			var b = this, body = {}, u = $('#c-user'), ub = $('#c-userbox');
			if (u && ub && +u.value !== +ub.dataset.me) body.target_user_id = +u.value;
			body.farm_id = state.farm.id;
			b.disabled = true;
			api('/clients/setup-key', { method: 'POST', body: body }).then(function (r) {
				b.disabled = false;
				$('#c-out').innerHTML = '<div class="fb-qr"><div class="fb-qr-img" aria-label="QR-Code zum Einrichten">' + qrSvg(r.qr_payload) + '</div>' +
					'<p><small>Am neuen Gerät die Kamera auf den Code richten, oder Adresse und Schlüssel eingeben. Gültig bis ' + esc(fmtWhen(r.expires_at)) + ', nur einmal verwendbar.</small></p>' +
					'<label>Adresse</label><input readonly value="' + esc(r.url) + '"><label>Schlüssel</label><div class="fb-key">' + esc(r.key) + '</div></div>';
			}).catch(function (e) { b.disabled = false; msg(e.message, true); });
		};
		var cself = $('#c-self');
		if (cself) cself.onclick = function () {
			var b = this; b.disabled = true;
			api('/clients/self', { method: 'POST', body: { name: $('#c-name').value, farm_id: state.farm.id } }).then(function (r) {
				b.disabled = false; setTok(r.token); list();
				var out = $('#c-out');
				if (window.FeldbuchSetup) window.FeldbuchSetup.postit(out, C, { farm: state.farm.name, role: MROLES[state.farm.role] || state.farm.role }, function () { out.innerHTML = ''; });
				else msg('Dieses Gerät ist verbunden.');
			}).catch(function (e) { b.disabled = false; msg(e.message, true); });
		};
		var d = $('#c-disc');
		if (d) d.onclick = function () {
			if (!confirm('Dieses Gerät trennen? Danach musst du es neu einrichten.')) return;
			api('/clients/me').then(function (m) { return api('/clients/' + m.client.id, { method: 'DELETE' }); }).catch(function () {}).then(function () { setTok(''); return fbStore.clear(); }).then(function () { location.reload(); }, function () { location.reload(); });
		};
	}

	/* QR-Code lokal im Browser erzeugen (kleine Bibliothek unter assets/vendor/qrcode, keine externen Dienste). */
	function qrSvg(text) {
		var q = window.qrcode(0, 'M'); q.addData(text); q.make();
		return q.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
	}
	function showInvite(r) {
		var box = $('#v-out'); if (!box) return;
		box.innerHTML = '<div class="fb-qr"><div class="fb-qr-img" aria-label="QR-Code der Einladung">' + qrSvg(r.url) + '</div>' +
			'<p><small>' + esc(MROLES[r.role] || r.role) + ' · gültig bis ' + esc(fmtWhen(r.expires_at)) + '. Dieser Link wird nur jetzt angezeigt.</small></p>' +
			'<input id="v-url" readonly value="' + esc(r.url) + '"><div class="fb-join-btns"><button class="fb-btn sec" id="v-copy" type="button">Link kopieren</button>' +
			(navigator.share ? '<button class="fb-btn" id="v-share" type="button">Teilen</button>' : '') + '</div></div>';
		$('#v-copy').onclick = function () {
			var i = $('#v-url'); i.select();
			(navigator.clipboard ? navigator.clipboard.writeText(r.url) : Promise.reject()).catch(function () { document.execCommand('copy'); }).then(function () { msg('Link kopiert.'); });
		};
		var sh = $('#v-share'); if (sh) sh.onclick = function () { navigator.share({ title: 'Einladung zu agridoc', url: r.url }).catch(function () {}); };
	}
	function fmtWhen(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
	function inviteList() {
		var box = $('#v-list'); if (!box) return;
		api('/farms/' + state.farm.id + '/invites').then(function (r) {
			if (!r.invites.length) { box.innerHTML = ''; return; }
			box.innerHTML = '<p><strong>Offene Einladungen</strong></p><ul class="fb-list">' + r.invites.map(function (i) {
				return '<li style="cursor:default"><span>' + esc(MROLES[i.role] || i.role) + '<br><small>gültig bis ' + esc(fmtWhen(i.expires_at)) + (i.single_use ? ' · einmalig' : '') + (i.used_count ? ' · ' + i.used_count + ' beigetreten' : '') + '</small></span><button class="fb-btn del v-del" data-id="' + i.id + '">' + fbIcon('undo') + '<span>Widerrufen</span></button></li>';
			}).join('') + '</ul>';
			box.querySelectorAll('.v-del').forEach(function (b) { b.onclick = function () { api('/farms/' + state.farm.id + '/invites/' + b.dataset.id, { method: 'DELETE' }).then(function () { var o = $('#v-out'); if (o) o.innerHTML = ''; inviteList(); }).catch(function (e) { msg(e.message, true); }); }; });
		}).catch(function () {});
	}

	var MROLES = { owner: 'Inhaber', worker: 'Mitarbeiter', recorder: 'Erfasser', viewer: 'Nur lesen' };
	function memberList() {
		var box = $('#b-members'); if (!box) return;
		var base = '/farms/' + state.farm.id + '/members';
		api(base).then(function (r) {
			state.farm.members = r.members.length; syncFarmLimits();
			box.innerHTML = '<ul class="fb-list">' + r.members.map(function (m) {
				return '<li style="cursor:default"><span>' + esc(m.name) + '<br><small>' + esc(m.email) + '</small></span><span><select class="m-role" data-id="' + m.user_id + '" style="width:auto">' + Object.keys(MROLES).map(function (k) { return '<option value="' + k + '"' + (k === m.role ? ' selected' : '') + '>' + MROLES[k] + '</option>'; }).join('') + '</select> <button class="fb-btn del icon m-del" data-id="' + m.user_id + '" aria-label="Person entfernen" title="Person entfernen">' + fbIcon('trash') + '</button></span></li>';
			}).join('') + '</ul>';
			box.querySelectorAll('.m-role').forEach(function (sel) { sel.onchange = function () { api(base + '/' + sel.dataset.id, { method: 'POST', body: { role: sel.value } }).then(memberList).catch(function (e) { msg(e.message, true); memberList(); }); }; });
			box.querySelectorAll('.m-del').forEach(function (b) { b.onclick = function () { if (confirm('Person aus dem Betrieb entfernen?')) api(base + '/' + b.dataset.id, { method: 'DELETE' }).then(function () { if (+b.dataset.id === r.me) load(); else memberList(); }).catch(function (e) { msg(e.message, true); }); }; });
		}).catch(function (e) { box.innerHTML = esc(e.message); });
	}

	/* ---------- Geräte ---------- */
	function chip(txt, cls) { return '<span class="fb-chip ' + cls + '">' + esc(txt) + '</span>'; }
	function devChips(d) {
		var c = '';
		if (d.maint_status === 'faellig') c += chip('Wartung fällig', 'bad'); else if (d.maint_status === 'bald') c += chip('Wartung bald', 'warn');
		if (d.inspect_required) {
			if (d.insp.status === 'abgelaufen') c += chip('Prüfung abgelaufen', 'bad');
			else if (d.insp.status === 'bald') c += chip('Prüfung bald', 'warn');
			else if (d.insp.status === 'unbekannt') c += chip('Prüfung ohne Datum', 'warn');
		}
		return c;
	}
	function devRow(d) {
		return '<span>' + esc(d.name) + '<br><small>' + esc(DKINDS[d.kind] || d.kind) + '</small></span><span>' + devChips(d) + '</span>';
	}
	function deviceGroups() {
		var byId = {};
		state.devices.forEach(function (d) { byId[d.id] = d; });
		function target(d) {
			var t = d.linked_id ? byId[d.linked_id] : null;
			return t && t.id !== d.id && !t.archived ? t : null;
		}
		var groups = [], assigned = {};
		state.devices.forEach(function (d) {
			if (!target(d)) {
				groups.push({ root: d, children: [], hint: d.linked_id ? 'Verbindung zu einem entfernten Gerät. Bitte im Formular lösen.' : '' });
				assigned[d.id] = true;
			}
		});
		state.devices.forEach(function (d) {
			if (assigned[d.id]) { return; }
			var chain = [], cur = d, cycle = false;
			while (cur && target(cur)) {
				if (chain.indexOf(cur.id) >= 0) { cycle = true; break; }
				chain.push(cur.id);
				cur = target(cur);
			}
			if (cycle) {
				var members = [], x = cur;
				do { members.push(x); x = target(x); } while (x && x.id !== cur.id && members.length < 100);
				groups.push({ root: cur, children: members.filter(function (m) { return m.id !== cur.id; }), hint: 'Verbindung im Kreis. Bitte im Formular lösen.' });
				members.forEach(function (m) { assigned[m.id] = true; });
				return;
			}
			if (!cur) {
				groups.push({ root: d, children: [], hint: 'Verbindung zu einem entfernten Gerät. Bitte im Formular lösen.' });
				assigned[d.id] = true;
				return;
			}
			var g = groups.filter(function (x) { return x.root.id === cur.id; })[0];
			if (!g) {
				g = { root: cur, children: [], hint: '' };
				groups.push(g);
				assigned[cur.id] = true;
			}
			g.children.push(d);
			assigned[d.id] = true;
		});
		state.devices.forEach(function (d) {
			if (!assigned[d.id]) {
				groups.push({ root: d, children: [], hint: 'Verbindung im Kreis. Bitte im Formular lösen.' });
				assigned[d.id] = true;
			}
		});
		return groups;
	}
	function deviceChoices() {
		var byId = {};
		state.devices.forEach(function (d) { byId[d.id] = d; });
		var pairs = [], linked = {}, seen = {};
		state.devices.forEach(function (d) {
			var t = d.linked_id ? byId[d.linked_id] : null;
			if (!t || t.id === d.id || t.archived) { return; }
			var k = [d.id, t.id].sort(function (a, b) { return a - b; }).join(':');
			if (seen[k]) { return; }
			seen[k] = 1;
			pairs.push({ main: d, second: t });
			linked[d.id] = true;
			linked[t.id] = true;
		});
		return { pairs: pairs, singles: state.devices.filter(function (d) { return !linked[d.id]; }), linked: linked };
	}
	function setEntryDevices(main, second) {
		var sel = $('#e-dev'); if (!sel) return;
		main = +main || 0; second = +second || 0;
		if (!main) { sel.value = ''; sel.onchange(); return; }
		var dc = deviceChoices(), pair = null;
		if (second) {
			pair = dc.pairs.filter(function (p) {
				return p.main.id === main && p.second.id === second;
			})[0];
			if (!pair) {
				var a = state.devices.filter(function (x) { return x.id === main; })[0];
				var b = state.devices.filter(function (x) { return x.id === second; })[0];
				if (a && b) {
					var key = 'pair:' + main + ':' + second;
					if (!sel.querySelector('option[value="' + key + '"]')) {
						var o = document.createElement('option');
						o.value = key;
						o.textContent = 'Verschränkung: ' + b.name + ' + ' + a.name;
						sel.appendChild(o);
					}
					sel.value = key; sel.onchange(); return;
				}
			}
		}
		if (pair) { sel.value = 'pair:' + pair.main.id + ':' + pair.second.id; sel.onchange(); return; }
		// Bei Berichtigungen gilt die gespeicherte Zuordnung, nicht die heutige Verbindung.
		if (!sel.querySelector('option[value="' + main + '"]')) {
			var d = state.devices.filter(function (x) { return x.id === main; })[0];
			if (d) {
				var single = document.createElement('option');
				single.value = String(main); single.textContent = d.name;
				sel.appendChild(single);
			}
		}
		sel.value = String(main); sel.onchange();
		if (second) { var s2 = $('#e-dev2'); if (s2) s2.value = String(second); }
	}
	function viewDevices() {
		var w = canWrite(), groups = deviceGroups();
		$('#fb-body').innerHTML = '<div class="fb-row"><div class="fb-col"><p><small>Geräte sind freiwillig. Lege nur an, was du dokumentieren oder warten willst. Verbundene Geräte stehen zusammen.</small></p><ul class="fb-list fb-devgroups" id="fb-dlist">' +
			groups.map(function (g) {
				var kids = g.children.length ? '<ul class="fb-devchildren">' + g.children.map(function (d) {
					return '<li><button type="button" class="fb-devrow' + (state.selDev === d.id ? ' on' : '') + '" data-id="' + d.id + '" aria-label="' + esc(d.name) + ', verbunden mit ' + esc(g.root.name) + '">' + devRow(d) + '</button></li>';
				}).join('') + '</ul>' : '';
				return '<li class="fb-devgroup"><button type="button" class="fb-devrow fb-devroot' + (state.selDev === g.root.id ? ' on' : '') + '" data-id="' + g.root.id + '">' + devRow(g.root) + '</button>' + kids + (g.hint ? '<small class="fb-devhint">' + esc(g.hint) + '</small>' : '') + '</li>';
			}).join('') + '</ul>' +
			(state.devices.length ? '' : '<p>Noch keine Geräte.</p>') +
			(w ? '<button class="fb-btn sec" id="d-new">Neues Gerät</button>' : '') + '</div><div class="fb-col" style="flex:2 1 420px" id="d-form"></div></div>';
		$('#fb-dlist').querySelectorAll('[data-id]').forEach(function (b) { b.onclick = function () { state.selDev = +b.dataset.id; viewDevices(); }; });
		if (w) $('#d-new').onclick = function () { state.selDev = 0; viewDevices(); };
		if (state.selDev !== null) {
			deviceForm(state.selDev);
			if (state.openDevice) {
				state.openDevice = false;
				var df = $('#d-form');
				if (df) { df.scrollIntoView({ behavior: 'smooth', block: 'start' }); var first = df.querySelector('input,select'); if (first) first.focus(); }
			}
		}
	}
	function fmtD(s) { return s ? fmtDate(s) : ''; }
	function deviceForm(id) {
		var w = canWrite(), d = state.devices.filter(function (x) { return x.id === id; })[0] || { name: '', kind: 'sonstiges', history: [], insp: { status: 'aus' } };
		var isOwner = state.farm.role === 'owner' && !state.offline;
		var regOpts = '<option value="">Bundesland / Land wählen</option>' + state.settings.regions.map(function (r) { return '<option value="' + r.code + '"' + (r.code === state.settings.region ? ' selected' : '') + '>' + esc(r.label) + '</option>'; }).join('');
		var reg = state.settings.regions.filter(function (r) { return r.code === state.settings.region; })[0];
		var h = '<strong>' + (d.id ? esc(d.name) : 'Neues Gerät') + '</strong>' +
			'<div class="fb-grid2"><div><label>Name</label><input id="d-name" value="' + esc(d.name) + '"></div><div><label>Art</label><select id="d-kind">' + opt(DKINDS) + '</select></div></div>' +
			'<label>Fest verbunden mit (z. B. Traktor bei einer angebauten Feldspritze)</label><select id="d-link"><option value="">keine Verbindung</option>' + state.devices.filter(function (x) { return x.id !== d.id; }).map(function (x) { return '<option value="' + x.id + '"' + (d.linked_id === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>' +
			'<details' + (d.id ? '' : '') + '><summary style="cursor:pointer;margin-top:8px">Mehr Angaben (optional)</summary>' +
			'<div class="fb-grid2"><div><label>Kaufdatum</label><input type="date" id="d-buy" value="' + esc(d.purchase_date || '') + '"></div><div><label>Notiz</label><input id="d-notes" value="' + esc(d.notes || '') + '"></div></div>' +
			'<p style="margin:10px 0 0"><strong style="font-weight:500">Wartungsintervall</strong> <small>(fällig, sobald eines erreicht ist)</small></p>' +
			'<div class="fb-grid3"><div><label>Monate</label><input id="d-im" inputmode="numeric" value="' + esc(d.interval_months || '') + '"></div><div><label>Hektar</label><input id="d-ih" inputmode="decimal" value="' + esc(d.interval_ha || '') + '"></div><div><label>Stunden</label><input id="d-iu" inputmode="decimal" value="' + esc(d.interval_hours || '') + '"></div></div>' +
			'<label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="d-insp" style="width:auto"' + (d.inspect_required ? ' checked' : '') + '> Prüfpflichtiges Pflanzenschutzgerät (Plakette / Pickerl)</label>' +
			'<div id="d-inspbox" style="display:none"><div class="fb-grid3"><div><label>Letzte Prüfung</label><input type="date" id="d-idate" value="' + esc(d.insp_date || '') + '"></div><div><label>Plakettennummer</label><input id="d-iplq" value="' + esc(d.insp_plaque || '') + '"></div><div><label>Gültig bis (überschreibt)</label><input type="date" id="d-iuntil" value="' + esc(d.insp_valid_until || '') + '"></div></div>' +
			'<label>Land / Bundesland des Betriebs</label>' + (isOwner ? '<select id="d-region">' + regOpts + '</select>' : '<input disabled value="' + esc(reg ? reg.label : 'nicht gewählt') + '">') +
			'<p id="d-insphint" style="font-size:13px;margin:6px 0 0"></p></div></details>' +
			(w ? '<button class="fb-btn" id="d-save">' + (d.id ? 'Änderungen speichern' : 'Gerät speichern') + '</button> ' + (d.id ? '<button class="fb-btn del" id="d-del">' + fbIcon('trash') + '<span>Entfernen</span></button>' : '') : '');
		if (d.id) {
			h += '<hr><strong>Wartung</strong>' +
				'<p style="font-size:13px;margin:4px 0">' + (d.last_maintenance ? 'Zuletzt: ' + fmtDate(d.last_maintenance) : 'Noch keine Wartung erfasst.') +
				(d.interval_months && d.due_date ? ' · nach Zeit fällig ' + fmtDate(d.due_date) : '') +
				(d.interval_ha ? ' · ' + fmtNum(d.used_ha, 1) + ' von ' + fmtNum(d.interval_ha, 1) + ' ha' : '') +
				(d.interval_hours ? ' · ' + fmtNum(d.used_hours, 1) + ' von ' + fmtNum(d.interval_hours, 1) + ' h' : '') + '</p>' +
				(w ? '<div class="fb-grid2"><div><label>Datum</label><input type="date" id="m-date" value="' + today() + '"></div><div><label>Was wurde gemacht</label><input id="m-text"></div></div><button class="fb-btn sec" id="m-save">Wartung eintragen</button>' : '') +
				'<ul class="fb-list" style="max-height:none">' + d.history.map(function (m) { return '<li style="cursor:default"><span>' + fmtDate(m.maint_date) + '</span><span>' + esc(m.description) + '</span></li>'; }).join('') + '</ul>';
		}
		$('#d-form').innerHTML = h;
		$('#d-kind').value = d.kind;
		var upd = function () {
			var on = $('#d-insp').checked; $('#d-inspbox').style.display = on ? '' : 'none';
			var hint = '';
			if (on) {
				if (d.insp && d.insp.valid_until) hint = (d.insp.source === 'manual' ? 'Eingetragen: ' : 'Berechnet: ') + 'gültig bis ' + fmtDate(d.insp.valid_until) + (d.insp.note ? ' (' + d.insp.note + ')' : '') + '.';
				else if (!state.settings.region) hint = 'Ohne Land oder Bundesland wird nichts berechnet. Das Datum „Gültig bis“ kannst du von Hand eintragen.';
				if (reg && reg.status !== 'verified') hint += ' Achtung: Regeln für diese Region sind nicht vollständig bestätigt. ' + reg.note;
			}
			$('#d-insphint').textContent = hint;
		};
		$('#d-insp').onchange = upd; upd();
		if (!d.id) $('#d-kind').onchange = function () { if ($('#d-kind').value === 'spritze') { $('#d-insp').checked = true; upd(); } };
		if (!w) return;
		$('#d-save').onclick = function () {
			var body = { name: $('#d-name').value, kind: $('#d-kind').value, linked_id: +($('#d-link').value || 0), notes: $('#d-notes').value, purchase_date: $('#d-buy').value, interval_months: $('#d-im').value, interval_ha: $('#d-ih').value, interval_hours: $('#d-iu').value, inspect_required: $('#d-insp').checked, insp_date: $('#d-idate').value, insp_plaque: $('#d-iplq').value, insp_valid_until: $('#d-iuntil').value };
			var f = '/farms/' + state.farm.id, rg = $('#d-region');
			var p = d.id ? api(f + '/devices/' + d.id, { method: 'POST', body: body, busy: { button: $('#d-save'), text: 'Speichern …' } }) : api(f + '/devices', { method: 'POST', body: body, busy: { button: $('#d-save'), text: 'Speichern …' } });
			p.then(function (r) { if (!d.id && r.id) state.selDev = r.id; if (rg && body.inspect_required && rg.value !== state.settings.region) return api(f + '/settings', { method: 'POST', body: { region: rg.value } }); })
				.then(load).catch(function (e) { msg(e.message, true); });
		};
		var del = $('#d-del');
		if (del) del.onclick = function () { if (confirm('Gerät entfernen? Bisherige Einträge bleiben erhalten.')) api('/farms/' + state.farm.id + '/devices/' + d.id, { method: 'DELETE' }).then(function () { state.selDev = null; load(); }).catch(function (e) { msg(e.message, true); }); };
		var ms = $('#m-save');
		if (ms) ms.onclick = function () { api('/farms/' + state.farm.id + '/devices/' + d.id + '/maintenance', { method: 'POST', body: { maint_date: $('#m-date').value, description: $('#m-text').value }, busy: { button: ms, text: 'Speichern …' } }).then(load).catch(function (e) { msg(e.message, true); }); };
	}

	/* ---------- Stickstoff-Jahresrechnung ---------- */
	function viewNitrogen() {
		var y = state.nYear, w = canWrite();
		$('#fb-body').innerHTML = '<p>Stickstoff wird berechnet …</p>';
		api('/farms/' + state.farm.id + '/nbalance?year=' + y).then(function (d) {
			var now = new Date(), due = new Date(y + 1, 0, 31, 23, 59), flag = '';
			if (!d.farm.saved_at) flag = now > due ? chip('Frist abgelaufen, noch nicht gespeichert', 'bad') : (now > new Date(y, 10, 30) ? chip('bald fällig, noch nicht gespeichert', 'warn') : '');
			else flag = chip('gespeichert ' + fmtDate(String(d.farm.saved_at).slice(0, 10)), 'good');
			var rows = d.fields.map(function (f) {
				return '<tr data-f="' + f.field_id + '" data-ha="' + f.area_ha + '" data-app="' + f.applied_n + '"><td>' + esc(f.name) + (f.crop ? '<br><small>' + esc(f.crop) + '</small>' : '') + '</td><td>' + fmtNum(f.area_ha, 2) + '</td><td><input class="n-need" inputmode="decimal" style="width:90px" value="' + (f.need_ha == null ? '' : esc(String(f.need_ha).replace('.', ','))) + '"' + (w ? '' : ' disabled') + '></td><td class="n-tot"></td><td>' + fmtNum(f.applied_n, 1) + '</td><td class="n-dif"></td></tr>';
			}).join('') || '<tr><td colspan="6">Noch keine Flächen.</td></tr>';
			var v = function (x) { return x == null ? '' : esc(String(x).replace('.', ',')); };
			$('#fb-body').innerHTML = '<div class="fb-mapbar"><div class="fb-base"><button type="button" id="n-prev">‹ ' + (y - 1) + '</button><button type="button" id="n-next">' + (y + 1) + ' ›</button></div><strong>Stickstoff ' + y + '</strong> ' + flag + '</div>' +
				'<p class="fb-ahint">Hilfe für die Düngeaufzeichnung nach Nitrat-Aktionsprogramm (NAPV): Gegenüberstellung von Stickstoffbedarf und ausgebrachtem Stickstoff. Abschluss bis 31. Jänner ' + (y + 1) + ', Aufbewahrung mindestens 7 Jahre. Richtwerte für den Bedarf je Kultur: NAPV bzw. Düngerrechner der Landwirtschaftskammer. Ausgebracht wird aus den Düngungs-Einträgen mit Einheit „kg N/ha“ berechnet (ohne stornierte). Keine Rechtsberatung.</p>' +
				(d.skipped ? '<div class="fb-msg err">' + d.skipped + ' Düngung(en) dieses Jahres haben eine andere Einheit als „kg N/ha“ und sind nicht berücksichtigt.</div>' : '') +
				'<div style="overflow:auto"><table class="fb-table"><thead><tr><th>Fläche</th><th>ha</th><th>Bedarf kg N/ha</th><th>Bedarf kg N</th><th>Ausgebracht kg N</th><th>Differenz kg N</th></tr></thead><tbody>' + rows + '</tbody><tfoot><tr><td><strong>Summe</strong></td><td id="n-sha"></td><td></td><td id="n-sneed"></td><td id="n-sapp"></td><td id="n-sdif"></td></tr></tfoot></table></div>' +
				'<div class="fb-row"><div class="fb-col" style="max-width:640px"><strong>Wirtschaftsdünger im Betrieb (kg N)</strong>' +
				'<div class="fb-grid3"><div><label>Anfall aus Tierhaltung</label><input id="n-animal" inputmode="decimal" value="' + v(d.farm.animal_n) + '"' + (w ? '' : ' disabled') + '></div><div><label>Abgegeben</label><input id="n-given" inputmode="decimal" value="' + v(d.farm.given_n) + '"' + (w ? '' : ' disabled') + '></div><div><label>Übernommen</label><input id="n-taken" inputmode="decimal" value="' + v(d.farm.taken_n) + '"' + (w ? '' : ' disabled') + '></div></div>' +
				'<label>Bemerkung</label><textarea id="n-notes" rows="2"' + (w ? '' : ' disabled') + '>' + esc(d.farm.notes) + '</textarea>' +
				'<div class="fb-quick">' + (w ? '<button class="fb-btn" id="n-save">Speichern</button>' : '') + '<button class="fb-btn sec" id="n-pdf">Als PDF</button></div></div></div>';
			var num = function (t) { var x = parseFloat(String(t).replace(',', '.')); return isNaN(x) ? null : x; };
			var calc = function () {
				var sh = 0, sn = 0, sa = 0;
				root.querySelectorAll('#fb-body tbody tr[data-f]').forEach(function (tr) {
					var ha = +tr.dataset.ha, app = +tr.dataset.app, nd = num(tr.querySelector('.n-need').value), tot = nd == null ? null : nd * ha;
					tr.querySelector('.n-tot').textContent = tot == null ? '' : fmtNum(tot, 1);
					tr.querySelector('.n-dif').textContent = tot == null ? '' : fmtNum(app - tot, 1);
					sh += ha; sa += app; sn += tot || 0;
				});
				$('#n-sha').textContent = fmtNum(sh, 2); $('#n-sneed').textContent = fmtNum(sn, 1); $('#n-sapp').textContent = fmtNum(sa, 1); $('#n-sdif').textContent = fmtNum(sa - sn, 1);
			};
			root.querySelectorAll('.n-need').forEach(function (i) { i.oninput = calc; });
			calc();
			$('#n-prev').onclick = function () { state.nYear--; viewNitrogen(); };
			$('#n-next').onclick = function () { state.nYear++; viewNitrogen(); };
			$('#n-pdf').onclick = function () { openPdf({ year: y }, 'nbalance/pdf', this); };
			if (w) $('#n-save').onclick = function () {
				var needs = Array.prototype.map.call(root.querySelectorAll('#fb-body tbody tr[data-f]'), function (tr) { return { field_id: +tr.dataset.f, need_ha: tr.querySelector('.n-need').value }; });
				api('/farms/' + state.farm.id + '/nbalance', { method: 'POST', body: { year: y, animal_n: $('#n-animal').value, given_n: $('#n-given').value, taken_n: $('#n-taken').value, notes: $('#n-notes').value, needs: needs }, busy: { button: $('#n-save'), text: 'Speichern …' } })
					.then(function () { viewNitrogen(); setTimeout(function () { msg('Stickstoff-Rechnung ' + y + ' gespeichert.'); }, 300); }).catch(function (e) { msg(e.message, true); });
			};
		}).catch(function (e) { $('#fb-body').innerHTML = '<p>' + esc(e.message) + '</p>'; });
	}

	function legalHtml() {
		var L = C.legal || {}, links = [];
		if (L.imprint) links.push('<a href="' + esc(L.imprint) + '" target="_blank" rel="noopener">Impressum</a>');
		if (L.privacy) links.push('<a href="' + esc(L.privacy) + '" target="_blank" rel="noopener">Datenschutz</a>');
		return '<div class="fb-legal">' + links.join(' · ') + '<details><summary>Hinweise zu Datenschutz und Aufbewahrung</summary><p>Beim Laden der Karte überträgt dein Browser deine IP-Adresse an die Kartenanbieter (Esri, basemap.at, OpenStreetMap, BEV). Die Ortssuche sendet den Suchtext an Nominatim (OpenStreetMap). Das Pflanzenschutzmittel-Register des BAES wird vom Server abgefragt, ohne Betriebsdaten. Fotos von Etiketten werden nur im Browser gelesen. Deine Einträge sind nur für die Personen deines Betriebs sichtbar.</p><p>Aufbewahrung: Einträge werden nie gelöscht, „Löschen“ graut sie nur aus. Pflanzenschutz-Aufzeichnungen mindestens 3 Jahre, Düngeaufzeichnungen (Nitrat-Aktionsprogramm) mindestens 7 Jahre. Allgemeiner Hinweis, kein Rechtstext.</p></details></div>';
	}

	/* ---------- Export ---------- */
	function viewExport() {
		var y = new Date().getFullYear();
		var crops = {}; state.entries.forEach(function (e) { if (e.crop) crops[e.crop] = 1; });
		$('#fb-body').innerHTML = '<div style="max-width:460px"><div class="fb-quick"><button type="button" class="fb-btn sec" data-x="year">Dieses Jahr</button><button type="button" class="fb-btn sec" data-x="last">Letztes Jahr</button><button type="button" class="fb-btn sec" data-x="30">Letzte 30 Tage</button></div>' +
			'<div class="fb-grid2"><div><label>Von</label><input type="date" id="x-from" value="' + y + '-01-01"></div><div><label>Bis</label><input type="date" id="x-to" value="' + today() + '"></div></div>' +
			'<label>Fläche</label><select id="x-field"><option value="">alle</option>' + state.fields.map(function (f) { return '<option value="' + f.id + '">' + esc(f.name) + '</option>'; }).join('') + '</select>' +
			'<label>Tätigkeit</label><select id="x-type"><option value="">alle</option><option value="__psm">nur Pflanzenschutz + Pflanzenstärkung (Spritznachweis)</option>' + opt(TYPES) + '</select>' +
			'<label>Gerät</label><select id="x-dev"><option value="">alle</option>' + state.devices.map(function (d) { return '<option value="' + d.id + '">' + esc(d.name) + '</option>'; }).join('') + '</select>' +
			'<label>Kultur</label><select id="x-crop"><option value="">alle</option>' + Object.keys(crops).sort().map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select>' +
			'<label>Suche (Mittel, Bemerkung)</label><input id="x-q">' +
			'<p id="x-count" class="fb-ahint"></p><div class="fb-quick"><button class="fb-btn" id="x-go">PDF erstellen</button><button class="fb-btn sec" id="x-csv">CSV (Excel)</button><button class="fb-btn sec" id="x-json">JSON (maschinenlesbar)</button></div>' +
			'<p class="fb-ahint">CSV und JSON enthalten alle Angaben je Eintrag (auch EPPO-Code, BBCH, Uhrzeit, Lage der Fläche, Berichtigungen). Stornierte und berichtigte Einträge sind mit Status gekennzeichnet. Aufbewahrung: Pflanzenschutz mindestens 3 Jahre, Düngung (Nitrat-Aktionsprogramm) 7 Jahre. Einträge werden nie gelöscht.</p></div>';
		var cnt = function () {
			var t = $('#x-type').value, n = state.entries.filter(function (e) {
				var q = $('#x-q').value.toLowerCase();
				return (!$('#x-from').value || e.entry_date >= $('#x-from').value) && (!$('#x-to').value || e.entry_date <= $('#x-to').value) &&
					(!$('#x-field').value || String(e.field_id) === $('#x-field').value) &&
					(!t || (t === '__psm' ? (e.type === 'pflanzenschutz' || e.type === 'pflanzenstaerkung') : e.type === t)) &&
					(!$('#x-dev').value || String(e.device_id) === $('#x-dev').value || String(e.device2_id) === $('#x-dev').value) && (!$('#x-crop').value || e.crop === $('#x-crop').value) &&
					(!q || [e.product, e.reg_nr, e.notes, e.reason].join(' ').toLowerCase().indexOf(q) >= 0);
			}).length;
			$('#x-count').textContent = n + ' Einträge kommen in den Export.';
		};
		['x-from', 'x-to', 'x-field', 'x-type', 'x-dev', 'x-crop', 'x-q'].forEach(function (id) { $('#' + id).oninput = $('#' + id).onchange = cnt; });
		root.querySelectorAll('[data-x]').forEach(function (b) {
			b.onclick = function () {
				var k = b.dataset.x, t = today();
				if (k === 'year') { $('#x-from').value = y + '-01-01'; $('#x-to').value = t; }
				else if (k === 'last') { $('#x-from').value = (y - 1) + '-01-01'; $('#x-to').value = (y - 1) + '-12-31'; }
				else { $('#x-from').value = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10); $('#x-to').value = t; }
				cnt();
			};
		});
		cnt();
		var xp = function () { return { from: $('#x-from').value, to: $('#x-to').value, field_id: $('#x-field').value, type: $('#x-type').value, device_id: $('#x-dev').value, crop: $('#x-crop').value, q: $('#x-q').value }; };
		$('#x-go').onclick = function () { openPdf(xp(), null, this); };
		$('#x-csv').onclick = function () { var p = xp(); p.format = 'csv'; openPdf(p, 'export', this); };
		$('#x-json').onclick = function () { var p = xp(); p.format = 'json'; openPdf(p, 'export', this); };
	}
})();
