(function () {
	'use strict';
	var C = window.FELDBUCH, root = document.getElementById('feldbuch-app');
	if (!C || !root) return;
	L.Icon.Default.imagePath = C.leafletImgs;

	var state = { farms: [], farm: null, fields: [], entries: [], devices: [], settings: { region: '', regions: [] }, tab: 'eintraege', sel: null, selDev: null };
	var map, drawn, fieldLayer, tmpGeo = null;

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
	var DKINDS = { traktor: 'Traktor / Geräteträger', hacke: 'Hacke', striegel: 'Striegel', fraese: 'Fräse / Kreiselegge', bodenbearbeitung: 'Pflug / Grubber / Egge', spritze: 'Spritze / Sprühgerät', streuer: 'Streuer', mulcher: 'Mulcher', maehwerk: 'Mähwerk', saemaschine: 'Sämaschine / Pflanzmaschine', entlauber: 'Entlauber / Laub- / Ausdünngerät', vollernter: 'Vollernter', bewaesserung: 'Bewässerung', sonstiges: 'Sonstiges' };
	var KINDS = { schlag: 'Schlag', ried: 'Ried', parzelle: 'Parzelle', 'grünland': 'Grünland', sonstiges: 'Sonstiges' };

	function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
	function $(sel, el) { return (el || root).querySelector(sel); }
	function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
	function fmtDate(s) { var p = s.split('-'); return p[2] + '.' + p[1] + '.' + p[0]; }
	function fmtNum(n, d) { return n == null || n === '' ? '' : Number(n).toLocaleString('de-AT', { maximumFractionDigits: d == null ? 3 : d }); }

	function api(path, opts) {
		opts = opts || {};
		var o = { method: opts.method || 'GET', headers: { 'X-WP-Nonce': C.nonce }, credentials: 'same-origin' };
		if (opts.body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(opts.body); }
		return fetch(C.rest + path, o).then(function (r) {
			return r.json().then(function (j) {
				if (!r.ok) throw new Error(j && j.message ? j.message : 'Fehler ' + r.status);
				return j;
			});
		});
	}
	function msg(text, err) {
		var m = $('#fb-msg'); if (!m) return;
		m.className = 'fb-msg' + (err ? ' err' : ''); m.textContent = text; m.style.display = text ? '' : 'none';
	}

	/* ---------- Start ---------- */
	api('/farms').then(function (f) {
		state.farms = f;
		if (f.length) { state.farm = f[0]; load(); } else renderNoFarm();
	}).catch(function (e) { root.innerHTML = '<p>' + esc(e.message) + '</p>'; });

	function renderNoFarm() {
		root.innerHTML = '<div class="fb-msg">Sie sind noch keinem Betrieb zugeordnet.</div>' + (C.canCreate
			? '<label>Betriebsname</label><input id="fb-fn"><label>Betriebsnummer (optional)</label><input id="fb-fnr"><button class="fb-btn" id="fb-mk">Betrieb anlegen</button>'
			: '<p>Bitte wenden Sie sich an die Administration, um einem Betrieb zugeordnet zu werden.</p>');
		var b = $('#fb-mk');
		if (b) b.onclick = function () {
			api('/farms', { method: 'POST', body: { name: $('#fb-fn').value, betriebsnummer: $('#fb-fnr').value } })
				.then(function () { location.reload(); }).catch(function (e) { alert(e.message); });
		};
	}

	function load() {
		var f = '/farms/' + state.farm.id;
		Promise.all([api(f + '/fields'), api(f + '/entries'), api(f + '/devices'), api(f + '/settings')]).then(function (r) {
			state.fields = r[0]; state.entries = r[1]; state.devices = r[2]; state.settings = r[3]; render();
		}).catch(function (e) { root.innerHTML = '<p>' + esc(e.message) + '</p>'; });
	}

	function canWrite() { return state.farm.role !== 'viewer'; }

	function render() {
		if (map) { map.remove(); map = null; }
		var farmSel = state.farms.length > 1 ? '<select id="fb-farm">' + state.farms.map(function (f) { return '<option value="' + f.id + '"' + (f.id === state.farm.id ? ' selected' : '') + '>' + esc(f.name) + '</option>'; }).join('') + '</select>' : '<strong>' + esc(state.farm.name) + '</strong>';
		var ICO = {
			flaechen: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
			eintraege: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
			geraete: '<circle cx="7" cy="17" r="3"/><circle cx="18" cy="18" r="2"/><path d="M10 17h6M4 14V8h8l3 4h4v6"/>',
			export: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>'
		};
		function svg(k) { return '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICO[k] + '</svg>'; }
		root.innerHTML = '<div class="fb-head"><div class="fb-logo"><svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21V9"/><path d="M12 13c-4 0-6-2-6-6 4 0 6 2 6 6zM12 11c0-3 2-5 6-5 0 3-2 5-6 5z"/></svg></div><div><small>Feldbuch</small>' + farmSel + '</div></div><div class="fb-shell"><div class="fb-tabs">' +
			['eintraege:Einträge', 'flaechen:Flächen', 'geraete:Geräte', 'export:Export (PDF)'].map(function (t) { var p = t.split(':'); return '<button data-t="' + p[0] + '" class="' + (state.tab === p[0] ? 'on' : '') + '">' + svg(p[0]) + '<span>' + p[1] + '</span></button>'; }).join('') +
			'</div><div class="fb-main"><div id="fb-msg" class="fb-msg" style="display:none"></div><div id="fb-body"></div></div></div>';
		root.querySelectorAll('.fb-tabs button').forEach(function (b) { b.onclick = function () { state.tab = b.dataset.t; render(); }; });
		var fs = $('#fb-farm'); if (fs) fs.onchange = function () { state.farm = state.farms.filter(function (f) { return f.id == fs.value; })[0]; load(); };
		({ flaechen: viewFields, eintraege: viewEntries, geraete: viewDevices, export: viewExport })[state.tab]();
	}

	/* ---------- Flächen ---------- */
	function viewFields() {
		var w = canWrite();
		$('#fb-body').innerHTML = '<div class="fb-mapbar"><div class="fb-search"><input id="fb-q" type="search" placeholder="Ort oder Adresse suchen …" autocomplete="off"><button type="button" class="fb-btn sec" id="fb-qgo">Suchen</button><ul id="fb-qres" class="fb-qres" hidden></ul></div>' +
			'<div class="fb-base" id="fb-base"><button type="button" data-b="sat" class="on">Satellit</button><button type="button" data-b="osm">Karte (OSM)</button><button type="button" data-b="ortho">Orthofoto AT</button></div></div>' +
			'<div id="fb-map" class="fb-map"></div><div class="fb-row fb-below"><div class="fb-col">' +
			'<ul class="fb-list" id="fb-flist">' + state.fields.map(function (f) { return '<li data-id="' + f.id + '"' + (state.sel === f.id ? ' class="on"' : '') + '><span>' + esc(f.name) + '<br><small>' + esc(KINDS[f.kind] || f.kind) + (f.crop ? ' · ' + esc(f.crop) : '') + '</small></span><span>' + fmtNum(f.area_ha, 2) + ' ha</span></li>'; }).join('') + '</ul>' +
			(state.fields.length ? '<small>Summe: ' + fmtNum(state.fields.reduce(function (a, f) { return a + f.area_ha; }, 0), 2) + ' ha</small>' : '<p>Noch keine Flächen. ' + (w ? 'Zeichnen Sie oben in der Karte ein Polygon (Symbol links in der Karte) oder importieren Sie Ihre Flächen.' : '') + '</p>') +
			(w ? '<hr><div id="fb-form"><strong>Neue Fläche</strong><p><small>Polygon in der Karte einzeichnen, dann Daten ergänzen.</small></p>' +
				'<label>Name</label><input id="f-name"><div class="fb-grid2"><div><label>Art</label><select id="f-kind">' + opt(KINDS) + '</select></div><div><label>Kultur</label><input id="f-crop"></div></div>' +
				'<label>Schlag-/Feldstücksnr. (optional)</label><input id="f-ref"><button class="fb-btn" id="f-save">Fläche speichern</button> <button class="fb-btn sec" id="f-del" style="display:none">Löschen</button></div>' +
				'<hr><label>Import (GeoJSON oder Shapefile als .zip)</label><input type="file" id="f-imp" accept=".geojson,.json,.zip">' : '') +
			'</div></div>';
		initMap(w);
		$('#fb-flist').querySelectorAll('li').forEach(function (li) { li.onclick = function () { selectField(+li.dataset.id); }; });
		if (w) {
			$('#f-save').onclick = saveField;
			$('#f-imp').onchange = importFile;
			$('#f-del').onclick = delField;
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
		var ortho = L.tileLayer('https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg', { maxZoom: 19, attribution: 'basemap.at' });
		var osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
		map = L.map('fb-map', { layers: [sat] }).setView([47.5, 13.5], 7);
		var bases = { sat: sat, osm: osm, ortho: ortho }, curBase = 'sat';
		$('#fb-base').querySelectorAll('button').forEach(function (b) {
			b.onclick = function () {
				map.removeLayer(bases[curBase]); curBase = b.dataset.b; map.addLayer(bases[curBase]); bases[curBase].bringToBack();
				$('#fb-base').querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
			};
		});
		initSearch();
		fieldLayer = L.featureGroup().addTo(map);
		state.fields.forEach(function (f) {
			if (!f.geometry) return;
			var lyr = L.geoJSON(f.geometry, { style: { color: '#ffd23f', weight: 2, fillOpacity: 0.15 } }).bindTooltip(f.name, { sticky: true });
			lyr.on('click', function () { selectField(f.id); }); lyr._fid = f.id; fieldLayer.addLayer(lyr);
		});
		if (fieldLayer.getLayers().length) map.fitBounds(fieldLayer.getBounds().pad(0.1));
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
	}

	function selectField(id) {
		state.sel = id;
		var f = state.fields.filter(function (x) { return x.id === id; })[0]; if (!f) return;
		$('#fb-flist').querySelectorAll('li').forEach(function (li) { li.classList.toggle('on', +li.dataset.id === id); });
		fieldLayer.eachLayer(function (l) { if (l._fid === id) map.fitBounds(l.getBounds().pad(0.3)); });
		if (!canWrite()) return;
		$('#f-name').value = f.name; $('#f-kind').value = f.kind; $('#f-crop').value = f.crop || ''; $('#f-ref').value = f.ref_nr || '';
		$('#f-save').textContent = 'Änderungen speichern'; $('#f-del').style.display = '';
	}

	function saveField() {
		var body = { name: $('#f-name').value, kind: $('#f-kind').value, crop: $('#f-crop').value, ref_nr: $('#f-ref').value };
		var f = state.fields.filter(function (x) { return x.id === state.sel; })[0];
		var p;
		if (f && !tmpGeo) p = api('/farms/' + state.farm.id + '/fields/' + f.id, { method: 'POST', body: body });
		else { if (tmpGeo) body.geometry = tmpGeo; p = f && tmpGeo ? api('/farms/' + state.farm.id + '/fields/' + f.id, { method: 'POST', body: body }) : api('/farms/' + state.farm.id + '/fields', { method: 'POST', body: body }); }
		p.then(function () { state.sel = null; tmpGeo = null; load(); }).catch(function (e) { msg(e.message, true); });
	}

	function delField() {
		if (!state.sel || !confirm('Fläche löschen? Hat sie schon Einträge, wird sie nur archiviert.')) return;
		api('/farms/' + state.farm.id + '/fields/' + state.sel, { method: 'DELETE' }).then(function () { state.sel = null; load(); }).catch(function (e) { msg(e.message, true); });
	}

	function importFile(ev) {
		var file = ev.target.files[0]; if (!file) return;
		var reader = new FileReader();
		reader.onload = function () {
			var p = /\.zip$/i.test(file.name) ? shp(reader.result) : Promise.resolve(JSON.parse(new TextDecoder().decode(reader.result)));
			p.then(function (gj) {
				var arr = Array.isArray(gj) ? gj : [gj], feats = [];
				arr.forEach(function (c) { (c.features || (c.type === 'Feature' ? [c] : [])).forEach(function (f) { feats.push(f); }); });
				var out = [];
				feats.forEach(function (f, i) {
					if (!f.geometry || ['Polygon', 'MultiPolygon'].indexOf(f.geometry.type) < 0) return;
					var pr = f.properties || {};
					var name = pr.name || pr.NAME || pr.SNAR_BEZEI || pr.FS_KENNZEI || pr.SCHLAG || pr.bezeichnung || ('Fläche ' + (i + 1));
					out.push({ name: String(name), crop: String(pr.crop || pr.KULTUR || pr.SNAR_BEZEI || ''), ref_nr: String(pr.FS_KENNZEI || pr.ref_nr || pr.SCHLAG_NR || ''), geometry: f.geometry });
				});
				if (!out.length) throw new Error('Keine Polygone gefunden. Erwartet wird WGS84 (EPSG:4326). Shapefiles mit .prj werden automatisch umgerechnet.');
				if (!confirm(out.length + ' Flächen importieren?')) return;
				return api('/farms/' + state.farm.id + '/fields/import', { method: 'POST', body: { features: out } }).then(function (r) { state.tab = 'flaechen'; load(); setTimeout(function () { msg(r.imported + ' importiert, ' + r.skipped + ' übersprungen.'); }, 400); });
			}).catch(function (e) { msg(e.message || 'Import fehlgeschlagen.', true); });
		};
		reader.readAsArrayBuffer(file);
	}

	/* ---------- Einträge ---------- */
	function viewEntries() {
		var w = canWrite();
		var form = w ? '<details class="fb-acc" id="e-new"' + (state.entries.length ? '' : ' open') + '><summary>+ Neuer Eintrag</summary><div class="fb-accbody">' +
			'<div class="fb-grid2"><div><label>Tätigkeit</label><select id="e-type">' + opt(TYPES) + '</select></div><div><label>Datum</label><input type="date" id="e-date" value="' + today() + '"></div></div>' +
			'<label>Flächen</label><div class="fb-checks">' + (state.fields.map(function (f) { return '<label><input type="checkbox" class="e-f" value="' + f.id + '"' + (state.fields.length === 1 ? ' checked' : '') + '> ' + esc(f.name) + ' (' + fmtNum(f.area_ha, 2) + ' ha)</label>'; }).join('') || '<small>Zuerst Flächen anlegen.</small>') + '</div>' +
			'<div id="e-ps"><label id="e-prodlbl">Mittel / Produkt</label><input id="e-product" list="e-prodlist"><datalist id="e-prodlist">' + knownProducts() + '</datalist>' +
			'<div class="fb-grid2" id="e-psx"><div><label>Zulassungsnr.</label><input id="e-reg"></div><div><label>Wartefrist (Tage)</label><input id="e-wait" inputmode="numeric"></div></div></div>' +
			'<div class="fb-grid2" id="e-amtbox"><div><label>Menge</label><input id="e-amt" inputmode="decimal"></div><div><label>Einheit</label><select id="e-unit"></select></div></div>' +
			'<details id="e-devbox" style="margin-top:8px"><summary style="cursor:pointer">Gerät und Betriebsstunden (optional)</summary>' +
			'<label>Gerät</label><select id="e-dev"><option value="">kein Gerät</option>' + state.devices.map(function (d) { return '<option value="' + d.id + '">' + esc(d.name) + '</option>'; }).join('') + '<option value="__new">Neues Gerät anlegen …</option></select>' +
			'<div id="e-newdev" style="display:none"><label>Name des neuen Geräts</label><input id="e-devname"><label>Art</label><select id="e-devkind">' + opt(DKINDS) + '</select></div>' +
			'<label>Betriebsstunden</label><input id="e-hours" inputmode="decimal"></details>' +
			'<label>Kultur (leer = von Fläche)</label><input id="e-crop"><label id="e-reasonlbl">Grund</label><input id="e-reason">' +
			'<div class="fb-grid2"><div><label>Anwender</label><input id="e-op"></div><div><label>Witterung</label><input id="e-wx"></div></div>' +
			'<label>Bemerkung</label><textarea id="e-notes" rows="2"></textarea><button class="fb-btn" id="e-save">Eintrag speichern</button></div></details>' : '';
		$('#fb-body').innerHTML = form + '<div style="overflow:auto"><table class="fb-table"><thead><tr><th>Datum</th><th>Fläche</th><th>Tätigkeit</th><th>Mittel / Menge</th><th></th></tr></thead><tbody>' +
			(state.entries.map(function (e) {
				return '<tr><td>' + fmtDate(e.entry_date) + (e.created_at ? '<br><small>' + esc(String(e.created_at).slice(11, 16)) + ' Uhr</small>' : '') + '</td><td>' + esc(e.field_name) + '</td><td>' + esc(TYPES[e.type] || e.type) + '</td><td>' + esc(e.product) + (e.device_name ? '<br><small>Gerät: ' + esc(e.device_name) + (e.hours ? ' · ' + fmtNum(e.hours, 2) + ' h' : '') + '</small>' : '') + (e.amount_per_ha ? '<br><small>' + fmtNum(e.amount_per_ha) + ' ' + esc(e.unit) + ' · gesamt ' + fmtNum(e.total_amount) + '</small>' : '') + (e.reason ? '<br><small>' + esc(e.reason) + '</small>' : '') + '</td><td>' + (state.farm.role === 'owner' ? '<button class="fb-btn del" data-id="' + e.id + '">×</button>' : '') + '</td></tr>';
			}).join('') || '<tr><td colspan="5">Noch keine Einträge.</td></tr>') + '</tbody></table></div>';
		if (!w) return;
		var typ = $('#e-type');
		typ.onchange = function () {
			var c = CFG[typ.value] || {};
			$('#e-ps').style.display = c.prod ? '' : 'none';
			if (c.prod) $('#e-prodlbl').textContent = c.prod;
			$('#e-psx').style.display = c.ps ? '' : 'none';
			$('#e-amtbox').style.display = c.units && c.units.length ? '' : 'none';
			$('#e-unit').innerHTML = (c.units || []).map(function (u) { return '<option>' + esc(u) + '</option>'; }).join('');
			$('#e-reasonlbl').textContent = c.reason || 'Bemerkung';
			var pl = $('#e-prodlist'); pl.innerHTML = (c.procs ? c.procs.map(function (p) { return '<option value="' + esc(p) + '">'; }).join('') : knownProducts());
			$('#e-devkind').value = c.dev || 'sonstiges';
		};
		$('#e-dev').onchange = function () { $('#e-newdev').style.display = this.value === '__new' ? '' : 'none'; };
		typ.onchange();
		$('#e-save').onclick = saveEntry;
		root.querySelectorAll('.fb-btn.del').forEach(function (b) { b.onclick = function () { if (confirm('Eintrag löschen?')) api('/farms/' + state.farm.id + '/entries/' + b.dataset.id, { method: 'DELETE' }).then(load); }; });
	}
	function knownProducts() {
		var seen = {}; state.entries.forEach(function (e) { if (e.product) seen[e.product] = 1; });
		return Object.keys(seen).map(function (p) { return '<option value="' + esc(p) + '">'; }).join('');
	}
	function saveEntry() {
		var ids = Array.prototype.map.call(root.querySelectorAll('.e-f:checked'), function (c) { return +c.value; });
		var body = { type: $('#e-type').value, entry_date: $('#e-date').value, field_ids: ids, product: $('#e-product').value, reg_nr: $('#e-reg').value, waiting_days: $('#e-wait').value, unit: $('#e-amtbox').style.display === 'none' ? '' : $('#e-unit').value, amount_per_ha: $('#e-amtbox').style.display === 'none' ? '' : $('#e-amt').value, crop: $('#e-crop').value, reason: $('#e-reason').value, operator: $('#e-op').value, weather: $('#e-wx').value, notes: $('#e-notes').value };
		if (!body.crop) delete body.crop;
		var dv = $('#e-dev').value;
		if (dv === '__new') { body.device_name = $('#e-devname').value; body.device_kind = $('#e-devkind').value; } else if (dv) body.device_id = +dv;
		body.hours = $('#e-hours').value;
		api('/farms/' + state.farm.id + '/entries', { method: 'POST', body: body }).then(function (r) { load(); setTimeout(function () { msg(r.created + ' Eintrag/Einträge gespeichert.' + (r.warnings && r.warnings.length ? ' Hinweis: ' + r.warnings.join(' ') : ''), !!(r.warnings && r.warnings.length)); }, 400); }).catch(function (e) { msg(e.message, true); });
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
	function viewDevices() {
		var w = canWrite();
		$('#fb-body').innerHTML = '<div class="fb-row"><div class="fb-col"><p><small>Geräte sind freiwillig. Legen Sie nur an, was Sie dokumentieren oder warten wollen.</small></p><ul class="fb-list" id="fb-dlist">' +
			state.devices.map(function (d) { return '<li data-id="' + d.id + '"' + (state.selDev === d.id ? ' class="on"' : '') + '><span>' + esc(d.name) + '<br><small>' + esc(DKINDS[d.kind] || d.kind) + '</small></span><span>' + devChips(d) + '</span></li>'; }).join('') + '</ul>' +
			(state.devices.length ? '' : '<p>Noch keine Geräte.</p>') +
			(w ? '<button class="fb-btn sec" id="d-new">Neues Gerät</button>' : '') + '</div><div class="fb-col" style="flex:2 1 420px" id="d-form"></div></div>';
		$('#fb-dlist').querySelectorAll('li').forEach(function (li) { li.onclick = function () { state.selDev = +li.dataset.id; viewDevices(); }; });
		if (w) $('#d-new').onclick = function () { state.selDev = 0; viewDevices(); };
		if (state.selDev !== null) deviceForm(state.selDev);
	}
	function fmtD(s) { return s ? fmtDate(s) : ''; }
	function deviceForm(id) {
		var w = canWrite(), d = state.devices.filter(function (x) { return x.id === id; })[0] || { name: '', kind: 'sonstiges', history: [], insp: { status: 'aus' } };
		var isOwner = state.farm.role === 'owner';
		var regOpts = '<option value="">Bundesland / Land wählen</option>' + state.settings.regions.map(function (r) { return '<option value="' + r.code + '"' + (r.code === state.settings.region ? ' selected' : '') + '>' + esc(r.label) + '</option>'; }).join('');
		var reg = state.settings.regions.filter(function (r) { return r.code === state.settings.region; })[0];
		var h = '<strong>' + (d.id ? esc(d.name) : 'Neues Gerät') + '</strong>' +
			'<div class="fb-grid2"><div><label>Name</label><input id="d-name" value="' + esc(d.name) + '"></div><div><label>Art</label><select id="d-kind">' + opt(DKINDS) + '</select></div></div>' +
			'<details' + (d.id ? '' : '') + '><summary style="cursor:pointer;margin-top:8px">Mehr Angaben (optional)</summary>' +
			'<div class="fb-grid2"><div><label>Kaufdatum</label><input type="date" id="d-buy" value="' + esc(d.purchase_date || '') + '"></div><div><label>Notiz</label><input id="d-notes" value="' + esc(d.notes || '') + '"></div></div>' +
			'<p style="margin:10px 0 0"><strong style="font-weight:500">Wartungsintervall</strong> <small>(fällig, sobald eines erreicht ist)</small></p>' +
			'<div class="fb-grid3"><div><label>Monate</label><input id="d-im" inputmode="numeric" value="' + esc(d.interval_months || '') + '"></div><div><label>Hektar</label><input id="d-ih" inputmode="decimal" value="' + esc(d.interval_ha || '') + '"></div><div><label>Stunden</label><input id="d-iu" inputmode="decimal" value="' + esc(d.interval_hours || '') + '"></div></div>' +
			'<label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="d-insp" style="width:auto"' + (d.inspect_required ? ' checked' : '') + '> Prüfpflichtiges Pflanzenschutzgerät (Plakette / Pickerl)</label>' +
			'<div id="d-inspbox" style="display:none"><div class="fb-grid3"><div><label>Letzte Prüfung</label><input type="date" id="d-idate" value="' + esc(d.insp_date || '') + '"></div><div><label>Plakettennummer</label><input id="d-iplq" value="' + esc(d.insp_plaque || '') + '"></div><div><label>Gültig bis (überschreibt)</label><input type="date" id="d-iuntil" value="' + esc(d.insp_valid_until || '') + '"></div></div>' +
			'<label>Land / Bundesland des Betriebs</label>' + (isOwner ? '<select id="d-region">' + regOpts + '</select>' : '<input disabled value="' + esc(reg ? reg.label : 'nicht gewählt') + '">') +
			'<p id="d-insphint" style="font-size:13px;margin:6px 0 0"></p></div></details>' +
			(w ? '<button class="fb-btn" id="d-save">' + (d.id ? 'Änderungen speichern' : 'Gerät speichern') + '</button> ' + (d.id ? '<button class="fb-btn sec" id="d-del">Entfernen</button>' : '') : '');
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
				else if (!state.settings.region) hint = 'Ohne Land oder Bundesland wird nichts berechnet. Das Datum „Gültig bis“ können Sie von Hand eintragen.';
				if (reg && reg.status !== 'verified') hint += ' Achtung: Regeln für diese Region sind nicht vollständig bestätigt. ' + reg.note;
			}
			$('#d-insphint').textContent = hint;
		};
		$('#d-insp').onchange = upd; upd();
		if (!d.id) $('#d-kind').onchange = function () { if ($('#d-kind').value === 'spritze') { $('#d-insp').checked = true; upd(); } };
		if (!w) return;
		$('#d-save').onclick = function () {
			var body = { name: $('#d-name').value, kind: $('#d-kind').value, notes: $('#d-notes').value, purchase_date: $('#d-buy').value, interval_months: $('#d-im').value, interval_ha: $('#d-ih').value, interval_hours: $('#d-iu').value, inspect_required: $('#d-insp').checked, insp_date: $('#d-idate').value, insp_plaque: $('#d-iplq').value, insp_valid_until: $('#d-iuntil').value };
			var f = '/farms/' + state.farm.id, rg = $('#d-region');
			var p = d.id ? api(f + '/devices/' + d.id, { method: 'POST', body: body }) : api(f + '/devices', { method: 'POST', body: body });
			p.then(function (r) { if (!d.id && r.id) state.selDev = r.id; if (rg && body.inspect_required && rg.value !== state.settings.region) return api(f + '/settings', { method: 'POST', body: { region: rg.value } }); })
				.then(load).catch(function (e) { msg(e.message, true); });
		};
		var del = $('#d-del');
		if (del) del.onclick = function () { if (confirm('Gerät entfernen? Bisherige Einträge bleiben erhalten.')) api('/farms/' + state.farm.id + '/devices/' + d.id, { method: 'DELETE' }).then(function () { state.selDev = null; load(); }).catch(function (e) { msg(e.message, true); }); };
		var ms = $('#m-save');
		if (ms) ms.onclick = function () { api('/farms/' + state.farm.id + '/devices/' + d.id + '/maintenance', { method: 'POST', body: { maint_date: $('#m-date').value, description: $('#m-text').value } }).then(load).catch(function (e) { msg(e.message, true); }); };
	}

	/* ---------- Export ---------- */
	function viewExport() {
		var y = new Date().getFullYear();
		$('#fb-body').innerHTML = '<div style="max-width:420px"><div class="fb-grid2"><div><label>Von</label><input type="date" id="x-from" value="' + y + '-01-01"></div><div><label>Bis</label><input type="date" id="x-to" value="' + today() + '"></div></div>' +
			'<label>Fläche</label><select id="x-field"><option value="">alle</option>' + state.fields.map(function (f) { return '<option value="' + f.id + '">' + esc(f.name) + '</option>'; }).join('') + '</select>' +
			'<label>Tätigkeit</label><select id="x-type"><option value="">alle</option>' + opt(TYPES) + '</select>' +
			'<button class="fb-btn" id="x-go">PDF erstellen</button></div>';
		$('#x-go').onclick = function () {
			var q = ['from=' + $('#x-from').value, 'to=' + $('#x-to').value, 'field_id=' + $('#x-field').value, 'type=' + $('#x-type').value, '_wpnonce=' + encodeURIComponent(C.nonce)].join('&');
			window.open(C.rest + '/farms/' + state.farm.id + '/pdf?' + q, '_blank');
		};
	}
})();
