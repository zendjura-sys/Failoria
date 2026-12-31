import { useEffect, useState } from 'react';
import {
    ArrowUpRight,
    BookOpen,
    Check,
    Cpu,
    Eye,
    EyeOff,
    LayoutDashboard,
    LogOut,
    MoreHorizontal,
    Package,
    Radio,
    Search,
    Settings,
    Shield,
    Users,
    X,
} from 'lucide-react';
import { ReleaseEditor } from './releases';

const pick = (lang) => (uk, ru, en) => [uk, ru, en][lang];

export function Admin({ account, t, lang, changeLang }) {
    const l = pick(lang);
    const user = account.user;
    const [result, setResult] = useState(null);
    const [tab, setTab] = useState('releases');
    const [query, setQuery] = useState('');
    const [sheetOpen, setSheetOpen] = useState(false);
    const [modFilter, setModFilter] = useState('all');
    const [modBusy, setModBusy] = useState('');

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
            if (!signal?.aborted) setResult({ user, data });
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

    const navItems = [
        { id: 'overview', icon: LayoutDashboard, label: l('Огляд', 'Обзор', 'Overview') },
        { id: 'releases', icon: Package, label: l('Релізи та збірки', 'Релизы и сборки', 'Releases & builds') },
        {
            id: 'mods',
            icon: BookOpen,
            label: l('Бібліотека модів', 'Библиотека модов', 'Mod library'),
            badge: data ? (data.stats?.mods_active ?? 0) + (data.stats?.mods_hidden ?? 0) : 0,
        },
        { id: 'accounts', icon: Users, label: l('Акаунти і пристрої', 'Аккаунты и устройства', 'Accounts & devices') },
        { id: 'vep', icon: Radio, label: l('Канал VEP і DLC', 'Канал VEP и DLC', 'VEP & DLC channel') },
        { id: 'settings', icon: Settings, label: l('Налаштування', 'Настройки', 'Settings') },
    ];

    const filteredMods = (data?.mods || []).filter((m) => {
        if (modFilter === 'active' && !m.listed) return false;
        if (modFilter === 'hidden' && m.listed) return false;
        const q = query.trim().toLowerCase();
        return !q || [m.name, m.slug, m.author].join(' ').toLowerCase().includes(q);
    });

    const gameVer = data?.release?.version || '0.22';
    const engineVer = data?.release?.engine_version || '1.0.0';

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

    return (
        <div className="adm-shell">
            {/* Desktop Left Sidebar */}
            <aside className="adm-sidebar">
                <div className="adm-side-top">
                    <div className="adm-brand-row">
                        <img src="/art/logo.webp" alt="Failoria" className="adm-logo" />
                        <span className="adm-badge cyan">ADMIN</span>
                    </div>
                    <div className="adm-host">admin.failoria.sbs</div>
                </div>

                <nav className="adm-nav" aria-label={t.admin}>
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        return (
                            <button
                                type="button"
                                key={item.id}
                                className={'adm-nav-item ' + (tab === item.id ? 'active' : '')}
                                onClick={() => setTab(item.id)}
                            >
                                <Icon size={17} />
                                <span>{item.label}</span>
                                {item.badge > 0 && <em className="adm-nav-badge">{item.badge}</em>}
                            </button>
                        );
                    })}
                </nav>

                <div className="adm-side-foot">
                    <div className="adm-health">
                        <span><i className="dot cyan" /> MariaDB · OK</span>
                        <span><i className="dot cyan" /> API · OK</span>
                        <span><i className="dot gold" /> Valkyrie v{engineVer}</span>
                    </div>
                    <div className="adm-user-row">
                        <span className="adm-user-name">
                            <Shield size={14} /> {user.name} #{user.id}
                        </span>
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

                            {/* Accounts & Devices Info */}
                            {tab === 'accounts' && (
                                <section className="adm-panel">
                                    <div className="adm-panel-head">
                                        <h3>{l('Акаунти MariaDB та ігрові пристрої', 'Аккаунты MariaDB и игровые устройства', 'MariaDB accounts & game devices')}</h3>
                                    </div>
                                    <div className="adm-info-grid">
                                        <div className="adm-info-tile">
                                            <span>{l('Усього користувачів', 'Всего пользователей', 'Total users')}</span>
                                            <strong>{data.stats?.users ?? 0}</strong>
                                            <p>{l('Авторизація за паролем та Discord OAuth2 (Sanctum 24 год).', 'Вход по паролю и Discord OAuth2 (Sanctum 24 ч).', 'Password & Discord OAuth2 login (24h Sanctum tokens).')}</p>
                                        </div>
                                        <div className="adm-info-tile">
                                            <span>{l('Активні сесії лаунчера', 'Активные сессии лаунчера', 'Active launcher sessions')}</span>
                                            <strong>{data.stats?.devices ?? 0}</strong>
                                            <p>{l('Токени пристроїв Valkyrie чинні 30 днів; користувач може відкликати їх у профілі.', 'Токены устройств Valkyrie действуют 30 дней; пользователь может отозвать их в профиле.', 'Valkyrie device tokens last 30 days and can be revoked from /account.')}</p>
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* VEP & DLC Channel */}
                            {tab === 'vep' && (
                                <section className="adm-panel">
                                    <div className="adm-panel-head">
                                        <h3>{l('Канал VEP-оновлень і права DLC', 'Канал VEP-обновлений и права DLC', 'VEP updates & DLC grants')}</h3>
                                    </div>
                                    <div className="adm-info-grid">
                                        <div className="adm-info-tile">
                                            <span>{l('Активні права DLC (dlc_grants)', 'Активные права DLC (dlc_grants)', 'Active DLC grants')}</span>
                                            <strong>{data.stats?.dlc_grants ?? 0}</strong>
                                            <p>{l('Видача та відкликання виконуються через CLI: php artisan failoria:dlc <user_id> <slug> [--revoke]', 'Выдача и отзыв выполняются через CLI: php artisan failoria:dlc <user_id> <slug> [--revoke]', 'Manage grants via CLI: php artisan failoria:dlc <user_id> <slug> [--revoke]')}</p>
                                        </div>
                                        <div className="adm-info-tile">
                                            <span><Cpu size={15} /> {l('Пакети VEP1 / Ed25519', 'Пакеты VEP1 / Ed25519', 'VEP1 / Ed25519 packages')}</span>
                                            <strong>v{engineVer}</strong>
                                            <p>{l('Приватні пакети модів (до 256 МіБ) зберігаються у storage/app/private/mods і віддаються за SHA-256.', 'Приватные пакеты модов (до 256 МиБ) хранятся в storage/app/private/mods и выдаются по SHA-256.', 'Private mod packs (up to 256 MiB) live in storage/app/private/mods and stream by SHA-256.')}</p>
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* Settings & Portal Links */}
                            {tab === 'settings' && (
                                <section className="adm-panel">
                                    <div className="adm-panel-head">
                                        <h3>{l('Розділи порталу та діагностика', 'Разделы портала и диагностика', 'Portal links & diagnostics')}</h3>
                                    </div>
                                    <div className="adm-links-grid">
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
                            )}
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
                    { id: 'accounts', icon: Users, label: l('Акаунти', 'Аккаунты', 'Users') },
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
                            <button
                                type="button"
                                onClick={() => {
                                    setTab('settings');
                                    setSheetOpen(false);
                                }}
                            >
                                <Settings size={17} />
                                <span>{l('Налаштування порталу', 'Настройки портала', 'Portal settings')}</span>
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
                            <span><i className="dot cyan" /> API · OK</span>
                            <span><i className="dot gold" /> v{engineVer}</span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
