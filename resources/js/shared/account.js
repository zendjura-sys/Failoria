import { useEffect, useState } from 'react';
import { api, deviceKey, token, tokenKey } from './api';
import { isFirebaseReady, signInWithFirebaseGoogle, signOutFirebase, trackEvent } from './firebase';

/** Вхід, пристрій із гри та Discord/Google. Тексти помилок повертає кодом, слова — на боці сторінки. */
export function useAccount() {
    const [user, setUser] = useState(null);
    const [busy, setBusy] = useState(true);
    const [note, setNote] = useState('');
    const [device, setDevice] = useState('');
    const [linked, setLinked] = useState(false);

    async function refresh() {
        const me = await api('me');
        setUser({ ...me, displayName: me.name, getIdToken: () => token() });
    }

    /** Гра чекає в іншому вікні. Якщо вона в тій самій мережі, підтверджувати вдруге нічого не треба. */
    async function letIn(auto) {
        const key = sessionStorage.getItem(deviceKey);
        if (!key) return;
        const done = await api('approve', 'POST', { key, auto }).catch((e) => {
            if (e.status === 409) return { ok: true };
            if (auto) return { ok: false };
            throw e;
        });
        if (!done.ok) return;
        dismiss();
        setLinked(true);
        trackEvent('game_linked');
    }

    async function enter(result) {
        if (result?.token) sessionStorage.setItem(tokenKey, result.token);
        await letIn(true);
        await refresh();
    }

    async function run(fn) {
        setBusy(true);
        setNote('');
        try {
            await fn();
            return true;
        } catch (e) {
            setNote(e.status === 403 && e.info === 'banned' ? 'banned' : ['401', '403', '409', '422', '429'].includes(e.message) ? e.message : 'error');
            return false;
        } finally {
            setBusy(false);
        }
    }

    useEffect(() => {
        run(async () => {
            const key = new URLSearchParams(location.hash.slice(1)).get('device');
            if (/^[0-9a-f]{64}$/.test(key || '')) {
                sessionStorage.setItem(deviceKey, key);
                history.replaceState(null, '', location.pathname);
            }
            setDevice(sessionStorage.getItem(deviceKey) || '');
            const query = new URLSearchParams(location.search);
            if (location.pathname === '/account' && query.has('code')) {
                const state = sessionStorage.getItem('discord.state');
                sessionStorage.removeItem('discord.state');
                history.replaceState(null, '', location.pathname);
                if (!state || state !== query.get('state')) throw Error('state');
                const result = await api('auth/callback', 'POST', { state, code: query.get('code') });
                if (result.token) sessionStorage.setItem(tokenKey, result.token);
            }
            if (token()) {
                try {
                    await enter();
                } catch (e) {
                    if (e.message !== '401' && e.message !== '403') throw e;
                    sessionStorage.removeItem(tokenKey);
                }
            }
        });
    }, []);

    const dismiss = () => {
        sessionStorage.removeItem(deviceKey);
        setDevice('');
    };
    const forget = () => {
        sessionStorage.removeItem(tokenKey);
        dismiss();
        setUser(null);
    };

    return {
        user,
        busy,
        note,
        device,
        linked,
        refresh,
        dismiss,
        forget,
        google: isFirebaseReady(),
        sign: (values, signup) =>
            run(async () => {
                const result = await api(signup ? 'auth/register' : 'auth/login', 'POST', values);
                await enter(result);
            }),
        forgot: (email) => run(() => api('auth/forgot', 'POST', { email })),
        reset: (secret, password) => run(async () => enter(await api('auth/reset', 'POST', { token: secret, password }))),
        discord: () =>
            run(async () => {
                const { state, url } = await api('auth/discord', 'POST', {});
                sessionStorage.setItem('discord.state', state);
                location.assign(url);
            }),
        googleSign: () =>
            run(async () => {
                const { idToken } = await signInWithFirebaseGoogle();
                const result = await api('auth/firebase', 'POST', { id_token: idToken });
                await enter(result);
            }),
        approve: () => run(() => letIn(false)),
        logout: () =>
            run(async () => {
                try {
                    await api('auth/logout', 'POST', {});
                } finally {
                    await signOutFirebase();
                    forget();
                }
            }),
    };
}
