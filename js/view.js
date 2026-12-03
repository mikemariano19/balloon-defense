"use strict";
/* Balloon Defense — phones and tablets (5.4): which view to use, landscape only, installing and updating the app (PWA).
   The view follows the device and the window size, or the one picked in Settings (kept per device, not per profile). */
const VIEW_KEY = 'balloonDefense.view';
/** 'auto' | 'phone' | 'tablet' | 'pc' */
let VIEW_PICK = 'auto';
try {
    const v = localStorage.getItem(VIEW_KEY);
    if (v === 'phone' || v === 'tablet' || v === 'pc')
        VIEW_PICK = v;
}
catch (e) { }
/** A phone or tablet: the main way to point is a finger. (A touch laptop points with a mouse or touchpad first.) */
function isHandheld() { return typeof matchMedia === 'function' && navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches; }
/** 'phone' | 'tablet' | 'pc': what this device is. */
function deviceKind() { return !isHandheld() ? 'pc' : Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet'; }
/** True where the office shared folder can't be used: phones and tablets that don't run Windows. */
function noSharedFolder() { return isHandheld() && !/Windows/.test(navigator.userAgent); }
/** The view in use. On a computer, "auto" follows the window size. */
function viewKind() {
    if (VIEW_PICK !== 'auto')
        return VIEW_PICK;
    const d = deviceKind();
    return d !== 'pc' ? d : innerWidth <= 900 || innerHeight <= 500 ? 'phone' : 'pc';
}
/** Puts the view on <body>: mv = the compact game layout (phone view, or a tablet view too small for the big one). */
function applyView() {
    const kind = viewKind(), dev = deviceKind(), b = document.body.classList;
    // a phone showing the tablet or computer view (or a tablet the computer view) lays the page out on a wider sheet
    const sheet = dev === 'pc' || kind === dev || kind === 'phone' ? 0 : kind === 'tablet' ? 1024 : 1280;
    const meta = document.querySelector('meta[name=viewport]'), want = (sheet ? 'width=' + sheet : 'width=device-width,initial-scale=1') + ',viewport-fit=cover';
    if (meta.getAttribute('content') !== want)
        meta.setAttribute('content', want);
    const mv = kind === 'phone' || (kind === 'tablet' && !sheet && innerWidth < 1000);
    b.toggle('handheld', dev !== 'pc');
    b.toggle('mview', mv);
    b.toggle('mvl', mv && (dev !== 'pc' || innerWidth >= innerHeight));
    b.toggle('mvp', mv && dev === 'pc' && innerWidth < innerHeight);
}
function setView(v) {
    VIEW_PICK = v;
    try {
        localStorage.setItem(VIEW_KEY, v);
    }
    catch (e) { }
    document.getElementById('viewBar').classList.remove('on');
    applyView();
    window.dispatchEvent(new Event('resize'));
}
applyView();
window.addEventListener('resize', applyView);
/** On a phone or tablet, the first time: says what was detected and offers the other views. */
function offerView() {
    let seen = '1';
    try {
        seen = localStorage.getItem(VIEW_KEY);
    }
    catch (e) { }
    const d = deviceKind(), el = document.getElementById('viewBar');
    if (d === 'pc' || seen)
        return;
    el.innerHTML = `<span><b>${d === 'phone' ? 'Phone' : 'Tablet'} detected.</b> Choose a view:</span>`
        + [['phone', 'Mobile'], ['tablet', 'Tablet'], ['pc', 'Computer']].map(([k, n]) => `<button class="btn small${k === d ? ' primary' : ''}" data-v="${k}">${n}</button>`).join('');
    el.classList.add('on');
}
document.getElementById('viewBar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (b)
        setView(b.dataset.v === deviceKind() ? 'auto' : b.dataset.v);
});
offerView();
/** Landscape only: the rotate screen's button. Android can turn the game by itself in full screen; iPhones can't. */
async function goLandscape() {
    try {
        if (!document.fullscreenElement)
            await document.documentElement.requestFullscreen();
        await screen.orientation.lock('landscape');
    }
    catch (e) {
        document.getElementById('rotateMsg').textContent = 'This device can\'t turn the game by itself. Turn off the rotation lock, then turn it sideways.';
    }
}
document.getElementById('rotateGo').addEventListener('click', goLandscape);
/* ----- Install and updates ----- */
let INSTALL_EVENT = null;
function showInstall(on) { document.getElementById('mInstall').hidden = !on; }
function installedApp() { return matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true; }
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    INSTALL_EVENT = e;
    showInstall(true);
});
window.addEventListener('appinstalled', () => { INSTALL_EVENT = null; showInstall(false); });
document.getElementById('mInstall').addEventListener('click', () => {
    if (INSTALL_EVENT)
        INSTALL_EVENT.prompt();
    INSTALL_EVENT = null;
    showInstall(false);
});
/** "How to install" for Settings ('' on a computer, when it is installed, or opened as a file). */
function installHelp() {
    if (installedApp() || !isHandheld() || !/^https?:$/.test(location.protocol))
        return '';
    return /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? 'In Safari: tap Share, then Add to Home Screen.' : 'In Chrome: open the ⋮ menu, then Add to Home screen or Install app.';
}
// Works offline over https. On localhost only with ?pwa, so a developer never gets an old copy.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]pwa\b/.test(location.search))) {
    const bar = document.getElementById('updBar');
    let asked = false;
    const offer = (w) => {
        bar.classList.add('on');
        bar.querySelector('[data-upd]').onclick = () => { asked = true; w.postMessage('update'); };
        bar.querySelector('[data-later]').onclick = () => bar.classList.remove('on');
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (asked)
            location.reload();
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
        if (reg.waiting && navigator.serviceWorker.controller)
            offer(reg.waiting);
        reg.addEventListener('updatefound', () => {
            const w = reg.installing;
            w.addEventListener('statechange', () => {
                if (w.state === 'installed' && navigator.serviceWorker.controller)
                    offer(w);
            });
        });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden)
                reg.update().catch(() => { });
        });
    }).catch(() => { });
    if (navigator.storage && navigator.storage.persist) // progress is only on this device: ask the browser not to clear it
        navigator.storage.persist().catch(() => { });
}
