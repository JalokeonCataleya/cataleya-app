// Cataleya — modello 3D del magazzino.
// Disegna solo lo spazio e le zone: l'elenco degli oggetti NON sta qui (il repository è pubblico),
// arriva da Notion tramite lo script Google ed è gestito da magazzino.js.
// Misure in centimetri. Richiede THREE (r128) e THREE.OrbitControls.
(function () {
    'use strict';

    const L = 280, W = 174, H = 180;           // spazio: lunghezza, larghezza, altezza (ingresso a x = 0)
    const SFONDO = 0x1f2331, CHIARO = 0xf1eee6;

    function crea(contenitore, opzioni) {
        const T = window.THREE;
        const suZona = (opzioni && opzioni.suZona) || function () {};
        const renderer = new T.WebGLRenderer({ antialias: true });   // se manca WebGL lancia un errore: lo gestisce chi chiama
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        contenitore.appendChild(renderer.domElement);

        const scene = new T.Scene();
        scene.background = new T.Color(SFONDO);
        const camera = new T.PerspectiveCamera(45, 1, 1, 4000);
        const controls = new T.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.minDistance = 60;
        controls.maxDistance = 900;
        scene.add(new T.HemisphereLight(0xffffff, 0x9a8b78, 0.95));
        const sole = new T.DirectionalLight(0xffffff, 0.6);
        sole.position.set(250, 450, 350);
        scene.add(sole);

        const opaco = c => new T.MeshLambertMaterial({ color: c });
        const legno = opaco(0xC9A36B), ripiano = opaco(0xB8895A), retro = opaco(0xB59565);
        const anta = new T.MeshLambertMaterial({ color: 0xA8814D, transparent: true, opacity: 0.6, side: T.DoubleSide });

        function box(parent, w, h, d, mat, x, y, z, bordi) {
            const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
            m.position.set(x + w / 2, y + h / 2, z + d / 2);
            parent.add(m);
            if (bordi) {
                const l = new T.LineSegments(new T.EdgesGeometry(m.geometry), new T.LineBasicMaterial({ color: 0x5a4020 }));
                l.position.copy(m.position);
                parent.add(l);
            }
            return m;
        }
        const etichette = [];
        function etichetta(parent, testo, x, y, z, altezza) {
            const font = '600 60px system-ui,sans-serif';
            const c = document.createElement('canvas');
            let g = c.getContext('2d');
            g.font = font;
            c.width = Math.ceil(g.measureText(testo).width) + 40;
            c.height = 84;
            g = c.getContext('2d');                          // cambiare misura azzera lo stile
            g.fillStyle = 'rgba(26,29,41,0.85)';
            g.fillRect(0, 0, c.width, c.height);
            g.fillStyle = '#f1eee6';
            g.font = font;
            g.textBaseline = 'middle'; g.textAlign = 'center';
            g.fillText(testo, c.width / 2, 45);
            const mappa = new T.CanvasTexture(c);
            mappa.minFilter = T.LinearFilter;                // misure non potenze di 2
            const s = new T.Sprite(new T.SpriteMaterial({ map: mappa, depthTest: false }));
            s.position.set(x, y, z);
            s.scale.set(altezza * c.width / c.height, altezza, 1);
            s.renderOrder = 10;
            parent.add(s);
            etichette.push(s);
        }

        const stanza = new T.Group();
        scene.add(stanza);

        // Pavimento, contorno, rete e ingresso
        const pavimento = new T.Mesh(new T.PlaneGeometry(L, W), opaco(0x2f3446));
        pavimento.rotation.x = -Math.PI / 2;
        pavimento.position.set(L / 2, 0, W / 2);
        stanza.add(pavimento);
        const contorno = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(L, H, W)), new T.LineBasicMaterial({ color: CHIARO }));
        contorno.position.set(L / 2, H / 2, W / 2);
        stanza.add(contorno);
        const rete = new T.MeshBasicMaterial({ color: 0x6c8aa0, transparent: true, opacity: 0.12, side: T.DoubleSide, depthWrite: false });
        [[L, L / 2, 0, 0], [L, L / 2, W, 0], [W, L, W / 2, Math.PI / 2]].forEach(p => {
            const m = new T.Mesh(new T.PlaneGeometry(p[0], H), rete);
            m.position.set(p[1], H / 2, p[2]);
            m.rotation.y = p[3];
            stanza.add(m);
        });
        const verde = new T.MeshBasicMaterial({ color: 0x2e8b57 });
        box(stanza, 3, H, 3, verde, 0, 0, 0);
        box(stanza, 3, H, 3, verde, 0, 0, W - 3);
        box(stanza, 3, 3, W, verde, 0, H - 3, 0);
        etichetta(stanza, 'INGRESSO', -4, H + 14, W / 2, 15);

        // Mobiletto: 90 x 134 x 38, in fondo, fronte verso l'ingresso
        const ante = [], ripiani = [];
        const mob = new T.Group();
        box(mob, 90, 2.5, 38, legno, 0, 0, 0, true);        // fondo
        box(mob, 90, 2.5, 38, legno, 0, 102, 0, true);      // divisore
        box(mob, 90, 2.5, 38, legno, 0, 131.5, 0, true);    // tetto
        box(mob, 2, 134, 38, legno, 0, 0, 0, true);
        box(mob, 2, 134, 38, legno, 88, 0, 0, true);
        box(mob, 90, 134, 1, retro, 0, 0, -1, false);
        [102 - 30.5, 102 - 56].forEach(sommita => {         // ripiani ancora da costruire
            const prima = mob.children.length;
            box(mob, 85.7, 1.8, 38, ripiano, 2.15, sommita - 1.8, 0, true);
            for (let k = prima; k < mob.children.length; k++) { mob.children[k].visible = false; ripiani.push(mob.children[k]); }
        });
        const scuro = opaco(0x2b2b2b);
        box(mob, 34, 10, 24, scuro, 6, 2.5, 8, true);
        box(mob, 34, 14, 24, opaco(0x2f6b3a), 6, 12.5, 8, true);
        box(mob, 32, 18, 24, scuro, 46, 2.5, 8, true);
        box(mob, 24, 22, 22, opaco(0x2a4a8a), 50, 20.5, 9, true);
        box(mob, 24, 20, 26, opaco(0xe3b81f), 60, 104.5, 6, true);
        box(mob, 28, 12, 22, opaco(0x8a5a2b), 28, 104.5, 8, true);
        [[2, 1], [88, -1]].forEach(a => {                   // due ante, cerniere sui fianchi
            const perno = new T.Group();
            perno.position.set(a[0], 2.5, 38);
            const m = new T.Mesh(new T.BoxGeometry(43, 99.5, 1.8), anta);
            m.position.set(a[1] * 21.5, 49.75, 0.9);
            const e = new T.LineSegments(new T.EdgesGeometry(m.geometry), new T.LineBasicMaterial({ color: 0x5a4020 }));
            e.position.copy(m.position);
            perno.add(m, e);
            mob.add(perno);
            ante.push({ perno: perno, aperta: a[1] > 0 ? -1.75 : 1.75 });
        });
        mob.rotation.y = -Math.PI / 2;
        mob.position.set(L - 1, 0, 10);
        stanza.add(mob);
        box(mob, 80, 30, 30, opaco(0x2d2d30), 5, 134, 4, false);
        etichetta(mob, 'Mobiletto', 45, 176, 20, 14);

        // Casse impilate: la 4 in basso, la 1 in cima
        const grigio = opaco(0x8a8f95);
        const CASSE = [['c4', 33.5], ['c3', 28.5], ['c2', 23.5], ['c1', 18.5]];
        let quota = 0;
        CASSE.forEach(c => {
            box(stanza, 60, c[1], 40, grigio, 188, quota, 132, true);
            etichetta(stanza, 'Cassa ' + c[0].slice(1), 180, quota + c[1] / 2, 152, 13);
            c.push(quota);
            quota += c[1];
        });

        // Tra mobiletto e casse, dietro il mobiletto, appeso alla rete, armadietto alto
        const rosso = opaco(0xc4271f);
        box(stanza, 25, 37, 26, rosso, L - 25, 0, 103, true);
        box(stanza, 25, 37, 26, rosso, L - 25, 37, 103, true);
        box(stanza, 25, 37, 26, scuro, L - 25, 74, 103, true);
        [128, 131].forEach(z => {
            const r = new T.Mesh(new T.CylinderGeometry(0.8, 1.2, 175, 8), scuro);
            r.position.set(278, 87, z);
            r.rotation.x = 0.02;
            stanza.add(r);
        });
        box(stanza, 2, 125, 26, opaco(0xE0CFA8), 277, 0, 98, false);
        // Armadietto alto: appena entri, nell'angolo a destra (posizione e misure date da Stefano: 47 x 59 x 139 cm).
        // L'anta guarda l'interno: la profondità (59) va lungo x, la larghezza (47) lungo z
        const ARM = { x: 3, z: W - 47, w: 59, h: 139, d: 47 };
        const arancio = opaco(0xf26a1b);
        box(stanza, 8, 26, 8, arancio, L - 50, 100, W - 12, false);
        box(stanza, 8, 26, 8, arancio, L - 60, 100, W - 12, false);
        box(stanza, ARM.w, ARM.h, ARM.d, new T.MeshLambertMaterial({ color: 0xC9A36B, transparent: true, opacity: 0.35, depthWrite: false }), ARM.x, 0, ARM.z, true);
        box(stanza, 1.5, ARM.h - 6, ARM.d - 4, new T.MeshLambertMaterial({ color: 0xA87B45, transparent: true, opacity: 0.6, depthWrite: false }), ARM.x + ARM.w, 3, ARM.z + 2, true);
        box(stanza, 3, 14, 2, scuro, ARM.x + ARM.w + 1.5, 68, ARM.z + 7, false);
        etichetta(stanza, 'Armadietto alto', ARM.x + ARM.w / 2, ARM.h + 10, ARM.z + ARM.d / 2, 14);

        // Zone che si illuminano (e che si possono toccare)
        const zone = {}, toccabili = [], luci = [];
        function zona(id, parent, x, y, z, w, h, d) {
            const mat = new T.MeshBasicMaterial({ color: 0xffb000, transparent: true, opacity: 0.4, depthTest: false, depthWrite: false });
            const m = new T.Mesh(new T.BoxGeometry(w + 3, h + 3, d + 3), mat);
            m.position.set(x + w / 2, y + h / 2, z + d / 2);
            m.renderOrder = 20;
            m.visible = false;
            m.userData.zona = id;
            const e = new T.LineSegments(new T.EdgesGeometry(m.geometry), new T.LineBasicMaterial({ color: 0xff6a00, depthTest: false }));
            e.renderOrder = 21;
            m.add(e);
            parent.add(m);
            zone[id] = m;
            toccabili.push(m);
            luci.push(mat);
        }
        CASSE.forEach(c => zona(c[0], stanza, 188, c[2], 132, 60, c[1], 40));
        zona('mobAlto', mob, 2, 104.5, 0, 86, 27, 38);
        zona('mobBasso', mob, 2, 2.5, 0, 86, 99.5, 38);
        zona('mobSopra', mob, 5, 134, 4, 80, 30, 30);
        zona('traMobECasse', stanza, L - 25, 0, 103, 25, 111, 26);
        zona('dietroMob', stanza, 274, 0, 98, 6, 178, 36);
        zona('appeso', stanza, L - 62, 98, W - 14, 24, 30, 12);
        zona('armadietto', stanza, ARM.x, 0, ARM.z, ARM.w, ARM.h, ARM.d);
        scene.updateMatrixWorld(true);

        // Inquadrature: si spostano in modo graduale
        const fermo = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
        let meta = null, anteAperte = false;
        function vai(target, posizione) {
            if (fermo) { controls.target.copy(target); camera.position.copy(posizione); meta = null; }
            else meta = { target: target, posizione: posizione };
        }
        function inquadraTutto() {
            // su schermi stretti serve più distanza per far stare tutto lo spazio
            const f = Math.max(1, 1.25 / camera.aspect);
            vai(new T.Vector3(140, 75, 87), new T.Vector3(140 - 250 * f, 75 + 175 * f, 87 + 280 * f));
        }
        function illumina(ids) {
            const accese = ids.filter(id => zone[id]);
            Object.keys(zone).forEach(id => { zone[id].visible = accese.indexOf(id) >= 0; });
            if (!accese.length) return;
            const punti = accese.map(id => zone[id].getWorldPosition(new T.Vector3()));
            const c = new T.Vector3();
            punti.forEach(p => c.add(p));
            c.multiplyScalar(1 / punti.length);
            const raggio = Math.max.apply(null, punti.map(p => p.distanceTo(c)));
            const f = (1 + raggio / 250) * Math.max(1, 1.1 / camera.aspect);
            // il mobiletto si guarda da sinistra, altrimenti l'armadietto all'ingresso gli finisce davanti
            vai(c, new T.Vector3(c.x - 240 * f, c.y + 140 * f, c.z + (c.z < 110 ? -40 : 130) * f));
        }

        // Tocco su una zona (un trascinamento non conta come tocco)
        let giu = null;
        const raggio = new T.Raycaster(), punto = new T.Vector2();
        renderer.domElement.addEventListener('pointerdown', e => {
            meta = null;   // se prendi in mano il modello, l'inquadratura automatica si ferma
            giu = e.isPrimary ? { x: e.clientX, y: e.clientY } : null;
        });
        renderer.domElement.addEventListener('wheel', () => { meta = null; }, { passive: true });
        renderer.domElement.addEventListener('pointerup', e => {
            if (!giu || Math.hypot(e.clientX - giu.x, e.clientY - giu.y) > 8) { giu = null; return; }
            giu = null;
            const r = renderer.domElement.getBoundingClientRect();
            punto.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
            raggio.setFromCamera(punto, camera);
            const colpite = raggio.intersectObjects(toccabili, false);
            if (colpite.length) suZona(colpite[0].object.userData.zona);
        });

        function ridimensiona() {
            const w = contenitore.clientWidth, h = contenitore.clientHeight;
            if (!w || !h) return;
            renderer.setSize(w, h, false);
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
        }
        window.addEventListener('resize', ridimensiona);

        let attivo = false;
        const posEtichetta = new T.Vector3();
        function ciclo() {
            if (!attivo) return;
            requestAnimationFrame(ciclo);
            ante.forEach(a => {
                const t = anteAperte ? a.aperta : 0;
                a.perno.rotation.y = fermo ? t : a.perno.rotation.y + (t - a.perno.rotation.y) * 0.12;
            });
            if (meta) {
                controls.target.lerp(meta.target, 0.12);
                camera.position.lerp(meta.posizione, 0.12);
                if (camera.position.distanceTo(meta.posizione) < 0.5) meta = null;
            }
            const op = fermo ? 0.4 : 0.3 + 0.2 * Math.sin(performance.now() / 300);
            luci.forEach(m => { m.opacity = op; });
            controls.update();
            // un'etichetta troppo vicina all'occhio coprirebbe il modello
            etichette.forEach(s => { s.visible = s.getWorldPosition(posEtichetta).distanceTo(camera.position) > 200; });
            renderer.render(scene, camera);
        }

        ridimensiona();
        inquadraTutto();
        if (meta) { controls.target.copy(meta.target); camera.position.copy(meta.posizione); meta = null; }

        return {
            haZona: id => !!zone[id],
            illumina: illumina,
            inquadraTutto: inquadraTutto,
            ante: v => { anteAperte = v; },
            ripiani: v => { ripiani.forEach(o => { o.visible = v; }); },
            avvia: () => { ridimensiona(); if (!attivo) { attivo = true; ciclo(); } },
            ferma: () => { attivo = false; }
        };
    }

    window.Magazzino3D = { crea: crea };
})();
