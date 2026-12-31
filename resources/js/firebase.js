import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getAnalytics, isSupported, logEvent } from 'firebase/analytics';

let firebaseApp = null;
let analyticsPromise = null;

function readConfig() {
    const raw = document.getElementById('app')?.dataset.firebase;
    if (raw) {
        try {
            const parsed = JSON.parse(raw);
            if (parsed?.apiKey && parsed?.projectId) return parsed;
        } catch {
            /* ignore invalid config */
        }
    }
    const env = import.meta.env;
    if (env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID) {
        return {
            apiKey: env.VITE_FIREBASE_API_KEY,
            authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || `${env.VITE_FIREBASE_PROJECT_ID}.firebaseapp.com`,
            projectId: env.VITE_FIREBASE_PROJECT_ID,
            storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
            messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
            appId: env.VITE_FIREBASE_APP_ID || '',
            measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || '',
        };
    }
    return null;
}

export function getFirebaseApp() {
    if (firebaseApp) return firebaseApp;
    const config = readConfig();
    if (!config) return null;
    firebaseApp = getApps().length ? getApps()[0] : initializeApp(config);
    return firebaseApp;
}

export function isFirebaseReady() {
    const cfg = readConfig();
    return Boolean(cfg && cfg.authEnabled !== false);
}

export function getFirebaseAuth() {
    const app = getFirebaseApp();
    return app ? getAuth(app) : null;
}

export async function signInWithFirebaseGoogle() {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('firebase_unconfigured');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const credential = await signInWithPopup(auth, provider);
    const idToken = await credential.user.getIdToken();
    trackEvent('login', { method: 'firebase_google' });
    return { idToken, user: credential.user };
}

export async function signOutFirebase() {
    const auth = getFirebaseAuth();
    if (!auth) return;
    try {
        await signOut(auth);
    } catch {
        /* ignore */
    }
}

export function initAnalytics() {
    const app = getFirebaseApp();
    const cfg = readConfig();
    if (!app || !cfg?.measurementId) return Promise.resolve(null);
    if (!analyticsPromise) {
        analyticsPromise = isSupported()
            .then((ok) => (ok ? getAnalytics(app) : null))
            .catch(() => null);
    }
    return analyticsPromise;
}

export function trackEvent(name, params = {}) {
    initAnalytics()
        .then((analytics) => {
            if (analytics) logEvent(analytics, name, params);
        })
        .catch(() => {
            /* ignore blocked analytics */
        });
}
