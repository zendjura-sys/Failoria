import { hasAnalyticsConsent } from './cookies';

let appPromise = null;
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

export function isFirebaseReady() {
    const cfg = readConfig();
    return Boolean(cfg && cfg.authEnabled !== false);
}

async function getFirebaseApp() {
    const config = readConfig();
    if (!config) return null;
    if (!appPromise) {
        appPromise = import('firebase/app').then(({ initializeApp, getApps }) =>
            getApps().length ? getApps()[0] : initializeApp(config),
        );
    }
    return appPromise;
}

export async function signInWithFirebaseGoogle() {
    const app = await getFirebaseApp();
    if (!app) throw new Error('firebase_unconfigured');
    const { getAuth, GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
    const auth = getAuth(app);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const credential = await signInWithPopup(auth, provider);
    const idToken = await credential.user.getIdToken();
    trackEvent('login', { method: 'firebase_google' });
    return { idToken, user: credential.user };
}

export async function signOutFirebase() {
    const cfg = readConfig();
    if (!cfg) return;
    try {
        const app = await getFirebaseApp();
        if (!app) return;
        const { getAuth, signOut } = await import('firebase/auth');
        await signOut(getAuth(app));
    } catch {
        /* ignore */
    }
}

export function initAnalytics() {
    if (!hasAnalyticsConsent()) return Promise.resolve(null);
    const cfg = readConfig();
    if (!cfg?.measurementId || cfg.analyticsEnabled === false) return Promise.resolve(null);
    if (!analyticsPromise) {
        analyticsPromise = Promise.all([getFirebaseApp(), import('firebase/analytics')])
            .then(async ([app, mod]) => {
                if (!app) return null;
                const supported = await mod.isSupported().catch(() => false);
                return supported ? { analytics: mod.getAnalytics(app), logEvent: mod.logEvent } : null;
            })
            .catch(() => null);
    }
    return analyticsPromise;
}

export function trackEvent(name, params = {}) {
    if (!hasAnalyticsConsent()) return;
    initAnalytics()
        .then((ctx) => {
            if (ctx) ctx.logEvent(ctx.analytics, name, params);
        })
        .catch(() => {
            /* ignore blocked analytics */
        });
}
