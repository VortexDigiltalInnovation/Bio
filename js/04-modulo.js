        let pendingSwRegistration = null;

        function showSwUpdateBanner() {
            const el = document.getElementById('sw-update-banner');
            if (el) el.classList.remove('hidden');
        }
        function dismissSwUpdate() {
            const el = document.getElementById('sw-update-banner');
            if (el) el.classList.add('hidden');
        }
        function applySwUpdate() {
            const reg = pendingSwRegistration;
            if (reg && reg.waiting) {
                reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            } else if (navigator.serviceWorker.controller) {
                // force reload if already claimed
                window.location.reload();
            }
        }

        if ('serviceWorker' in navigator) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('./sw.js').then((reg) => {
                    pendingSwRegistration = reg;

                    // Already a waiting worker from a previous visit
                    if (reg.waiting) showSwUpdateBanner();

                    reg.addEventListener('updatefound', () => {
                        const worker = reg.installing;
                        if (!worker) return;
                        worker.addEventListener('statechange', () => {
                            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                                // New version ready while an old one controls the page
                                pendingSwRegistration = reg;
                                showSwUpdateBanner();
                            }
                        });
                    });

                    // Periodic check (every 30 min while page open)
                    setInterval(() => { try { reg.update(); } catch (_) {} }, 30 * 60 * 1000);
                }).catch((err) => {
                    console.warn('[Bio] SW register failed', err);
                });
            });

            // When the new SW activates after SKIP_WAITING, reload once
            let refreshing = false;
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                if (refreshing) return;
                refreshing = true;
                window.location.reload();
            });

            navigator.serviceWorker.addEventListener('message', (event) => {
                const data = event.data;
                if (!data || typeof data !== 'object') return;
                if (data.type === 'BIO_SW_ACTIVATED') {
                    // optional: toast could fire post-reload
                }
            });
        }
        let deferredPrompt = null;
        const PWA_DISMISS_KEY = 'bio_pwa_install_dismissed_until';

        function isAppInstalled() {
            const standaloneMatch = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
            const fullscreenMatch = window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches;
            const iosStandalone = window.navigator.standalone === true;
            return Boolean(standaloneMatch || fullscreenMatch || iosStandalone);
        }

        function refreshInstallPromptUI() {
            const installed = isAppInstalled();
            const sideBtn = document.getElementById('pwa-install-btn');
            const banner = document.getElementById('pwa-install-banner');
            const sub = document.getElementById('pwa-banner-sub');

            if (sideBtn) {
                sideBtn.classList.toggle('hidden', installed || !deferredPrompt);
            }
            if (!banner) return;

            if (installed) {
                banner.classList.add('hidden');
                return;
            }

            let dismissedUntil = 0;
            try { dismissedUntil = Number(localStorage.getItem(PWA_DISMISS_KEY) || 0); } catch (_) {}
            if (Date.now() < dismissedUntil) {
                banner.classList.add('hidden');
                return;
            }

            const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
            if (sub) {
                if (deferredPrompt) {
                    sub.textContent = 'Installala con un clic per accesso offline rapido e avvio a schermo intero.';
                } else if (isIos) {
                    sub.textContent = 'Su iPhone/Safari tocca Condividi → Aggiungi a Home per installarla.';
                } else {
                    sub.textContent = 'Se il pulsante non funziona, apri la Guida.';
                }
            }
            banner.classList.remove('hidden');
        }

        function dismissPwaBanner() {
            try { localStorage.setItem(PWA_DISMISS_KEY, String(Date.now() + 24 * 60 * 60 * 1000)); } catch (_) {}
            const banner = document.getElementById('pwa-install-banner');
            if (banner) banner.classList.add('hidden');
            toast('Promemoria installazione rimandato a domani');
        }

        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPrompt = e;
            refreshInstallPromptUI();
            if (typeof syncQuickStartUI === 'function') syncQuickStartUI();
        });

        window.addEventListener('appinstalled', () => {
            deferredPrompt = null;
            try { localStorage.removeItem(PWA_DISMISS_KEY); } catch (_) {}
            refreshInstallPromptUI();
            toast('App Bio installata ✓');
        });

        window.addEventListener('DOMContentLoaded', () => {
            // topbar-mobile visible on mobile with version & guide
            setTimeout(refreshInstallPromptUI, 250);
        });

        function triggerPwaInstall() {
            if (isAppInstalled()) {
                toast('App Bio già installata ✓');
                refreshInstallPromptUI();
                return;
            }
            if (!deferredPrompt) {
                const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
                if (typeof openQuickStart === 'function') openQuickStart(3);
                toast(isIos ? 'Su iPhone: Condividi → Aggiungi a Home' : 'Usa il menu browser o la guida per installare l’app');
                return;
            }
            deferredPrompt.prompt();
            deferredPrompt.userChoice.finally(() => {
                deferredPrompt = null;
                refreshInstallPromptUI();
            });
        }
    
