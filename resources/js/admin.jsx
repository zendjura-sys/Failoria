import { useEffect, useRef, useState } from 'react';
import {
    ArrowUpRight,
    BookOpen,
    Check,
    ChevronLeft,
    ChevronRight,
    Cpu,
    Crown,
    Eye,
    EyeOff,
    Flame,
    KeyRound,
    LayoutDashboard,
    Link2,
    LogOut,
    Mail,
    MoreHorizontal,
    Newspaper,
    Package,
    Plug,
    Radio,
    Rocket,
    Save,
    Search,
    Server,
    Settings,
    Shield,
    Sparkles,
    Terminal,
    Trash2,
    Users,
    X,
} from 'lucide-react';
import { ReleaseEditor } from './releases';
import { SiteUpdatePanel } from './admin-update';
import { AdminUsersPanel, roleLabels } from './admin-users';
import { AdminMailPanel } from './admin-mail';
import { AdminDlcPanel } from './admin-dlc';
import { AdminNewsPanel } from './admin-news';

const pick = (lang) => (uk, ru, en) => [uk, ru, en][lang];

function parseFirebaseSnippet(text) {
    const out = {};
    const keys = [
        ['apiKey', 'firebase_api_key'],
        ['authDomain', 'firebase_auth_domain'],
        ['projectId', 'firebase_project_id'],
        ['storageBucket', 'firebase_storage_bucket'],
        ['messagingSenderId', 'firebase_messaging_sender_id'],
        ['appId', 'firebase_app_id'],
        ['measurementId', 'firebase_measurement_id'],
    ];
    for (const [jsKey, field] of keys) {
        const re = new RegExp(`["']?${jsKey}["']?\\s*:\\s*["']([^"']+)["']`);
        const match = text.match(re);
        if (match) out[field] = match[1].trim();
    }
    return out;
}

export function Admin({ account, t, lang, changeLang }) {
    const l = pick(lang);
    const user = account.user;
    const [result, setResult] = useState(null);
    const [tab, setTab] = useState('releases');
    const [query, setQuery] = useState('');
    const [sheetOpen, setSheetOpen] = useState(false);
    const [modFilter, setModFilter] = useState('all');
    const [modBusy, setModBusy] = useState('');
    const [settingsDraft, setSettingsDraft] = useState(null);
    const [savingSettings, setSavingSettings] = useState(false);
    const [settingsMsg, setSettingsMsg] = useState('');
    const [settingsErr, setSettingsErr] = useState('');
    const [fbPaste, setFbPaste] = useState('');
    const [showFbPaste, setShowFbPaste] = useState(false);
    const [collapsed, setCollapsed] = useState(() => {
        try {
            return localStorage.getItem('failoria.adm.collapsed') === '1';
        } catch {
            return false;
        }
    });
    const [navQuery, setNavQuery] = useState('');
    const sideSearchRef = useRef(null);

    const toggleSidebar = () => {
        setCollapsed((prev) => {
            const next = !prev;
            try {
                localStorage.setItem('failoria.adm.collapsed', next ? '1' : '0');
            } catch {
                /* ignore */
            }
            return next;
        });
    };

    useEffect(() => {
        const onKey = (e) => {
            if (
                e.key === '/' &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.altKey &&
                !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || '')
            ) {
                if (sideSearchRef.current && !collapsed) {
                    e.preventDefault();
                    sideSearchRef.current.focus();
                }
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [collapsed]);

    async function loadOverview(signal) {
        if (!user) return;
        try {
            const token = await user.getIdToken();
            const response = await fetch('/overview', {
                headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
                signal,
                cache: 'no-store',
            });
            if (!response.ok) {
                setResult({ user, error: response.status === 403 ? 'denied' : 'error' });
                return;
            }
            const data = await response.json();
            if (!signal?.aborted) {
                setResult({ user, data });
                if (data.settings) setSettingsDraft(data.settings);
            }
        } catch {
            if (!signal?.aborted) setResult({ user, error: 'error' });
        }
    }

    useEffect(() => {
        if (!user) return;
        const controller = new AbortController();
        loadOverview(controller.signal);
        return () => controller.abort();
    }, [user]);

    const state = user && result?.user === user ? result : null;
    const data = state?.data;

    async function toggleMod(slug) {
        if (!user || modBusy) return;
        setModBusy(slug);
        try {
            const token = await user.getIdToken();
            const res = await fetch('/mods/' + slug + '/toggle', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')?.content || '',
                },
            });
            if (res.ok) await loadOverview();
        } finally {
            setModBusy('');
        }
    }

    async function saveSettings(patch) {
        if (!user || savingSettings) return;
        setSavingSettings(true);
        setSettingsMsg('');
        setSettingsErr('');
        try {
            const token = await user.getIdToken();
            const res = await fetch('/settings', {
                method: 'PUT',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')?.content || '',
                },
                body: JSON.stringify(patch),
            });
            if (!res.ok) {
                const errJson = await res.json().catch(() => null);
                throw new Error(errJson?.message || String(res.status));
            }
            const updated = await res.json();
            setSettingsDraft(updated);
            setResult((prev) => (prev?.data ? { ...prev, data: { ...prev.data, settings: updated } } : prev));
            setSettingsMsg(l('Налаштування збережено та застосовано без редагування .env.', 'Настройки сохранены и применены без редактирования .env.', 'Settings saved and applied immediately without editing .env.'));
        } catch (err) {
            setSettingsErr(
                l('Помилка збереження: ', 'Ошибка сохранения: ', 'Save error: ') + (err?.message || t.error),
            );
        } finally {
            setSavingSettings(false);
        }
    }

    const updateDraft = (key, val) => {
        setSettingsDraft((prev) => ({ ...(prev || {}), [key]: val }));
        setSettingsMsg('');
        setSettingsErr('');
    };

    const access = data?.access || { role: 'admin', is_creator: false, permissions: [] };
    const hasPerm = (p) => !data || access.is_creator || (access.permissions || []).includes(p);
    const rolesText = roleLabels(lang);

    const allNavItems = [
        { id: 'overview', perm: 'overview', icon: LayoutDashboard, label: l('Огляд', 'Обзор', 'Overview') },
        { id: 'releases', perm: 'releases', icon: Package, label: l('Релізи та збірки', 'Релизы и сборки', 'Releases & builds') },
        {
            id: 'mods',
            perm: 'mods',
            icon: BookOpen,
            label: l('Бібліотека модів', 'Библиотека модов', 'Mod library'),
            badge: data ? (data.stats?.mods_active ?? 0) + (data.stats?.mods_hidden ?? 0) : 0,
        },
        { id: 'accounts', perm: 'users', icon: Users, label: l('Акаунти і права', 'Аккаунты и права', 'Accounts & roles') },
        { id: 'news', perm: 'mods', icon: Newspaper, label: l('Новини та анонси', 'Новости и анонсы', 'News & updates') },
        { id: 'mail', perm: 'mail', icon: Mail, label: l('Пошта та розсилки', 'Почта и рассылки', 'Mail & broadcasts') },
        { id: 'integrations', perm: 'integrations', icon: Plug, label: l('Інтеграції', 'Интеграции', 'Integrations') },
        { id: 'deploy', perm: 'deploy', icon: Rocket, label: l('Оновлення сайту', 'Обновление сайта', 'Site deploy') },
        { id: 'vep', perm: 'releases', icon: Radio, label: l('Канал VEP і DLC', 'Канал VEP и DLC', 'VEP & DLC channel') },
        { id: 'settings', perm: 'settings', icon: Settings, label: l('Налаштування системи', 'Настройки системы', 'System settings') },
    ];
    const navItems = allNavItems.filter((item) => hasPerm(item.perm));

    useEffect(() => {
        if (data && navItems.length > 0 && !navItems.some((x) => x.id === tab)) {
            setTab(navItems[0].id);
        }
    }, [data, tab]);

    const filteredMods = (data?.mods || []).filter((m) => {
        if (modFilter === 'active' && !m.listed) return false;
        if (modFilter === 'hidden' && m.listed) return false;
        const q = query.trim().toLowerCase();
        return !q || [m.name, m.slug, m.author].join(' ').toLowerCase().includes(q);
    });

    const gameVer = data?.release?.version || '0.22';
    const engineVer = data?.release?.engine_version || '1.0.0';
    const diag = settingsDraft?.diagnostics || {};

    if (!user || state?.error) {
        return (
            <div className="adm-shell adm-auth-screen">
                <div className="adm-auth-card">
                    <div className="adm-brand-row">
                        <img src="/art/logo.webp" alt="Failoria" className="adm-logo" />
                        <span className="adm-badge cyan">ADMIN</span>
                    </div>
                    <h1>{t.admin}</h1>
                    {user && !state && <p role="status">{t.check}</p>}
                    {state?.error && <p role="alert" className="adm-alert">{t[state.error]}</p>}
                    {account.control}
                </div>
            </div>
        );
    }

    const visibleNavItems = navItems.filter((item) => {
        const q = navQuery.trim().toLowerCase();
        return !q || item.label.toLowerCase().includes(q) || item.id.includes(q);
    });

    return (
        <div className={'adm-shell ' + (collapsed ? 'is-collapsed' : '')}>
            {/* Desktop Signature Collapsible Sidebar */}
            <aside className={'adm-sidebar ' + (collapsed ? 'collapsed' : '')}>
                <button
                    type="button"
                    className="adm-side-toggle"
                    onClick={toggleSidebar}
                    aria-label={collapsed ? l('Розгорнути панель', 'Развернуть панель', 'Expand sidebar') : l('Згорнути панель', 'Свернуть панель', 'Collapse sidebar')}
                    aria-expanded={!collapsed}
                >
                    {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
                </button>

                <div className="adm-side-top">
                    <div className="adm-brand-row">
                        <img src={collapsed ? '/art/gcdev.webp' : '/art/logo.webp'} alt="Failoria" className="adm-logo" />
                        {!collapsed && (
                            <span className={'adm-badge ' + (access.is_creator ? 'gold' : 'cyan')}>
                                {access.is_creator ? rolesText.creator : rolesText[access.role] || 'ADMIN'}
                            </span>
                        )}
                    </div>
                    {!collapsed && <div className="adm-host">admin.failoria.sbs</div>}
                </div>

                <div className="adm-side-profile">
                    <div className="adm-avatar-wrap">
                        <div className="adm-avatar">
                            <img src="/art/elia.webp" alt={user.name} />
                        </div>
                        <span className="adm-online-dot" aria-hidden="true" />
                    </div>
                    {!collapsed && (
                        <div className="adm-profile-copy">
                            <strong>
                                {access.is_creator ? <Crown size={13} className="gold-ico" /> : <Shield size={13} />} {user.name}
                            </strong>
                            <span>UID #{user.id}</span>
                        </div>
                    )}
                </div>

                {!collapsed && (
                    <label className="adm-side-search">
                        <Search size={14} />
                        <input
                            ref={sideSearchRef}
                            type="search"
                            value={navQuery}
                            onChange={(e) => setNavQuery(e.target.value)}
                            placeholder={l('Розділи…', 'Разделы…', 'Jump to…')}
                        />
                        <kbd>/</kbd>
                    </label>
                )}

                <nav className="adm-nav" aria-label={t.admin}>
                    {visibleNavItems.map((item) => {
                        const Icon = item.icon;
                        const active = tab === item.id;
                        return (
                            <button
                                type="button"
                                key={item.id}
                                className={'adm-nav-item ' + (active ? 'active' : '')}
                                onClick={() => {
                                    setTab(item.id);
                                    setSettingsMsg('');
                                    setSettingsErr('');
                                }}
                            >
                                {active && <span className="adm-active-rail" aria-hidden="true" />}
                                <Icon size={18} />
                                <span className="adm-nav-label">{item.label}</span>
                                {item.badge > 0 && <em className="adm-nav-badge">{item.badge}</em>}
                                <span className="adm-nav-tooltip" role="tooltip">
                                    {item.label}
                                </span>
                            </button>
                        );
                    })}
                </nav>

                <div className="adm-side-foot">
                    {!collapsed && (
                        <div className="adm-health">
                            <span><i className="dot cyan" /> MariaDB · OK</span>
                            <span>
                                <i className={'dot ' + (diag.firebase_configured ? 'cyan' : 'gold')} /> Firebase ·{' '}
                                {diag.firebase_configured ? 'ON' : 'ENV/UI'}
                            </span>
                            <span>
                                <i className={'dot ' + (diag.mail_configured ? 'cyan' : 'gold')} /> Mail ·{' '}
                                {diag.mail_mailer || 'log'}
                            </span>
                        </div>
                    )}
                    <div className="adm-user-row">
                        {!collapsed && (
                            <span className="adm-user-name">
                                {access.is_creator ? rolesText.creator : rolesText[access.role] || 'ADMIN'}
                            </span>
                        )}
                        <button type="button" className="adm-icon-btn" onClick={account.logout} title={t.logout}>
                            <LogOut size={15} />
                        </button>
                    </div>
                </div>
            </aside>

            {/* Main Workspace */}
            <div className="adm-main">
                <header className="adm-topbar">
                    <div className="adm-topbar-left">
                        <span className="adm-crumb">
                            {l('Панель керування', 'Панель управления', 'Control panel')} /{' '}
                            {navItems.find((x) => x.id === tab)?.label}
                        </span>
                        <h1>{navItems.find((x) => x.id === tab)?.label}</h1>
                    </div>
                    <div className="adm-topbar-right">
                        <label className="adm-search">
                            <Search size={15} />
                            <input
                                type="search"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder={l('Пошук модів, авторів…', 'Поиск модов, авторов…', 'Search mods, authors…')}
                            />
                        </label>
                        {data?.site && (
                            <a className="adm-site-link" href={data.site} target="_blank" rel="noreferrer">
                                {l('На сайт', 'На сайт', 'Live site')} <ArrowUpRight size={15} />
                            </a>
                        )}
                        <select
                            className="adm-lang"
                            aria-label={t.language}
                            value={['uk', 'ru', 'en'][lang]}
                            onChange={(e) => changeLang(e.target.selectedIndex)}
                        >
                            <option value="uk">UA</option>
                            <option value="ru">RU</option>
                            <option value="en">EN</option>
                        </select>
                    </div>
                </header>

                <div className="adm-body">
                    {!data && <p role="status" className="adm-loading">{t.check}</p>}

                    {data && (
                        <>
                            {/* KPI Row */}
                            <section className="adm-kpi-grid">
                                <div className="adm-kpi">
                                    <span>{l('Актуальна версія', 'Актуальная версия', 'Current release')}</span>
                                    <strong>v{gameVer}</strong>
                                    <em className="adm-badge gold">Valkyrie v{engineVer}</em>
                                </div>
                                <div className="adm-kpi">
                                    <span>{l('Акаунти MariaDB', 'Аккаунты MariaDB', 'MariaDB accounts')}</span>
                                    <strong>{data.stats?.users ?? 0}</strong>
                                    <em className="adm-badge cyan">{l('Єдиний вхід', 'Единый вход', 'Unified auth')}</em>
                                </div>
                                <div className="adm-kpi">
                                    <span>{l('Під’єднані пристрої', 'Подключённые устройства', 'Linked devices')}</span>
                                    <strong>{data.stats?.devices ?? 0}</strong>
                                    <em className="adm-badge cyan">Valkyrie Sync</em>
                                </div>
                                <div className="adm-kpi">
                                    <span>{l('Моди у каталозі', 'Моды в каталоге', 'Catalog mods')}</span>
                                    <strong>{data.stats?.mods_active ?? 0}</strong>
                                    <em className={'adm-badge ' + ((data.stats?.mods_hidden ?? 0) > 0 ? 'danger' : 'muted')}>
                                        {data.stats?.mods_hidden ?? 0} {l('приховано', 'скрыто', 'hidden')}
                                    </em>
                                </div>
                            </section>

                            {/* Releases & Builds */}
                            {(tab === 'releases' || tab === 'overview') && (
                                <ReleaseEditor
                                    initial={data.release}
                                    user={user}
                                    lang={lang}
                                    t={t}
                                    onChange={(nextRelease) =>
                                        setResult((prev) =>
                                            prev?.data ? { ...prev, data: { ...prev.data, release: nextRelease } } : prev,
                                        )
                                    }
                                />
                            )}

                            {/* =================================================================
                               INTEGRATIONS TAB (Firebase Auth/Analytics, Discord OAuth, ModKit)
                               ================================================================= */}
                            {tab === 'integrations' && settingsDraft && (
                                <div className="adm-stack">
                                    {settingsMsg && <div className="status-msg" role="status">{settingsMsg}</div>}
                                    {settingsErr && <div className="status-msg error" role="alert">{settingsErr}</div>}

                                    {/* 1. Firebase Auth & Analytics */}
                                    <section className="adm-panel">
                                        <div className="adm-panel-head">
                                            <div className="adm-head-title">
                                                <Flame size={18} className="gold-ico" />
                                                <h3>Firebase Auth & Analytics</h3>
                                            </div>
                                            <div className="adm-row-actions">
                                                <span className={'adm-badge ' + (diag.firebase_configured ? 'cyan' : 'gold')}>
                                                    {diag.firebase_configured
                                                        ? l('Підключено ✓', 'Подключено ✓', 'Connected ✓')
                                                        : l('Потрібні ключі', 'Нужны ключи', 'Needs config')}
                                                </span>
                                                <button
                                                    type="button"
                                                    className="btn outline xs"
                                                    onClick={() => setShowFbPaste(!showFbPaste)}
                                                >
                                                    <Sparkles size={13} />
                                                    {l('Вставити firebaseConfig', 'Вставить firebaseConfig', 'Paste firebaseConfig')}
                                                </button>
                                            </div>
                                        </div>

                                        {showFbPaste && (
                                            <div className="adm-paste-box">
                                                <textarea
                                                    rows={4}
                                                    value={fbPaste}
                                                    onChange={(e) => setFbPaste(e.target.value)}
                                                    placeholder='{"apiKey":"AIza...","authDomain":"...","projectId":"...","measurementId":"G-..."}'
                                                />
                                                <div className="adm-paste-actions">
                                                    <span className="muted-copy small">
                                                        {l('Вставте об’єкт firebaseConfig із Firebase Console — поля заповняться автоматично.', 'Вставьте объект firebaseConfig из Firebase Console — поля заполнятся автоматически.', 'Paste your firebaseConfig snippet from Firebase Console to auto-fill all fields.')}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        className="btn gold xs"
                                                        onClick={() => {
                                                            const parsed = parseFirebaseSnippet(fbPaste);
                                                            if (Object.keys(parsed).length) {
                                                                setSettingsDraft((prev) => ({ ...prev, ...parsed }));
                                                                setShowFbPaste(false);
                                                                setFbPaste('');
                                                            }
                                                        }}
                                                    >
                                                        {l('Розібрати поля', 'Заполнить поля', 'Parse & fill')}
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        <form
                                            className="adm-form"
                                            onSubmit={(e) => {
                                                e.preventDefault();
                                                saveSettings({
                                                    firebase_auth_enabled: Boolean(settingsDraft.firebase_auth_enabled),
                                                    firebase_analytics_enabled: Boolean(settingsDraft.firebase_analytics_enabled),
                                                    firebase_api_key: settingsDraft.firebase_api_key || null,
                                                    firebase_auth_domain: settingsDraft.firebase_auth_domain || null,
                                                    firebase_project_id: settingsDraft.firebase_project_id || null,
                                                    firebase_storage_bucket: settingsDraft.firebase_storage_bucket || null,
                                                    firebase_messaging_sender_id: settingsDraft.firebase_messaging_sender_id || null,
                                                    firebase_app_id: settingsDraft.firebase_app_id || null,
                                                    firebase_measurement_id: settingsDraft.firebase_measurement_id || null,
                                                });
                                            }}
                                        >
                                            <div className="adm-toggle-grid">
                                                <label className="adm-toggle-card">
                                                    <div>
                                                        <strong>{l('Вхід через Google (Firebase Auth)', 'Вход через Google (Firebase Auth)', 'Google Sign-In (Firebase Auth)')}</strong>
                                                        <span>{l('Перевірка RS256 ID-токена на сервері та прив’язка до MariaDB.', 'Проверка RS256 ID-токена на сервере и привязка к MariaDB.', 'Server-side RS256 ID token check linked to MariaDB.')}</span>
                                                    </div>
                                                    <input
                                                        type="checkbox"
                                                        className="switch-input cyan"
                                                        checked={Boolean(settingsDraft.firebase_auth_enabled)}
                                                        onChange={(e) => updateDraft('firebase_auth_enabled', e.target.checked)}
                                                    />
                                                </label>
                                                <label className="adm-toggle-card">
                                                    <div>
                                                        <strong>{l('Веб-аналітика (Firebase Analytics)', 'Веб-аналитика (Firebase Analytics)', 'Web Analytics (Firebase Analytics)')}</strong>
                                                        <span>{l('Події переглядів, завантажень, симулятора призову й входу.', 'События просмотров, загрузок, симулятора призыва и входа.', 'Tracks page views, downloads, summon rolls, and logins.')}</span>
                                                    </div>
                                                    <input
                                                        type="checkbox"
                                                        className="switch-input cyan"
                                                        checked={Boolean(settingsDraft.firebase_analytics_enabled)}
                                                        onChange={(e) => updateDraft('firebase_analytics_enabled', e.target.checked)}
                                                    />
                                                </label>
                                            </div>

                                            <div className="adm-grid-3">
                                                <label>
                                                    Project ID
                                                    <input
                                                        value={settingsDraft.firebase_project_id || ''}
                                                        onChange={(e) => updateDraft('firebase_project_id', e.target.value)}
                                                        placeholder="failoria-prod"
                                                    />
                                                </label>
                                                <label>
                                                    API Key (Web)
                                                    <input
                                                        value={settingsDraft.firebase_api_key || ''}
                                                        onChange={(e) => updateDraft('firebase_api_key', e.target.value)}
                                                        placeholder="AIzaSy..."
                                                    />
                                                </label>
                                                <label>
                                                    Measurement ID (Analytics)
                                                    <input
                                                        value={settingsDraft.firebase_measurement_id || ''}
                                                        onChange={(e) => updateDraft('firebase_measurement_id', e.target.value)}
                                                        placeholder="G-XXXXXXXXXX"
                                                    />
                                                </label>
                                                <label>
                                                    Auth Domain
                                                    <input
                                                        value={settingsDraft.firebase_auth_domain || ''}
                                                        onChange={(e) => updateDraft('firebase_auth_domain', e.target.value)}
                                                        placeholder="failoria-prod.firebaseapp.com"
                                                    />
                                                </label>
                                                <label>
                                                    App ID
                                                    <input
                                                        value={settingsDraft.firebase_app_id || ''}
                                                        onChange={(e) => updateDraft('firebase_app_id', e.target.value)}
                                                        placeholder="1:123456:web:abcdef"
                                                    />
                                                </label>
                                                <label>
                                                    Storage Bucket
                                                    <input
                                                        value={settingsDraft.firebase_storage_bucket || ''}
                                                        onChange={(e) => updateDraft('firebase_storage_bucket', e.target.value)}
                                                        placeholder="failoria-prod.firebasestorage.app"
                                                    />
                                                </label>
                                                <label>
                                                    Messaging Sender ID
                                                    <input
                                                        value={settingsDraft.firebase_messaging_sender_id || ''}
                                                        onChange={(e) => updateDraft('firebase_messaging_sender_id', e.target.value)}
                                                        placeholder="123456789012"
                                                    />
                                                </label>
                                            </div>

                                            <div className="adm-form-foot">
                                                <span className="muted-copy small">
                                                    ◆ {l('Додайте failoria.sbs до Authorized domains у Firebase Console.', 'Добавьте failoria.sbs в Authorized domains в Firebase Console.', 'Add failoria.sbs to Authorized domains in Firebase Console.')}
                                                </span>
                                                <button type="submit" className="btn gold sm" disabled={savingSettings}>
                                                    <Save size={15} />
                                                    {l('Зберегти Firebase', 'Сохранить Firebase', 'Save Firebase')}
                                                </button>
                                            </div>
                                        </form>
                                    </section>

                                    {/* 2. Discord OAuth2 & Community */}
                                    <div className="adm-split-even">
                                        <section className="adm-panel">
                                            <div className="adm-panel-head">
                                                <div className="adm-head-title">
                                                    <Link2 size={17} className="cyan-ico" />
                                                    <h3>Discord OAuth2 & {l('Спільнота', 'Сообщество', 'Community')}</h3>
                                                </div>
                                                <span className={'adm-badge ' + (diag.discord_configured ? 'cyan' : 'muted')}>
                                                    {diag.discord_configured
                                                        ? l('Підключено ✓', 'Подключено ✓', 'Connected ✓')
                                                        : l('Не налаштовано', 'Не настроено', 'Not configured')}
                                                </span>
                                            </div>

                                            <form
                                                className="adm-form"
                                                onSubmit={(e) => {
                                                    e.preventDefault();
                                                    saveSettings({
                                                        discord_enabled: Boolean(settingsDraft.discord_enabled),
                                                        discord_client_id: settingsDraft.discord_client_id || null,
                                                        discord_client_secret: settingsDraft.discord_client_secret || '',
                                                        discord_redirect_uri: settingsDraft.discord_redirect_uri || null,
                                                        discord_invite_url: settingsDraft.discord_invite_url || null,
                                                    });
                                                }}
                                            >
                                                <label className="adm-toggle-card">
                                                    <div>
                                                        <strong>{l('Увімкнути вхід через Discord', 'Включить вход через Discord', 'Enable Discord OAuth2 login')}</strong>
                                                        <span>{l('Дозволяє реєстрацію та прив’язку профілю Discord.', 'Разрешает регистрацию и привязку профиля Discord.', 'Allows Discord sign-in and account linking.')}</span>
                                                    </div>
                                                    <input
                                                        type="checkbox"
                                                        className="switch-input cyan"
                                                        checked={Boolean(settingsDraft.discord_enabled)}
                                                        onChange={(e) => updateDraft('discord_enabled', e.target.checked)}
                                                    />
                                                </label>

                                                <label>
                                                    Client ID
                                                    <input
                                                        value={settingsDraft.discord_client_id || ''}
                                                        onChange={(e) => updateDraft('discord_client_id', e.target.value)}
                                                        placeholder="123456789012345678"
                                                    />
                                                </label>

                                                <label>
                                                    <span className="label-between">
                                                        <span>Client Secret ({l('шифрується в БД', 'шифруется в БД', 'encrypted in DB')})</span>
                                                        {settingsDraft.has_discord_client_secret && (
                                                            <code className="cyan-txt">{settingsDraft.discord_client_secret_hint}</code>
                                                        )}
                                                    </span>
                                                    <input
                                                        type="password"
                                                        autoComplete="new-password"
                                                        value={settingsDraft.discord_client_secret || ''}
                                                        onChange={(e) => updateDraft('discord_client_secret', e.target.value)}
                                                        placeholder={
                                                            settingsDraft.has_discord_client_secret
                                                                ? l('Залиште порожнім, щоб не змінювати', 'Оставьте пустым, чтобы не менять', 'Leave blank to keep existing secret')
                                                                : 'Discord Client Secret'
                                                        }
                                                    />
                                                </label>

                                                <label>
                                                    Redirect URI
                                                    <input
                                                        type="url"
                                                        value={settingsDraft.discord_redirect_uri || ''}
                                                        onChange={(e) => updateDraft('discord_redirect_uri', e.target.value)}
                                                        placeholder="https://failoria.sbs/account"
                                                    />
                                                </label>

                                                <label>
                                                    {l('Посилання на Discord-сервер спільноти (кнопка у шапці)', 'Ссылка на Discord-сервер сообщества (кнопка в шапке)', 'Community Discord invite URL (header button)')}
                                                    <input
                                                        type="url"
                                                        value={settingsDraft.discord_invite_url || ''}
                                                        onChange={(e) => updateDraft('discord_invite_url', e.target.value)}
                                                        placeholder="https://discord.gg/failoria"
                                                    />
                                                </label>

                                                <div className="adm-form-foot">
                                                    {settingsDraft.has_discord_client_secret ? (
                                                        <button
                                                            type="button"
                                                            className="btn danger-outline xs"
                                                            disabled={savingSettings}
                                                            onClick={() => saveSettings({ clear_discord_secret: true })}
                                                        >
                                                            <Trash2 size={13} />
                                                            {l('Очистити секрет', 'Очистить секрет', 'Clear secret')}
                                                        </button>
                                                    ) : (
                                                        <span />
                                                    )}
                                                    <button type="submit" className="btn gold sm" disabled={savingSettings}>
                                                        <Save size={15} />
                                                        {l('Зберегти Discord', 'Сохранить Discord', 'Save Discord')}
                                                    </button>
                                                </div>
                                            </form>
                                        </section>

                                        {/* 3. ModKit Compiler & Valkyrie */}
                                        <section className="adm-panel">
                                            <div className="adm-panel-head">
                                                <div className="adm-head-title">
                                                    <Terminal size={17} className="gold-ico" />
                                                    <h3>ModKit & Valkyrie Sync</h3>
                                                </div>
                                                <span className={'adm-badge ' + (diag.compiler_exists ? 'cyan' : 'danger')}>
                                                    {diag.compiler_exists
                                                        ? l('Компілятор OK ✓', 'Компилятор OK ✓', 'Compiler OK ✓')
                                                        : l('Не знайдено', 'Не найден', 'Not found')}
                                                </span>
                                            </div>

                                            <form
                                                className="adm-form"
                                                onSubmit={(e) => {
                                                    e.preventDefault();
                                                    saveSettings({
                                                        mod_compiler: settingsDraft.mod_compiler || null,
                                                        mod_max_mb: Number(settingsDraft.mod_max_mb) || 256,
                                                    });
                                                }}
                                            >
                                                <label>
                                                    {l('Абсолютний шлях до portal/compile_mod.py', 'Абсолютный путь к portal/compile_mod.py', 'Absolute path to portal/compile_mod.py')}
                                                    <input
                                                        value={settingsDraft.mod_compiler || ''}
                                                        onChange={(e) => updateDraft('mod_compiler', e.target.value)}
                                                        placeholder="/opt/failoria-modkit/portal/compile_mod.py"
                                                    />
                                                </label>

                                                <label>
                                                    {l('Макс. розмір ZIP мода (МіБ, до 256)', 'Макс. размер ZIP мода (МиБ, до 256)', 'Max mod ZIP size (MiB, up to 256)')}
                                                    <input
                                                        type="number"
                                                        min={1}
                                                        max={256}
                                                        value={settingsDraft.mod_max_mb ?? 256}
                                                        onChange={(e) => updateDraft('mod_max_mb', e.target.value)}
                                                    />
                                                </label>

                                                <div className="adm-diag-box">
                                                    <div>
                                                        <span>PHP / Laravel</span>
                                                        <code>{diag.php_version} / {diag.laravel_version}</code>
                                                    </div>
                                                    <div>
                                                        <span>Storage writable</span>
                                                        <strong className={diag.storage_writable ? 'cyan-txt' : 'danger-txt'}>
                                                            {diag.storage_writable ? 'OK' : 'Read-only'}
                                                        </strong>
                                                    </div>
                                                    <div>
                                                        <span>Valkyrie Engine</span>
                                                        <code>v{engineVer}</code>
                                                    </div>
                                                </div>

                                                <div className="adm-form-foot">
                                                    <span className="muted-copy small">
                                                        {l('Для власних WebP/Ogg потрібні Pillow та ffmpeg.', 'Для своих WebP/Ogg нужны Pillow и ffmpeg.', 'Requires Pillow (WebP) and ffmpeg for custom mod media.')}
                                                    </span>
                                                    <button type="submit" className="btn gold sm" disabled={savingSettings}>
                                                        <Save size={15} />
                                                        {l('Зберегти ModKit', 'Сохранить ModKit', 'Save ModKit')}
                                                    </button>
                                                </div>
                                            </form>
                                        </section>
                                    </div>
                                </div>
                            )}

                            {/* ModKit Moderation */}
                            {(tab === 'mods' || tab === 'overview') && (
                                <section className="adm-panel">
                                    <div className="adm-panel-head">
                                        <h3>{l('Каталог модів · Модерація ModKit', 'Каталог модов · Модерация ModKit', 'Mod catalog · ModKit moderation')}</h3>
                                        <div className="adm-platform-pills">
                                            {[
                                                ['all', l('Усі', 'Все', 'All')],
                                                ['active', l('Активні', 'Активные', 'Active')],
                                                ['hidden', l('Приховані', 'Скрытые', 'Hidden')],
                                            ].map(([k, label]) => (
                                                <button
                                                    type="button"
                                                    key={k}
                                                    className={'adm-chip ' + (modFilter === k ? 'active' : '')}
                                                    onClick={() => setModFilter(k)}
                                                >
                                                    {label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {!filteredMods.length ? (
                                        <p className="adm-empty">
                                            {l('Немає модів за цим фільтром.', 'Нет модов по этому фильтру.', 'No mods match this filter.')}
                                        </p>
                                    ) : (
                                        <>
                                            <div className="adm-table-wrap">
                                                <table className="adm-table">
                                                    <thead>
                                                        <tr>
                                                            <th>{l('Мод / Slug', 'Мод / Slug', 'Mod / Slug')}</th>
                                                            <th>{l('Автор', 'Автор', 'Author')}</th>
                                                            <th>{l('Версія', 'Версия', 'Version')}</th>
                                                            <th>JSON</th>
                                                            <th>{l('У бібліотеках', 'В библиотеках', 'Installs')}</th>
                                                            <th>{l('Статус', 'Статус', 'Status')}</th>
                                                            <th>{l('Дії', 'Действия', 'Actions')}</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {filteredMods.map((m) => (
                                                            <tr key={m.slug}>
                                                                <td>
                                                                    <strong>{m.name}</strong>{' '}
                                                                    <code className="muted-code">({m.slug})</code>
                                                                </td>
                                                                <td>{m.author}</td>
                                                                <td className="mono">v{m.version}</td>
                                                                <td className="mono">{Math.max(1, Math.round(m.bytes / 1024))} KiB</td>
                                                                <td>{m.installs}</td>
                                                                <td>
                                                                    <span className={'adm-badge ' + (m.listed ? 'cyan' : 'danger')}>
                                                                        {m.listed
                                                                            ? l('Активний', 'Активен', 'Active')
                                                                            : l('Прихований', 'Скрыт', 'Hidden')}
                                                                    </span>
                                                                </td>
                                                                <td>
                                                                    <div className="adm-row-actions">
                                                                        <a
                                                                            className="adm-mini-btn"
                                                                            href={data.site + '/mods/' + m.slug}
                                                                            target="_blank"
                                                                            rel="noreferrer"
                                                                        >
                                                                            <ArrowUpRight size={14} />
                                                                        </a>
                                                                        <button
                                                                            type="button"
                                                                            className={'adm-action-btn ' + (m.listed ? 'danger' : 'cyan')}
                                                                            disabled={modBusy === m.slug}
                                                                            onClick={() => toggleMod(m.slug)}
                                                                        >
                                                                            {m.listed ? <EyeOff size={13} /> : <Eye size={13} />}
                                                                            {m.listed
                                                                                ? l('Приховати', 'Скрыть', 'Hide')
                                                                                : l('Повернути', 'Вернуть', 'Restore')}
                                                                        </button>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                            <div className="adm-mobile-cards">
                                                {filteredMods.map((m) => (
                                                    <div className="adm-mcard" key={m.slug}>
                                                        <div className="adm-mcard-top">
                                                            <strong>{m.name} · v{m.version}</strong>
                                                            <span className={'adm-badge ' + (m.listed ? 'cyan' : 'danger')}>
                                                                {m.listed ? l('Активний', 'Активен', 'Active') : l('Прихований', 'Скрыт', 'Hidden')}
                                                            </span>
                                                        </div>
                                                        <div className="adm-mcard-meta">
                                                            {m.author} · {m.slug} · {Math.max(1, Math.round(m.bytes / 1024))} KiB · {m.installs}{' '}
                                                            {l('встановлень', 'установок', 'installs')}
                                                        </div>
                                                        <div className="adm-mcard-actions">
                                                            <button
                                                                type="button"
                                                                className={'btn sm ' + (m.listed ? 'danger-outline' : 'cyan-outline')}
                                                                disabled={modBusy === m.slug}
                                                                onClick={() => toggleMod(m.slug)}
                                                            >
                                                                {m.listed ? <EyeOff size={14} /> : <Check size={14} />}
                                                                {m.listed ? l('Приховати', 'Скрыть', 'Hide') : l('Схвалити', 'Восстановить', 'Restore')}
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </>
                                    )}
                                </section>
                            )}

                            {/* Accounts, Roles & Audit Log */}
                            {tab === 'accounts' && hasPerm('users') && (
                                <AdminUsersPanel user={user} access={access} lang={lang} t={t} />
                            )}

                            {/* Email & Broadcasts */}
                            {tab === 'mail' && hasPerm('mail') && (
                                <AdminMailPanel
                                    user={user}
                                    settingsDraft={settingsDraft}
                                    updateDraft={updateDraft}
                                    saveSettings={saveSettings}
                                    savingSettings={savingSettings}
                                    lang={lang}
                                    t={t}
                                />
                            )}

                            {/* Portal News CMS */}
                            {tab === 'news' && hasPerm('mods') && (
                                <AdminNewsPanel user={user} lang={lang} t={t} />
                            )}

                            {/* VEP & DLC Channel Manager */}
                            {tab === 'vep' && hasPerm('releases') && (
                                <AdminDlcPanel user={user} engineVer={engineVer} lang={lang} t={t} />
                            )}

                            {/* =================================================================
                               FULL SYSTEM SETTINGS TAB (Zero-.env portal administration)
                               ================================================================= */}
                            {tab === 'settings' && settingsDraft && (
                                <div className="adm-stack">
                                    {settingsMsg && <div className="status-msg" role="status">{settingsMsg}</div>}
                                    {settingsErr && <div className="status-msg error" role="alert">{settingsErr}</div>}

                                    <form
                                        className="adm-stack"
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            saveSettings({
                                                site_name: settingsDraft.site_name || 'Failoria',
                                                site_description: settingsDraft.site_description || '',
                                                default_locale: settingsDraft.default_locale || 'uk',
                                                maintenance_mode: Boolean(settingsDraft.maintenance_mode),
                                                registration_enabled: Boolean(settingsDraft.registration_enabled),
                                                show_app_page: Boolean(settingsDraft.show_app_page),
                                                allow_nsfw_mods: Boolean(settingsDraft.allow_nsfw_mods),
                                                cookie_banner_enabled: Boolean(settingsDraft.cookie_banner_enabled),
                                                android_fallback_url: settingsDraft.android_fallback_url || null,
                                                admin_ids: settingsDraft.admin_ids || '',
                                                legal_operator: settingsDraft.legal_operator || '',
                                                legal_email: settingsDraft.legal_email || null,
                                            });
                                        }}
                                    >
                                        <div className="adm-split-even">
                                            {/* Left: General & Feature Flags */}
                                            <section className="adm-panel adm-form">
                                                <div className="adm-panel-head">
                                                    <div className="adm-head-title">
                                                        <Settings size={17} className="gold-ico" />
                                                        <h3>{l('Основні параметри та режими', 'Основные параметры и режимы', 'General & feature flags')}</h3>
                                                    </div>
                                                </div>

                                                <div className="adm-field-pair">
                                                    <label>
                                                        {l('Назва порталу', 'Название портала', 'Portal name')}
                                                        <input
                                                            value={settingsDraft.site_name || ''}
                                                            onChange={(e) => updateDraft('site_name', e.target.value)}
                                                            placeholder="Failoria"
                                                        />
                                                    </label>
                                                    <label>
                                                        {l('Мова за замовчуванням', 'Язык по умолчанию', 'Default language')}
                                                        <select
                                                            value={settingsDraft.default_locale || 'uk'}
                                                            onChange={(e) => updateDraft('default_locale', e.target.value)}
                                                        >
                                                            <option value="uk">Українська (uk)</option>
                                                            <option value="ru">Русский (ru)</option>
                                                            <option value="en">English (en)</option>
                                                        </select>
                                                    </label>
                                                </div>

                                                <label>
                                                    {l('Опис сайту (SEO meta description)', 'Описание сайта (SEO meta description)', 'Site meta description')}
                                                    <textarea
                                                        rows={2}
                                                        value={settingsDraft.site_description || ''}
                                                        onChange={(e) => updateDraft('site_description', e.target.value)}
                                                    />
                                                </label>

                                                <div className="adm-toggle-stack">
                                                    <label className={'adm-toggle-card ' + (settingsDraft.maintenance_mode ? 'danger-card' : '')}>
                                                        <div>
                                                            <strong>{l('Режим технічних робіт', 'Режим технических работ', 'Maintenance mode')}</strong>
                                                            <span>{l('Тимчасово закриває публічний сайт, залишаючи адмінку доступною.', 'Временно закрывает публичный сайт, оставляя админку доступной.', 'Shows a maintenance screen on failoria.sbs while keeping admin open.')}</span>
                                                        </div>
                                                        <input
                                                            type="checkbox"
                                                            className="switch-input danger"
                                                            checked={Boolean(settingsDraft.maintenance_mode)}
                                                            onChange={(e) => updateDraft('maintenance_mode', e.target.checked)}
                                                        />
                                                    </label>

                                                    <label className="adm-toggle-card">
                                                        <div>
                                                            <strong>{l('Реєстрація нових акаунтів', 'Регистрация новых аккаунтов', 'New user registrations')}</strong>
                                                            <span>{l('Дозволяє створення нових акаунтів на /account.', 'Разрешает создание новых аккаунтов на /account.', 'Allow new players to register on /account.')}</span>
                                                        </div>
                                                        <input
                                                            type="checkbox"
                                                            className="switch-input cyan"
                                                            checked={Boolean(settingsDraft.registration_enabled)}
                                                            onChange={(e) => updateDraft('registration_enabled', e.target.checked)}
                                                        />
                                                    </label>

                                                    <label className="adm-toggle-card">
                                                        <div>
                                                            <strong>{l('Сторінка завантаження /app', 'Страница загрузки /app', 'Show /app download page')}</strong>
                                                            <span>{l('Публічний доступ до релізів і магазинів.', 'Публичный доступ к релизам и магазинам.', 'Public access to release downloads and stores.')}</span>
                                                        </div>
                                                        <input
                                                            type="checkbox"
                                                            className="switch-input cyan"
                                                            checked={Boolean(settingsDraft.show_app_page)}
                                                            onChange={(e) => updateDraft('show_app_page', e.target.checked)}
                                                        />
                                                    </label>

                                                    <label className="adm-toggle-card">
                                                        <div>
                                                            <strong>{l('Категорія модів 18+ у каталозі', 'Категория модов 18+ в каталоге', 'Allow 18+ mod category')}</strong>
                                                            <span>{l('Якщо вимкнено — фільтр 18+ та дорослі моди повністю приховані.', 'Если выключено — фильтр 18+ и взрослые моды полностью скрыты.', 'When disabled, 18+ filter and tagged mods are hidden globally.')}</span>
                                                        </div>
                                                        <input
                                                            type="checkbox"
                                                            className="switch-input cyan"
                                                            checked={Boolean(settingsDraft.allow_nsfw_mods)}
                                                            onChange={(e) => updateDraft('allow_nsfw_mods', e.target.checked)}
                                                        />
                                                    </label>

                                                    <label className="adm-toggle-card">
                                                        <div>
                                                            <strong>{l('Банер згоди на файли cookie', 'Баннер согласия на файлы cookie', 'Cookie consent banner')}</strong>
                                                            <span>{l('Показує запит на згоду та керує запуском Firebase Analytics.', 'Показывает запрос согласия и управляет запуском Firebase Analytics.', 'Displays the consent prompt and gates Firebase Analytics.')}</span>
                                                        </div>
                                                        <input
                                                            type="checkbox"
                                                            className="switch-input cyan"
                                                            checked={settingsDraft.cookie_banner_enabled !== false}
                                                            onChange={(e) => updateDraft('cookie_banner_enabled', e.target.checked)}
                                                        />
                                                    </label>
                                                </div>
                                            </section>

                                            {/* Right: Access, Legal & System Diagnostics */}
                                            <div className="adm-stack">
                                                <section className="adm-panel adm-form">
                                                    <div className="adm-panel-head">
                                                        <div className="adm-head-title">
                                                            <KeyRound size={17} className="cyan-ico" />
                                                            <h3>{l('Права доступу та юридичні реквізити', 'Права доступа и юридические реквизиты', 'Admin access & legal details')}</h3>
                                                        </div>
                                                    </div>

                                                    <label>
                                                        {l('ID адміністраторів (users.id через кому)', 'ID администраторов (users.id через запятую)', 'Administrator IDs (comma-separated users.id)')}
                                                        <input
                                                            value={settingsDraft.admin_ids || ''}
                                                            onChange={(e) => updateDraft('admin_ids', e.target.value)}
                                                            placeholder="1, 2"
                                                        />
                                                        <small className="muted-copy small">
                                                            {l('Ваш поточний ID захищено від випадкового видалення.', 'Ваш текущий ID защищён от случайного удаления.', 'Your current admin ID is protected against accidental lockout.')}
                                                        </small>
                                                    </label>

                                                    <label>
                                                        {l('Запасне посилання Android APK (HTTPS)', 'Запасная ссылка Android APK (HTTPS)', 'Fallback Android APK URL (HTTPS)')}
                                                        <input
                                                            type="url"
                                                            value={settingsDraft.android_fallback_url || ''}
                                                            onChange={(e) => updateDraft('android_fallback_url', e.target.value)}
                                                            placeholder="https://..."
                                                        />
                                                    </label>

                                                    <div className="adm-field-pair">
                                                        <label>
                                                            {l('Оператор даних (/privacy, /terms)', 'Оператор данных (/privacy, /terms)', 'Legal operator (/privacy, /terms)')}
                                                            <input
                                                                value={settingsDraft.legal_operator || ''}
                                                                onChange={(e) => updateDraft('legal_operator', e.target.value)}
                                                                placeholder="GCDEV Studio"
                                                            />
                                                        </label>
                                                        <label>
                                                            {l('Юридичний e-mail', 'Юридический e-mail', 'Legal contact e-mail')}
                                                            <input
                                                                type="email"
                                                                value={settingsDraft.legal_email || ''}
                                                                onChange={(e) => updateDraft('legal_email', e.target.value)}
                                                                placeholder="support@failoria.sbs"
                                                            />
                                                        </label>
                                                    </div>

                                                    <button type="submit" className="btn gold full" disabled={savingSettings}>
                                                        <Save size={16} />
                                                        {l('Зберегти системні налаштування', 'Сохранить системные настройки', 'Save system settings')}
                                                    </button>
                                                </section>

                                                <section className="adm-panel">
                                                    <div className="adm-panel-head">
                                                        <div className="adm-head-title">
                                                            <Server size={17} className="gold-ico" />
                                                            <h3>{l('Діагностика сервера та розділи', 'Диагностика сервера и разделы', 'Server diagnostics & links')}</h3>
                                                        </div>
                                                    </div>
                                                    <div className="adm-diag-box">
                                                        <div>
                                                            <span>APP_URL</span>
                                                            <code>{diag.app_url}</code>
                                                        </div>
                                                        <div>
                                                            <span>DB Driver</span>
                                                            <code>{diag.db_connection}</code>
                                                        </div>
                                                        <div>
                                                            <span>PHP / Laravel</span>
                                                            <code>{diag.php_version} / {diag.laravel_version}</code>
                                                        </div>
                                                        <div>
                                                            <span>Firebase / Discord</span>
                                                            <strong className="cyan-txt">
                                                                {diag.firebase_configured ? 'FB ✓' : 'FB —'} · {diag.discord_configured ? 'DC ✓' : 'DC —'}
                                                            </strong>
                                                        </div>
                                                    </div>
                                                    <div className="adm-links-grid spaced-top">
                                                        {[
                                                            [t.mods, '/mods', data.mod ? t.ready : t.pending],
                                                            [t.wiki, '/wiki', data.wiki + ' skills'],
                                                            [t.developers, '/developers', 'Valkyrie v' + engineVer],
                                                            [t.docs, '/docs', t.ready],
                                                        ].map(([name, url, val]) => (
                                                            <a key={url} className="adm-link-row" href={data.site + url} target="_blank" rel="noreferrer">
                                                                <span>{name}</span>
                                                                <em className="adm-badge cyan">{val}</em>
                                                                <ArrowUpRight size={15} />
                                                            </a>
                                                        ))}
                                                    </div>
                                                </section>
                                            </div>
                                        </div>
                                    </form>
                                </div>
                            )}

                            {tab === 'deploy' && <SiteUpdatePanel user={user} lang={lang} t={t} />}
                        </>
                    )}
                </div>
            </div>

            {/* Mobile Admin Bottom Navigation */}
            <nav className="mobile-tabbar adm-tabbar" aria-label={t.admin}>
                {[
                    { id: 'overview', icon: LayoutDashboard, label: l('Огляд', 'Обзор', 'Overview') },
                    { id: 'releases', icon: Package, label: l('Релізи', 'Релизы', 'Releases') },
                    { id: 'mods', icon: BookOpen, label: l('Моди', 'Моды', 'Mods'), badge: data?.stats?.mods_hidden || 0 },
                    { id: 'integrations', icon: Plug, label: l('Інтеграції', 'Интеграции', 'Integrations') },
                ].map((item) => {
                    const Icon = item.icon;
                    return (
                        <button
                            type="button"
                            key={item.id}
                            className={tab === item.id && !sheetOpen ? 'active' : ''}
                            onClick={() => {
                                setSheetOpen(false);
                                setTab(item.id);
                            }}
                        >
                            <span className="tab-ico">
                                <Icon size={19} />
                                {item.badge > 0 && <em>{item.badge}</em>}
                            </span>
                            <span>{item.label}</span>
                        </button>
                    );
                })}
                <button
                    type="button"
                    className={sheetOpen ? 'active' : ''}
                    onClick={() => setSheetOpen(!sheetOpen)}
                >
                    <span className="tab-ico">
                        <MoreHorizontal size={19} />
                    </span>
                    <span>{l('Ще', 'Ещё', 'More')}</span>
                </button>
            </nav>

            {/* Mobile Admin Quick Sheet */}
            {sheetOpen && (
                <div className="sheet-backdrop" onClick={() => setSheetOpen(false)}>
                    <div
                        className="bottom-sheet"
                        role="dialog"
                        aria-modal="true"
                        aria-label={l('Швидке меню', 'Быстрое меню', 'Quick menu')}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="sheet-handle" />
                        <div className="sheet-head">
                            <strong>{l('Швидке меню · Ще', 'Быстрое меню · Ещё', 'Quick menu · More')}</strong>
                            <button type="button" className="adm-icon-btn" onClick={() => setSheetOpen(false)}>
                                <X size={16} />
                            </button>
                        </div>
                        <div className="sheet-list">
                            {hasPerm('mods') && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setTab('news');
                                        setSheetOpen(false);
                                    }}
                                >
                                    <Newspaper size={17} />
                                    <span>{l('Новини та анонси', 'Новости и анонсы', 'News & updates')}</span>
                                </button>
                            )}
                            {hasPerm('mail') && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setTab('mail');
                                        setSheetOpen(false);
                                    }}
                                >
                                    <Mail size={17} />
                                    <span>{l('Пошта та розсилки', 'Почта и рассылки', 'Mail & broadcasts')}</span>
                                </button>
                            )}
                            {hasPerm('deploy') && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setTab('deploy');
                                        setSheetOpen(false);
                                    }}
                                >
                                    <Rocket size={17} />
                                    <span>{l('Оновлення сайту (Деплой)', 'Обновление сайта (Деплой)', 'Site deploy')}</span>
                                </button>
                            )}
                            {hasPerm('settings') && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setTab('settings');
                                        setSheetOpen(false);
                                    }}
                                >
                                    <Settings size={17} />
                                    <span>{l('Налаштування системи', 'Настройки системы', 'System settings')}</span>
                                </button>
                            )}
                            {hasPerm('users') && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setTab('accounts');
                                        setSheetOpen(false);
                                    }}
                                >
                                    <Users size={17} />
                                    <span>{l('Акаунти і права', 'Аккаунты и права', 'Accounts & roles')}</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    setTab('vep');
                                    setSheetOpen(false);
                                }}
                            >
                                <Radio size={17} />
                                <span>{l('Канал VEP-оновлень і DLC', 'Канал VEP-обновлений и DLC', 'VEP updates & DLC')}</span>
                            </button>
                            {data?.site && (
                                <a href={data.site} target="_blank" rel="noreferrer">
                                    <ArrowUpRight size={17} />
                                    <span>{l('Відкрити failoria.sbs', 'Открыть failoria.sbs', 'Open failoria.sbs')}</span>
                                </a>
                            )}
                            <button type="button" className="danger-row" onClick={account.logout}>
                                <LogOut size={17} />
                                <span>{t.logout} ({user.name})</span>
                            </button>
                        </div>
                        <div className="sheet-health">
                            <span><i className="dot cyan" /> MariaDB · OK</span>
                            <span><i className={'dot ' + (diag.firebase_configured ? 'cyan' : 'gold')} /> Firebase</span>
                            <span><i className="dot gold" /> v{engineVer}</span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
