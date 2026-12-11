/* agridoc – Einrichtung dieses Geräts (Bildschirm 1) und Post-it (Bildschirm 3).
   Schnittstelle: window.FeldbuchSetup { run, postit, isStandalone }  */
(function () {
	'use strict';

	var deferredPrompt = null;
	var promptListeners = [];
	// Ereignis früh abfangen und merken.
	window.addEventListener('beforeinstallprompt', function (e) {
		e.preventDefault();
		deferredPrompt = e;
		promptListeners.slice().forEach(function (fn) { try { fn(); } catch (x) {} });
	});
	window.addEventListener('appinstalled', function () { deferredPrompt = null; });

	var ua = function () { return navigator.userAgent || ''; };

	function isStandalone() {
		try {
			if (window.navigator.standalone === true) return true;
			return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
		} catch (e) { return false; }
	}
	function isIOS() {
		var u = ua();
		return /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1);
	}
	function defaultName() {
		var u = ua();
		if (/iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return 'Mein iPad';
		if (/iPhone|iPod|Android/.test(u)) return 'Mein Handy';
		return 'Mein PC';
	}

	function el(tag, cls, text) {
		var n = document.createElement(tag);
		if (cls) n.className = cls;
		if (text != null) n.textContent = text;
		return n;
	}
	function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

	function logoEl(C) {
		var img = el('img', 'fb-setup-logo');
		img.src = C && C.logo ? C.logo : '';
		img.alt = 'agridoc';
		img.decoding = 'async';
		return img;
	}

	function roleLabel(r) {
		var m = { owner: 'Inhaber', inhaber: 'Inhaber', admin: 'Verwalter', manager: 'Verwalter', member: 'Mitarbeiter', worker: 'Mitarbeiter', recorder: 'Erfasser', viewer: 'Nur lesen' };
		return m[String(r || '').toLowerCase()] || r || '';
	}

	/* ---------- Schlüssel / QR ---------- */
	function normKey(s) {
		return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
	}
	function prettyKey(s) {
		var k = normKey(s);
		return k.replace(/(.{3})(?=.)/g, '$1-');
	}
	// Liest Adresse und Schlüssel aus einem QR-Inhalt (URL mit #setup=…).
	function parseQR(text) {
		var m = /#setup=([^&\s]+)/.exec(text || '');
		if (!m) return null;
		var key;
		try { key = decodeURIComponent(m[1]); } catch (e) { key = m[1]; }
		var url = String(text).split('#')[0];
		return { key: key, url: url };
	}
	function hashKey() {
		var m = /[#&]setup=([^&]+)/.exec(location.hash || '');
		if (!m) return '';
		try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
	}

	/* ---------- REST ---------- */
	function register(C, key, name) {
		return fetch(C.rest.replace(/\/$/, '') + '/clients/register', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			credentials: 'omit',
			body: JSON.stringify({ key: key, name: name })
		}).then(function (r) {
			return r.json().catch(function () { return {}; }).then(function (j) {
				if (!r.ok) {
					var err = new Error((j && j.message) || '');
					err.status = r.status;
					err.code = j && j.code;
					throw err;
				}
				return j;
			});
		});
	}
	function friendlyError(e) {
		var s = e && e.status;
		if (s === 429) return 'Zu viele Versuche. Bitte warte eine Stunde und versuche es dann noch einmal.';
		if (s === 400 || s === 403 || s === 404 || s === 410) return 'Dieser Schlüssel ist nicht gültig oder abgelaufen. Erstelle in agridoc am anderen Gerät einen neuen Schlüssel (er gilt 10 Minuten und nur einmal).';
		if (s >= 500) return 'Der Server hat gerade ein Problem. Bitte versuche es gleich noch einmal.';
		return 'Keine Verbindung zum Server. Prüfe dein Netz und die Adresse und versuche es noch einmal.';
	}

	/* ---------- Kamera ---------- */
	function Scanner(video, onText, onError) {
		var stream = null, timer = null, stopped = false, detector = null;
		var canvas = document.createElement('canvas');
		var ctx = canvas.getContext('2d', { willReadFrequently: true });
		function loadJsQR() {
			if (typeof window.jsQR === 'function') return Promise.resolve();
			return new Promise(function (res, rej) {
				var src = (window.FELDBUCH && window.FELDBUCH.jsqr) || (scriptBase() + 'vendor/jsqr/jsQR.js');
				var s = document.createElement('script');
				s.src = src; s.onload = function () { res(); }; s.onerror = function () { rej(new Error('jsqr')); };
				document.head.appendChild(s);
			});
		}
		function tick() {
			if (stopped) return;
			if (video.readyState >= 2 && video.videoWidth) {
				var p;
				if (detector) {
					p = detector.detect(video).then(function (codes) { return codes && codes[0] ? codes[0].rawValue : ''; });
				} else {
					var w = video.videoWidth, h = video.videoHeight, sc = Math.min(1, 640 / w);
					canvas.width = Math.round(w * sc); canvas.height = Math.round(h * sc);
					ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
					var d = ctx.getImageData(0, 0, canvas.width, canvas.height);
					var r = window.jsQR(d.data, d.width, d.height, { inversionAttempts: 'dontInvert' });
					p = Promise.resolve(r ? r.data : '');
				}
				p.then(function (txt) {
					if (stopped) return;
					if (txt) { var res = onText(txt); if (res) return; }
					timer = setTimeout(tick, 150);
				}, function () { timer = setTimeout(tick, 300); });
			} else {
				timer = setTimeout(tick, 150);
			}
		}
		this.stop = function () {
			stopped = true;
			if (timer) clearTimeout(timer);
			if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
			stream = null;
			try { video.srcObject = null; } catch (e) {}
		};
		this.start = function () {
			if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { onError('nocam'); return; }
			var prep = Promise.resolve();
			if ('BarcodeDetector' in window) {
				try { detector = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { detector = null; }
			}
			if (!detector) prep = loadJsQR();
			prep.then(function () {
				return navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
			}).then(function (s) {
				if (stopped) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
				stream = s;
				video.setAttribute('playsinline', '');
				video.muted = true;
				video.srcObject = s;
				var pl = video.play(); if (pl && pl.catch) pl.catch(function () {});
				tick();
			}).catch(function (e) {
				onError(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'denied' : (e && e.message === 'jsqr' ? 'nolib' : 'nocam'));
			});
		};
	}
	function scriptBase() {
		var list = document.getElementsByTagName('script');
		for (var i = 0; i < list.length; i++) {
			var m = /^(.*\/)setup\.js(\?.*)?$/.exec(list[i].src || '');
			if (m) return m[1];
		}
		return '';
	}

	/* ---------- Bildschirm 1 ---------- */
	function run(root, C, done) {
		C = C || {};
		var scanner = null;
		clear(root);
		var wrap = el('div', 'fb-setup');
		var card = el('div', 'fb-setup-card');
		wrap.appendChild(card);
		root.appendChild(wrap);

		var head = el('div', 'fb-setup-head');
		head.appendChild(logoEl(C));
		head.appendChild(el('h2', 'fb-setup-title', 'agridoc einrichten'));
		card.appendChild(head);
		card.appendChild(el('p', 'fb-setup-lead', 'Verbinde dieses Gerät mit deinem Betrieb. Den QR-Code oder den Schlüssel erstellst du in agridoc am Gerät, auf dem du schon angemeldet bist (Tab Betrieb).'));

		var scanBox = el('div', 'fb-setup-scanbox');
		var scanBtn = el('button', 'fb-setup-btn fb-setup-btn-primary', 'QR-Code scannen');
		scanBtn.type = 'button';
		scanBox.appendChild(scanBtn);
		var scanArea = el('div', 'fb-setup-scanarea');
		scanArea.hidden = true;
		scanBox.appendChild(scanArea);
		card.appendChild(scanBox);

		card.appendChild(el('div', 'fb-setup-or', 'oder von Hand'));

		var form = el('form', 'fb-setup-form');
		form.noValidate = true;
		function field(id, label, value, attrs) {
			var f = el('div', 'fb-setup-field');
			var l = el('label', 'fb-setup-label', label); l.htmlFor = id;
			var i = el('input', 'fb-setup-input'); i.id = id; i.value = value || '';
			for (var k in attrs) i.setAttribute(k, attrs[k]);
			f.appendChild(l); f.appendChild(i);
			form.appendChild(f);
			return i;
		}
		var curUrl = (C.appUrl || location.href.split('#')[0]);
		var urlIn = field('fb-setup-url', 'Adresse', curUrl, { type: 'url', inputmode: 'url', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
		var keyIn = field('fb-setup-key', 'Schlüssel', hashKey() ? prettyKey(hashKey()) : '', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABC-DEF-GHJ-KMN' });
		var nameIn = field('fb-setup-name', 'Name dieses Geräts', defaultName(), { type: 'text', autocomplete: 'off', maxlength: '60' });
		var err = el('div', 'fb-setup-error'); err.setAttribute('role', 'alert');
		form.appendChild(err);
		var go = el('button', 'fb-setup-btn fb-setup-btn-primary', 'Gerät verbinden'); go.type = 'submit';
		form.appendChild(go);
		card.appendChild(form);

		function showErr(t) { err.textContent = t || ''; }
		function stopScan() {
			if (scanner) { scanner.stop(); scanner = null; }
			scanArea.hidden = true; clear(scanArea);
			scanBtn.hidden = false;
		}
		function gotKey(p) {
			if (p.url) urlIn.value = p.url;
			keyIn.value = prettyKey(p.key);
			stopScan();
			showErr('');
			nameIn.focus();
		}

		scanBtn.addEventListener('click', function () {
			showErr('');
			scanBtn.hidden = true;
			scanArea.hidden = false; clear(scanArea);
			var consent = el('div', 'fb-setup-consent');
			consent.appendChild(el('p', null, 'agridoc möchte die Kamera benutzen, um den QR-Code zu lesen. Das Bild bleibt in deinem Gerät und wird nicht hochgeladen.'));
			var row = el('div', 'fb-setup-row');
			var ok = el('button', 'fb-setup-btn fb-setup-btn-primary', 'Kamera erlauben'); ok.type = 'button';
			var no = el('button', 'fb-setup-btn fb-setup-btn-ghost', 'Abbrechen'); no.type = 'button';
			row.appendChild(ok); row.appendChild(no);
			consent.appendChild(row);
			scanArea.appendChild(consent);
			ok.focus();
			no.addEventListener('click', stopScan);
			ok.addEventListener('click', function () {
				clear(scanArea);
				var vwrap = el('div', 'fb-setup-video');
				var video = el('video'); video.setAttribute('aria-label', 'Kamerabild');
				vwrap.appendChild(video);
				vwrap.appendChild(el('div', 'fb-setup-frame'));
				scanArea.appendChild(vwrap);
				scanArea.appendChild(el('p', 'fb-setup-hint', 'Halte die Kamera auf den QR-Code.'));
				var stop = el('button', 'fb-setup-btn fb-setup-btn-ghost', 'Abbrechen'); stop.type = 'button';
				stop.addEventListener('click', stopScan);
				scanArea.appendChild(stop);
				scanner = new Scanner(video, function (txt) {
					var p = parseQR(txt);
					if (!p) { showErr('Das ist nicht der QR-Code von agridoc. Erstelle in agridoc einen neuen Einrichtungs-QR-Code.'); return false; }
					gotKey(p); return true;
				}, function (why) {
					stopScan();
					showErr(why === 'denied'
						? 'Die Kamera ist nicht erlaubt. Erlaube sie in den Browser-Einstellungen oder gib die Adresse und den Schlüssel von Hand ein.'
						: 'Die Kamera lässt sich nicht öffnen. Gib die Adresse und den Schlüssel von Hand ein.');
				});
				scanner.start();
			});
		});

		form.addEventListener('submit', function (ev) {
			ev.preventDefault();
			showErr('');
			var key = normKey(keyIn.value);
			var name = nameIn.value.replace(/\s+/g, ' ').trim() || defaultName();
			if (key.length !== 12) { showErr('Der Schlüssel hat 12 Zeichen, zum Beispiel ABC-DEF-GHJ-KMN. Bitte prüfe deine Eingabe.'); keyIn.focus(); return; }
			var u;
			try { u = new URL((urlIn.value || '').trim(), location.href); } catch (e) { u = null; }
			if (!u || !/^https?:$/.test(u.protocol)) { showErr('Bitte gib die Adresse deiner agridoc-Seite ein, zum Beispiel https://meinhof.de/app/.'); urlIn.focus(); return; }
			if (u.origin !== location.origin) {
				// Andere Seite: dort öffnen, dort wird eingerichtet.
				u.hash = 'setup=' + key; u.searchParams.set('source', 'pwa');
				location.href = u.toString();
				return;
			}
			go.disabled = true; go.textContent = 'Verbinde …';
			register(C, key, name).then(function (res) {
				try { localStorage.setItem('fb_token', res.token); } catch (e) {}
				try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
				stopScan();
				var farm = res.farms && res.farms[0];
				postit(root, C, { farm: farm && farm.name, role: farm && farm.role }, function () { done && done(res); });
			}).catch(function (e) {
				go.disabled = false; go.textContent = 'Gerät verbinden';
				showErr(friendlyError(e));
			});
		});

		if (keyIn.value) nameIn.focus();
	}

	/* ---------- Bildschirm 3: Post-it ---------- */
	function postit(root, C, info, done) {
		C = C || {}; info = info || {};
		var finished = false;
		function finish(r) { if (finished) return; finished = true; done && done(r); }
		if (isStandalone()) { finish({ skipped: true }); return; }

		clear(root);
		var wrap = el('div', 'fb-setup fb-setup-final');
		var note = el('div', 'fb-setup-postit');
		note.appendChild(logoEl(C));
		note.appendChild(el('h2', 'fb-setup-ready', 'Du bist jetzt bereit!'));
		note.appendChild(el('p', 'fb-setup-readytext', 'Drücke auf Installieren und es kann losgehen.'));
		var side = el('div', 'fb-setup-side');
		var slot = el('div', 'fb-setup-slot');
		side.appendChild(slot);
		if (info.farm || info.role) {
			var t = 'Verbunden mit ' + (info.farm || 'deinem Betrieb') + (info.role ? ' als ' + roleLabel(info.role) : '');
			side.appendChild(el('p', 'fb-setup-connected', t));
		}
		wrap.appendChild(note); wrap.appendChild(side);
		root.appendChild(wrap);

		function renderSlot() {
			clear(slot);
			var b;
			if (isIOS()) {
				var h = el('div', 'fb-setup-iosnote');
				h.appendChild(el('strong', null, 'Teilen → Zum Home-Bildschirm'));
				h.appendChild(el('span', null, 'Tippe in Safari unten auf das Teilen-Symbol und wähle „Zum Home-Bildschirm“.'));
				slot.appendChild(h);
				b = el('button', 'fb-setup-btn fb-setup-btn-ghost', 'Loslegen');
				b.type = 'button';
				b.addEventListener('click', function () { finish({ installed: false }); });
				slot.appendChild(b);
			} else if (deferredPrompt) {
				b = el('button', 'fb-setup-btn fb-setup-btn-install', 'Installieren');
				b.type = 'button';
				b.addEventListener('click', function () {
					var p = deferredPrompt; deferredPrompt = null;
					if (!p) { finish({ installed: false }); return; }
					b.disabled = true;
					Promise.resolve(p.prompt()).then(function () { return p.userChoice; }).then(function (c) {
						finish({ installed: !!(c && c.outcome === 'accepted') });
					}, function () { finish({ installed: false }); });
				});
				slot.appendChild(b);
			} else {
				slot.appendChild(el('p', 'fb-setup-go', 'Du kannst loslegen.'));
				b = el('button', 'fb-setup-btn fb-setup-btn-install', 'Loslegen');
				b.type = 'button';
				b.addEventListener('click', function () { finish({ installed: false }); });
				slot.appendChild(b);
			}
			b.focus();
		}
		var onEv = function () { if (!finished && !isIOS()) renderSlot(); };
		promptListeners.push(onEv);
		renderSlot();
	}

	window.FeldbuchSetup = { run: run, postit: postit, isStandalone: isStandalone };
})();
