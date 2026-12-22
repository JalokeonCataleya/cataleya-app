// Cataleya — sezione Magazzino: elenco, ricerca e collegamento con il modello 3D.
// L'inventario arriva dal Google Script (azione "magazzino", che legge Notion) e resta salvato sul telefono,
// così la ricerca funziona anche senza rete. Usa le funzioni comuni definite in cataleya-app.html.
(function () {
    'use strict';

    const CHIAVE = 'cataleya_v3_magazzino';
    const VALIDITA_MS = 5 * 60 * 1000;
    const SINONIMI = { bombolett: 'spray', bombol: 'spray', aerosol: 'spray' };

    let righe = [], aggiornatoAl = null, ultimoTentativo = 0, problema = '';
    let luogo = '', zona = '', lavoro = '', selezionata = '';   // zona: scelta toccando il modello
    let modello = null, caricamento3D = null, inCorso = null;

    const $ = id => document.getElementById(id);

    // ── Dal campo "Cassa" (e "Posizione") di Notion alla zona del modello ──
    const ZONA_CASSA = {
        'cassa 1': 'c1', 'cassa 2': 'c2', 'cassa 3': 'c3', 'cassa 4': 'c4',
        'mobiletto alto': 'mobAlto', 'mobiletto basso': 'mobBasso',
        'vano elettronica': 'mobBasso', 'vano idraulica': 'mobBasso',
        'armadietto alto': 'armadietto'
    };
    function norm(t) { return String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
    function zonaDi(r) {
        const cassa = norm(r.cassa).trim(), pos = norm(r.posizione);
        if (ZONA_CASSA[cassa]) return ZONA_CASSA[cassa];
        if (cassa !== 'fuori casse') return null;
        if (/tra (il )?mobiletto e (le )?casse/.test(pos)) return 'traMobECasse';
        if (/dietro (al |il )?mobiletto/.test(pos)) return 'dietroMob';
        if (/sopra (al |il )?mobiletto/.test(pos)) return 'mobSopra';
        if (/^appes/.test(pos)) return 'appeso';
        return null;
    }
    function luogoDi(r) { return r.cassa || 'Senza cassa'; }

    // ── Ricerca: tutte le parole devono comparire, senza badare ad accenti e plurali ──
    function radice(p) { return p.length > 4 ? p.replace(/[aeio]+$/, '') : p; }
    function parole(q) {
        return norm(q).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(p => p.length > 1).map(p => {
            const r = radice(p);
            return SINONIMI[r] ? [r, SINONIMI[r]] : [r];
        });
    }
    function prepara(elenco) {
        return elenco.filter(r => r && r.oggetto).map((r, i) => Object.assign({}, r, {
            lavori: Array.isArray(r.lavori) ? r.lavori : [],
            _id: String(r.id || i),
            _testo: norm([r.oggetto, r.cassa, r.posizione, r.categoria, r.note, r.stato, (r.lavori || []).join(' ')].join(' ')).replace(/[^a-z0-9]+/g, ' ')
        }));
    }
    function filtrate(senzaLuogo) {
        const p = parole($('mag-search').value);
        return righe.filter(r =>
            (senzaLuogo || !luogo || luogoDi(r) === luogo) &&
            (senzaLuogo || !zona || zonaDi(r) === zona) &&
            (!lavoro || r.lavori.indexOf(lavoro) >= 0) &&
            p.every(alternative => alternative.some(x => r._testo.indexOf(x) >= 0)));
    }

    // ── Disegno della pagina ──
    function disegna(muoviModello) {
        const inCerca = !!($('mag-search').value.trim() || luogo || zona || lavoro);
        const perChip = filtrate(true), trovate = filtrate(false);

        $('mag-count').textContent = righe.length || '—';
        $('mag-agg').textContent = aggiornatoAl ? 'aggiornato ' + new Date(aggiornatoAl).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'mai scaricato';
        const verificare = righe.filter(r => /^da (verificare|testare)$/i.test(r.stato || '') || /^da verificare$/i.test(r.base || '')).length;
        $('mag-verifica').textContent = righe.length ? verificare : '—';

        const conta = {};
        perChip.forEach(r => { const l = luogoDi(r); conta[l] = (conta[l] || 0) + 1; });
        if (luogo && !conta[luogo]) conta[luogo] = 0;
        $('mag-luoghi').innerHTML = Object.keys(conta).sort((a, b) => a.localeCompare(b, 'it', { numeric: true })).map(l =>
            '<button type="button" data-luogo="' + escapeHtml(l) + '" class="' + (l === luogo ? 'active' : '') + '" aria-pressed="' + (l === luogo) + '">' +
            escapeHtml(l) + ' <small>' + conta[l] + '</small></button>').join('');

        const lavori = [...new Set(righe.flatMap(r => r.lavori))].sort((a, b) => a.localeCompare(b, 'it'));
        $('mag-lavoro').innerHTML = '<option value="">Tutti i lavori</option>' + lavori.map(l =>
            '<option' + (l === lavoro ? ' selected' : '') + '>' + escapeHtml(l) + '</option>').join('');

        $('mag-avviso').textContent = problema;
        $('mag-avviso').style.display = problema ? '' : 'none';

        let stato;
        if (!righe.length) stato = problema ? '' : 'Scarico l\'inventario…';
        else if (!inCerca) stato = 'Scrivi cosa cerchi, oppure tocca una cassa nel modello.';
        else if (!trovate.length) stato = 'Non trovo niente. Prova con un\'altra parola o togli un filtro.';
        else {
            const fuori = trovate.filter(r => !zonaDi(r)).length;
            stato = trovate.length + (trovate.length === 1 ? ' oggetto' : ' oggetti') + (fuori ? ' · ' + fuori + ' in un posto che non è nel modello 3D' : '');
        }
        $('mag-stato').textContent = stato;
        $('mag-azzera').style.display = inCerca ? '' : 'none';

        const ordinate = trovate.slice().sort((a, b) =>
            luogoDi(a).localeCompare(luogoDi(b), 'it', { numeric: true }) || a.oggetto.localeCompare(b.oggetto, 'it'));
        let gruppo = null, html = '';
        (inCerca ? ordinate : []).forEach(r => {
            if (luogoDi(r) !== gruppo) { gruppo = luogoDi(r); html += '<div class="area-title">' + escapeHtml(gruppo) + '</div>'; }
            const meta = [r.posizione && '📍 ' + r.posizione, r.quantita, r.stato, r.note].filter(Boolean).join(' · ');
            html += '<div class="v3-item mag-item' + (r._id === selezionata ? ' sel' : '') + '" role="button" tabindex="0" data-id="' + escapeHtml(r._id) + '">' +
                '<div class="v3-item-body"><div class="v3-item-title">' + escapeHtml(r.oggetto) + '</div>' +
                (meta ? '<div class="v3-item-meta">' + escapeHtml(meta) + '</div>' : '') + '</div>' +
                (zonaDi(r) ? '' : '<span class="v3-item-meta">non nel 3D</span>') + '</div>';
        });
        $('mag-list').innerHTML = html;

        if (muoviModello && modello) {
            if (!inCerca) { modello.illumina([]); modello.inquadraTutto(); }
            else modello.illumina([...new Set(trovate.map(zonaDi).filter(Boolean))]);
        }
    }

    function scegliRiga(id) {
        const r = righe.find(x => x._id === id);
        if (!r) return;
        selezionata = id;
        document.querySelectorAll('#mag-list .mag-item').forEach(el => el.classList.toggle('sel', el.dataset.id === id));
        const z = zonaDi(r);
        if (!modello) return;
        modello.illumina(z ? [z] : []);
        if (z) $('mag-stage').scrollIntoView({ block: 'center', behavior: 'smooth' });
    }

    function toccataZona(id) {
        $('mag-search').value = ''; luogo = ''; lavoro = ''; selezionata = '';
        zona = id;
        disegna(false);
        modello.illumina([id]);
        if (righe.length && !filtrate(false).length) $('mag-stato').textContent = 'Qui non risulta registrato niente.';
    }

    // ── Dati ──
    function daCache() {
        const c = _lsGet(CHIAVE, null);
        if (c && Array.isArray(c.righe)) { righe = prepara(c.righe); aggiornatoAl = c.ts; }
    }
    async function scarica() {
        if (!getScriptUrl()) { problema = 'Manca il collegamento allo script Google: aprilo da ⋯ Altro → Collegamento Google Sheet.'; return; }
        if (!navigator.onLine) { problema = righe.length ? '' : 'Sei senza rete e l\'inventario non è mai stato scaricato su questo telefono.'; return; }
        try {
            const json = await _gasFetch({ action: 'magazzino', _: Date.now() });
            if (json && Array.isArray(json.magazzino)) {
                righe = prepara(json.magazzino);
                aggiornatoAl = Date.now();
                problema = '';
                if (!_lsSet(CHIAVE, { ts: aggiornatoAl, righe: json.magazzino })) problema = 'Elenco scaricato, ma non salvato sul telefono: senza rete non sarà disponibile.';
            } else if (json && json.origine === 'magazzino') {
                problema = 'L\'inventario non si è aggiornato: ' + (json.error || 'errore dello script') + '.';
            } else {
                problema = 'Lo script Google non conosce ancora il Magazzino: va aggiunto il file Magazzino.gs e ripubblicato.';
            }
        } catch (err) {
            console.error('[Cataleya] magazzino', err);
            problema = 'Non riesco a scaricare l\'inventario (' + err.message + ').' + (righe.length ? ' Vedi l\'ultima copia salvata.' : '');
        }
    }
    function aggiorna(forza) {
        if (inCorso) return inCorso;
        if (!forza && Date.now() - ultimoTentativo < VALIDITA_MS) return Promise.resolve();
        ultimoTentativo = Date.now();
        inCorso = scarica().then(() => { inCorso = null; disegna(false); });
        return inCorso;
    }

    // ── Modello 3D: caricato solo quando si apre la pagina ──
    function script(src) {
        return new Promise((ok, no) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = ok;
            s.onerror = () => { s.remove(); no(new Error('file non caricato: ' + src)); };
            document.head.appendChild(s);
        });
    }
    function carica3D() {
        if (!caricamento3D) {
            caricamento3D = script('vendor/three-r128.min.js')
                .then(() => script('vendor/OrbitControls-r128.js'))
                .then(() => script('magazzino-3d.js'))
                .then(() => {
                    modello = Magazzino3D.crea($('mag-stage'), { suZona: toccataZona });
                    $('mag-stage-msg').style.display = 'none';
                })
                .catch(err => {
                    console.error('[Cataleya] 3D', err);
                    caricamento3D = null;
                    $('mag-stage-msg').textContent = 'Il modello 3D non parte su questo dispositivo. La ricerca funziona lo stesso.';
                });
        }
        return caricamento3D;
    }
    function visibile() { return $('page-magazzino').classList.contains('active'); }

    function apri() {
        disegna(false);
        aggiorna(false);
        carica3D().then(() => {
            if (!modello || !visibile()) return;
            modello.avvia();
            disegna(true);
        });
    }
    function chiudi() { if (modello) modello.ferma(); }

    function azzera() { $('mag-search').value = ''; luogo = ''; zona = ''; lavoro = ''; selezionata = ''; disegna(true); }

    function collega() {
        let attesa = null;
        $('mag-search').addEventListener('input', () => {
            clearTimeout(attesa);
            attesa = setTimeout(() => { selezionata = ''; zona = ''; disegna(true); }, 200);
        });
        $('mag-lavoro').addEventListener('change', e => { lavoro = e.target.value; zona = ''; selezionata = ''; disegna(true); });
        $('mag-luoghi').addEventListener('click', e => {
            const b = e.target.closest('button');
            if (!b) return;
            luogo = b.dataset.luogo === luogo ? '' : b.dataset.luogo;
            zona = '';
            selezionata = '';
            disegna(true);
        });
        $('mag-list').addEventListener('click', e => { const el = e.target.closest('.mag-item'); if (el) scegliRiga(el.dataset.id); });
        $('mag-list').addEventListener('keydown', e => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const el = e.target.closest('.mag-item');
            if (el) { e.preventDefault(); scegliRiga(el.dataset.id); }
        });
        $('mag-azzera').addEventListener('click', azzera);
        const interruttore = (id, azione, si, no) => {
            let acceso = false;
            $(id).addEventListener('click', () => {
                if (!modello) return;
                acceso = !acceso;
                modello[azione](acceso);
                $(id).textContent = acceso ? si : no;
                $(id).setAttribute('aria-pressed', acceso);
            });
        };
        interruttore('mag-ante', 'ante', 'Chiudi le ante', 'Apri le ante');
        interruttore('mag-ripiani', 'ripiani', 'Nascondi ripiani da fare', 'Mostra ripiani da fare');
    }

    daCache();
    collega();
    window.Magazzino = { apri: apri, chiudi: chiudi, aggiorna: aggiorna, _zonaDi: zonaDi };
})();
