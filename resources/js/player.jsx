import { useEffect, useMemo, useRef, useState } from 'react';
import { isFirebaseReady, signInWithFirebaseGoogle, signOutFirebase, trackEvent } from './firebase';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowUpRight,
    BookOpen,
    Check,
    ChevronRight,
    Code2,
    Download,
    Cloud,
    Eye,
    EyeOff,
    Laptop,
    Layers,
    Library,
    Link2,
    Lock,
    LogOut,
    Mail,
    Plus,
    Search,
    Share2,
    Shield,
    ShieldAlert,
    Sparkles,
    Trash2,
    Upload,
    UserPlus,
    UserRound,
    X,
} from 'lucide-react';

const tokenKey = 'failoria.session';
const deviceKey = 'failoria.device';
const nsfwKey = 'failoria.show18';
const endpoint = '/api/failoria/';
const pick = (lang) => (uk, ru, en) => [uk, ru, en][lang];

function GoogleLogo() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
        </svg>
    );
}
const portalFlags = (() => {
    try {
        return JSON.parse(document.getElementById('app')?.dataset.portal || 'null') || {};
    } catch {
        return {};
    }
})();
const maxModMb = Math.max(1, Math.min(256, Number(portalFlags.mod_max_mb || 256)));
const allowNsfw = portalFlags.allow_nsfw_mods !== false;
const allowRegister = portalFlags.registration_enabled !== false;
const allowDiscord = portalFlags.discord_enabled !== false;

export const coverMap = {
    luntatta: '/art/luntatta.webp',
    guild: '/art/guild.webp',
    tavern: '/art/tavern.webp',
    hall: '/art/hall.webp',
    mountains: '/art/mountains.webp',
    lantern: '/art/lantern.jpg',
};

export const categoryMeta = [
    { id: 'story', label: ['Сюжет', 'Сюжет', 'Story'] },
    { id: 'ui', label: ['Інтерфейс', 'Интерфейс', 'Interface'] },
    { id: 'characters', label: ['Персонажі', 'Персонажи', 'Characters'] },
    { id: 'system', label: ['Ігровий процес', 'Игровой процесс', 'Gameplay'] },
    { id: 'audio', label: ['Звук і музика', 'Звук и музыка', 'Music & sound'] },
];

export const capabilityMeta = [
    { id: 'ui_theme', label: ['Оформлення меню', 'Оформление меню', 'Menu theme'] },
    { id: 'sprites', label: ['Образи героїв', 'Образы героев', 'Character art'] },
    { id: 'scenes_audio', label: ['Сцени і звук', 'Сцены и звук', 'Scenes & audio'] },
    { id: 'system_hooks', label: ['Ігрові механіки', 'Игровые механики', 'Game mechanics'] },
];

export function readNsfwPref() {
    if (!allowNsfw) return false;
    try {
        return localStorage.getItem(nsfwKey) === '1';
    } catch {
        return false;
    }
}

export function writeNsfwPref(val) {
    try {
        localStorage.setItem(nsfwKey, val ? '1' : '0');
    } catch {
        /* ignore */
    }
}

export async function api(path, method = 'GET', data) {
    const headers = { Accept: 'application/json' };
    const token = sessionStorage.getItem(tokenKey);
    if (token) headers.Authorization = 'Bearer ' + token;
    const zip = data instanceof File;
    if (zip && data.size > maxModMb * 1024 * 1024) throw Error('413');
    if (data) headers['Content-Type'] = zip ? 'application/zip' : 'application/json';
    const result = await fetch(endpoint + path, {
        method,
        headers,
        cache: 'no-store',
        body: zip ? data : data ? JSON.stringify(data) : undefined,
    });
    if (!result.ok) throw Error(String(result.status));
    return result.json();
}

export function useAccount(t, lang) {
    const l = pick(lang);
    const [user, set] = useState(null);
    const [busy, wait] = useState(true);
    const [message, note] = useState('');
    const [device, show] = useState('');
    const [signup, register] = useState(false);
    const [showPass, setShowPass] = useState(false);
    const admin = location.hostname.startsWith('admin.');

    async function identify() {
        const me = await api('me');
        set({ ...me, displayName: me.name, getIdToken: () => sessionStorage.getItem(tokenKey) });
    }

    async function run(fn) {
        wait(true);
        note('');
        try {
            await fn();
            return true;
        } catch (e) {
            note(
                e.message === '409'
                    ? l('Уже зайнято або підключено', 'Уже занято или подключено', 'Already used or connected')
                    : e.message === '401'
                      ? l('Перевірте логін і пароль', 'Проверьте логин и пароль', 'Check login and password')
                      : t.error,
            );
            return false;
        } finally {
            wait(false);
        }
    }

    useEffect(() => {
        run(async () => {
            const key = new URLSearchParams(location.hash.slice(1)).get('device');
            if (/^[0-9a-f]{64}$/.test(key || '')) {
                sessionStorage.setItem(deviceKey, key);
                history.replaceState(null, '', location.pathname);
            }
            show(sessionStorage.getItem(deviceKey) || '');
            const query = new URLSearchParams(location.search);
            if (query.has('code')) {
                const state = sessionStorage.getItem('discord.state');
                sessionStorage.removeItem('discord.state');
                history.replaceState(null, '', location.pathname);
                if (!state || state !== query.get('state')) throw Error('state');
                const result = await api('auth/callback', 'POST', { state, code: query.get('code') });
                if (result.token) sessionStorage.setItem(tokenKey, result.token);
            }
            if (sessionStorage.getItem(tokenKey)) {
                try {
                    await identify();
                } catch (e) {
                    if (e.message === '401') sessionStorage.removeItem(tokenKey);
                    else throw e;
                }
            }
        });
    }, []);

    function login(e) {
        e.preventDefault();
        const values = Object.fromEntries(new FormData(e.currentTarget));
        run(async () => {
            const { token } = await api(signup ? 'auth/register' : 'auth/login', 'POST', values);
            sessionStorage.setItem(tokenKey, token);
            await identify();
        });
    }

    const discord = () =>
        run(async () => {
            const { state, url } = await api('auth/discord', 'POST', {});
            sessionStorage.setItem('discord.state', state);
            location.assign(url);
        });

    function dismiss() {
        sessionStorage.removeItem(deviceKey);
        show('');
    }

    const approveKey = (keyToApprove) =>
        run(async () => {
            await api('approve', 'POST', { key: keyToApprove });
            dismiss();
            note(l('Пристрій підключено. Поверніться у гру.', 'Устройство подключено. Вернитесь в игру.', 'Device connected. Return to the game.'));
        });

    const revokeAllDevices = () =>
        run(async () => {
            await api('devices', 'DELETE');
            note(l('Усі пристрої відключено', 'Все устройства отключены', 'All devices disconnected'));
        });

    const firebaseEnabled = isFirebaseReady();

    const firebaseLogin = () =>
        run(async () => {
            const { idToken } = await signInWithFirebaseGoogle();
            const res = await api('auth/firebase', 'POST', { id_token: idToken });
            if (res.token) {
                sessionStorage.setItem(tokenKey, res.token);
            }
            await identify();
            if (res.linked) {
                note(l('Google підключено', 'Google подключён', 'Google connected'));
            }
        });

    const logout = () =>
        run(async () => {
            try {
                await api('auth/logout', 'POST', {});
            } finally {
                await signOutFirebase();
                sessionStorage.removeItem(tokenKey);
                dismiss();
                set(null);
            }
        });

    const control = (
        <div className="account-form">
            <div className="account-form-head">
                <UserRound size={20} />
                <div>
                    <h3>{user?.name || (signup ? l('Реєстрація', 'Регистрация', 'Register') : t.login)}</h3>
                    {!user && (
                        <p className="account-form-sub">
                            {signup
                                ? l('Створіть профіль гравця за хвилину', 'Создайте профиль игрока за минуту', 'Create your player profile in seconds')
                                : l('Продовжіть пригоду у світі Failoria', 'Продолжите приключение в мире Failoria', 'Continue your adventure in Failoria')}
                        </p>
                    )}
                </div>
            </div>
            {!user && (
                <form onSubmit={login} className="fl-form">
                    <div className="fl-field">
                        <UserRound size={16} className="fl-icon" aria-hidden="true" />
                        <input
                            id="auth-login"
                            className="fl-input"
                            required
                            name="login"
                            autoComplete="username"
                            pattern="[A-Za-z0-9_\-]{3,32}"
                            placeholder=" "
                        />
                        <label htmlFor="auth-login" className="fl-label">
                            {l('Логін', 'Логин', 'Username')}
                        </label>
                    </div>
                    <div className="fl-field">
                        <Lock size={16} className="fl-icon" aria-hidden="true" />
                        <input
                            id="auth-password"
                            className="fl-input has-toggle"
                            required
                            name="password"
                            type={showPass ? 'text' : 'password'}
                            minLength={10}
                            maxLength={72}
                            placeholder=" "
                            autoComplete={signup ? 'new-password' : 'current-password'}
                        />
                        <label htmlFor="auth-password" className="fl-label">
                            {l('Пароль (від 10 символів)', 'Пароль (от 10 символов)', 'Password (10+ characters)')}
                        </label>
                        <button
                            type="button"
                            className="fl-eye"
                            onClick={() => setShowPass((v) => !v)}
                            aria-label={showPass ? l('Сховати пароль', 'Скрыть пароль', 'Hide password') : l('Показати пароль', 'Показать пароль', 'Show password')}
                        >
                            {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                    </div>
                    {signup && !admin && (
                        <div className="fl-field">
                            <Mail size={16} className="fl-icon" aria-hidden="true" />
                            <input
                                id="auth-email"
                                className="fl-input"
                                name="email"
                                type="email"
                                autoComplete="email"
                                placeholder=" "
                            />
                            <label htmlFor="auth-email" className="fl-label">
                                {l('E-mail (необов’язково)', 'E-mail (необязательно)', 'E-mail (optional)')}
                            </label>
                        </div>
                    )}
                    <button className="btn gold full" disabled={busy}>
                        {signup ? l('Створити акаунт', 'Создать аккаунт', 'Create account') : t.login}
                    </button>
                    {!admin && allowRegister && (
                        <button type="button" className="btn outline full fh-mobile-switch" onClick={() => register(!signup)}>
                            {signup ? t.login : l('Реєстрація', 'Регистрация', 'Register')}
                        </button>
                    )}
                </form>
            )}
            {user && device && (
                <section className="pair-banner">
                    <strong>
                        {l('Звірте код у грі', 'Сверьте код в игре', 'Match the code in your game')} · {device.slice(0, 8)}
                    </strong>
                    <p>{l('Підключайте лише свій пристрій.', 'Подключайте только своё устройство.', 'Only connect your own device.')}</p>
                    <div className="pair-actions">
                        <button className="btn gold sm" disabled={busy} onClick={() => approveKey(device)}>
                            {l('Підтвердити пристрій', 'Подтвердить устройство', 'Approve device')}
                        </button>
                        <button className="btn outline sm" onClick={dismiss}>
                            {l('Скасувати', 'Отмена', 'Cancel')}
                        </button>
                    </div>
                </section>
            )}
            {!admin && ((firebaseEnabled && !user?.firebase) || (allowDiscord && !user?.discord)) && (
                <>
                    <div className="fl-divider">
                        <span>{l('або увійти через', 'или войти через', 'or continue with')}</span>
                    </div>
                    <div className="fl-oauth-stack">
                        {firebaseEnabled && !user?.firebase && (
                            <button
                                type="button"
                                className="btn-google full"
                                disabled={busy}
                                onClick={firebaseLogin}
                                aria-label="Google"
                            >
                                <GoogleLogo />
                                <span>Google</span>
                            </button>
                        )}
                        {allowDiscord && !user?.discord && (
                            <button type="button" className="btn outline full" disabled={busy} onClick={discord}>
                                <Link2 size={17} />
                                <span>Discord</span>
                            </button>
                        )}
                    </div>
                </>
            )}
            {message && (
                <div className="status-msg" role="status">
                    {message}
                </div>
            )}
            <div className="legal-inline">
                {['privacy', 'terms'].map((id) => (
                    <a key={id} href={(admin ? 'https://failoria.sbs' : '') + '/' + id}>
                        {t[id]}
                    </a>
                ))}
            </div>
        </div>
    );

    return {
        user,
        busy,
        message,
        device,
        signup,
        setSignup: register,
        control,
        discord,
        firebaseEnabled,
        firebaseLogin,
        approveKey,
        dismiss,
        revokeAllDevices,
        refresh: identify,
        logout,
    };
}

export function AccountPage({ account, lang, t }) {
    const l = pick(lang);
    const { user, device, busy, message, approveKey, dismiss, discord, revokeAllDevices, logout } = account;
    const [section, setSection] = useState('game');
    const [nameDraft, setNameDraft] = useState('');
    const [reload, setReload] = useState(0);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState([]);
    const [devices, setDevices] = useState([]);
    const [library, setLibrary] = useState([]);
    const [saves, setSaves] = useState({ slots: [], backups: [] });
    const [restoringId, setRestoringId] = useState(0);
    const [show18, setShow18] = useState(readNsfwPref);
    const [emailDraft, setEmailDraft] = useState(user?.email || '');
    const [optIn, setOptIn] = useState(user?.marketing_opt_in !== false);
    const [savingProfile, setSavingProfile] = useState(false);
    const [localMsg, setLocalMsg] = useState('');

    useEffect(() => {
        if (!user) return;
        setNameDraft(user.name);
        setEmailDraft(user.email || '');
        setOptIn(user.marketing_opt_in !== false);
    }, [user]);

    useEffect(() => {
        if (!user) return;
        let active = true;
        setLoading(true);
        const requests = {
            devices: setDevices,
            catalog: (list) => setLibrary(list.filter((m) => m.installed)),
            saves: (data) => setSaves({ slots: data.slots || [], backups: data.backups || [] }),
        };
        const errors = [];
        Promise.all(Object.entries(requests).map(async ([path, update]) => {
            try {
                const data = await api(path);
                if (active) update(data);
            } catch {
                errors.push(path);
            }
        })).then(() => {
            if (!active) return;
            setFailed(errors);
            setLoading(false);
        });
        return () => { active = false; };
    }, [user, reload, device]);

    function loadStatus(path) {
        if (loading) return <p role="status">{l('Завантаження…', 'Загрузка…', 'Loading…')}</p>;
        if (!failed.includes(path)) return null;
        return <div role="alert">{t.error} <button type="button" className="inline-link" onClick={() => setReload(reload + 1)}>
            {l('Спробувати ще', 'Повторить', 'Retry')}
        </button></div>;
    }

    async function restoreBackup(backupId) {
        if (restoringId || !confirm(l('Замінити поточне збереження цією копією?', 'Заменить текущее сохранение этой копией?', 'Replace the current save with this backup?'))) return;
        setRestoringId(backupId);
        setLocalMsg('');
        try {
            await api(`saves/backups/${backupId}/restore`, 'POST', {});
            const fresh = await api('saves');
            setSaves({ slots: fresh.slots || [], backups: fresh.backups || [] });
            setLocalMsg(l('Резервну копію збереження відновлено в активний слот.', 'Резервная копия сохранения восстановлена в активный слот.', 'Backup restored to active cloud save slot.'));
        } catch {
            setLocalMsg(t.error);
        } finally {
            setRestoringId(0);
        }
    }

    async function saveProfile(e) {
        e.preventDefault();
        if (savingProfile) return;
        setSavingProfile(true);
        setLocalMsg('');
        try {
            await api('profile', 'PUT', {
                ...(nameDraft.trim() !== user.name && { name: nameDraft.trim() }),
                email: emailDraft.trim() || null,
                marketing_opt_in: optIn,
            });
            await account.refresh?.();
            setLocalMsg(l('Зміни збережено.', 'Изменения сохранены.', 'Changes saved.'));
        } catch (err) {
            setLocalMsg(
                err.message === '409'
                    ? l('Цей e-mail вже прив’язано до іншого акаунту.', 'Этот e-mail уже привязан к другому аккаунту.', 'This e-mail is already used by another account.')
                    : t.error,
            );
        } finally {
            setSavingProfile(false);
        }
    }

    if (!user) {
        const isSignup = Boolean(account.signup);
        return (
            <div className="fh-auth-stage">
                <div className="fh-auth" data-view={isSignup ? 'signup' : 'signin'}>
                    {/* A) Left vertical navigation rail */}
                    <nav className="fh-rail" aria-label={t.account}>
                        <div className="fh-brand-wrap">
                            <a href="/" className="fh-brand-mark" aria-label="Failoria">
                                <img src="/art/gcdev.webp" alt="Failoria" />
                            </a>
                        </div>
                        <div className="fh-rail-buttons">
                            <div className="fh-rail-item" data-for="signin">
                                <span className="fh-rail-indicator" aria-hidden="true" />
                                <button
                                    type="button"
                                    className="fh-rail-btn"
                                    aria-pressed={!isSignup}
                                    onClick={() => account.setSignup?.(false)}
                                >
                                    <UserRound size={19} />
                                    <span>{t.login}</span>
                                </button>
                            </div>
                            {allowRegister && (
                                <div className="fh-rail-item" data-for="signup">
                                    <span className="fh-rail-indicator" aria-hidden="true" />
                                    <button
                                        type="button"
                                        className="fh-rail-btn"
                                        aria-pressed={isSignup}
                                        onClick={() => account.setSignup?.(true)}
                                    >
                                        <UserPlus size={19} />
                                        <span>{l('Реєстрація', 'Регистрация', 'Sign Up')}</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </nav>

                    {/* B) Oversized floating hero card */}
                    <div className="fh-hero-slot">
                        <aside className="fh-hero" aria-label="Failoria">
                            <img
                                src="/art/cover.jpg"
                                alt=""
                                className={'fh-hero-img ' + (!isSignup ? 'active' : '')}
                            />
                            <img
                                src="/art/luntatta.webp"
                                alt=""
                                className={'fh-hero-img ' + (isSignup ? 'active' : '')}
                            />
                            <div className="fh-hero-scrim" aria-hidden="true" />
                            <div className="fh-hero-content">
                                <img src="/art/logo.webp" alt="Failoria" className="fh-hero-logo" />
                                <div className="fh-hero-copy" key={isSignup ? 'signup' : 'signin'}>
                                    <h2>
                                        {isSignup
                                            ? l('Приєднуйтесь до світу', 'Присоединяйтесь к миру', 'Join Failoria')
                                            : l('З поверненням', 'С возвращением', 'Welcome back')}
                                    </h2>
                                    <p>
                                        {isSignup
                                            ? l(
                                                  'Зберігайте улюблені моди, історії та доповнення в одному профілі для ПК і телефону.',
                                                  'Сохраняйте любимые моды, истории и дополнения в одном профиле для ПК и телефона.',
                                                  'Keep your favorite mods, stories, and expansions in one profile across PC and mobile.',
                                              )
                                            : l(
                                                  'Увійдіть у профіль, щоб ваша колекція модів і доповнень була доступна одразу в грі.',
                                                  'Войдите в профиль, чтобы ваша колекция модов и дополнений сразу появилась в игре.',
                                                  'Sign in so your mod library and expansions are ready the moment you launch the game.',
                                              )}
                                    </p>
                                </div>
                                <a href="/rules" className="fh-hero-link">
                                    <span>{t.rules}</span>
                                    <ArrowUpRight size={14} />
                                </a>
                            </div>
                        </aside>
                    </div>

                    {/* C) Right form panel */}
                    <section className="fh-form-panel" aria-label={t.login}>
                        {account.control}
                    </section>
                </div>
            </div>
        );
    }

    async function revokeOne(code) {
        try {
            await api('devices/' + code, 'DELETE');
        } catch {
            setLocalMsg(t.error);
            return;
        }
        setDevices((prev) => prev.filter((d) => d.code !== code));
        setLocalMsg(l('Пристрій відкликано', 'Устройство отозвано', 'Device revoked'));
    }

    async function removeMod(slug) {
        if (!confirm(l('Прибрати мод із бібліотеки та гри?', 'Убрать мод из библиотеки и игры?', 'Remove this mod from your library and game?'))) return;
        try {
            await api('library/' + slug, 'DELETE');
        } catch {
            setLocalMsg(t.error);
            return;
        }
        setLibrary((prev) => prev.filter((m) => m.id !== slug));
    }

    return (
        <div className="acc-dashboard">
            {/* Profile Hero Banner */}
            <section className="acc-hero">
                <div className="acc-hero-bg" aria-hidden="true">
                    <img src="/art/mountains.webp" alt="" />
                </div>
                <div className="acc-hero-content">
                    <div className="acc-identity">
                        <div className="acc-avatar">
                            <img src="/art/elia.webp" alt="" />
                        </div>
                        <div>
                            <h1 className="acc-name">{user.name}</h1>
                            <div className="acc-uid">{l('Гравець', 'Игрок', 'Player')} № {user.id}</div>
                        </div>
                    </div>
                    <div className="acc-hero-actions">
                        {user.can_admin && <a className="btn outline sm" href="https://admin.failoria.sbs/">
                            <Shield size={16} />{l('Керування сайтом', 'Управление сайтом', 'Manage site')}
                        </a>}
                        <button type="button" className="btn danger-outline sm" disabled={busy} onClick={logout}>
                            <LogOut size={16} />
                            {t.logout}
                        </button>
                    </div>
                </div>
            </section>

            {device && (
                <section className="pair-banner">
                    <div>
                        <strong>
                            {l('Підтвердження входу в грі', 'Подтверждение входа в игре', 'Approve game sign-in')} ·{' '}
                            <code>{device.slice(0, 8)}</code>
                        </strong>
                        <p>
                            {l('Звірте ці 8 символів на екрані Failoria. Підключайте лише власний пристрій.', 'Сверьте эти 8 символов на экране Failoria. Подключайте только своё устройство.', 'Verify these 8 characters in Failoria. Only approve your own device.')}
                        </p>
                    </div>
                    <div className="pair-actions">
                        <button className="btn gold sm" disabled={busy} onClick={() => approveKey(device)}>
                            <Check size={16} />
                            {l('Підтвердити', 'Подтвердить', 'Approve')}
                        </button>
                        <button className="btn outline sm" onClick={dismiss}>
                            {l('Скасувати', 'Отмена', 'Cancel')}
                        </button>
                    </div>
                </section>
            )}

            {(message || localMsg) && (
                <div className="status-msg" role="status">
                    {localMsg || message}
                </div>
            )}

            <nav className="profile-sections" aria-label={t.account}>
                {[
                    ['game', Library, l('Моя гра', 'Моя игра', 'My game')],
                    ['security', Shield, l('Безпека', 'Безопасность', 'Security')],
                    ['settings', UserRound, l('Профіль', 'Профиль', 'Profile')],
                ].map(([id, Icon, label]) => (
                    <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(id)}>
                        <Icon size={18} aria-hidden="true" />{label}
                    </button>
                ))}
            </nav>
            {section === 'game' && (
                <div className="acc-grid">
                    <section className="surface-card">
                        {loadStatus('catalog') || (<>
                        <div className="card-head">
                            <h3>
                                {l('Моя бібліотека модів', 'Моя библиотека модов', 'My mod library')} · {library.length} / 32
                            </h3>
                            <a className="inline-link" href="/mods">
                                {l('Відкрити каталог', 'Открыть каталог', 'Browse mods')} <ArrowUpRight size={15} />
                            </a>
                        </div>
                        {!library.length ? (
                            <div className="empty-inline game-empty">
                                <Library size={26} aria-hidden="true" />
                                {l('У бібліотеці ще немає модів. Оберіть цікаві історії в каталозі.', 'В библиотеке пока нет модов. Выберите интересные истории в каталоге.', 'Your library is empty. Add mods from the catalog.')}
                            </div>
                        ) : (
                            <div className="mini-mod-list">
                                {library.map((m) => (
                                    <div className="mini-mod-row" key={m.id}>
                                        <a href={'/mods/' + m.id}>
                                            <strong>{m.name}</strong>
                                            <span>v{m.version}</span>
                                        </a>
                                        <div className="mini-mod-right">
                                            <span className="pill cyan">{l('У бібліотеці', 'В библиотеке', 'In library')}</span>
                                            <button
                                                type="button"
                                                className="icon-btn danger"
                                                aria-label={l('Прибрати', 'Убрать', 'Remove') + ' ' + m.name}
                                                title={l('Прибрати', 'Убрать', 'Remove')}
                                                onClick={() => removeMod(m.id)}
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                        </>)}
                    </section>
                    <section className="surface-card">
                        {loadStatus('saves') || (<>
                        <div className="card-head">
                            <h3>
                                {l('Хмарні збереження', 'Облачные сохранения', 'Cloud saves')} · {saves.slots.length}
                            </h3>
                        </div>
                        {!saves.slots.length ? (
                            <div className="empty-inline game-empty">
                                <Cloud size={26} aria-hidden="true" />
                                {l('Збережень у хмарі ще немає. Увійдіть в акаунт у грі, щоб переносити прогрес між ПК і телефоном.', 'Сохранений в облаке пока нет. Войдите в аккаунт в игре, чтобы переносить прогресс между ПК и телефоном.', 'No cloud saves yet. Sign in inside Failoria to carry your progress between PC and mobile.')}
                            </div>
                        ) : (
                            <div className="mini-mod-list">
                                {saves.slots.map((s) => (
                                    <div className="mini-mod-row" key={`${s.profile}-${s.slot}`}>
                                        <div>
                                            <strong>
                                                {l('Профіль', 'Профиль', 'Profile')} {s.profile} · {s.slot} — {s.chapter}
                                            </strong>
                                            <div className="adm-sub-txt">
                                                {s.progress_pct}% · {(s.client_saved_at || s.updated_at || '').slice(0, 16).replace('T', ' ')}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                        {saves.backups.length > 0 && (
                            <div className="spaced-top">
                                <span className="field-label">
                                    {l('Резервні копії', 'Резервные копии', 'Backups')}
                                </span>
                                <div className="mini-mod-list">
                                    {saves.backups.slice(0, 5).map((b) => (
                                        <div className="mini-mod-row" key={b.id}>
                                            <div>
                                                <strong>
                                                    {l('Профіль', 'Профиль', 'Profile')} {b.profile} · {b.chapter} ({b.progress_pct}%)
                                                </strong>
                                                <div className="adm-sub-txt">
                                                    {l('Резервна копія', 'Резервная копия', 'Backup')} #{b.revision}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                className="btn outline xs"
                                                disabled={!!restoringId}
                                                onClick={() => restoreBackup(b.id)}
                                            >
                                                {l('Відновити', 'Восстановить', 'Restore')}
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                        </>)}
                    </section>
                </div>
            )}
            {section === 'security' && (
                <div className="acc-grid">
                    <section className="surface-card">
                        {loadStatus('devices') || (<>
                        <div className="card-head">
                            <h3>{l('Під’єднані пристрої', 'Подключённые устройства', 'Connected devices')}</h3>
                            {devices.length > 0 && (
                                <button
                                    type="button"
                                    className="text-danger-btn"
                                    disabled={busy}
                                    onClick={async () => {
                                        if (confirm(l('Відключити всі пристрої?', 'Отключить все устройства?', 'Disconnect all devices?')) && await revokeAllDevices()) {
                                            setDevices([]);
                                        }
                                    }}
                                >
                                    {l('Відключити всі', 'Отключить все', 'Disconnect all')}
                                </button>
                            )}
                        </div>
                        <p className="muted-copy">
                            {l('Моди та збереження синхронізуються автоматично після входу у грі.', 'Моды и сохранения синхронизируются автоматически после входа в игре.', 'Your mods and saves sync automatically once signed in inside Failoria.')}
                        </p>
                        {!devices.length ? (
                            <div className="empty-inline">
                                {l('Поки немає підключених пристроїв. Увійдіть в акаунт у меню гри.', 'Пока нет подключённых устройств. Войдите в аккаунт в меню игры.', 'No connected devices yet. Sign in from the game menu to link a device.')}
                            </div>
                        ) : (
                            <div className="device-list">
                                {devices.map((d) => (
                                    <div className="device-row" key={d.code}>
                                        <div className="device-info">
                                            <Laptop size={18} />
                                            <div>
                                                <strong>
                                                    Failoria · <code>{d.code}</code>
                                                </strong>
                                                <span>
                                                    {l('Чинний до', 'Действует до', 'Active until')} {d.expires_at.slice(0, 10)}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="device-actions">
                                            <span className="pill cyan">{l('Активний', 'Активен', 'Active')}</span>
                                            <button
                                                type="button"
                                                className="btn danger-outline xs"
                                                onClick={() => revokeOne(d.code)}
                                            >
                                                {l('Відключити', 'Отключить', 'Disconnect')}
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                        </>)}
                    </section>
                    <section className="surface-card">
                        <div className="card-head">
                            <h3>{l('Способи входу', 'Способы входа', 'Sign-in methods')}</h3>
                        </div>
                        <div className="discord-box">
                            <div>
                                <strong>Google</strong>
                                <p>
                                    {user.firebase
                                        ? l('Ваш акаунт Google підключено для швидкого входу.', 'Ваш аккаунт Google подключён для быстрого входа.', 'Your Google account is connected for quick sign-in.')
                                        : account.firebaseEnabled
                                          ? l('Підключіть Google для швидкого входу в один клік.', 'Подключите Google для быстрого входа в один клик.', 'Connect Google for one-click sign-in.')
                                          : l('Вхід через Google тимчасово недоступний.', 'Вход через Google временно недоступен.', 'Google sign-in is temporarily unavailable.')}
                                </p>
                            </div>
                            {user.firebase ? (
                                <span className="pill cyan">{l('Підключено', 'Подключено', 'Connected')}</span>
                            ) : account.firebaseEnabled ? (
                                <button
                                    type="button"
                                    className="btn-google sm"
                                    disabled={busy}
                                    onClick={account.firebaseLogin}
                                    aria-label="Google"
                                >
                                    <GoogleLogo />
                                    <span>Google</span>
                                </button>
                            ) : (
                                <span className="pill muted">—</span>
                            )}
                        </div>
                        <div className="discord-box spaced-top">
                            <div>
                                <strong>Discord</strong>
                                <p>
                                    {user.discord
                                        ? l('Ваш профіль Discord підключено до цього акаунту.', 'Ваш профиль Discord подключён к этому аккаунту.', 'Your Discord profile is connected to this account.')
                                        : allowDiscord
                                          ? l('Підключіть Discord для швидкого входу на сайті.', 'Подключите Discord для быстрого входа на сайте.', 'Connect Discord for quick sign-in.')
                                          : l('Вхід через Discord тимчасово недоступний.', 'Вход через Discord временно недоступен.', 'Discord sign-in is temporarily unavailable.')}
                                </p>
                            </div>
                            {user.discord ? (
                                <span className="pill cyan">{l('Підключено', 'Подключено', 'Connected')}</span>
                            ) : allowDiscord ? (
                                <button type="button" className="btn outline sm" disabled={busy} onClick={discord}>
                                    <Link2 size={15} />
                                    <span>Discord</span>
                                </button>
                            ) : (
                                <span className="pill muted">—</span>
                            )}
                        </div>
                    </section>
                </div>
            )}
            {section === 'settings' && (
                <div className="acc-grid">
                    <section className="surface-card">
                        <div className="card-head">
                            <h3>{l('Особисті дані', 'Личные данные', 'Personal details')}</h3>
                        </div>
                        <form className="adm-form spaced-bottom" onSubmit={saveProfile}>
                            <label>
                                {l('Ім’я в грі', 'Имя в игре', 'Display name')}
                                <input name="name" autoComplete="nickname" minLength={nameDraft === user.name ? undefined : 2} value={nameDraft} required maxLength={32}
                                    onChange={(e) => setNameDraft(e.target.value)} />
                                <small>{l('Логін для входу залишиться тим самим.', 'Логин для входа останется прежним.', 'Your sign-in name stays the same.')}</small>
                            </label>
                            <label>
                                {l('Електронна пошта (для новин та важливих сповіщень)', 'Электронная почта (для новостей и важных уведомлений)', 'E-mail address (for updates & important notices)')}
                                <input
                                    type="email"
                                    value={emailDraft}
                                    onChange={(e) => setEmailDraft(e.target.value)}
                                    placeholder="player@example.com"
                                />
                            </label>
                            <label className="toggle-row">
                                <div>
                                    <strong>{l('Отримувати розсилку новин Failoria', 'Получать рассылку новостей Failoria', 'Receive Failoria news & release emails')}</strong>
                                    <span>
                                        {l('Анонси нових глав, патчів та подій. Можна вимкнути у будь-який момент.', 'Анонсы новых глав, патчей и событий. Можно отключить в любой момент.', 'New chapters, patches, and events. Unsubscribe anytime.')}
                                    </span>
                                </div>
                                <input
                                    type="checkbox"
                                    className="switch-input cyan"
                                    checked={optIn}
                                    onChange={(e) => setOptIn(e.target.checked)}
                                />
                            </label>
                            <button type="submit" className="btn gold sm" disabled={savingProfile || (nameDraft.trim() !== user.name && nameDraft.trim().length < 2)}>
                                <Check size={15} />
                                {l('Зберегти зміни', 'Сохранить изменения', 'Save changes')}
                            </button>
                        </form>
                        {allowNsfw ? (
                            <label className="toggle-row">
                                <div>
                                    <strong>{l('Показувати моди 18+', 'Показывать моды 18+', 'Show 18+ adult mods in Mod Library')}</strong>
                                    <span>
                                        {l('За замовчуванням приховано. Увімкніть лише якщо вам є 18 років.', 'По умолчанию скрыто. Включайте только если вам исполнилось 18 лет.', 'Hidden by default. Enable only if you are 18 or older.')}
                                    </span>
                                </div>
                                <input
                                    type="checkbox"
                                    className="switch-input danger"
                                    checked={show18}
                                    onChange={(e) => {
                                        setShow18(e.target.checked);
                                        writeNsfwPref(e.target.checked);
                                    }}
                                />
                            </label>
                        ) : (
                            <p className="muted-copy small">
                                {l('Контент 18+ глобально вимкнено адміністрацією порталу.', 'Контент 18+ глобально отключён администрацией портала.', '18+ content is globally disabled by portal administrators.')}
                            </p>
                        )}
                        <div className="legal-inline spaced">
                            <a href="/privacy">{t.privacy}</a>
                            <span>·</span>
                            <a href="/terms">{t.terms}</a>
                            <span>·</span>
                            <a href="/rules">{t.rules}</a>
                        </div>
                    </section>
                </div>
            )}
        </div>
    );
}

/* ============================================================================
   MOD LIBRARY (/mods) — Player-first showcase, NO raw file uploader on catalog
   ============================================================================ */
export function Catalog({ user, lang, t }) {
    const l = pick(lang);
    const [items, setItems] = useState([]);
    const [tab, setTab] = useState('all'); // all | mine | popular | new
    const [cat, setCat] = useState(() => {
        const value = new URLSearchParams(location.search).get('category');
        return categoryMeta.some((item) => item.id === value) ? value : 'all';
    });
    const [show18, setShow18] = useState(readNsfwPref);
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState('');
    const [busy, setBusy] = useState('');

    const [catalogState, setCatalogState] = useState('loading');
    const [retry, setRetry] = useState(0);
    const load = () => api('catalog').then(setItems);

    useEffect(() => {
        let active = true;
        setCatalogState('loading');
        api('catalog')
            .then((data) => {
                if (!active) return;
                setItems(data);
                setCatalogState('ready');
            })
            .catch(() => active && setCatalogState('error'));
        return () => {
            active = false;
        };
    }, [user, retry]);

    async function toggleLibrary(mod) {
        if (!user) {
            location.assign('/account');
            return;
        }
        setBusy(mod.id);
        setStatus('');
        try {
            const method = mod.installed ? 'DELETE' : 'PUT';
            await api('library/' + mod.id, method);
            await load();
            setStatus(
                method === 'PUT'
                    ? l('Додано до бібліотеки · синхронізується з грою', 'Добавлено в библиотеку · синхронизируется с игрой', 'Added to library · syncs automatically in game')
                    : l('Прибрано з бібліотеки', 'Убрано из библиотеки', 'Removed from library'),
            );
        } catch (e) {
            setStatus(
                e.message === '409'
                    ? l('Перевірте залежності (потрібні моди) або конфлікти', 'Проверьте зависимости (требуемые моды) или конфликты', 'Check required dependencies or conflicting mods')
                    : t.error,
            );
        } finally {
            setBusy('');
        }
    }

    const myCount = items.filter((m) => m.installed).length;

    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        let list = items.filter((m) => {
            if (tab === 'mine' ? !m.installed : !m.listed) return false;
            const nsfw = Boolean(m.portal?.nsfw);
            if (nsfw && (!allowNsfw || !show18)) return false;
            const cats = m.portal?.categories || ['story'];
            if (cat !== 'all' && !cats.includes(cat)) return false;
            return !q || [m.id, m.name, m.plot, m.about, m.author].join(' ').toLowerCase().includes(q);
        });
        if (tab === 'popular') {
            list = [...list].sort((a, b) => (b.installs || 0) - (a.installs || 0));
        }
        return list;
    }, [items, tab, cat, show18, query]);

    const spotlight = catalogState === 'ready' && tab === 'all' && cat === 'all' && !query && shown.length > 0 ? shown[0] : null;
    const gridItems = spotlight ? shown.slice(1) : shown;

    return (
        <section className="mods-library">
            {/* Editorial Banner Strip */}
            <div className="sub-hero">
                <div className="sub-hero-bg" aria-hidden="true">
                    <img src="/art/luntatta.webp" alt="" />
                </div>
                <div className="sub-hero-inner">
                    <div>
                        <div className="crumb">
                            <a href="/">{t.nav[0]}</a> / <span>{t.mods}</span>
                        </div>
                        <h1>{t.mods}</h1>
                        <p className="lead-text">
                            {l(
                                'Нові історії, образи героїв, теми меню та зміни в грі. Увійдіть у гру, щоб синхронізувати бібліотеку.',
                                'Новые истории, образы героев, темы меню и изменения в игре. Войдите в игру, чтобы синхронизировать библиотеку.',
                                'Explore new stories, outfits, menu themes and ways to play. Sign in to the game to sync your library.',
                            )}
                        </p>
                    </div>
                    <div className="sub-hero-right">
                        {user && <div className="sync-pill">
                            <i className="dot cyan" />
                            <span>
                                {l('Моя бібліотека', 'Моя библиотека', 'My library')}: <strong>{myCount} / 32</strong>
                            </span>
                        </div>}
                        <a className="btn gold sm" href={user ? '/mods/create' : '/account'}>
                            <Plus size={16} />
                            {l('Опублікувати мод', 'Опубликовать мод', 'Publish mod')}
                        </a>
                    </div>
                </div>
            </div>

            {/* Filter & Search Toolbar */}
            <div className="mods-toolbar">
                <div className="seg-tabs">
                    <button type="button" className={tab === 'all' ? 'active' : ''} onClick={() => setTab('all')}>
                        <BookOpen size={15} />
                        {l('Каталог', 'Каталог', 'Browse')}
                    </button>
                    {user && (
                        <button type="button" className={tab === 'mine' ? 'active' : ''} onClick={() => setTab('mine')}>
                            <Library size={15} />
                            {l('Мої моди', 'Мои моды', 'My mods')}
                            <em>{myCount}</em>
                        </button>
                    )}
                    <button type="button" className={tab === 'popular' ? 'active' : ''} onClick={() => setTab('popular')}>
                        {l('Популярні', 'Популярные', 'Popular')}
                    </button>
                    <button type="button" className={tab === 'new' ? 'active' : ''} onClick={() => setTab('new')}>
                        {l('Нові', 'Новые', 'New')}
                    </button>
                </div>

                <div className="mods-search-row">
                    <label className="search-field">
                        <Search size={16} />
                        <input
                            type="search"
                            aria-label={l('Пошук модів', 'Поиск модов', 'Search mods')}
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={l('Пошук за назвою, сюжетом або автором…', 'Поиск по названию, сюжету или автору…', 'Search by title, plot, or author…')}
                        />
                    </label>
                    {allowNsfw && (
                        <label className={'nsfw-toggle ' + (show18 ? 'on' : '')}>
                            <input
                                type="checkbox"
                                checked={show18}
                                onChange={(e) => {
                                    setShow18(e.target.checked);
                                    writeNsfwPref(e.target.checked);
                                }}
                            />
                            <span>18+</span>
                        </label>
                    )}
                </div>
            </div>

            {/* Category Chips */}
            <div className="cat-bar">
                <button type="button" className={'cat-chip ' + (cat === 'all' ? 'active' : '')} onClick={() => setCat('all')}>
                    {l('Усі категорії', 'Все категории', 'All categories')}
                </button>
                {categoryMeta.map((c) => (
                    <button
                        type="button"
                        key={c.id}
                        className={'cat-chip ' + (cat === c.id ? 'active' : '')}
                        onClick={() => setCat(c.id)}
                    >
                        {c.label[lang]}
                    </button>
                ))}
            </div>

            {status && (
                <div className="status-msg" role="status">
                    {status}
                </div>
            )}

            {/* Spotlight Card */}
            {spotlight && (
                <article className="mod-spotlight">
                    <div className="mod-spotlight-copy">
                        <span className="eyebrow-sm">
                            {l('Вибір редакції', 'Выбор редакции', 'Featured')}
                        </span>
                        <h2>
                            <a href={'/mods/' + spotlight.id}>{spotlight.name}</a>
                        </h2>
                        <div className="mod-meta-line">
                            <span>v{spotlight.version}</span> · <span>{spotlight.author}</span> ·{' '}
                            <span>Failoria {spotlight.portal?.game_version || 'v0.22+'}</span>
                        </div>
                        <p>{spotlight.portal?.description || spotlight.about || spotlight.plot}</p>
                        <div className="tag-row">
                            {(spotlight.portal?.categories || ['story']).map((cid) => (
                                <span key={cid} className="tag-pill">
                                    {categoryMeta.find((x) => x.id === cid)?.label[lang] || cid}
                                </span>
                            ))}
                            {spotlight.portal?.nsfw && <span className="tag-pill danger">18+</span>}
                            {(spotlight.requires?.length > 0 || spotlight.portal?.extra_requires?.length > 0) && (
                                <span className="tag-pill gold">
                                    {l('Є залежності', 'Есть зависимости', 'Has dependencies')}
                                </span>
                            )}
                        </div>
                        <div className="spotlight-actions">
                            <button
                                type="button"
                                className={'btn ' + (spotlight.installed ? 'cyan-outline' : 'gold')}
                                disabled={busy === spotlight.id}
                                onClick={() => toggleLibrary(spotlight)}
                            >
                                {spotlight.installed ? <Check size={17} /> : <Plus size={17} />}
                                {spotlight.installed
                                    ? l('У моїй бібліотеці', 'В моей библиотеке', 'In my library')
                                    : l('Додати в бібліотеку', 'Добавить в библиотеку', 'Add to library')}
                            </button>
                            <a className="btn outline" href={'/mods/' + spotlight.id}>
                                {l('Детальніше про мод', 'Подробнее о моде', 'View mod page')}
                                <ChevronRight size={16} />
                            </a>
                        </div>
                    </div>
                    <a className="mod-spotlight-art" href={'/mods/' + spotlight.id}>
                        <img src={coverMap[spotlight.portal?.cover] || coverMap.luntatta} alt={spotlight.name} />
                    </a>
                </article>
            )}

            {catalogState === 'loading' && <p role="status">{l('Завантаження…', 'Загрузка…', 'Loading…')}</p>}
            {catalogState === 'error' && (
                <div className="status-msg" role="alert">
                    {t.error} <button className="inline-link" onClick={() => setRetry(retry + 1)}>
                        {l('Спробувати ще', 'Повторить', 'Retry')}
                    </button>
                </div>
            )}
            {catalogState === 'ready' && !shown.length && (
                <div className="empty-catalog">
                    <img src="/art/lantern.jpg" alt="" />
                    <div>
                        {query.trim() || cat !== 'all' || tab === 'mine' ? (
                            <>
                                <h3>{tab === 'mine' && !myCount
                                    ? l('Бібліотека поки порожня', 'Библиотека пока пуста', 'Your library is empty')
                                    : t.nothing}</h3>
                                <a className="btn outline sm" href="/mods">
                                    {l('Показати всі моди', 'Показать все моды', 'Show all mods')}
                                </a>
                            </>
                        ) : (
                            <h3>{l('Опублікованих модів поки немає', 'Опубликованных модов пока нет', 'No mods have been published yet')}</h3>
                        )}
                    </div>
                </div>
            )}

            {/* Mod Cards Grid */}
            {catalogState === 'ready' && gridItems.length > 0 && (
                <div className="mod-grid">
                    {gridItems.map((m) => (
                        <article className="mod-card" key={m.id}>
                            <a className="mod-card-cover" href={'/mods/' + m.id}>
                                <img src={coverMap[m.portal?.cover] || coverMap.tavern} alt={m.name} loading="lazy" />
                                <span className="mod-ver-badge">v{m.version}</span>
                                {m.portal?.nsfw && <span className="mod-nsfw-badge">18+</span>}
                            </a>
                            <div className="mod-card-body">
                                <div className="mod-card-meta">
                                    <span>{m.author}</span> · <span>{m.portal?.game_version || 'v0.22+'}</span>
                                </div>
                                <h3>
                                    <a href={'/mods/' + m.id}>{m.name}</a>
                                </h3>
                                <p>{m.about || m.plot}</p>
                                <div className="tag-row">
                                    {(m.portal?.categories || ['story']).slice(0, 3).map((cid) => (
                                        <span key={cid} className="tag-pill">
                                            {categoryMeta.find((x) => x.id === cid)?.label[lang] || cid}
                                        </span>
                                    ))}
                                </div>
                                <div className="mod-card-foot">
                                    <button
                                        type="button"
                                        className={'btn sm full ' + (m.installed ? 'cyan-outline' : 'gold')}
                                        disabled={busy === m.id}
                                        onClick={() => toggleLibrary(m)}
                                    >
                                        {m.installed ? <Check size={15} /> : <Plus size={15} />}
                                        {m.installed
                                            ? l('У бібліотеці', 'В библиотеке', 'In library')
                                            : l('Додати в бібліотеку', 'Добавить в библиотеку', 'Add to library')}
                                    </button>
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </section>
    );
}

/* ============================================================================
   FULL MOD DETAIL PAGE (/mods/{slug})
   ============================================================================ */
export function ModDetailPage({ slug, user, lang, t }) {
    const l = pick(lang);
    const [mod, setMod] = useState(null);
    const [catalog, setCatalog] = useState([]);
    const [tab, setTab] = useState('about');
    const [nsfwAccepted, setNsfwAccepted] = useState(readNsfwPref);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState('');

    async function load() {
        setLoading(true);
        try {
            const [item, list] = await Promise.all([api('catalog/' + slug), api('catalog').catch(() => [])]);
            setMod(item);
            setCatalog(list);
        } catch {
            setMod(null);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load();
    }, [slug, user]);

    async function toggleInstall(targetSlug, isInstalled) {
        if (!user) {
            location.assign('/account');
            return;
        }
        setBusy(true);
        setStatus('');
        try {
            await api('library/' + targetSlug, isInstalled ? 'DELETE' : 'PUT');
            await load();
            setStatus(
                isInstalled
                    ? l('Прибрано з бібліотеки', 'Убрано из библиотеки', 'Removed from library')
                    : l('Додано до бібліотеки · синхронізується з грою', 'Добавлено в библиотеку · синхронизируется с игрой', 'Added to library · syncs automatically'),
            );
        } catch (e) {
            setStatus(
                e.message === '409'
                    ? l('Спочатку додайте потрібні допоміжні моди або перевірте конфлікти.', 'Сначала добавьте нужные вспомогательные моды или проверьте конфликты.', 'Install required helper mods first or resolve conflicts.')
                    : t.error,
            );
        } finally {
            setBusy(false);
        }
    }

    async function unpublish() {
        if (!confirm(l('Зняти мод з публікації?', 'Снять мод с публикации?', 'Unpublish this mod?'))) return;
        setBusy(true);
        try {
            await api('catalog/' + slug, 'DELETE');
            await load();
        } finally {
            setBusy(false);
        }
    }

    if (loading) {
        return <div className="loading-box">{l('Завантаження сторінки мода…', 'Загрузка страницы мода…', 'Loading mod page…')}</div>;
    }

    if (!mod) {
        return (
            <div className="empty-catalog">
                <div>
                    <h3>{l('Мод не знайдено', 'Мод не найден', 'Mod not found')}</h3>
                    <p>{l('Можливо, автор приховав його або адреса введена з помилкою.', 'Возможно, автор скрыл его или адрес введён с ошибкой.', 'It may have been unpublished or the URL is incorrect.')}</p>
                    <a className="btn gold sm" href="/mods">
                        <ArrowLeft size={16} />
                        {t.mods}
                    </a>
                </div>
            </div>
        );
    }

    const portal = mod.portal || {};
    const coverSrc = coverMap[portal.cover] || coverMap.guild;
    const modNames = (ids) => ids.map((id) => catalog.find((item) => item.id === id)?.name || id).join(', ');
    const allRequires = Array.from(new Set([...(mod.requires || []), ...(portal.extra_requires || [])]));
    const allConflicts = Array.from(new Set([...(mod.conflicts || []), ...(portal.extra_conflicts || [])]));
    const installedSet = new Set(catalog.filter((x) => x.installed).map((x) => x.id));

    if (portal.nsfw && !nsfwAccepted) {
        return (
            <div className="nsfw-gate surface-card">
                <ShieldAlert size={36} className="danger-ico" />
                <h2>{l('Контент категорії 18+', 'Контент категории 18+', '18+ Adult Content')}</h2>
                <p>
                    {l(
                        'Цей мод позначено автором як 18+. Підтвердьте, що вам виповнилося 18 років, щоб переглянути сторінку модифікації.',
                        'Этот мод помечен автором как 18+. Подтвердите, что вам исполнилось 18 лет, чтобы открыть страницу модификации.',
                        'This mod is marked as 18+ adult content by its creator. Confirm you are 18+ to view this page.',
                    )}
                </p>
                <div className="spotlight-actions">
                    <button
                        type="button"
                        className="btn danger-outline"
                        onClick={() => {
                            setNsfwAccepted(true);
                            writeNsfwPref(true);
                        }}
                    >
                        {l('Мені є 18 років · Відкрити', 'Мне есть 18 лет · Открыть', 'I am 18+ · Continue')}
                    </button>
                    <a className="btn outline" href="/mods">
                        <ArrowLeft size={16} />
                        {l('Повернутися до каталогу', 'Вернуться в каталог', 'Back to library')}
                    </a>
                </div>
            </div>
        );
    }

    return (
        <article className="mod-detail">
            {/* Atmospheric Banner */}
            <div className="sub-hero mod-detail-hero">
                <div className="sub-hero-bg" aria-hidden="true">
                    <img src={coverSrc} alt="" />
                </div>
                <div className="sub-hero-inner">
                    <div>
                        <div className="crumb">
                            <a href="/">{t.nav[0]}</a> / <a href="/mods">{t.mods}</a> / <span>{mod.name}</span>
                        </div>
                        <div className="mod-detail-title">
                            <h1>{mod.name}</h1>
                            <span className="pill gold">v{mod.version}</span>
                            {portal.nsfw && <span className="pill danger">18+</span>}
                        </div>
                        <div className="mod-meta-line">
                            <span>{l('Автор', 'Автор', 'Author')}: <strong>{mod.author}</strong></span> ·{' '}
                            <span>{mod.installs || 0} {l('гравців', 'игроков', 'players')}</span>
                        </div>
                        <div className="tag-row">
                            {(portal.categories || ['story']).map((cid) => (
                                <span key={cid} className="tag-pill">
                                    {categoryMeta.find((x) => x.id === cid)?.label[lang] || cid}
                                </span>
                            ))}
                        </div>
                    </div>
                    <div className="sub-hero-right">
                        {mod.canEdit && (
                            <a className="btn outline sm" href={'/mods/create?edit=' + mod.id}>
                                {l('Редагувати сторінку', 'Редактировать страницу', 'Edit page')}
                            </a>
                        )}
                        <a className="btn outline sm" href="/mods/create">
                            <Plus size={15} />
                            {l('Завантажити свій мод', 'Загрузить свой мод', 'Upload your mod')}
                        </a>
                    </div>
                </div>
            </div>

            {status && (
                <div className="status-msg" role="status">
                    {status}
                </div>
            )}

            <div className="mod-detail-grid">
                {/* Mod information */}
                <div className="mod-detail-main">
                    <div className="detail-tabs">
                        {[
                            ['about', l('Опис', 'Описание', 'Overview')],
                            ['compat', l('Сумісність', 'Совместимость', 'Compatibility')],
                            ['changelog', l('Зміни', 'Изменения', 'Updates')],
                        ].map(([id, label]) => (
                            <button type="button" key={id} aria-pressed={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
                                {label}
                            </button>
                        ))}
                    </div>

                    <section className="surface-card detail-body">
                        {tab === 'about' && (
                            <>
                                <h3>{l('Про модифікацію', 'О модификации', 'About this mod')}</h3>
                                <p className="detail-prose">{portal.description || mod.about || mod.plot}</p>
                                {mod.plot && (mod.scenarios || (portal.description || mod.about) !== mod.plot) && (
                                    <>
                                        <h4>{l('Сюжет і сценарії', 'Сюжет и сценарии', 'Plot & scenarios')}</h4>
                                        <p className="detail-prose">{mod.plot}</p>
                                        {mod.scenarios && <p className="muted-copy">{mod.scenarios}</p>}
                                    </>
                                )}
                                {mod.addons && (
                                    <>
                                        <h4>{l('Доповнення та фінали', 'Дополнения и финалы', 'Additions & endings')}</h4>
                                        <p className="muted-copy">{mod.addons}</p>
                                    </>
                                )}
                            </>
                        )}

                        {tab === 'compat' && (
                            <div className="compat-details">
                                <h3>{l('Сумісність і вимоги', 'Совместимость и требования', 'Compatibility & requirements')}</h3>
                                <dl className="compat-dl">
                                    <div>
                                        <dt>{l('Версія гри', 'Версия игры', 'Game version')}</dt>
                                        <dd>Failoria {portal.game_version || 'v0.22+'}</dd>
                                    </div>
                                    <div>
                                        <dt>{l('Потрібні моди', 'Требуемые моды', 'Required mods')}</dt>
                                        <dd>{allRequires.length ? modNames(allRequires) : l('Не потрібні', 'Не требуются', 'None')}</dd>
                                    </div>
                                    <div>
                                        <dt>{l('Сумісні моди', 'Совместимые моды', 'Compatible mods')}</dt>
                                        <dd>{mod.compatible?.length ? modNames(mod.compatible) : '—'}</dd>
                                    </div>
                                    <div>
                                        <dt>{l('Конфлікти', 'Конфликты', 'Conflicts')}</dt>
                                        <dd>{allConflicts.length ? modNames(allConflicts) : l('Не виявлено', 'Не обнаружено', 'None detected')}</dd>
                                    </div>
                                </dl>
                            </div>
                        )}

                        {tab === 'changelog' && (
                            <>
                                <h3>{l('Зміни', 'Изменения', 'Updates')}</h3>
                                <p className="detail-prose">
                                    {portal.changelog ||
                                        `v${mod.version} — ${l('Актуальна опублікована версія в каталозі Failoria.', 'Актуальная опубликованная версия в каталоге Failoria.', 'Current published release in the Failoria catalog.')}`}
                                </p>
                            </>
                        )}
                    </section>
                </div>

                {/* Right Sticky Sidebar */}
                <aside className="mod-detail-side">
                    <div className="surface-card">
                        <button
                            type="button"
                            className={'btn full ' + (mod.installed ? 'cyan-outline' : 'gold')}
                            disabled={busy}
                            onClick={() => toggleInstall(mod.id, mod.installed)}
                        >
                            {mod.installed ? <Check size={18} /> : <Plus size={18} />}
                            {mod.installed
                                ? l('У моїй бібліотеці · Прибрати', 'В моей библиотеке · Убрать', 'In my library · Remove')
                                : l('Додати в бібліотеку', 'Добавить в библиотеку', 'Add to library')}
                        </button>
                        <small className="side-hint">
                            {l('Синхронізується з грою після входу в акаунт', 'Синхронизируется с игрой после входа в аккаунт', 'Syncs with the game once you sign in')}
                        </small>
                        <div className="side-btn-row">
                            <button
                                type="button"
                                className="btn outline sm full"
                                onClick={async () => {
                                    try {
                                        await navigator.clipboard.writeText(location.href);
                                        setStatus(t.copied);
                                    } catch {
                                        setStatus(location.href);
                                    }
                                }}
                            >
                                <Share2 size={14} />
                                {l('Поділитися', 'Поделиться', 'Share')}
                            </button>
                            {mod.canHide && mod.listed && (
                                <button type="button" className="btn danger-outline sm full" disabled={busy} onClick={unpublish}>
                                    <EyeOff size={14} />
                                    {l('Приховати', 'Скрыть', 'Unpublish')}
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Compatibility Summary */}
                    <div className="surface-card">
                        <h4 className="side-title">{l('Сумісність', 'Совместимость', 'Compatibility')}</h4>
                        <div className="kv-list">
                            <div>
                                <span>{l('Версія гри', 'Версия игры', 'Game version')}</span>
                                <strong className="cyan-txt">Failoria {portal.game_version || 'v0.22+'}</strong>
                            </div>
                            <div>
                                <span>{l('Віковий рейтинг', 'Возрастной рейтинг', 'Rating')}</span>
                                <strong className={portal.nsfw ? 'danger-txt' : ''}>
                                    {portal.nsfw ? '18+' : l('Загальний', 'Общий', 'General')}
                                </strong>
                            </div>
                            <div>
                                <span>{l('Конфлікти', 'Конфликты', 'Conflicts')}</span>
                                <strong className={allConflicts.length ? 'danger-txt' : 'cyan-txt'}>
                                    {allConflicts.length ? modNames(allConflicts) : l('Не виявлено', 'Не обнаружено', 'None')}
                                </strong>
                            </div>
                        </div>
                    </div>

                    {/* Required Helper Mods */}
                    <div className="surface-card">
                        <h4 className="side-title">{l('Потрібні моди', 'Нужные моды', 'Required mods')}</h4>
                        {!allRequires.length ? (
                            <p className="muted-copy small">
                                {l('Додаткові моди не потрібні.', 'Дополнительные моды не требуются.', 'No extra mods required.')}
                            </p>
                        ) : (
                            <div className="dep-list">
                                {allRequires.map((dep) => {
                                    const found = catalog.find((c) => c.id === dep);
                                    const hasIt = installedSet.has(dep);
                                    return (
                                        <div className="dep-row" key={dep}>
                                            <div>
                                                <a href={found ? '/mods/' + dep : undefined}>
                                                    <strong>{found ? found.name : dep}</strong>
                                                </a>
                                                <span>{found ? 'v' + found.version : dep}</span>
                                            </div>
                                            {hasIt ? (
                                                <span className="pill cyan">✓ {l('Є', 'Есть', 'Added')}</span>
                                            ) : found ? (
                                                <button
                                                    type="button"
                                                    className="btn gold xs"
                                                    disabled={busy}
                                                    onClick={() => toggleInstall(dep, false)}
                                                >
                                                    + {l('Додати', 'Добавить', 'Add')}
                                                </button>
                                            ) : (
                                                <span className="pill muted">{l('Зовнішній', 'Внешний', 'External')}</span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Capabilities */}
                    <div className="surface-card">
                        <h4 className="side-title">{l('Що змінює мод', 'Что меняет мод', 'What this mod changes')}</h4>
                        <div className="tag-row">
                            {(portal.capabilities || ['scenes_audio']).map((cap) => (
                                <span key={cap} className="tag-pill">
                                    {capabilityMeta.find((x) => x.id === cap)?.label[lang] || cap}
                                </span>
                            ))}
                        </div>
                    </div>
                </aside>
            </div>
        </article>
    );
}

/* ============================================================================
   MOD PUBLISHING & PAGE STUDIO (/mods/create)
   ============================================================================ */
export function ModCreatePage({ user, lang, t, release }) {
    const l = pick(lang);
    const editSlug = new URLSearchParams(location.search).get('edit') || '';
    const [catalog, setCatalog] = useState([]);
    const [title, setTitle] = useState('');
    const [slug, setSlug] = useState(editSlug);
    const [version, setVersion] = useState('1');
    const [gameVersion, setGameVersion] = useState((release?.version || '0.22') + '+');
    const [engineVersion, setEngineVersion] = useState(release?.engine_version || '1.0.0');
    const [categories, setCategories] = useState(['story']);
    const [capabilities, setCapabilities] = useState(['scenes_audio']);
    const [nsfw, setNsfw] = useState(false);
    const [cover, setCover] = useState('hall');
    const [description, setDescription] = useState('');
    const [changelog, setChangelog] = useState('');
    const [requiresInput, setRequiresInput] = useState('');
    const [extraRequires, setExtraRequires] = useState([]);
    const [conflictsInput, setConflictsInput] = useState('');
    const [archive, setArchive] = useState(null);
    const [dragOver, setDragOver] = useState(false);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState('');
    const fileRef = useRef(null);

    useEffect(() => {
        api('catalog')
            .then((list) => {
                setCatalog(list);
                if (editSlug) {
                    const existing = list.find((m) => m.id === editSlug);
                    if (existing) {
                        setTitle(existing.name || '');
                        setSlug(existing.id);
                        setVersion(String(existing.version || 1));
                        const p = existing.portal || {};
                        if (p.categories) setCategories(p.categories);
                        if (p.capabilities) setCapabilities(p.capabilities);
                        setNsfw(Boolean(p.nsfw));
                        if (p.game_version) setGameVersion(p.game_version);
                        if (p.engine_version) setEngineVersion(p.engine_version);
                        if (p.cover) setCover(p.cover);
                        setDescription(p.description || existing.about || '');
                        setChangelog(p.changelog || '');
                        setExtraRequires(p.extra_requires || existing.requires || []);
                        setConflictsInput((p.extra_conflicts || existing.conflicts || []).join(', '));
                    }
                }
            })
            .catch(() => {});
    }, [editSlug]);

    const toggleItem = (list, setter, value) => {
        setter(list.includes(value) ? (list.length > 1 ? list.filter((x) => x !== value) : list) : [...list, value]);
    };

    const addRequirement = () => {
        const clean = requiresInput.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
        if (clean && !extraRequires.includes(clean)) {
            setExtraRequires([...extraRequires, clean]);
        }
        setRequiresInput('');
    };

    async function handleSubmit(e) {
        e.preventDefault();
        if (!user) {
            location.assign('/account');
            return;
        }
        setBusy(true);
        setStatus('');
        try {
            let targetSlug = editSlug || slug.trim();
            if (archive) {
                const published = await api('catalog', 'POST', archive);
                targetSlug = published.id;
            }
            if (!targetSlug) {
                setStatus(l('Оберіть ZIP-архів мода для публікації.', 'Выберите ZIP-архив мода для публикации.', 'Choose a ModKit ZIP archive to publish.'));
                setBusy(false);
                return;
            }
            const extraConflicts = conflictsInput
                .split(',')
                .map((x) => x.trim().toLowerCase())
                .filter(Boolean);
            await api('catalog/' + targetSlug + '/page', 'PUT', {
                categories,
                capabilities,
                nsfw: allowNsfw ? nsfw : false,
                game_version: gameVersion,
                engine_version: engineVersion,
                description,
                changelog,
                cover,
                extra_requires: extraRequires,
                extra_conflicts: extraConflicts,
            });
            location.assign('/mods/' + targetSlug);
        } catch (err) {
            setStatus(
                err.message === '413'
                    ? l(`Архів перевищує ліміт ${maxModMb} МіБ.`, `Архив превышает лимит ${maxModMb} МиБ.`, `Archive exceeds ${maxModMb} MiB limit.`)
                    : err.message === '409'
                      ? l('Цей slug вже зайнятий або версія не більша за попередню.', 'Этот slug уже занят или версия не больше предыдущей.', 'Slug already exists or version must be higher than current.')
                      : err.message === '422'
                        ? l('ZIP не пройшов перевірку ModKit (перевірте mod.json та story/main.txt).', 'ZIP не прошёл проверку ModKit (проверьте mod.json и story/main.txt).', 'ZIP failed ModKit validation (check mod.json and story/main.txt).')
                        : t.error,
            );
        } finally {
            setBusy(false);
        }
    }

    if (!user) {
        return (
            <div className="empty-catalog">
                <div>
                    <h3>{l('Потрібен вхід в акаунт', 'Требуется вход в аккаунт', 'Sign in required')}</h3>
                    <p>{l('Щоб оформити та опублікувати сторінку мода у Бібліотеці, увійдіть в акаунт Failoria.', 'Чтобы оформить и опубликовать страницу мода в Библиотеке, войдите в аккаунт Failoria.', 'Sign in to your Failoria account to create and publish a mod page.')}</p>
                    <a className="btn gold sm" href="/account">
                        {t.login}
                    </a>
                </div>
            </div>
        );
    }

    return (
        <section className="mod-studio">
            <div className="studio-head">
                <div>
                    <div className="crumb">
                        <a href="/">{t.nav[0]}</a> / <a href="/mods">{t.mods}</a> /{' '}
                        <span>{editSlug ? l('Редагування сторінки мода', 'Редактирование страницы мода', 'Edit mod page') : l('Оформлення сторінки мода', 'Оформление страницы мода', 'Create mod page')}</span>
                    </div>
                    <h1>{editSlug ? l('Редагування сторінки мода', 'Редактирование страницы мода', 'Edit mod page') : l('Оформлення сторінки мода', 'Оформление страницы мода', 'Create mod page')}</h1>
                </div>
                <a className="btn outline sm" href="/developers">
                    <Code2 size={15} />
                    {l('Документація ModKit та API', 'Документация ModKit и API', 'ModKit & API docs')}
                    <ArrowUpRight size={14} />
                </a>
            </div>

            {status && (
                <div className="status-msg error" role="alert">
                    {status}
                </div>
            )}

            <form className="studio-grid" onSubmit={handleSubmit}>
                {/* Left Form Panels */}
                <div className="studio-form">
                    <div className="surface-card">
                        <h3>◆ {l('Основна інформація та категорії', 'Основная информация и категории', 'Basic details & categories')}</h3>
                        <div className="field-grid-2">
                            <label>
                                {l('Назва мода (для прев’ю)', 'Название мода (для превью)', 'Mod title (preview)')}
                                <input
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    placeholder={l('Хроніки Чертогу Елії', 'Хроники Чертога Элии', 'Chronicles of Elia’s Hall')}
                                />
                            </label>
                            <label>
                                {l('Ідентифікатор (slug з mod.json)', 'Идентификатор (slug из mod.json)', 'Identifier (slug from mod.json)')}
                                <input
                                    value={slug}
                                    readOnly={Boolean(editSlug)}
                                    onChange={(e) => setSlug(e.target.value)}
                                    placeholder="elia-chronicles"
                                />
                            </label>
                            <label>
                                {l('Сумісна версія гри', 'Совместимая версия игры', 'Compatible game version')}
                                <input value={gameVersion} onChange={(e) => setGameVersion(e.target.value)} placeholder="0.22+" />
                            </label>
                            <label>
                                {l('Версія рушія Valkyrie', 'Версия движка Valkyrie', 'Valkyrie Engine version')}
                                <input value={engineVersion} onChange={(e) => setEngineVersion(e.target.value)} placeholder="1.0.0" />
                            </label>
                        </div>

                        <div className="field-block">
                            <span className="field-label">{l('Категорії та системні зміни', 'Категории и системные изменения', 'Categories & scope')}</span>
                            <div className="chip-select">
                                {categoryMeta.map((c) => (
                                    <button
                                        type="button"
                                        key={c.id}
                                        className={'select-chip ' + (categories.includes(c.id) ? 'selected' : '')}
                                        onClick={() => toggleItem(categories, setCategories, c.id)}
                                    >
                                        {categories.includes(c.id) ? <Check size={14} /> : <Plus size={14} />}
                                        {c.label[lang]}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="field-block">
                            <span className="field-label">{l('Системні дозволи мода', 'Системные разрешения мода', 'System capabilities')}</span>
                            <div className="chip-select">
                                {capabilityMeta.map((c) => (
                                    <button
                                        type="button"
                                        key={c.id}
                                        className={'select-chip ' + (capabilities.includes(c.id) ? 'selected' : '')}
                                        onClick={() => toggleItem(capabilities, setCapabilities, c.id)}
                                    >
                                        {capabilities.includes(c.id) ? <Check size={14} /> : <Plus size={14} />}
                                        {c.label[lang]}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {allowNsfw && (
                            <label className={'nsfw-row ' + (nsfw ? 'active' : '')}>
                                <input
                                    type="checkbox"
                                    className="switch-input danger"
                                    checked={nsfw}
                                    onChange={(e) => setNsfw(e.target.checked)}
                                />
                                <div>
                                    <strong>{l('Категорія 18+ (контент для дорослих)', 'Категория 18+ (контент для взрослых)', '18+ Adult Category')}</strong>
                                    <span>
                                        {l(
                                            'Приховується за замовчуванням; відкривається лише користувачам з активним фільтром 18+.',
                                            'Скрывается по умолчанию; открывается только пользователям с активным фильтром 18+.',
                                            'Hidden by default; visible only when the user enables the 18+ filter.',
                                        )}
                                    </span>
                                </div>
                                <span className="pill danger">18+</span>
                            </label>
                        )}

                        <div className="field-block">
                            <span className="field-label">{l('Обкладинка сторінки мода', 'Обложка страницы мода', 'Mod page cover backdrop')}</span>
                            <div className="cover-picker">
                                {Object.entries(coverMap).map(([key, src]) => (
                                    <button
                                        type="button"
                                        key={key}
                                        className={cover === key ? 'active' : ''}
                                        onClick={() => setCover(key)}
                                    >
                                        <img src={src} alt={key} />
                                    </button>
                                ))}
                            </div>
                        </div>

                        <label className="field-block">
                            <span className="field-label">{l('Повний опис сторінки мода', 'Полное описание страницы мода', 'Full mod description')}</span>
                            <textarea
                                rows={4}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder={l('Опишіть сюжет, зміни інтерфейсу, нових персонажів або системні можливості…', 'Опишите сюжет, изменения интерфейса, новых персонажей или системные возможности…', 'Describe the story, UI changes, characters, or system features…')}
                            />
                        </label>

                        <label className="field-block">
                            <span className="field-label">{l('Історія змін (Changelog)', 'История изменений (Changelog)', 'Changelog')}</span>
                            <textarea
                                rows={2}
                                value={changelog}
                                onChange={(e) => setChangelog(e.target.value)}
                                placeholder="v1 — Перша публікація у Бібліотеці Failoria"
                            />
                        </label>
                    </div>

                    {/* Dependencies & Conflicts */}
                    <div className="surface-card">
                        <h3>◆ {l('Допоміжні моди та конфлікти', 'Вспомогательные моды и конфликты', 'Helper mods & conflicts')}</h3>
                        <div className="field-block">
                            <span className="field-label">{l('Потрібні допоміжні моди (Залежності)', 'Нужные вспомогательные моды (Зависимости)', 'Required helper mods')}</span>
                            <div className="dep-input-row">
                                <input
                                    list="catalog-slugs"
                                    value={requiresInput}
                                    onChange={(e) => setRequiresInput(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            addRequirement();
                                        }
                                    }}
                                    placeholder={l('Введіть slug мода (наприклад, lantern)', 'Введите slug мода (например, lantern)', 'Enter mod slug (e.g. lantern)')}
                                />
                                <datalist id="catalog-slugs">
                                    {catalog.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}
                                        </option>
                                    ))}
                                </datalist>
                                <button type="button" className="btn outline sm" onClick={addRequirement}>
                                    <Plus size={15} />
                                    {l('Додати', 'Добавить', 'Add')}
                                </button>
                            </div>
                            {extraRequires.length > 0 && (
                                <div className="tag-row spaced-top">
                                    {extraRequires.map((dep) => (
                                        <span key={dep} className="tag-pill cyan">
                                            {dep}
                                            <button
                                                type="button"
                                                aria-label="Remove"
                                                onClick={() => setExtraRequires(extraRequires.filter((x) => x !== dep))}
                                            >
                                                <X size={12} />
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                        <label className="field-block">
                            <span className="field-label">{l('Несумісні моди (через кому)', 'Несовместимые моды (через запятую)', 'Incompatible mods (comma-separated)')}</span>
                            <input
                                value={conflictsInput}
                                onChange={(e) => setConflictsInput(e.target.value)}
                                placeholder={l('Немає', 'Нет', 'None')}
                            />
                        </label>
                    </div>

                    {/* ZIP Archive Dropzone */}
                    <div className="surface-card">
                        <h3>◆ {l(`Архів мода (ModKit ZIP до ${maxModMb} МіБ)`, `Архив мода (ModKit ZIP до ${maxModMb} МиБ)`, `Mod archive (ModKit ZIP up to ${maxModMb} MiB)`)}</h3>
                        <div
                            className={'zip-dropzone ' + (dragOver ? 'over' : '')}
                            onDragOver={(e) => {
                                e.preventDefault();
                                setDragOver(true);
                            }}
                            onDragLeave={() => setDragOver(false)}
                            onDrop={(e) => {
                                e.preventDefault();
                                setDragOver(false);
                                const f = e.dataTransfer.files?.[0];
                                if (f) setArchive(f);
                            }}
                            onClick={() => fileRef.current?.click()}
                        >
                            <input
                                ref={fileRef}
                                type="file"
                                hidden
                                accept=".zip"
                                onChange={(e) => setArchive(e.currentTarget.files?.[0] || null)}
                            />
                            <Upload size={22} />
                            <div>
                                <strong>
                                    {archive
                                        ? `${archive.name} · ${(archive.size / 1048576).toFixed(2)} MiB`
                                        : editSlug
                                          ? l('Необов’язково: перетягніть новий ZIP щоб оновити версію', 'Необязательно: перетащите новый ZIP для обновления версии', 'Optional: drop a new ZIP to upload a new version')
                                          : l('Перетягніть ZIP-архів мода або натисніть для вибору', 'Перетащите ZIP-архив мода или нажмите для выбора', 'Drop your ModKit ZIP archive here or click to browse')}
                                </strong>
                                <span>
                                    {l(`До ${maxModMb} МіБ у ZIP, до 256 медіафайлів (WebP 16:9, Ogg ≤ 2 с). Автоперевірка структури ModKit.`, `До ${maxModMb} МиБ в ZIP, до 256 медиафайлов (WebP 16:9, Ogg ≤ 2 с). Автопроверка структуры ModKit.`, `Up to ${maxModMb} MiB ZIP, 256 media files (WebP 16:9, Ogg ≤ 2s). Automatic ModKit validation.`)}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Sticky Live Preview */}
                <aside className="studio-preview">
                    <div className="surface-card">
                        <div className="card-head">
                            <h4>{l('Попередній перегляд у бібліотеці', 'Предпросмотр в библиотеке', 'Live library card preview')}</h4>
                            <span className="pill gold">{l('Прев’ю', 'Превью', 'Preview')}</span>
                        </div>
                        <article className="mod-card preview-mode">
                            <div className="mod-card-cover">
                                <img src={coverMap[cover]} alt="" />
                                <span className="mod-ver-badge">v{version || 1}</span>
                                {nsfw && <span className="mod-nsfw-badge">18+</span>}
                            </div>
                            <div className="mod-card-body">
                                <div className="mod-card-meta">
                                    <span>{user.name}</span> · <span>Failoria {gameVersion}</span>
                                </div>
                                <h3>{title || l('Назва вашого мода', 'Название вашего мода', 'Your mod title')}</h3>
                                <p>
                                    {description ||
                                        l('Короткий опис вашої модифікації з’явиться на картці у Бібліотеці модів.', 'Краткое описание вашей модификации появится на карточке в Библиотеке модов.', 'Your mod summary will appear here in the Mod Library.')}
                                </p>
                                <div className="tag-row">
                                    {categories.map((cid) => (
                                        <span key={cid} className="tag-pill">
                                            {categoryMeta.find((x) => x.id === cid)?.label[lang] || cid}
                                        </span>
                                    ))}
                                    {extraRequires.length > 0 && (
                                        <span className="tag-pill gold">
                                            {extraRequires.length} {l('залежн.', 'завис.', 'deps')}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </article>
                    </div>

                    <div className="surface-card">
                        <button type="submit" className="btn gold full" disabled={busy}>
                            <Sparkles size={16} />
                            {editSlug
                                ? l('Зберегти зміни сторінки', 'Сохранить изменения страницы', 'Save page changes')
                                : l('Опублікувати у бібліотеці', 'Опубликовать в библиотеке', 'Publish to library')}
                        </button>
                        <a className="btn outline full spaced-top" href="/mods">
                            {l('Скасувати', 'Отмена', 'Cancel')}
                        </a>
                    </div>

                    <div className="surface-card dev-mini-card">
                        <h4 className="side-title">◆ {l('Інструменти розробника', 'Инструменты разработчика', 'Developer resources')}</h4>
                        <a href="/developers">
                            <Code2 size={15} /> ModKit SDK · REST & Valkyrie API
                        </a>
                        <a href="/example-mod.zip" download>
                            <Download size={15} /> {l('Приклад архіву lantern.zip', 'Пример архива lantern.zip', 'Example lantern.zip')}
                        </a>
                    </div>
                </aside>
            </form>
        </section>
    );
}
