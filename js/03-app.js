        const APP_VERSION = "v4.9.0-ukiyo";
        const PRO_STORAGE_KEY = "piano_invernale_pro_v1";
        let qsCurrentStep = 1;

        /* === PHOTO STORE (IndexedDB) — robust media layer for ingredients & dishes === */
        const PHOTO_DB_NAME = 'bio_media_v1';
        const PHOTO_STORE = 'photos';
        const PHOTO_MAX_SIDE = 512;
        const PHOTO_QUALITY = 0.74;
        /* Seed photos shipped with the app (base ingredients). Key = food id.
           Aesthetic: clean natural-light food photography, close-ups or simple presentations. */
        const SEED_PHOTOS = ['arancia','avena','broccoli','carote','ceci','ceci_secchi','finocchi','hummus','insalata','lenticchie_rosse','limone','mela','noci','orzo','pane_int','pasta_int','pera','riso_int','sarde','spinaci','uova','yogurt_soia','zucca'];
        // Bump when shipped photos are corrected; forces overwrite of listed ids in IndexedDB
        const SEED_PHOTOS_REV = 3;
        // foto distribuite in passato che non corrispondevano all'alimento
        const SEED_PHOTOS_WRONG = ['alici','bietole','borlotti','bresaola','cannellini','cappuccio','cavolfiore','cavolo_nero','cicoria','farro','fiocchi_latte','lenticchie','mandorle','manzo','merluzzo','nasello','pollo','porro','radicchio','sgombro','skyr','tacchino','tempeh','tofu','tonno_nat','verza','yogurt_greco'];
        const SEED_PHOTOS_FORCE = ['finocchi','orzo','noci','yogurt_soia','sarde','zucca'];
        let photoDbPromise = null;
        const photoUrlCache = new Map(); // id -> objectURL
        const photoIdSet = new Set();   // ids known to have a photo
        let pendingFoodPhoto = null;    // Blob after processing
        let pendingDishPhoto = null;

        function openPhotoDb() {
            if (photoDbPromise) return photoDbPromise;
            photoDbPromise = new Promise((resolve, reject) => {
                const req = indexedDB.open(PHOTO_DB_NAME, 1);
                req.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains(PHOTO_STORE)) {
                        db.createObjectStore(PHOTO_STORE, { keyPath: 'id' });
                    }
                };
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
            });
            return photoDbPromise;
        }

        async function putPhoto(id, blob, meta = {}) {
            const db = await openPhotoDb();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(PHOTO_STORE, 'readwrite');
                tx.objectStore(PHOTO_STORE).put({
                    id,
                    blob,
                    mime: blob.type || 'image/jpeg',
                    size: blob.size,
                    updatedAt: Date.now(),
                    ...meta
                });
                tx.oncomplete = () => {
                    photoIdSet.add(id);
                    // refresh URL cache
                    if (photoUrlCache.has(id)) {
                        URL.revokeObjectURL(photoUrlCache.get(id));
                        photoUrlCache.delete(id);
                    }
                    resolve();
                };
                tx.onerror = () => reject(tx.error);
            });
        }

        async function getPhotoRecord(id) {
            const db = await openPhotoDb();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(PHOTO_STORE, 'readonly');
                const req = tx.objectStore(PHOTO_STORE).get(id);
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => reject(req.error);
            });
        }

        async function getPhotoUrl(id) {
            if (!id) return null;
            if (photoUrlCache.has(id)) return photoUrlCache.get(id);
            try {
                const rec = await getPhotoRecord(id);
                if (!rec || !rec.blob) return null;
                const url = URL.createObjectURL(rec.blob);
                photoUrlCache.set(id, url);
                photoIdSet.add(id);
                return url;
            } catch (_) { return null; }
        }

        async function deletePhoto(id) {
            if (!id) return;
            try {
                const db = await openPhotoDb();
                await new Promise((resolve, reject) => {
                    const tx = db.transaction(PHOTO_STORE, 'readwrite');
                    tx.objectStore(PHOTO_STORE).delete(id);
                    tx.oncomplete = resolve;
                    tx.onerror = () => reject(tx.error);
                });
            } catch (_) {}
            if (photoUrlCache.has(id)) {
                URL.revokeObjectURL(photoUrlCache.get(id));
                photoUrlCache.delete(id);
            }
            photoIdSet.delete(id);
        }

        async function loadAllPhotoIds() {
            try {
                const db = await openPhotoDb();
                const ids = await new Promise((resolve, reject) => {
                    const tx = db.transaction(PHOTO_STORE, 'readonly');
                    const req = tx.objectStore(PHOTO_STORE).getAllKeys();
                    req.onsuccess = () => resolve(req.result || []);
                    req.onerror = () => reject(req.error);
                });
                photoIdSet.clear();
                ids.forEach(id => photoIdSet.add(id));
            } catch (e) {
                console.warn('photo ids load', e);
            }
        }

        /** One-time (or catch-up) seed of base ingredient photos shipped in ./photos/ */
        async function seedBasePhotos() {
            let force = [];
            try {
                const rev = Number(localStorage.getItem('bio_seed_photos_rev') || 0);
                if (rev < SEED_PHOTOS_REV) force = SEED_PHOTOS_FORCE.slice();
            } catch (_) { force = SEED_PHOTOS_FORCE.slice(); }
            for (const id of SEED_PHOTOS_WRONG) {
                // elimina solo le foto di serie: quelle caricate da te restano
                const rec = photoIdSet.has(id) ? await getPhotoRecord(id) : null;
                if (rec && rec.seeded) await deletePhoto(id);
            }
            const missing = SEED_PHOTOS.filter(id => !photoIdSet.has(id));
            const todo = Array.from(new Set(missing.concat(force)));
            if (!todo.length) return 0;
            let ok = 0;
            for (const id of todo) {
                try {
                    // bust SW cache when forcing corrected assets
                    const res = await fetch('./photos/' + id + '.jpg', { cache: force.indexOf(id) >= 0 ? 'reload' : 'default' });
                    if (!res.ok) continue;
                    const blob = await res.blob();
                    if (!blob || blob.size < 1000) continue;
                    // clear old object URL so UI picks up the new blob
                    if (photoUrlCache.has(id)) {
                        try { URL.revokeObjectURL(photoUrlCache.get(id)); } catch (_) {}
                        photoUrlCache.delete(id);
                    }
                    await putPhoto(id, blob, { seeded: true, rev: SEED_PHOTOS_REV });
                    ok++;
                } catch (e) {
                    console.warn('seed photo', id, e);
                }
            }
            try { localStorage.setItem('bio_seed_photos_rev', String(SEED_PHOTOS_REV)); } catch (_) {}
            return ok;
        }

        async function estimatePhotoQuota() {
            try {
                const db = await openPhotoDb();
                const all = await new Promise((resolve, reject) => {
                    const tx = db.transaction(PHOTO_STORE, 'readonly');
                    const req = tx.objectStore(PHOTO_STORE).getAll();
                    req.onsuccess = () => resolve(req.result || []);
                    req.onerror = () => reject(req.error);
                });
                const bytes = all.reduce((s, r) => s + (r.size || (r.blob && r.blob.size) || 0), 0);
                return { count: all.length, bytes };
            } catch (_) { return { count: 0, bytes: 0 }; }
        }

        function processImageFile(file) {
            return new Promise((resolve, reject) => {
                if (!file || !file.type.startsWith('image/')) {
                    reject(new Error('File non valido'));
                    return;
                }
                const img = new Image();
                const url = URL.createObjectURL(file);
                img.onload = () => {
                    URL.revokeObjectURL(url);
                    let w = img.naturalWidth || img.width;
                    let h = img.naturalHeight || img.height;
                    if (w < 1 || h < 1) { reject(new Error('Immagine non leggibile')); return; }
                    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(w, h));
                    w = Math.round(w * scale);
                    h = Math.round(h * scale);
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    canvas.toBlob((blob) => {
                        if (!blob) { reject(new Error('Compressione fallita')); return; }
                        resolve(blob);
                    }, 'image/jpeg', PHOTO_QUALITY);
                };
                img.onerror = () => {
                    URL.revokeObjectURL(url);
                    reject(new Error('Caricamento immagine fallito'));
                };
                img.src = url;
            });
        }

        function onPendingPhotoChange(kind, input) {
            const file = input && input.files && input.files[0];
            if (!file) return;
            processImageFile(file).then((blob) => {
                if (kind === 'food') pendingFoodPhoto = blob;
                else pendingDishPhoto = blob;
                const previewId = kind === 'food' ? 'nf-photo-preview' : 'nd-photo-preview';
                const clearId = kind === 'food' ? 'nf-photo-clear' : 'nd-photo-clear';
                const el = document.getElementById(previewId);
                if (el) {
                    if (el.tagName === 'IMG') {
                        URL.revokeObjectURL(el.src);
                        el.src = URL.createObjectURL(blob);
                    } else {
                        const img = document.createElement('img');
                        img.id = previewId;
                        img.className = 'photo-thumb';
                        img.alt = 'Anteprima';
                        img.src = URL.createObjectURL(blob);
                        el.replaceWith(img);
                    }
                }
                const clr = document.getElementById(clearId);
                if (clr) clr.style.display = '';
                toast('Foto pronta (' + Math.round(blob.size / 1024) + ' KB)');
            }).catch((e) => {
                toast('Foto non utilizzabile: ' + (e.message || e));
                input.value = '';
            });
        }

        function clearPendingPhoto(kind) {
            if (kind === 'food') {
                pendingFoodPhoto = null;
                const input = document.getElementById('nf-photo-input');
                if (input) input.value = '';
                const prev = document.getElementById('nf-photo-preview');
                if (prev) {
                    if (prev.tagName === 'IMG') URL.revokeObjectURL(prev.src);
                    const ph = document.createElement('div');
                    ph.id = 'nf-photo-preview';
                    ph.className = 'photo-thumb placeholder';
                    ph.textContent = 'foto';
                    prev.replaceWith(ph);
                }
                const clr = document.getElementById('nf-photo-clear');
                if (clr) clr.style.display = 'none';
            } else {
                pendingDishPhoto = null;
                const input = document.getElementById('nd-photo-input');
                if (input) input.value = '';
                const prev = document.getElementById('nd-photo-preview');
                if (prev) {
                    if (prev.tagName === 'IMG') URL.revokeObjectURL(prev.src);
                    const ph = document.createElement('div');
                    ph.id = 'nd-photo-preview';
                    ph.className = 'photo-thumb placeholder';
                    ph.textContent = 'foto';
                    prev.replaceWith(ph);
                }
                const clr = document.getElementById('nd-photo-clear');
                if (clr) clr.style.display = 'none';
            }
        }

        async function attachPhotoToId(id, blob) {
            if (!id || !blob) return;
            await putPhoto(id, blob);
        }

        async function refreshPhotoQuotaUI() {
            const el = document.getElementById('photo-quota');
            if (!el) return;
            const q = await estimatePhotoQuota();
            const kb = (q.bytes / 1024).toFixed(1);
            el.textContent = q.count
                ? `Foto locali: ${q.count} · ~${kb} KB (IndexedDB, restano sul dispositivo)`
                : 'Nessuna foto salvata. Le immagini restano sul dispositivo (IndexedDB).';
        }

        // Add or replace photo on an existing custom item
        window.managePhotoFor = function(id, kind) {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = 'image/*';
            input.capture = 'environment';
            input.onchange = async () => {
                const file = input.files && input.files[0];
                if (!file) return;
                try {
                    const blob = await processImageFile(file);
                    await putPhoto(id, blob);
                    toast('Foto aggiornata (' + Math.round(blob.size / 1024) + ' KB)');
                    if (kind === 'food') renderFoodDb();
                    else if (typeof renderDishList === 'function') renderDishList();
                    refreshPhotoQuotaUI();
                } catch (e) {
                    toast('Errore foto: ' + (e.message || e));
                }
            };
            input.click();
        };

        window.removePhotoFor = async function(id, kind) {
            if (!confirm('Rimuovere la foto da questo elemento?')) return;
            await deletePhoto(id);
            toast('Foto rimossa');
            if (kind === 'food') renderFoodDb();
            else if (typeof renderDishList === 'function') renderDishList();
            refreshPhotoQuotaUI();
        };

        function loadProProfile() {
            try {
                const raw = localStorage.getItem(PRO_STORAGE_KEY);
                const p = raw ? JSON.parse(raw) : {};
                return {
                    sex: p.sex === "M" ? "M" : "F",
                    age: p.age ?? "",
                    weightKg: p.weightKg ?? "",
                    heightCm: p.heightCm ?? "",
                    laf: p.laf ?? "1.35",
                    labs: p.labs ?? "",
                    conditions: p.conditions ?? "",
                    meds: p.meds ?? ""
                };
            } catch (_) {
                return { sex:"F", age:"", weightKg:"", heightCm:"", laf:"1.35", labs:"", conditions:"", meds:"" };
            }
        }

        function syncQuickStartUI() {
            const qsDiet = document.getElementById("qs-diet");
            const qsGoal = document.getElementById("qs-goal");
            const qsPax = document.getElementById("qs-pax");
            const qsBudget = document.getElementById("qs-budget");
            if (qsDiet) qsDiet.value = state.dietMode;
            if (qsGoal) qsGoal.value = state.goal;
            if (qsPax) qsPax.value = state.peopleCount;
            if (qsBudget) qsBudget.value = state.groceryBudget;

            const pro = loadProProfile();
            const map = {
                "pro-sex": pro.sex,
                "pro-age": pro.age,
                "pro-weight": pro.weightKg,
                "pro-height": pro.heightCm,
                "pro-laf": pro.laf,
                "pro-labs": pro.labs,
                "pro-conditions": pro.conditions,
                "pro-meds": pro.meds
            };
            Object.entries(map).forEach(([id, val]) => {
                const el = document.getElementById(id);
                if (el) el.value = val;
            });

            const statusEl = document.getElementById("qs-pwa-status");
            if (statusEl) {
                const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
                const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
                if (isStandalone) {
                    statusEl.className = "coach-alert ok font-mono";
                    statusEl.textContent = `PWA attiva (${APP_VERSION}) · Modalità standalone installata.`;
                } else if (deferredPrompt) {
                    statusEl.className = "coach-alert ok font-mono";
                    statusEl.textContent = `PWA pronta (${APP_VERSION}) · Puoi installarla con un clic.`;
                } else if (isIos) {
                    statusEl.className = "coach-alert warn font-mono";
                    statusEl.textContent = `iPhone/Safari (${APP_VERSION}) · Tocca Condividi → Aggiungi a Home.`;
                } else {
                    statusEl.className = "coach-alert ok font-mono";
                    statusEl.textContent = `Offline cache attiva (${APP_VERSION}) · Servi su HTTPS/localhost per l'installazione.`;
                }
            }
        }

        function openQuickStart(step = 1) {
            syncQuickStartUI();
            setQsStep(step);
            document.getElementById("quickstart-modal")?.classList.add("open");
        }

        function closeQuickStart() {
            document.getElementById("quickstart-modal")?.classList.remove("open");
        }

        function dismissQuickStart() {
            const card = document.getElementById("home-quickstart-card");
            if (card) card.classList.add("hidden");
            toast("Avvio Rapido nascosto per questa sessione");
        }

        function setQsStep(step) {
            qsCurrentStep = [1, 2, 3].includes(Number(step)) ? Number(step) : 1;
            [1, 2, 3].forEach(n => {
                document.getElementById(`qs-tab-${n}`)?.classList.toggle("active", n === qsCurrentStep);
                document.getElementById(`qs-step-${n}`)?.classList.toggle("hidden", n !== qsCurrentStep);
            });
            if (qsCurrentStep === 3) syncQuickStartUI();
        }

        function applyQuickStartSetup(runBalance = false) {
            const diet = document.getElementById("qs-diet")?.value;
            const goal = document.getElementById("qs-goal")?.value;
            const pax = Math.max(1, Math.min(4, Number(document.getElementById("qs-pax")?.value) || 1));
            const budget = Math.max(0, Number(document.getElementById("qs-budget")?.value) || 0);
            if (DIETS[diet]) state.dietMode = diet;
            if (GOAL_TARGETS[goal]) state.goal = goal;
            state.peopleCount = pax;
            state.groceryBudget = budget;
            saveState();
            renderPlan();
            renderKPIs();
            renderGrocery();
            if (runBalance) autoBalanceWeek();
            else toast("Configurazione applicata");
        }

        function collectProProfileFromForm() {
            return {
                sex: document.getElementById("pro-sex")?.value === "M" ? "M" : "F",
                age: document.getElementById("pro-age")?.value?.trim() || "",
                weightKg: document.getElementById("pro-weight")?.value?.trim() || "",
                heightCm: document.getElementById("pro-height")?.value?.trim() || "",
                laf: document.getElementById("pro-laf")?.value?.trim() || "1.35",
                labs: document.getElementById("pro-labs")?.value?.trim() || "",
                conditions: document.getElementById("pro-conditions")?.value?.trim() || "",
                meds: document.getElementById("pro-meds")?.value?.trim() || ""
            };
        }

        function saveProIntake() {
            const pro = collectProProfileFromForm();
            localStorage.setItem(PRO_STORAGE_KEY, JSON.stringify(pro));
            toast("Scheda Pro salvata in locale");
            return pro;
        }

        function exportProIntake() {
            const pro = saveProIntake();
            const hasMetrics = pro.age && pro.weightKg && pro.heightCm;
            const profileObj = hasMetrics ? {
                sex: pro.sex,
                age: Number(pro.age),
                weightKg: Number(pro.weightKg),
                heightCm: Number(pro.heightCm),
                laf: Number(pro.laf) || 1.35
            } : null;
            const flags = [];
            if (pro.conditions) flags.push(`condizioni:${pro.conditions}`);
            if (pro.meds) flags.push(`terapie:${pro.meds}`);
            const payload = {
                exportedAt: new Date().toISOString(),
                appVersion: APP_VERSION,
                schema: "piano_invernale_pro_audit_v1",
                disclaimer: "Dati di auto-monitoraggio educativo, non costituiscono diagnosi o prescrizione medica.",
                proProfile: pro,
                ...buildAIAuditPayload(profileObj, flags).context,
                mealSwaps: state.mealSwaps,
                customDishes: state.customDishes,
                customFoods: state.customFoods,
                mealNotes: state.mealNotes
            };
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `cartella_pro_${new Date().toISOString().slice(0,10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
            toast("Cartella + Scheda Pro esportate");
        }

        /* === DIAGNOSTICA NON BLOCCANTE === */
        function showDiag(msg) {
            try {
                const b = document.getElementById('diag-banner');
                if (!b) return;
                b.textContent = 'Diagnostica: ' + msg;
                b.classList.remove('hidden');
            } catch (_) {}
        }
        window.addEventListener('error', (e) => showDiag(e.message || 'Errore runtime'));
        function safe(fn, label) {
            try { return fn(); }
            catch (e) { console.error(label || 'err', e); showDiag((label ? label + ': ' : '') + (e.message || e)); }
        }
        function esc(s) {
            return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
        }

        /* === DATI ORIGINALI PRESERVATI === */
        const NAV_ITEMS = [
            { id: 'settimana', label: 'Oggi', short: 'Oggi', icon: '' },
            { id: 'kpi', label: 'Progressi', short: 'Progressi', icon: '' },
            { id: 'spesa', label: 'Spesa', short: 'Spesa', icon: '' },
            { id: 'regole', label: 'Altro', short: 'Altro', icon: '' }
        ];
        const DAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
        const DAY_NAMES = { Lun:'Lunedì', Mar:'Martedì', Mer:'Mercoledì', Gio:'Giovedì', Ven:'Venerdì', Sab:'Sabato', Dom:'Domenica' };
        const GOAL_TARGETS = {
            dimagrimento: { label: 'Dimagrimento', evoMax: 2, portions: { legumi:'150 g cotti', pesce:'140–150 g', bianca:'100–120 g', rossa:'max 100 g', jolly:'Porzione leggera' } },
            mantenimento: { label: 'Mantenimento', evoMax: 3, portions: { legumi:'200 g cotti', pesce:'160–180 g', bianca:'130–150 g', rossa:'max 100 g', jolly:'Porzione standard' } }
        };
        const BADGE_LABELS = { legumi:'Legumi', pesce:'Pesce', bianca:'Bianca', rossa:'Rossa', jolly:'Jolly' };
        const DIETS = {
            standard: { label:'Mediterranea', isVeg:false, ifMode:null, note:'Base mediterranea: 2–3 pesce, 1–2 carne bianca, max 1 rossa, legumi frequenti.' },
            vegetariana: { label:'Vegetariana', isVeg:true, ifMode:null, note:'0 carne/pesce. Focus B12, ferro non-eme + vitamina C (limone/arance), zinco (semi/legumi) e omega-3.' },
            if_16_8: { label:'Digiuno 16:8', isVeg:false, ifMode:'16_8', note:'Finestra alimentare 8h (es. 12:00–20:00). Idratazione, acqua, tè/caffè amari ed elettroliti nel digiuno.' },
            if_5_2: { label:'Digiuno 5:2', isVeg:false, ifMode:'5_2', note:'5 giorni normali + 2 giorni ipocalorici (~500–600 kcal/gg) con proteine alte e verdure.' },
            sport: { label:'Per sportivi', get isVeg() { return !!(state.sport && state.sport.veg); }, ifMode:null, note:'Carboidrati e proteine calcolati sul peso e sull’allenamento del giorno, senza deficit calorico.' },
            veg_if_16_8: { label:'Vegetariana + 16:8', isVeg:true, ifMode:'16_8', note:'Finestra 16:8 su base ovo-lacto vegetariana: cura densità proteica, B12, ferro+vit. C e zinco.' }
        };
        const SCIENTIFIC_CARDS = [
            { title:'Mediterranea', ev:'Evidenza elevata (dieta mediterranea)', body:'Bilancia legumi, pesce azzurro e carni magre con controllo dell’olio EVO.', warn:'Evitare eccessi di condimenti liberi nel weekend.' },
            { title:'Vegetariana (Ovo-Lacto)', ev:'Evidenza elevata per fibre e lipidi', body:'Sostituisce carne/pesce con legumi, tofu, tempeh, uova e skyr/yogurt.', warn:'Monitorare B12, ferro non-eme + vitamina C, zinco e omega-3.' },
            { title:'Digiuno Intermittente 16:8', ev:'Evidenza moderata su aderenza e sensibilità insulinica', body:'Concentra i pasti nella finestra configurata; colazione spostata o accorpata.', warn:'Controindicato in gravidanza, DCA, terapia insulinica o sottopeso.' },
            { title:'Sportivo', ev:'Consenso di società scientifiche (ACSM 2016, ISSN 2017, CIO 2023)', body:'Carboidrati 3–10 g/kg secondo il carico, proteine 1,6–1,8 g/kg distribuite nei pasti, grassi circa 25% dell’energia.', warn:'Solo adulti sani. Non combinare con il digiuno: l’energia insufficiente espone a RED-S.' },
            { title:'Digiuno Intermittente 5:2', ev:'Evidenza moderata su restrizione intermittente', body:'2 giorni a scelta intorno a 500–600 kcal con proteine alte, 5 giorni standard.', warn:'Evitare allenamenti intensi nei giorni 5:2; consulto medico se in terapia.' }
        ];
        const PLAN_DATA = {
            Lun: { colazione:{text:'Yogurt/skyr/soia + avena + mela/pera',cat:'jolly'}, pranzo:{text:'Ciotola tiepida: ceci + finocchi/carote + EVO',cat:'legumi'}, cena:{text:'Zuppa di lenticchie + spinaci (zero pane extra)',cat:'legumi'} },
            Mar: { colazione:{text:'Yogurt/skyr/soia + avena + mela/pera (o 2 uova + pane)',cat:'jolly'}, pranzo:{text:'Farro/orzo (contenuto) + carne bianca + broccoli',cat:'bianca'}, cena:{text:'Padellata verza/cavolo + borlotti + EVO',cat:'legumi'} },
            Mer: { colazione:{text:'Yogurt/skyr/soia + avena + mela/pera',cat:'jolly'}, pranzo:{text:'Hummus di ceci + carote/finocchi/sedano',cat:'legumi'}, cena:{text:'Pesce (merluzzo/nasello/sgombro) + bietole/cicoria',cat:'pesce'} },
            Gio: { colazione:{text:'Yogurt/skyr/soia + avena + mela/pera',cat:'jolly'}, pranzo:{text:'Pasta/riso integrale (contenuto) + lenticchie + cicoria',cat:'legumi'}, cena:{text:'Cavolfiore arrosto + ceci + radicchio',cat:'legumi'} },
            Ven: { colazione:{text:'Yogurt/skyr/soia + avena + mela/pera',cat:'jolly'}, pranzo:{text:'Insalata invernale: cannellini + finocchi/arancia',cat:'legumi'}, cena:{text:'Pesce azzurro (alici/sarde/sgombro) + cavolo nero',cat:'pesce'} },
            Sab: { colazione:{text:'Yogurt/skyr/soia + avena + mela/pera',cat:'jolly'}, pranzo:{text:'Ciotola legumi + verza/insalata',cat:'legumi'}, cena:{text:'Carne rossa (max 1/sett.) + contorno amaro',cat:'rossa'} },
            Dom: { colazione:{text:'Yogurt/skyr/soia + avena + mela/pera',cat:'jolly'}, pranzo:{text:'Pasta e fagioli (o ceci) + cavolo nero/bietole',cat:'legumi'}, cena:{text:'Avanzi del batch + finocchi/carote',cat:'jolly'} }
        };
        const PIANO_B_DATA = [
            { title:'Pesce fresco', cat:'pesce', alt:'Pesce surgelato in padella/microonde o sgombro/tonno al naturale (120–150 g)', side:'Spinaci/bietole o finocchi crudi + EVO + limone', limit:'2–3 volte/sett.' },
            { title:'Legumi da cuocere', cat:'legumi', alt:'Legumi in vetro sciacquati (150–200 g) o 2 uova sode/padella', side:'Verdura cotta o carote/finocchi crudi', limit:'Uova max 2–4/sett.' },
            { title:'Carne bianca', cat:'bianca', alt:'Fesa tacchino/bresaola (70–80 g) o 150 g fiocchi/skyr salato', side:'Radicchio/cicoria o cavolo cappuccio', limit:'Affettati max 1/sett.' },
            { title:'Carne rossa', cat:'legumi', alt:'2 uova, alici/sgombro in vasetto o tofu alla piastra', side:'Contorno amaro (cicoria/catalogna)', limit:'Risparmia quota rossa' },
            { title:'Verdura cotta finita', cat:'legumi', alt:'Verdura surgelata al vapore o crudité zero cottura', side:'EVO misurato + limone/aceto', limit:'Illimitata' }
        ];
        const BATCH_ITEMS = [
            { id:'b1', title:'Teglia 1 (forno)', text:'Broccoli e cavolfiore a cimette con rosmarino e sale (25–30 min)' },
            { id:'b2', title:'Teglia 2 (forno)', text:'Zucca e carote a cubi o finocchi a fette spesse (25–35 min)' },
            { id:'b3', title:'Pentola legumi / zuppa', text:'Lenticchie o ceci cotti con alloro (oppure 3–4 vasetti sciacquati)' },
            { id:'b4', title:'Fondo porro / aglio', text:'Soffritto leggero di porro/cipolla + foglie sbollentate' },
            { id:'b5', title:'Emulsione veloce', text:'Barattolo con olio EVO, succo di limone, senape e spezie' }
        ];
        const GROCERY_BASE = [
            { cat:'Verdure di stagione (dicembre)', est:24, items:[
                {id:'v1',name:'Cavolfiore',qty:1,unit:'testa'},{id:'v2',name:'Broccoli',qty:1,unit:'cespo'},
                {id:'v3',name:'Verza o cavolo cappuccio',qty:0.5,unit:'pz'},{id:'v4',name:'Cavolo nero',qty:1,unit:'mazzo'},
                {id:'v5',name:'Cicoria / Bietole / Spinaci',qty:400,unit:'g'},{id:'v6',name:'Finocchi',qty:3,unit:'pz'},
                {id:'v7',name:'Carote',qty:500,unit:'g'},{id:'v8',name:'Zucca',qty:350,unit:'g'}
            ]},
            { cat:'Legumi', est:12, items:[
                {id:'l1',name:'Ceci (vetro o secchi)',qty:2,unit:'vasetti'},{id:'l2',name:'Lenticchie',qty:1,unit:'conf.'},
                {id:'l3',name:'Fagioli cannellini e borlotti',qty:2,unit:'vasetti'}
            ]},
            { cat:'Pesce e Carni', est:28, items:[
                {id:'p1',name:'Pesce magro (merluzzo/nasello)',qty:150,unit:'g'},{id:'p2',name:'Pesce azzurro (alici/sarde/sgombro)',qty:150,unit:'g'},
                {id:'p3',name:'Carne bianca (pollo/tacchino)',qty:120,unit:'g'},{id:'p4',name:'Carne rossa magra (max 1/sett.)',qty:100,unit:'g'},
                {id:'p5',name:'Uova',qty:4,unit:'uova'}
            ]},
            { cat:'Cereali / Colazione', est:18, items:[
                {id:'c1',name:'Yogurt greco / Skyr / Soia',qty:750,unit:'g'},{id:'c2',name:"Fiocchi d'avena",qty:250,unit:'g'},
                {id:'c3',name:'Mele / Pere / Arance',qty:1,unit:'kg'},{id:'c4',name:'Farro / Orzo / Pasta integrale',qty:300,unit:'g'}
            ]},
            { cat:'Dispensa & Spezie', est:13, items:[
                {id:'d1',name:'Olio d’oliva',qty:1,unit:'bottiglia'},{id:'d2',name:'Alloro, cumino, zenzero, peperoncino',qty:1,unit:'set'},
                {id:'d3',name:'Limoni / Aceto di mele / Senape',qty:1,unit:'set'}
            ]}
        ];

        /* === STATO & MIGRAZIONE === */
        const STORAGE_KEY = 'piano_invernale_v2';
        function todayShort() { return ['Dom','Lun','Mar','Mer','Gio','Ven','Sab'][new Date().getDay()]; }
        const UKI_ART = {"legumi": "<svg class=\"mc-art\" viewBox=\"0 0 100 70\" aria-hidden=\"true\"><path d='M8 36h84c0 20-16 30-42 30S8 56 8 36z' fill='#9c6a45' stroke='#4a3426' stroke-width='2'/><ellipse cx='50' cy='36' rx='42' ry='9' fill='#d9b98a' stroke='#4a3426' stroke-width='2'/><g stroke='#4a3426' stroke-width='1.2'><circle cx='24' cy='35' r='4.2' fill='#f1d9b5'/><circle cx='34' cy='38' r='4.2' fill='#b86f4a'/><circle cx='44' cy='34' r='4.2' fill='#e8c58f'/><circle cx='29' cy='30' r='4' fill='#c98b57'/><circle cx='41' cy='41' r='4' fill='#f1d9b5'/></g><path d='M58 34c-2-14 8-24 20-24 12 2 14 14 8 24-6 6-22 6-28 0z' fill='#a6d584' stroke='#3f6a3a' stroke-width='2'/><path d='M62 32c6-8 14-12 20-16M70 34c4-6 8-9 14-12' stroke='#3f6a3a' fill='none' stroke-width='1.2'/></svg>", "rossa": "<svg class=\"mc-art\" viewBox=\"0 0 100 70\" aria-hidden=\"true\"><path d='M8 44l60-8 24 8-60 12z' fill='#d3a35f' stroke='#6a4a24' stroke-width='2'/><path d='M8 44v8l32 12v-8z' fill='#b5803f' stroke='#6a4a24' stroke-width='2'/><path d='M40 56l52-12v8L40 64z' fill='#b5803f' stroke='#6a4a24' stroke-width='2'/><g fill='#9b3a34' stroke='#4a1d1a' stroke-width='1.6'><path d='M22 42l14-16 12 3-5 17z'/><path d='M42 40l14-16 12 3-5 17z'/><path d='M62 38l12-14 12 4-4 14z'/></g></svg>", "pesce": "<svg class=\"mc-art\" viewBox=\"0 0 100 70\" aria-hidden=\"true\"><ellipse cx='50' cy='46' rx='44' ry='16' fill='#f4ecd8' stroke='#4a483f' stroke-width='2'/><path d='M16 44c14-18 38-20 56-6l14-8v22l-14-8c-18 12-42 10-56 0z' fill='#8fb4c8' stroke='#2f5f78' stroke-width='2'/><circle cx='26' cy='42' r='2' fill='#2f5f78'/><path d='M40 36c4 6 4 12 0 16M52 34c4 7 4 14 0 20' stroke='#2f5f78' fill='none' stroke-width='1.4'/></svg>", "bianca": "<svg class=\"mc-art\" viewBox=\"0 0 100 70\" aria-hidden=\"true\"><path d='M8 52l60-8 24 8-60 10z' fill='#d3a35f' stroke='#6a4a24' stroke-width='2'/><path d='M22 38c-2-16 18-24 32-14 10 7 8 22-4 26-8 2-16-1-20-6z' fill='#d99a52' stroke='#6a3f1a' stroke-width='2'/><path d='M52 46l24 10' stroke='#6a3f1a' stroke-width='8' stroke-linecap='round'/><path d='M52 46l24 10' stroke='#f4ecd8' stroke-width='4.5' stroke-linecap='round'/><circle cx='80' cy='57' r='3.5' fill='#f4ecd8' stroke='#6a3f1a' stroke-width='1.6'/></svg>"};
        function ukiArt(c) { return UKI_ART[c] || ''; }
        const UKI_ICONS = {"settimana": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3.5\" y=\"5\" width=\"17\" height=\"15\" rx=\"2.5\"/><path d=\"M3.5 10h17M8 3v4M16 3v4M8 14h2M14 14h2\"/></svg>", "kpi": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3.5\" y=\"11\" width=\"4.5\" height=\"9\" rx=\"1\"/><rect x=\"9.8\" y=\"5\" width=\"4.5\" height=\"15\" rx=\"1\"/><rect x=\"16\" y=\"9\" width=\"4.5\" height=\"11\" rx=\"1\"/></svg>", "spesa": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 4h2.5l2.2 10.5h10.3l2-7.5H6.5\"/><circle cx=\"9.5\" cy=\"19\" r=\"1.5\"/><circle cx=\"17\" cy=\"19\" r=\"1.5\"/></svg>", "regole": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1\"/></svg>"};
        function ukiyoMig() { try { if (localStorage.getItem('bio_ukiyo_v1')) return false; localStorage.setItem('bio_ukiyo_v1', '1'); return true; } catch (e) { return false; } }
        const UI_STYLES = [
            { id: 'ukiyo', label: 'Ukiyo-e' },
            { id: 'cyber', label: 'Cyber' },
            { id: 'botanical', label: 'Botanica' },
            { id: 'frost', label: 'Gelo' },
            { id: 'terracotta', label: 'Terracotta' }
        ];
        function sportDefaults(src) {
            src = src && typeof src === 'object' ? src : {};
            const loads = ['riposo','leggero','moderato','alto','molto'], week = ['moderato','alto','riposo','moderato','leggero','alto','riposo'], days = {};
            DAYS.forEach((d, i) => { const v = src.days && src.days[d]; days[d] = loads.includes(v) ? v : week[i]; });
            return { weight:Number(src.weight)||0, age:Number(src.age)||0, type:['resistenza','forza','squadra'].includes(src.type)?src.type:'resistenza', veg:!!src.veg, days };
        }
        function bodyDefaults(src) {
            src = src && typeof src === 'object' ? src : {};
            const entries = (Array.isArray(src.entries) ? src.entries : []).filter(e => e && /^\d{4}-\d{2}-\d{2}$/.test(e.d)).map(e => {
                const o = { d:e.d };
                ['w','waist','hips','chest','thigh','arm'].forEach(k => { if (Number(e[k]) > 0) o[k] = Number(e[k]); });
                return o;
            }).sort((a,b) => a.d < b.d ? -1 : 1).slice(-520);
            return { height:Number(src.height)||0, age:Number(src.age)||0, goal:Number(src.goal)||0, entries };
        }
        const defaultState = {
            theme:'light', uiStyle:'ukiyo', activeTab:'settimana', goal:'dimagrimento', dietMode:'standard', sport:sportDefaults(), sportSwaps:{}, body:bodyDefaults(),
            ifWindow:{ start:'12:00', end:'20:00' }, if52Days:['Mar','Gio'],
            selectedDay:todayShort(), planView:'day',
            completedMeals:{}, skippedMeals:{}, mealNotes:{}, mealSwaps:{}, customMealPresets:[], customDishes:[], customFoods:[],
            evoCount:{}, batchDone:{}, groceryChecked:{}, customGroceries:[],
            peopleCount:1, groceryBudget:95, onlyToBuy:false,
            wellbeing:{ bloat:'basso', hunger:'no' },
            timerLabels:{ t1:'Forno / Teglie', t2:'Legumi / Zuppa', t3:'Tisana / Riposo' }
        };
        let state = loadState();
        let swapTarget = null;
        let resetScope = 'week';

        function loadState() {
            try {
                const raw = localStorage.getItem(STORAGE_KEY);
                if (!raw) return structuredCloneFallback(defaultState);
                const p = JSON.parse(raw);
                const src = (p && p.data && typeof p.data === 'object') ? p.data : p;
                return {
                    theme: (window._ukm = ukiyoMig()) ? 'light' : (src.theme === 'light' ? 'light' : 'dark'),
                    uiStyle: window._ukm ? 'ukiyo' : (UI_STYLES.some(s => s.id === src.uiStyle) ? src.uiStyle : 'ukiyo'),
                    activeTab: NAV_ITEMS.some(n => n.id === src.activeTab) ? src.activeTab : 'settimana',
                    goal: GOAL_TARGETS[src.goal] ? src.goal : 'dimagrimento',
                    dietMode: DIETS[src.dietMode] ? src.dietMode : 'standard',
                    sport: sportDefaults(src.sport),
                    body: bodyDefaults(src.body),
                    sportSwaps: objOrEmpty(src.sportSwaps),
                    ifWindow: {
                        start: (src.ifWindow && src.ifWindow.start) || '12:00',
                        end: (src.ifWindow && src.ifWindow.end) || '20:00'
                    },
                    if52Days: Array.isArray(src.if52Days) && src.if52Days.length ? src.if52Days.filter(d => DAYS.includes(d)) : ['Mar','Gio'],
                    selectedDay: DAYS.includes(src.selectedDay) ? src.selectedDay : todayShort(),
                    planView: src.planView === 'week' ? 'week' : 'day',
                    completedMeals: objOrEmpty(src.completedMeals),
                    skippedMeals: objOrEmpty(src.skippedMeals),
                    mealNotes: objOrEmpty(src.mealNotes),
                    mealSwaps: objOrEmpty(src.mealSwaps),
                    customMealPresets: Array.isArray(src.customMealPresets) ? src.customMealPresets.slice(0, 12) : [],
                    customDishes: Array.isArray(src.customDishes) ? src.customDishes.filter(d => d && typeof d.id === 'string' && Array.isArray(d.items)).slice(0, 40) : [],
                    customFoods: Array.isArray(src.customFoods) ? src.customFoods.filter(f => f && typeof f.id === 'string').slice(0, 60) : [],
                    evoCount: objOrEmpty(src.evoCount),
                    batchDone: objOrEmpty(src.batchDone),
                    groceryChecked: objOrEmpty(src.groceryChecked),
                    customGroceries: Array.isArray(src.customGroceries) ? src.customGroceries : [],
                    peopleCount: Math.max(1, Math.min(4, Number(src.peopleCount) || 1)),
                    groceryBudget: Math.max(0, Number(src.groceryBudget) || 95),
                    onlyToBuy: Boolean(src.onlyToBuy),
                    wellbeing: {
                        bloat: ['basso','medio','alto'].includes(src.wellbeing?.bloat) ? src.wellbeing.bloat : 'basso',
                        hunger: ['no','si'].includes(src.wellbeing?.hunger) ? src.wellbeing.hunger : 'no'
                    },
                    timerLabels: {
                        t1: String(src.timerLabels?.t1 || 'Forno / Teglie'),
                        t2: String(src.timerLabels?.t2 || 'Legumi / Zuppa'),
                        t3: String(src.timerLabels?.t3 || 'Tisana / Riposo')
                    }
                };
            } catch (e) {
                showDiag('Ripristino stato predefinito: ' + e.message);
                return structuredCloneFallback(defaultState);
            }
        }
        function objOrEmpty(o) { return (o && typeof o === 'object' && !Array.isArray(o)) ? { ...o } : {}; }
        function structuredCloneFallback(o) { return JSON.parse(JSON.stringify(o)); }
        function saveState() { try { localStorage.setItem('bio_ukiyo_v1', '1'); localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { showDiag('Salvataggio locale non riuscito'); } }

        function toast(msg) {
            safe(() => {
                const el = document.getElementById('toast');
                el.textContent = msg; el.classList.remove('hidden');
                clearTimeout(window._tt);
                window._tt = setTimeout(() => el.classList.add('hidden'), 2400);
            });
        }

        /* === TEMA, STILE GRAFICO & RETE === */
        function currentStyleMeta() {
            return UI_STYLES.find(s => s.id === state.uiStyle) || UI_STYLES[0];
        }
        function applyTheme() {
            const dark = state.theme !== 'light';
            const styleId = currentStyleMeta().id;
            document.documentElement.classList.toggle('dark', dark);
            document.documentElement.setAttribute('data-style', styleId);
            const themeLbl = document.getElementById('theme-lbl-d');
            const themeBtn = document.getElementById('theme-btn-m');
            const styleLbl = document.getElementById('style-lbl-d');
            const styleBtn = document.getElementById('style-btn-m');
            if (themeLbl) themeLbl.textContent = dark ? 'Cryo-Glass Light' : 'Bio-OS Dark';
            if (themeBtn) themeBtn.textContent = dark ? '' : '';
            if (styleLbl) styleLbl.textContent = '◈ Stile · ' + currentStyleMeta().label;
            if (styleBtn) styleBtn.title = 'Stile: ' + currentStyleMeta().label;
            try { renderNav(); } catch (_) {}
            // theme-color meta
            try {
                const m = document.querySelector('meta[name="theme-color"]');
                if (m) {
                    const cs = getComputedStyle(document.documentElement);
                    m.setAttribute('content', cs.getPropertyValue('--bg').trim() || (dark ? '#0b191c' : '#f4f1ea'));
                }
            } catch (_) {}
        }
        function toggleTheme() { state.theme = state.theme === 'light' ? 'dark' : 'light'; saveState(); applyTheme(); }
        function cycleUiStyle() {
            const idx = UI_STYLES.findIndex(s => s.id === state.uiStyle);
            const next = UI_STYLES[(idx + 1) % UI_STYLES.length];
            state.uiStyle = next.id;
            saveState();
            applyTheme();
            toast('Stile · ' + next.label);
        }
        window.cycleUiStyle = cycleUiStyle;
        function updateNet() {
            const on = navigator.onLine;
            document.getElementById('net-lbl-d').textContent = on ? 'ONLINE' : 'OFFLINE';
            document.getElementById('net-dot-d').style.color = on ? 'var(--accent)' : 'var(--amber)';
            document.getElementById('net-dot-m').style.color = on ? 'var(--accent)' : 'var(--amber)';
        }

        /* === NAVIGAZIONE === */
        function renderNav() {
            document.getElementById('desktop-nav').innerHTML = NAV_ITEMS.map(n => `
                <button type="button" class="nav-btn ${state.activeTab===n.id?'active':''}" onclick="switchTab('${n.id}')">
                    <span>${UKI_ICONS[n.id] || ''}</span><span>${esc(n.label)}</span>
                </button>`).join('');
            document.getElementById('mobile-nav').innerHTML = NAV_ITEMS.map(n => `
                <button type="button" class="mob-nav-btn ${state.activeTab===n.id?'active':''}" onclick="switchTab('${n.id}')">
                    <span class="nav-ico" style="font-size:16px;">${state.uiStyle==='ukiyo' ? (UKI_ICONS[n.id] || n.icon) : n.icon}</span><span>${esc(n.short)}</span>
                </button>`).join('');
        }
        function switchTab(id) {
            if (id === 'batch') id = 'spesa';
            state.activeTab = NAV_ITEMS.some(n => n.id === id) ? id : 'settimana';
            saveState();
            document.querySelectorAll('.tab-section').forEach(s => s.classList.add('hidden'));
            document.getElementById('tab-' + state.activeTab).classList.remove('hidden');
            renderNav();
            if (state.activeTab === 'settimana') safe(renderHomeBento, 'HomeBento');
            if (state.activeTab === 'kpi') safe(renderKPIs, 'KPI');
            if (state.activeTab === 'regole') safe(renderDiagStats, 'Diag');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        /* === PROTOCOLLI & ADATTAMENTO NON DISTRUTTIVO === */
        function setDietMode(mode) {
            if (!DIETS[mode]) return;
            state.dietMode = mode; saveState();
            renderPlan(); renderKPIs(); renderGrocery();
            toast('Protocollo: ' + DIETS[mode].label);
        }
        function updateIfWindow() {
            state.ifWindow = {
                start: document.getElementById('if-start').value || '12:00',
                end: document.getElementById('if-end').value || '20:00'
            };
            saveState(); renderIfBox(); renderPlan(); renderCoachAlerts();
        }
        function toggle52Day(d) {
            const s = new Set(state.if52Days);
            if (s.has(d)) { if (s.size > 1) s.delete(d); } else s.add(d);
            state.if52Days = Array.from(s);
            saveState(); renderIfBox(); renderPlan(); renderCoachAlerts();
        }
        function renderIfBox() {
            const p = DIETS[state.dietMode];
            const box = document.getElementById('if-control-box');
            if (!p.ifMode) { box.classList.add('hidden'); return; }
            box.classList.remove('hidden');
            document.getElementById('if-168-inputs').classList.toggle('hidden', p.ifMode !== '16_8');
            document.getElementById('if-52-box').classList.toggle('hidden', p.ifMode !== '5_2');
            document.getElementById('if-start').value = state.ifWindow.start;
            document.getElementById('if-end').value = state.ifWindow.end;
            document.getElementById('if-52-days').innerHTML = DAYS.map(d =>
                `<button type="button" class="btn font-mono ${state.if52Days.includes(d)?'btn-accent':''}" style="padding:4px 10px;" onclick="toggle52Day('${d}')">${d}</button>`
            ).join('');
            tickIfTimer();
        }
        function tickIfTimer() {
            const p = DIETS[state.dietMode];
            const pill = document.getElementById('home-if-pill');
            if (!p || !p.ifMode) {
                if (pill) pill.textContent = `${DIETS[state.dietMode].label}`;
                return;
            }
            const badge = document.getElementById('if-status-badge'), txt = document.getElementById('if-live-timer');
            if (p.ifMode === '5_2') {
                const low = state.if52Days.includes(state.selectedDay);
                if (badge) badge.textContent = low ? '5:2 IPOCALORICO' : '5:2 STANDARD';
                if (txt) txt.textContent = low ? '~500–600 kcal · proteine alte' : 'Target normale';
                if (pill) pill.textContent = low ? 'IF 5:2 · Giorno Low-Kcal' : 'IF 5:2 · Giorno Base';
                return;
            }
            const now = new Date(), cur = now.getHours() * 60 + now.getMinutes();
            const [sh, sm] = state.ifWindow.start.split(':').map(Number);
            const [eh, em] = state.ifWindow.end.split(':').map(Number);
            const sMin = (sh||12)*60 + (sm||0), eMin = (eh||20)*60 + (em||0);
            const open = sMin <= eMin ? (cur >= sMin && cur < eMin) : (cur >= sMin || cur < eMin);
            let diff = (open ? eMin : sMin) - cur; if (diff <= 0) diff += 1440;
            const hh = String(Math.floor(diff/60)).padStart(2,'0'), mm = String(diff%60).padStart(2,'0'), ss = String(59 - now.getSeconds()).padStart(2,'0');
            if (badge) badge.textContent = open ? `FINESTRA APERTA (${state.ifWindow.start}–${state.ifWindow.end})` : `DIGIUNO 16:8 (${state.ifWindow.start}–${state.ifWindow.end})`;
            if (txt) txt.textContent = `${open ? 'Chiude' : 'Apre'} tra ${hh}:${mm}:${ss}`;
            if (pill) pill.textContent = `IF 16:8 · ${open ? 'Finestra aperta' : 'Digiuno'} (${hh}:${mm})`;
        }

        function computeAdaptation(d, m, base) {
            const p = DIETS[state.dietMode];
            let text = base.text, cat = base.cat, tags = [];
            if (p.isVeg && (cat === 'pesce' || cat === 'bianca' || cat === 'rossa')) {
                cat = 'legumi';
                text = m === 'cena'
                    ? 'Tofu/tempeh (140–160 g) + verdure amare + limone/EVO (B12, ferro+vit. C, zinco)'
                    : 'Ceci/lenticchie (180 g cotti) + verdure + limone/EVO (ferro non-eme + zinco)';
                tags.push('VEG');
            }
            if (p.ifMode === '16_8' && m === 'colazione') {
                text = `Finestra IF (${state.ifWindow.start}–${state.ifWindow.end}): colazione spostata/accorpata con proteine`;
                tags.push('IF 16:8');
            }
            if (p.ifMode === '5_2' && state.if52Days.includes(d)) {
                tags.push('5:2 ~550 KCAL');
                if (m === 'colazione') text = 'Acqua/tè/caffè amaro o skyr 100 g (5:2)';
                if (m === 'pranzo') text = p.isVeg ? 'Zuppa legumi light (120 g) + finocchi (proteine alte)' : 'Merluzzo/sgombro (110 g) + bietole (5:2)';
                if (m === 'cena') text = p.isVeg ? 'Tofu/uovo (1 pz) + cicoria (5:2)' : 'Tacchino/merluzzo (100 g) + verdure (5:2)';
            }
            return { text, cat, adapted: tags.length > 0, tags };
        }
        function getEffectiveMeal(d, m) {
            const swap = state.mealSwaps[`${d}-${m}`];
            const base = swap ? { text:swap.text, cat:swap.cat, swapped:true } : { ...PLAN_DATA[d][m], swapped:false };
            const ad = computeAdaptation(d, m, base);
            return { text: swap ? swap.text : ad.text, cat: swap ? swap.cat : ad.cat, swapped: base.swapped, adapted: !swap && ad.adapted, tags: ad.tags };
        }
        function applyDietToSwaps() {
            DAYS.forEach(d => ['colazione','pranzo','cena'].forEach(m => {
                const ad = computeAdaptation(d, m, PLAN_DATA[d][m]);
                if (ad.adapted) state.mealSwaps[`${d}-${m}`] = { text:ad.text, cat:ad.cat };
            }));
            saveState(); renderPlan(); renderKPIs(); toast('Protocollo applicato ai pasti');
        }
        function restoreBaseSwaps() { state.mealSwaps = {}; saveState(); renderPlan(); renderKPIs(); toast('Base ripristinata'); }

        /* === COACH & ERRORI === */
        function renderCoachAlerts() {
            const alerts = [];
            const evoMax = GOAL_TARGETS[state.goal].evoMax;
            const evoDaysOver = DAYS.filter(d => (state.evoCount[d] || 0) > evoMax);
            if (evoDaysOver.length) {
                alerts.push({ cls:'err', msg:`Olio d’oliva oltre il tetto (${evoMax}/gg) su: ${evoDaysOver.join(', ')}. Misura con cucchiaio.` });
            }

            let rossaCount = 0, swapsCount = 0, skippedCena = 0;
            DAYS.forEach(d => ['colazione','pranzo','cena'].forEach(m => {
                const eff = getEffectiveMeal(d, m);
                if (eff.cat === 'rossa') rossaCount++;
                if (eff.swapped) swapsCount++;
                if (m === 'cena' && state.skippedMeals[`${d}-${m}`]) skippedCena++;
            }));
            if (!DIETS[state.dietMode].isVeg && rossaCount > 1) {
                alerts.push({ cls:'err', msg:`Carne rossa a ${rossaCount}/sett (limite max 1/sett). Usa Auto-Bilancia o Piano B.` });
            }
            if (swapsCount >= 5) {
                alerts.push({ cls:'warn', msg:`${swapsCount} modifiche/Piano B attivi: non usare il Piano B come "carta bianca" su porzioni e condimenti.` });
            }
            if (skippedCena > 0) {
                alerts.push({ cls:'warn', msg:`${skippedCena} cena/e saltata/e: nessun recupero il giorno dopo, riprendi dal pasto successivo.` });
            }
            if (DIETS[state.dietMode].ifMode && state.wellbeing.bloat === 'alto') {
                alerts.push({ cls:'warn', msg:'Digiuno intermittente + gonfiore alto: evita finestre troppo strette e riduci crucifere crude.' });
            }
            if (DIETS[state.dietMode].isVeg) {
                alerts.push({ cls:'ok', msg:'Checklist Vegetariana: associa ferro non-eme + vitamina C (limone/arance), cura B12, zinco e omega-3.' });
                const vegNonComp = (state.customGroceries || []).filter(g => !g.checked && /(pollo|tacchino|manzo|maiale|salmone|tonno|sgombro|merluzzo|bresaola|prosciutto)/i.test(g.name || ''));
                if (vegNonComp.length) {
                    alerts.push({ cls:'warn', msg:`Spesa Smart: ${vegNonComp.length} voce/i personalizzata/e non coerente/i con protocollo vegetariano.` });
                }
            }
            if (!alerts.length) {
                alerts.push({ cls:'ok', msg:'Regia allineata: olio EVO, frequenze e protocollo entro i parametri.' });
            }
            const n = alerts.filter(a=>a.cls!=='ok').length;
            document.getElementById('coach-count').textContent = n === 1 ? '1 avviso' : `${n} avvisi`;
            document.getElementById('coach-box').classList.toggle('hidden', !n);
            document.getElementById('coach-alerts').innerHTML = alerts.map(a => `<div class="coach-alert ${a.cls}">${esc(a.msg)}</div>`).join('');
            const cb = document.getElementById('coach-box'); if (cb) cb.classList.toggle('hidden', !alerts.some(a => a.cls !== 'ok'));
        }

        /* === BENTO HOME HERO === */
        function renderHomeBento() {
            let done = 0;
            const cnt = { legumi:0, pesce:0, bianca:0, rossa:0 };
            DAYS.forEach(d => ['colazione','pranzo','cena'].forEach(m => {
                const k = `${d}-${m}`;
                if (state.completedMeals[k]) {
                    done++;
                    const eff = getEffectiveMeal(d, m);
                    if (cnt[eff.cat] !== undefined) cnt[eff.cat]++;
                }
            }));
            const pct = Math.round((done / 21) * 100);
            const ring = document.getElementById('home-ring');
            if (ring) ring.style.strokeDashoffset = 314.16 - (pct / 100) * 314.16;
            const pctEl = document.getElementById('home-pct');
            if (pctEl) pctEl.textContent = pct + '%';
            const ratioEl = document.getElementById('home-ratio');
            if (ratioEl) ratioEl.textContent = `${done}/21`;

            const rows = [
                { l:'Legumi', v:cnt.legumi, m:7, c:'linear-gradient(90deg,#c5862c,#e0a856)' },
                { l:'Pesce', v:cnt.pesce, m:3, c:'linear-gradient(90deg,#14b8a6,#58b8b5)' },
                { l:'Bianca', v:cnt.bianca, m:2, c:'linear-gradient(90deg,#f59e0b,#eab668)' },
                { l:'Rossa', v:cnt.rossa, m:1, c:'linear-gradient(90deg,#f43f5e,#e37b72)' }
            ];
            const barsEl = document.getElementById('home-freq-bars');
            if (barsEl) {
                barsEl.innerHTML = rows.map(r => `
                    <div class="bento-freq-row font-mono">
                        <span>${r.l}</span>
                        <div class="progress-track" style="height:7px;">
                            <div class="progress-fill" style="width:${Math.min(100,(r.v/r.m)*100)}%;background:${r.c};"></div>
                        </div>
                        <span class="muted" style="text-align:right;">${r.v}/${r.m}</span>
                    </div>`).join('');
            }
            tickIfTimer();
        }

        /* === SETTIMANA === */
        function setGoal(g) { state.goal = g; saveState(); renderPlan(); }
        function setPlanView(v) { state.planView = v; saveState(); renderPlan(); }
        function selectDay(d) { state.selectedDay = d; saveState(); renderPlan(); renderIfBox(); }
        function updateEvo(delta) {
            state.evoCount[state.selectedDay] = Math.max(0, Math.min(6, (state.evoCount[state.selectedDay] || 0) + delta));
            saveState(); renderEvo(); renderCoachAlerts(); renderKPIs();
        }
        function renderEvo() {
            const max = GOAL_TARGETS[state.goal].evoMax, cur = state.evoCount[state.selectedDay] || 0;
            document.getElementById('evo-day-lbl').textContent = state.selectedDay;
            document.getElementById('evo-sub').textContent = state.dietMode === 'sport' ? 'Extra oltre quello già nei pasti' : `Massimo ${max} cucchiai al giorno`;
            document.getElementById('evo-count').textContent = cur;
            const bar = document.getElementById('evo-bar');
            bar.style.width = Math.min(100, (cur/max)*100) + '%';
            bar.style.background = cur > max ? 'linear-gradient(90deg,var(--amber),var(--rose))' : 'linear-gradient(90deg,#c5862c,#e0a856,#58b8b5)';
            document.getElementById('evo-warn').classList.toggle('hidden', cur <= max);
        }
        function toggleDone(k) { state.completedMeals[k] = !state.completedMeals[k]; if (state.completedMeals[k]) delete state.skippedMeals[k]; saveState(); renderPlan(); renderKPIs(); }
        function toggleSkip(k) { state.skippedMeals[k] = !state.skippedMeals[k]; if (state.skippedMeals[k]) delete state.completedMeals[k]; saveState(); renderPlan(); renderKPIs(); renderCoachAlerts(); if (state.skippedMeals[k]) toast('Cena saltata — nessun recupero domani'); }
        function saveNote(k, v) { state.mealNotes[k] = v; saveState(); }

        function autoBalanceWeek() {
            let changes = 0;
            const prof = DIETS[state.dietMode];
            if (!prof.isVeg) {
                let rossa = 0, pesce = 0;
                DAYS.forEach(d => ['colazione','pranzo','cena'].forEach(m => {
                    const eff = getEffectiveMeal(d, m);
                    if (eff.cat === 'rossa') rossa++;
                    if (eff.cat === 'pesce') pesce++;
                }));
                if (rossa > 1) {
                    DAYS.slice().reverse().forEach(d => ['cena','pranzo'].forEach(m => {
                        if (rossa > 1 && getEffectiveMeal(d,m).cat === 'rossa') {
                            state.mealSwaps[`${d}-${m}`] = { text:'2 uova o tofu alla piastra + contorno amaro', cat:'legumi' };
                            rossa--; changes++;
                        }
                    }));
                }
                if (pesce < 2) {
                    for (const [d,m] of [['Gio','cena'],['Dom','cena']]) {
                        if (pesce >= 2) break;
                        if (getEffectiveMeal(d,m).cat !== 'pesce') {
                            state.mealSwaps[`${d}-${m}`] = { text:'Sgombro/merluzzo (140–150 g) + bietole/finocchi', cat:'pesce' };
                            pesce++; changes++;
                        }
                    }
                }
            }
            saveState(); renderPlan(); renderKPIs();
            toast(changes ? `Auto-Bilancia: ${changes} correzioni` : 'Settimana già bilanciata');
        }

        function renderPlan() {
            document.getElementById('diet-selector').value = state.dietMode;
            document.getElementById('goal-dimagrimento').classList.toggle('active', state.goal === 'dimagrimento');
            document.getElementById('goal-mantenimento').classList.toggle('active', state.goal === 'mantenimento');
            const isDay = state.planView === 'day';
            document.getElementById('plan-day-view').classList.toggle('hidden', !isDay);
            document.getElementById('plan-week-view').classList.toggle('hidden', isDay);
            document.getElementById('btn-view-day').className = `btn font-mono ${isDay?'btn-accent':''}`;
            document.getElementById('btn-view-week').className = `btn font-mono ${!isDay?'btn-accent':''}`;
            document.getElementById('goal-summary').textContent = state.dietMode === 'sport' ? DIETS.sport.label : `${GOAL_TARGETS[state.goal].label} · ${DIETS[state.dietMode].label}`;
            renderEvo(); renderIfBox(); renderCoachAlerts(); renderHomeBento();

            document.getElementById('day-selector').innerHTML = DAYS.map(d =>
                `<button type="button" class="day-chip font-mono ${d===state.selectedDay?'active':''}" onclick="selectDay('${d}')">${d}</button>`
            ).join('');

            const labels = { colazione:'Colazione', pranzo:'Pranzo', cena:'Cena' };
            const portions = GOAL_TARGETS[state.goal].portions;
            function mealPhotoIds(eff) {
                if (!eff || eff.legacy || !eff.dish || eff.dish === 'if_finestra' || eff.dish === 'pasto_libero') return [];
                const ids = [];
                if (typeof photoIdSet !== 'undefined' && photoIdSet.has(eff.dish)) ids.push(eff.dish);
                const dd = (typeof getDish === 'function') ? getDish(eff.dish) : null;
                if (dd && Array.isArray(dd.items)) {
                    for (const it of dd.items) {
                        const fid = it[0];
                        if (fid && photoIdSet.has(fid) && ids.indexOf(fid) < 0) ids.push(fid);
                        if (ids.length >= 4) break;
                    }
                }
                // fallback: seed ingredient names guessed from dish items even if not yet in photoIdSet (seeder may be pending)
                if (!ids.length && dd && Array.isArray(dd.items)) {
                    for (const it of dd.items) {
                        if (it[0] && ids.indexOf(it[0]) < 0) ids.push(it[0]);
                        if (ids.length >= 3) break;
                    }
                }
                return ids.slice(0, 4);
            }
            function mealPhotosHtml(eff) {
                const ids = mealPhotoIds(eff);
                if (!ids.length) return '';
                return `<div class="meal-photos" aria-hidden="true">${ids.map(id =>
                    `<div class="photo-thumb placeholder" data-photo-id="${esc(id)}">·</div>`
                ).join('')}</div>`;
            }
            document.getElementById('day-meals-container').innerHTML = ['colazione','pranzo','cena'].map(m => {
                const k = `${state.selectedDay}-${m}`, eff = getEffectiveMeal(state.selectedDay, m);
                const done = !!state.completedMeals[k], skip = !!state.skippedMeals[k];
                const por = state.dietMode === 'sport' ? '' : (portions[eff.cat] || '');
                const photos = mealPhotosHtml(eff);
                return `<div class="panel stack meal-card" data-cat="${esc(eff.cat)}"${ukiArt(eff.cat) ? ' data-art="1"' : ''}>${ukiArt(eff.cat)}
                    <div class="row" style="align-items:flex-start;gap:8px;">
                        ${photos}
                        <div class="stack" style="gap:4px;flex:1;min-width:0;">
                            <div class="row-gap" style="gap:5px;">
                                <span class="font-mono" style="font-size:var(--fs-xs);font-weight:800;color:var(--cyan);text-transform:uppercase;">${labels[m]}</span>
                                <span class="badge badge-${eff.cat}">${BADGE_LABELS[eff.cat] || eff.cat}</span>
                                                                ${eff.adapted ? `<span class="badge badge-pesce font-mono">${esc(eff.tags.join(' · '))}</span>` : ''}
                                ${eff.swapped ? '<span class="badge badge-bianca font-mono">mod</span>' : ''}
                                ${skip ? '<span class="badge badge-bianca font-mono">salta</span>' : ''}
                            </div>
                            <div class="meal-title" style="font-size:14.5px;font-weight:650;line-height:1.3;${(done||skip)?'text-decoration:line-through;opacity:0.5;':''}">${esc(eff.text)}</div>
                            ${mealDetailHtml(eff)}
                        </div>
                        </div>
                    <input type="text" class="input meal-note ${state.mealNotes[k]?'open':''}" value="${esc(state.mealNotes[k]||'')}" onchange="saveNote('${k}',this.value)" placeholder="Nota…" aria-label="Nota sul pasto">
                    <div class="row-gap meal-actions" style="gap:6px;flex-wrap:wrap;">
                        <button type="button" class="btn ${done?'btn-accent':''}" aria-pressed="${done}" onclick="toggleDone('${k}')">${done?'✓ Fatto':'Fatto'}</button>
                        <button type="button" class="btn" onclick="openSwapModal('${state.selectedDay}','${m}','edit')">Cambia</button>
                        <button type="button" class="btn" onclick="toggleNote(this)">Nota</button>
                        ${m==='cena' ? `<button type="button" class="btn" onclick="toggleSkip('${k}')">${skip?'Ripristina':'Salta'}</button>` : ''}
                        ${eff.swapped ? `<button type="button" class="btn" onclick="resetMealSwapDirect('${state.selectedDay}','${m}')">Annulla cambio</button>` : ''}
                    </div>
                </div>`;
            }).join('');
            // Hydrate meal photo thumbs
            document.querySelectorAll('#day-meals-container [data-photo-id]').forEach(el => {
                const id = el.getAttribute('data-photo-id');
                if (!id) return;
                getPhotoUrl(id).then(url => {
                    if (!url || !el.isConnected) return;
                    const img = document.createElement('img');
                    img.className = 'photo-thumb';
                    img.alt = '';
                    img.loading = 'lazy';
                    img.src = url;
                    el.replaceWith(img);
                }).catch(() => {});
            });

            // Week overview: card per day, compact meal rows, IF shortened
            function weekMealLabel(eff) {
                if (!eff) return '—';
                const isIf = (eff.dish === 'if_finestra') || (eff.text && /Finestra IF|colazione accorpata|Digiuno/i.test(eff.text));
                if (isIf) return { name: 'IF · nella finestra', isIf: true, kcal: null };
                if (eff.dish === 'pasto_libero') return { name: 'Pasto libero (jolly)', isIf: true, kcal: null, swapped: !!eff.swapped };
                const kcal = (!eff.legacy && eff.n && eff.n.kcal) ? Math.round(eff.n.kcal) : null;
                return { name: eff.text || '—', isIf: false, kcal: kcal, swapped: !!eff.swapped };
            }
            function dayKcalTotal(meals) {
                return meals.reduce((s, e) => s + ((!e.legacy && e.n && e.n.kcal) ? e.n.kcal : 0), 0);
            }
            const shortMeal = { colazione: 'Col', pranzo: 'Pranzo', cena: 'Cena' };
            document.getElementById('week-cards').innerHTML = DAYS.map(d => {
                const c = getEffectiveMeal(d,'colazione');
                const p = getEffectiveMeal(d,'pranzo');
                const ce = getEffectiveMeal(d,'cena');
                const rows = [
                    { key: 'colazione', eff: c },
                    { key: 'pranzo', eff: p },
                    { key: 'cena', eff: ce }
                ];
                const total = Math.round(dayKcalTotal([c, p, ce]));
                const isToday = d === todayShort();
                return `<article class="week-day-card${isToday ? ' is-today' : ''}">
                    <div class="week-day-head">
                        <div class="week-day-name">${d}${isToday ? ' · oggi' : ''}</div>
                        <div class="week-day-kcal">${total ? total + ' kcal' : '—'}</div>
                    </div>
                    ${rows.map(r => {
                        const info = weekMealLabel(r.eff);
                        const kcalTxt = info.kcal != null ? info.kcal + ' kcal' : (info.isIf ? '—' : '');
                        return `<div class="week-meal-row" onclick="openSwapModal('${d}','${r.key}','edit')" role="button" tabindex="0">
                            <div class="week-meal-label">${shortMeal[r.key]}</div>
                            <div class="week-meal-name${info.isIf ? ' is-if' : ''}">${esc(info.name)}${info.swapped ? ' ·' : ''}</div>
                            <div class="week-meal-kcal">${kcalTxt}</div>
                        </div>`;
                    }).join('')}
                </article>`;
            }).join('');
        }

        /* === MODALE EDITOR & PIANO B === */
        function allPresets() {
            const custom = state.customMealPresets.map(p => ({ title:'Preset · ' + (p.title||'Salvato'), cat:p.cat||'legumi', alt:p.text, limit:'Preset utente' }));
            return [...custom, ...PIANO_B_DATA];
        }
        function openSwapModal(day, meal, mode='swap') {
            swapTarget = { day, meal };
            const eff = getEffectiveMeal(day, meal);
            document.getElementById('swap-title').textContent = mode === 'edit' ? 'Modifica Pasto' : 'Sostituisci (Piano B)';
            document.getElementById('swap-sub').textContent = `${DAY_NAMES[day]} · ${meal.toUpperCase()}`;
            document.getElementById('edit-meal-text').value = eff.text;
            document.getElementById('edit-meal-cat').value = eff.cat || 'legumi';
            document.getElementById('edit-save-preset').checked = false;
            document.getElementById('swap-options').innerHTML = allPresets().map((it, i) => `
                <button type="button" class="btn stack" style="text-align:left;align-items:flex-start;padding:12px 14px;border-radius:16px;" onclick="applyPreset(${i})">
                    <span class="font-mono" style="font-size:var(--fs-xs);color:var(--accent);">${esc(it.title)} →</span>
                    <span style="font-size:13px;">${esc(it.alt)}</span>
                    <span class="muted font-mono" style="font-size:var(--fs-xs);">${esc(it.limit)}</span>
                </button>`).join('');
            document.getElementById('swap-modal').classList.add('open');
            if (mode === 'edit') document.getElementById('edit-meal-text').focus();
        }
        function closeSwapModal() { document.getElementById('swap-modal').classList.remove('open'); swapTarget = null; }
        function applyPreset(i) { const p = allPresets()[i]; if (p && swapTarget) applyMealSwap(p.alt, p.cat); }
        function saveCustomMeal() {
            if (!swapTarget) return;
            const text = document.getElementById('edit-meal-text').value.trim();
            const cat = document.getElementById('edit-meal-cat').value || 'legumi';
            if (!text) { toast('Inserisci un alimento'); return; }
            if (document.getElementById('edit-save-preset').checked) {
                state.customMealPresets.unshift({ title:`${swapTarget.day} ${swapTarget.meal}`, text, cat });
                state.customMealPresets = state.customMealPresets.slice(0, 12);
            }
            applyMealSwap(text, cat);
        }
        function applyMealSwap(text, cat) {
            if (!swapTarget) return;
            state.mealSwaps[`${swapTarget.day}-${swapTarget.meal}`] = { text, cat };
            saveState(); closeSwapModal(); renderPlan(); renderKPIs(); toast('Pasto salvato');
        }
        function resetMealSwapDirect(day, meal) { delete state.mealSwaps[`${day}-${meal}`]; saveState(); renderPlan(); renderKPIs(); toast('Ripristinato'); }
        function resetMealSwap() { if (swapTarget) { resetMealSwapDirect(swapTarget.day, swapTarget.meal); closeSwapModal(); } }

        /* === KPI & TREND SVG === */
        function renderKPIs() {
            let done = 0, evoTot = 0;
            const cnt = { pesce:0, bianca:0, rossa:0, legumi:0 }, daily = [];
            DAYS.forEach(d => {
                evoTot += (state.evoCount[d] || 0);
                let dc = 0;
                ['colazione','pranzo','cena'].forEach(m => {
                    const k = `${d}-${m}`;
                    if (state.completedMeals[k]) { done++; dc++; const eff = getEffectiveMeal(d,m); if (cnt[eff.cat] !== undefined) cnt[eff.cat]++; }
                });
                daily.push(dc);
            });
            const pct = Math.round((done/21)*100);
            document.getElementById('kpi-ring').style.strokeDashoffset = 263.89 - (pct/100)*263.89;
            document.getElementById('kpi-pct').textContent = pct + '%';
            document.getElementById('kpi-ratio').textContent = `${done}/21 pasti`;
            document.getElementById('kpi-evo-tot').textContent = `EVO 7gg: ${evoTot}`;
            renderHomeBento();

            const prof = DIETS[state.dietMode];
            document.getElementById('kpi-diet-name').textContent = prof.label;
            const rows = prof.isVeg
                ? [
                    {l:'Legumi / Tofu / Tempeh',v:cnt.legumi,m:7,t:'5–7+/sett',c:'linear-gradient(90deg,#c5862c,#e0a856)'},
                    {l:'Carne bianca (veg)',v:0,m:1,t:'0/sett',c:'var(--muted)'},
                    {l:'Carne rossa (veg)',v:0,m:1,t:'0/sett',c:'var(--muted)'},
                    {l:'Pesce (veg)',v:0,m:1,t:'0/sett',c:'var(--muted)'}
                ]
                : [
                    {l:'Pesce',v:cnt.pesce,m:3,t:'2–3/sett',c:'linear-gradient(90deg,#14b8a6,#58b8b5)'},
                    {l:'Carne bianca',v:cnt.bianca,m:2,t:'1–2/sett',c:'linear-gradient(90deg,#f59e0b,#eab668)'},
                    {l:'Carne rossa',v:cnt.rossa,m:1,t:'max 1/sett',c:'linear-gradient(90deg,#f43f5e,#e37b72)'},
                    {l:'Legumi',v:cnt.legumi,m:5,t:'3–5+/sett',c:'linear-gradient(90deg,#c5862c,#e0a856)'}
                ];
            document.getElementById('kpi-bars').innerHTML = rows.map(r => `
                <div class="stack" style="gap:4px;">
                    <div class="row font-mono" style="font-size:var(--fs-sm);"><span>${esc(r.l)}</span><span class="muted">${r.v} / ${r.t}</span></div>
                    <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100,(r.v/r.m)*100)}%;background:${r.c};"></div></div>
                </div>`).join('');
            document.getElementById('kpi-notes').textContent = prof.note + (prof.ifMode==='5_2' ? ` · Giorni 5:2: ${state.if52Days.join(', ')}` : '');

            const bars = DAYS.map((d,i) => {
                const x = 44 + i*76, evo = state.evoCount[d]||0, bh = Math.min(88, evo*22), y = 110 - (daily[i]/3)*80;
                return `<rect x="${x-12}" y="${120-bh}" width="24" height="${bh}" rx="6" fill="rgba(45,212,191,0.3)" stroke="rgba(45,212,191,0.8)"/>
                    <text x="${x}" y="138" text-anchor="middle" fill="#9eb7b8" font-size="11">${d}</text>
                    <circle cx="${x}" cy="${y}" r="5" fill="#e0a856"/>`;
            }).join('');
            const poly = DAYS.map((d,i) => `${44+i*76},${110-(daily[i]/3)*80}`).join(' ');
            document.getElementById('kpi-chart').innerHTML = `<svg viewBox="0 0 590 150" style="width:100%;min-width:460px;height:auto;">${bars}<polyline fill="none" stroke="#e0a856" stroke-width="2.5" points="${poly}"/></svg>`;
            renderWellbeing();
        }
        function setWellbeing(k, v) { state.wellbeing[k] = v; saveState(); renderWellbeing(); renderCoachAlerts(); }
        function renderWellbeing() {
            const b = state.wellbeing.bloat, h = state.wellbeing.hunger;
            document.querySelectorAll('#tracker-bloat button').forEach(btn => btn.className = `btn ${btn.dataset.val===b?'btn-accent':''}` );
            document.querySelectorAll('#tracker-hunger button').forEach(btn => btn.className = `btn ${btn.dataset.val===h?'btn-accent':''}` );
            document.getElementById('bloat-tip').textContent = b==='alto' ? 'Risciacqua bene i legumi, usa alloro/cumino/zenzero e riduci le crucifere crude.' : b==='medio' ? 'Mantieni cottura morbida su broccoli e verza.' : 'Tolleranza ottimale alle fibre.';
            document.getElementById('hunger-tip').textContent = h==='si' ? 'Alza prima il volume di verdura calda/brodo a cena; se serve 30–40 g pane integrale.' : 'Sazietà serale regolare.';
            document.getElementById('micro-check').textContent = DIETS[state.dietMode].isVeg
                ? 'Micronutrienti Veg: verifica B12, associa limone/arance ai legumi per il ferro non-eme, includi semi di zucca/sesamo per lo zinco.'
                : 'Micronutrienti Base: mantieni 2–3 porzioni di pesce azzurro/settimana per EPA/DHA e verdure amare per folati.';
        }

        /* === 3 TIMER PARALLELI & BATCH === */
        const timerSlots = [
            { id:1, sec:20*60, def:20, running:false, iv:null, key:'t1', color:'var(--accent)' },
            { id:2, sec:15*60, def:15, running:false, iv:null, key:'t2', color:'var(--cyan)' },
            { id:3, sec:10*60, def:10, running:false, iv:null, key:'t3', color:'var(--amber)' }
        ];
        function fmtSec(s) { return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`; }
        function renderTimersGrid() {
            document.getElementById('timers-grid').innerHTML = timerSlots.map(t => `
                <div class="panel stack">
                    <div class="row">
                        <input class="input font-mono" style="width:165px;padding:4px 10px;font-size:var(--fs-xs);color:${t.color};" value="${esc(state.timerLabels[t.key])}" onchange="renameTimer(${t.id},this.value)">
                        <span class="badge font-mono">SLOT 0${t.id}</span>
                    </div>
                    <div id="t-disp-${t.id}" class="font-mono" style="font-size:36px;font-weight:900;color:${t.color};text-shadow:0 0 18px rgba(52,211,153,0.22);">${fmtSec(t.sec)}</div>
                    <div class="row-gap">
                        ${[15,20,25,35].map(m => `<button type="button" class="btn font-mono" style="padding:4px 9px;" onclick="setTimer(${t.id},${m})">${m}m</button>`).join('')}
                    </div>
                    <div class="row-gap">
                        <button type="button" id="t-btn-${t.id}" class="btn btn-accent font-mono" style="flex:1;" onclick="toggleTimer(${t.id})">${t.running?'Pausa':'Start'}</button>
                        <button type="button" class="btn font-mono" onclick="resetTimer(${t.id})">Reset</button>
                    </div>
                </div>`).join('');
        }
        function renameTimer(id, v) { const t = timerSlots.find(x=>x.id===id); if (t) { state.timerLabels[t.key] = v.trim() || 'Timer'; saveState(); } }
        function setTimer(id, min) { const t = timerSlots.find(x=>x.id===id); if (!t) return; clearInterval(t.iv); t.running=false; t.sec=min*60; renderTimersGrid(); }
        function resetTimer(id) { const t = timerSlots.find(x=>x.id===id); if (t) setTimer(id, t.def); }
        function beep() { try { const ctx = new (window.AudioContext||window.webkitAudioContext)(); const o = ctx.createOscillator(); o.frequency.value=880; o.connect(ctx.destination); o.start(); o.stop(ctx.currentTime+0.35); } catch(_){} }
        function toggleTimer(id) {
            const t = timerSlots.find(x=>x.id===id); if (!t) return;
            if (t.running) { clearInterval(t.iv); t.running=false; renderTimersGrid(); return; }
            t.running=true; t.endAt = Date.now() + t.sec * 1000; renderTimersGrid();
            t.iv = setInterval(() => {
                const rem = Math.max(0, Math.ceil((t.endAt - Date.now()) / 1000));
                t.sec = rem;
                const el = document.getElementById('t-disp-'+t.id);
                if (el) el.textContent = fmtSec(rem);
                if (rem <= 0) { clearInterval(t.iv); t.running=false; t.endAt=null; beep(); toast('Timer completato!'); renderTimersGrid(); }
            }, 500);
        }
        function toggleBatch(id) { state.batchDone[id] = !state.batchDone[id]; saveState(); renderBatch(); }
        function renderBatch() {
            const done = BATCH_ITEMS.filter(b => state.batchDone[b.id]).length;
            document.getElementById('batch-prog').textContent = `${done}/${BATCH_ITEMS.length}`;
            document.getElementById('batch-list').innerHTML = BATCH_ITEMS.map(b => {
                const ok = !!state.batchDone[b.id];
                return `<label class="btn row" style="justify-content:flex-start;padding:12px 14px;border-radius:16px;cursor:pointer;">
                    <input type="checkbox" ${ok?'checked':''} onchange="toggleBatch('${b.id}')">
                    <div class="stack" style="gap:2px;text-align:left;">
                        <span class="font-mono" style="font-size:var(--fs-xs);color:var(--accent);">${esc(b.title)}</span>
                        <span style="font-size:13px;${ok?'text-decoration:line-through;opacity:0.55;':''}">${esc(b.text)}</span>
                    </div>
                </label>`;
            }).join('');
        }

        /* === SPESA SMART === */
        function groceryGroups() {
            const p = DIETS[state.dietMode];
            if (!p.isVeg) return GROCERY_BASE;
            return GROCERY_BASE.map(g => g.cat !== 'Pesce e Carni' ? g : {
                cat:'Proteine Vegetali (Tofu, Tempeh & Uova)', est:24,
                items:[{id:'veg1',name:'Tofu al naturale / affumicato',qty:250,unit:'g'},{id:'veg2',name:'Tempeh fermentato',qty:200,unit:'g'},{id:'p5',name:'Uova',qty:4,unit:'uova'}]
            });
        }
        function setPeopleCount(n) { state.peopleCount = n; saveState(); renderGrocery(); }
        function updateBudget(v) { state.groceryBudget = Math.max(0, Number(v)||0); saveState(); renderGrocery(); }
        function toggleOnlyToBuy() { state.onlyToBuy = document.getElementById('filter-to-buy').checked; saveState(); renderGrocery(); }
        function toggleGroc(id) { state.groceryChecked[id] = !state.groceryChecked[id]; saveState(); renderGrocery(); }
        function addCustomGrocery(e) {
            e.preventDefault(); const inp = document.getElementById('custom-grocery-input'); const name = inp.value.trim();
            if (!name) return; state.customGroceries.push({ id:'cg_'+Date.now(), name, checked:false }); inp.value=''; saveState(); renderGrocery(); toast('Aggiunto');
        }
        function toggleCG(id) { const it = state.customGroceries.find(x=>x.id===id); if (it) it.checked=!it.checked; saveState(); renderGrocery(); }
        function delCG(id) { state.customGroceries = state.customGroceries.filter(x=>x.id!==id); saveState(); renderGrocery(); }
        function copyGrocery() {
            const p = state.peopleCount, lines = [`*Spesa Bio (${DIETS[state.dietMode].label}, ${p} pax)*`,''];
            groceryGroups().forEach(g => {
                const rem = g.items.filter(i=>!state.groceryChecked[i.id]); if (!rem.length) return;
                lines.push(`*${g.cat}*`);
                rem.forEach(i => { const q=(i.qty*p)%1===0?i.qty*p:(i.qty*p).toFixed(1); lines.push(`- ${i.name} (${fmtGroc(i,p)})`); });
                lines.push('');
            });
            const ta = document.createElement('textarea'); ta.value = lines.join('\n'); document.body.appendChild(ta); ta.select();
            try { document.execCommand('copy'); toast('Lista copiata'); } catch(_) { toast('Copia non supportata'); }
            document.body.removeChild(ta);
        }
        function renderGrocery() {
            [1,2,3,4].forEach(n => document.getElementById('ppl-'+n).classList.toggle('active', state.peopleCount===n));
            document.getElementById('filter-to-buy').checked = state.onlyToBuy;
            const p = state.peopleCount;
            let tot=0, rem=0, estTot=0, estRem=0;
            let html = groceryGroups().map(g => {
                const gt = g.items.length, gr = g.items.filter(i=>!state.groceryChecked[i.id]).length;
                tot+=gt; rem+=gr; const ge = g.est*p; estTot+=ge; estRem += gt ? ge*(gr/gt) : 0;
                const vis = state.onlyToBuy ? g.items.filter(i=>!state.groceryChecked[i.id]) : g.items;
                if (!vis.length) return '';
                return `<div class="stack" style="gap:6px;">
                    <div class="row font-mono" style="font-size:var(--fs-xs);color:var(--cyan);text-transform:uppercase;"><span>${esc(g.cat)}</span><span>${gt-gr}/${gt} · ~€${ge.toFixed(0)}</span></div>
                    ${vis.map(i => {
                        const ok = !!state.groceryChecked[i.id], q = (i.qty*p)%1===0?i.qty*p:(i.qty*p).toFixed(1);
                        return `<label class="btn row" style="padding:10px 14px;border-radius:16px;cursor:pointer;">
                            <span class="row-gap"><input type="checkbox" ${ok?'checked':''} onchange="toggleGroc('${i.id}')"><span style="${ok?'text-decoration:line-through;opacity:0.5;':''}">${esc(i.name)}</span></span>
                            <span class="muted font-mono">${fmtGroc(i,p)}</span>
                        </label>`;
                    }).join('')}
                </div>`;
            }).join('');
            const cg = state.onlyToBuy ? state.customGroceries.filter(x=>!x.checked) : state.customGroceries;
            if (cg.length) {
                html += `<div class="stack" style="gap:6px;"><div class="font-mono" style="font-size:var(--fs-xs);color:var(--amber);">PERSONALIZZATI</div>${cg.map(i =>
                    `<div class="btn row" style="padding:10px 14px;border-radius:16px;"><label class="row-gap" style="flex:1;cursor:pointer;"><input type="checkbox" ${i.checked?'checked':''} onchange="toggleCG('${i.id}')"><span style="${i.checked?'text-decoration:line-through;opacity:0.5;':''}">${esc(i.name)}</span></label><button type="button" class="btn btn-danger icon-btn" style="width:28px;height:28px;" onclick="delCG('${i.id}')">✕</button></div>`
                ).join('')}</div>`;
            }
            document.getElementById('grocery-container').innerHTML = html || '<div class="muted font-mono" style="text-align:center;padding:18px;">Tutto acquistato ✓</div>';
            document.getElementById('grocery-summary').textContent = `Rimasti ${rem}/${tot} · Stima residua ~€${estRem.toFixed(0)} (tot ~€${estTot.toFixed(0)})`;
            const bEl = document.getElementById('grocery-budget');
            if (bEl && document.activeElement !== bEl) bEl.value = state.groceryBudget;
            const diff = state.groceryBudget - estRem, st = document.getElementById('budget-status');
            st.style.color = diff < 0 ? 'var(--rose)' : 'var(--accent)';
            st.textContent = diff < 0 ? `Fuori budget €${Math.abs(diff).toFixed(0)}` : `✓ Margine €${diff.toFixed(0)}`;
        }

        /* === REGOLE, RESET, BACKUP & PALETTE === */
        function renderRulesCards() {
            document.getElementById('protocols-cards').innerHTML = SCIENTIFIC_CARDS.map(c => `
                <div class="panel stack" style="gap:6px;padding:14px;">
                    <div class="font-mono" style="font-size:13px;font-weight:800;color:var(--cyan);">${esc(c.title)}</div>
                    <div style="font-size:var(--fs-sm);"><strong>Evidenza:</strong> ${esc(c.ev)}</div>
                    <div class="muted" style="font-size:var(--fs-sm);">${esc(c.body)}</div>
                    <div style="font-size:var(--fs-xs);color:var(--amber);">${esc(c.warn)}</div>
                </div>`).join('');
            document.getElementById('pianob-cards').innerHTML = PIANO_B_DATA.map(p => `
                <div class="panel stack" style="gap:6px;padding:14px;">
                    <div class="font-mono" style="font-size:13px;font-weight:800;color:var(--accent);">${esc(p.title)}</div>
                    <div style="font-size:13px;">${esc(p.alt)}</div>
                    <div class="muted" style="font-size:var(--fs-xs);">Contorno: ${esc(p.side)}</div>
                    <span class="badge badge-pesce font-mono" style="align-self:flex-start;">${esc(p.limit)}</span>
                </div>`).join('');
        }
        function openResetModal(scope) {
            resetScope = scope;
            document.getElementById('reset-title').textContent = scope==='day' ? `Reset ${DAY_NAMES[state.selectedDay]}?` : 'Reset intera settimana?';
            document.getElementById('reset-desc').textContent = scope==='day' ? 'Azzera completamenti, cene saltate, modifiche e olio EVO del giorno.' : 'Azzera pasti, modifiche, olio EVO e batch. La spesa resta salva.';
            document.getElementById('reset-modal').classList.add('open');
        }
        function closeResetModal() { document.getElementById('reset-modal').classList.remove('open'); }
        function confirmReset() {
            if (resetScope==='day') {
                ['colazione','pranzo','cena'].forEach(m => { const k=`${state.selectedDay}-${m}`; delete state.completedMeals[k]; delete state.skippedMeals[k]; delete state.mealSwaps[k]; });
                delete state.evoCount[state.selectedDay];
            } else { state.completedMeals={}; state.skippedMeals={}; state.mealSwaps={}; state.evoCount={}; state.batchDone={}; }
            saveState(); closeResetModal(); renderPlan(); renderKPIs(); renderBatch(); toast('Reset completato');
        }
        function renderDiagStats() {
            const raw = localStorage.getItem(STORAGE_KEY) || '';
            const kb = (new Blob([raw]).size / 1024).toFixed(1);
            document.getElementById('diag-stats').textContent = `${APP_VERSION} · ${kb} KB · ${Object.keys(state.mealSwaps).length} modifiche`;
        }
        function exportBackup() {
            const blob = new Blob([JSON.stringify({ schema:'piano_invernale_v2', appVersion:APP_VERSION, exportedAt:new Date().toISOString(), data:state, proProfile:loadProProfile() }, null, 2)], { type:'application/json' });
            const url = URL.createObjectURL(blob), a = document.createElement('a');
            a.href=url; a.download=`piano_invernale_${new Date().toISOString().slice(0,10)}.json`; a.click(); URL.revokeObjectURL(url);
            toast('Backup esportato');
        }
        function importBackup(e) {
            const f = e.target.files?.[0]; if (!f) return;
            const r = new FileReader();
            r.onload = ev => {
                try {
                    const parsed = JSON.parse(ev.target.result);
                    const candidate = (parsed && parsed.data && typeof parsed.data === 'object') ? parsed.data : parsed;
                    if (!candidate || typeof candidate !== 'object') throw new Error('Struttura JSON non valida');
                    if (parsed.schema && !['piano_invernale_v2', 'piano_invernale_pro_audit_v1'].includes(parsed.schema)) {
                        throw new Error('Schema JSON non riconosciuto: ' + parsed.schema);
                    }
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
                    if (parsed.proProfile && typeof parsed.proProfile === 'object') {
                        localStorage.setItem(PRO_STORAGE_KEY, JSON.stringify(parsed.proProfile));
                    }
                    state = loadState(); saveState(); init(); toast('Backup importato');
                } catch (err) { showDiag('JSON non valido: ' + err.message); }
            };
            r.readAsText(f);
        }

        const PALETTE_CMDS = [
            { label:'Vai a Settimana', fn:()=>switchTab('settimana') },
            { label:'Vai a KPI & Aderenza', fn:()=>switchTab('kpi') },
            { label:'Vai a Spesa & Batch', fn:()=>switchTab('batch') },
            { label:'Vai a Spesa Smart', fn:()=>switchTab('spesa') },
            { label:'Vai a Piano B & Regole', fn:()=>switchTab('regole') },
            { label:'Protocollo: standard', fn:()=>setDietMode('standard') },
            { label:'Protocollo: vegetariana', fn:()=>setDietMode('vegetariana') },
            { label:'Protocollo: if_16_8', fn:()=>setDietMode('if_16_8') },
            { label:'Protocollo: if_5_2', fn:()=>setDietMode('if_5_2') },
            { label:'Protocollo: sportivo', fn:()=>setDietMode('sport') },
            { label:'Protocollo: veg_if_16_8', fn:()=>setDietMode('veg_if_16_8') },
            { label:'Applica protocollo ai pasti', fn:()=>applyDietToSwaps() },
            { label:'Auto-Bilancia Settimana', fn:()=>autoBalanceWeek() },
            { label:'Esporta per il medico', fn:()=>exportClinicalFolder() },
            { label:'Stampa / PDF', fn:()=>window.print() },
            { label:'Cambia tema', fn:()=>toggleTheme() },
            { label:'Cambia stile grafico', fn:()=>cycleUiStyle() }
        ];
        function openPalette() { document.getElementById('palette-modal').classList.add('open'); const i=document.getElementById('palette-input'); i.value=''; renderPalette(); i.focus(); }
        function closePalette() { document.getElementById('palette-modal').classList.remove('open'); }
        function renderPalette() {
            const q = (document.getElementById('palette-input').value||'').toLowerCase();
            const list = PALETTE_CMDS.filter(c=>c.label.toLowerCase().includes(q));
            const box = document.getElementById('palette-list');
            box.innerHTML = list.map((c,i)=>`<button type="button" class="btn font-mono" style="justify-content:flex-start;" data-i="${i}">${esc(c.label)}</button>`).join('');
            box.querySelectorAll('button').forEach(b=>{ b.onclick=()=>{ closePalette(); list[Number(b.dataset.i)].fn(); }; });
        }
        document.addEventListener('keydown', e => {
            if ((e.metaKey||e.ctrlKey) && e.key.toLowerCase()==='k') { e.preventDefault(); openPalette(); }
            if (e.key==='Escape') { closePalette(); closeSwapModal(); closeResetModal(); closeQuickStart(); }
        });
        window.addEventListener('online', updateNet);
        window.addEventListener('offline', updateNet);

        /* === MODULO AUDIT CLINICO-BIOLOGICO & AI CONNECTOR === */
        const AI_SYSTEM_PROMPT = `
Sei un assistente di educazione nutrizionale e audit di coerenza per un'app client-side.
NON sei un medico, dietologo o biologo nutrizionista abilitato: non fai diagnosi, non prescrivi diete terapeutiche, non interpreti esami del sangue e non modifichi dosaggi di farmaci.
`.trim();

        function calcBioMetrics(p) {
            const laf = Number(p.laf) || 1.2;
            const bmr = (10 * Number(p.weightKg)) + (6.25 * Number(p.heightCm)) - (5 * Number(p.age)) + (p.sex === 'F' ? -161 : 5);
            const tdee = bmr * laf;
            const isLoss = state.goal === 'dimagrimento';
            return {
                bmr: Math.round(bmr), tdee: Math.round(tdee),
                targetMin: Math.round(tdee - (isLoss ? 450 : 100)),
                targetMax: Math.round(tdee - (isLoss ? 250 : -100)),
                proteinMinG: Math.round(Number(p.weightKg) * (isLoss ? 1.2 : 1.0)),
                proteinMaxG: Math.round(Number(p.weightKg) * (isLoss ? 1.5 : 1.2)),
                fiberTargetG: '25–30 g/die'
            };
        }

        function runClinicalAudit(clinicalFlags = []) {
            const warnings = [], errors = [];
            const evoMax = GOAL_TARGETS[state.goal].evoMax;
            const prof = DIETS[state.dietMode];
            if (Array.isArray(clinicalFlags) && clinicalFlags.length > 0) errors.push(`BLOCK CLINICO: ${clinicalFlags.join(', ')}`);
            const evoOver = DAYS.filter(d => (state.evoCount[d] || 0) > evoMax);
            if (evoOver.length) errors.push(`Olio d’oliva oltre il tetto su: ${evoOver.join(', ')}.`);
            let rossa = 0, pesce = 0, legumi = 0, bianca = 0, swaps = 0, skippedCena = 0;
            DAYS.forEach(d => ['colazione','pranzo','cena'].forEach(m => {
                const eff = getEffectiveMeal(d, m);
                if (eff.cat==='rossa') rossa++; if (eff.cat==='pesce') pesce++; if (eff.cat==='legumi') legumi++; if (eff.cat==='bianca') bianca++;
                if (eff.swapped) swaps++; if (m==='cena' && state.skippedMeals[`${d}-${m}`]) skippedCena++;
            }));
            if (!prof.isVeg && rossa > 1) errors.push(`Carne rossa a ${rossa}/sett.`);
            if (skippedCena > 0) warnings.push(`${skippedCena} cena/e saltata/e.`);
            return { status: errors.length?'CRITICAL':warnings.length?'ATTENTION':'OK', errors, warnings, counts:{ pesce, bianca, rossa, legumi, swaps, skippedCena } };
        }

        function buildAIAuditPayload(profile, clinicalFlags = []) {
            return { system: AI_SYSTEM_PROMPT, context: { goal: state.goal, dietMode: state.dietMode, metrics: profile ? calcBioMetrics(profile) : null, audit: runClinicalAudit(clinicalFlags), wellbeing: state.wellbeing, evoByDay: state.evoCount } };
        }

        function exportClinicalFolder(profile = null, clinicalFlags = []) {
            const payload = {
                exportedAt: new Date().toISOString(), schema: 'piano_invernale_audit_v1',
                disclaimer: 'Dati di auto-monitoraggio educativo, non costituiscono diagnosi o prescrizione medica.',
                ...buildAIAuditPayload(profile, clinicalFlags).context,
                mealSwaps: state.mealSwaps, customDishes: state.customDishes, customFoods: state.customFoods, mealNotes: state.mealNotes
            };
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type:'application/json' });
            const url = URL.createObjectURL(blob), a = document.createElement('a');
            a.href=url; a.download=`cartella_nutrizionale_${new Date().toISOString().slice(0,10)}.json`; a.click(); URL.revokeObjectURL(url);
            toast('Cartella per il professionista esportata');
        }

        
        function renderPrintHeader() {
            const meta = document.getElementById('print-meta');
            const ver = document.getElementById('print-ver');
            if (!meta || !ver) return;
            const done = DAYS.reduce((acc, d) => acc + ['colazione','pranzo','cena'].filter(m => state.completedMeals[`${d}-${m}`]).length, 0);
            const evoAvg = (DAYS.reduce((acc, d) => acc + (state.evoCount[d] || 0), 0) / 7).toFixed(1);
            const pro = loadProProfile();
            const proTxt = (pro.age || pro.weightKg) ? ` · Pro: ${pro.sex} ${pro.age||'-'}a ${pro.weightKg||'-'}kg` : '';
            const audit = runClinicalAudit();
            meta.textContent = `Protocollo: ${DIETS[state.dietMode].label} · Goal: ${state.goal} · Audit: ${audit.status} · Aderenza: ${done}/21 · Media EVO: ${evoAvg}/gg${proTxt}`;
            ver.textContent = APP_VERSION;
        }

        function copyClinicalSummary() {
            const pro = loadProProfile();
            const audit = runClinicalAudit();
            const done = DAYS.reduce((acc, d) => acc + ['colazione','pranzo','cena'].filter(m => state.completedMeals[`${d}-${m}`]).length, 0);
            const evoTot = DAYS.reduce((acc, d) => acc + (state.evoCount[d] || 0), 0);
            const hasMetrics = pro.age && pro.weightKg && pro.heightCm;
            const bio = hasMetrics ? calcBioMetrics({ sex: pro.sex, age: Number(pro.age), weightKg: Number(pro.weightKg), heightCm: Number(pro.heightCm), laf: Number(pro.laf) || 1.35 }) : null;
            const lines = [
                `Piano Bio (${APP_VERSION}) — Riepilogo Audit`,
                `Protocollo: ${DIETS[state.dietMode].label} | Obiettivo: ${state.goal}`,
                `Aderenza: ${done}/21 | Olio d’oliva 7gg: ${evoTot} cucchiai | Stato Audit: ${audit.status}`,
                bio ? `Stima BMR/TDEE: ${bio.bmr}/${bio.tdee} kcal | Target: ${bio.targetMin}-${bio.targetMax} kcal | Proteine: ${bio.proteinMinG}-${bio.proteinMaxG} g` : 'Scheda Pro: metriche incomplete',
                audit.errors.length ? `Errori/Blocchi: ${audit.errors.join('; ')}` : 'Errori/Blocchi: nessuno',
                audit.warnings.length ? `Avvisi: ${audit.warnings.join('; ')}` : 'Avvisi: nessuno'
            ];
            const ta = document.createElement('textarea');
            ta.value = lines.join('\n');
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); toast('Riepilogo audit copiato'); } catch (_) { toast('Copia non supportata'); }
            document.body.removeChild(ta);
        }


        function runEdgeCaseAudit() {
            const cases = [
                { id:'standard', label:'Standard + Goal', isVeg:false, ifMode:null },
                { id:'vegetariana', label:'Vegetariana', isVeg:true, ifMode:null },
                { id:'if_16_8', label:'Digiuno 16:8', isVeg:false, ifMode:'16_8' },
                { id:'if_5_2', label:'Digiuno 5:2', isVeg:false, ifMode:'5_2' },
                { id:'veg_if_16_8', label:'Vegetariana + 16:8', isVeg:true, ifMode:'16_8' }
            ];
            const evoMax = GOAL_TARGETS[state.goal].evoMax;
            const evoOver = DAYS.filter(d => (state.evoCount[d] || 0) > evoMax);
            const active52 = Array.isArray(state.if52Days) && state.if52Days.length > 0;
            const validWindow = /^\d{2}:\d{2}$/.test(state.ifWindow?.start || '') && /^\d{2}:\d{2}$/.test(state.ifWindow?.end || '');

            return cases.map(c => {
                let adaptedCount = 0;
                let meatLeak = 0;
                DAYS.forEach(d => ['colazione','pranzo','cena'].forEach(m => {
                    const base = PLAN_DATA[d][m];
                    let cat = base.cat;
                    if (c.isVeg && (cat === 'pesce' || cat === 'bianca' || cat === 'rossa')) {
                        cat = 'legumi';
                        adaptedCount++;
                    }
                    if (c.ifMode === '16_8' && m === 'colazione') adaptedCount++;
                    if (c.ifMode === '5_2' && state.if52Days.includes(d)) adaptedCount++;
                    if (c.isVeg && (cat === 'pesce' || cat === 'bianca' || cat === 'rossa')) meatLeak++;
                }));
                const issues = [];
                if (meatLeak > 0) issues.push(`residuo proteico animale: ${meatLeak}`);
                if (c.ifMode === '5_2' && !active52) issues.push('nessun giorno 5:2 selezionato');
                if (c.ifMode === '16_8' && !validWindow) issues.push('finestra 16:8 non valida');
                if (evoOver.length) issues.push(`EVO oltre tetto (${evoOver.join(',')})`);
                return {
                    id: c.id,
                    label: c.label,
                    adaptedCount,
                    status: issues.length ? 'WARN' : 'PASS',
                    detail: issues.length ? issues.join(' · ') : `${adaptedCount} adattamenti coerenti · zero perdite`
                };
            });
        }

        function renderEdgeCaseAudit() {
            const box = document.getElementById('edge-audit-results');
            if (!box) return;
            const rows = runEdgeCaseAudit();
            box.innerHTML = rows.map(r => `
                <div class="coach-alert ${r.status === 'PASS' ? 'ok' : 'warn'} row font-mono" style="font-size:var(--fs-xs);">
                    <span><strong>${esc(r.label)}</strong>: ${esc(r.detail)}</span>
                    <span class="badge">${r.status}</span>
                </div>
            `).join('');
        }

        function init() {
            safe(applyTheme, 'Tema');
            safe(updateNet, 'Rete');
            safe(renderNav, 'Nav');
            safe(()=>switchTab(state.activeTab), 'Tab');
            safe(renderPlan, 'Piano');
            safe(renderKPIs, 'KPI');
            safe(renderTimersGrid, 'Timer');
            safe(renderBatch, 'Batch');
            safe(renderGrocery, 'Spesa');
            safe(renderRulesCards, 'Regole');
            safe(renderDiagStats, 'Diag');
            safe(renderEdgeCaseAudit, 'EdgeAudit');
            safe(renderPrintHeader, 'PrintHeader');
            clearInterval(window._ifIv);
            window._ifIv = setInterval(()=>safe(tickIfTimer), 1000);
        }
        window.addEventListener('DOMContentLoaded', init);
    
