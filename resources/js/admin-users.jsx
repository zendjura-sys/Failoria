import { useEffect, useState } from 'react';
import {
    Check,
    Crown,
    History,
    KeyRound,
    Laptop,
    Mail,
    RefreshCw,
    Search,
    Shield,
    ShieldCheck,
    Users,
    X,
} from 'lucide-react';

const pick = (lang) => (uk, ru, en) => [uk, ru, en][lang];

export const roleLabels = (lang) => {
    const l = pick(lang);
    return {
        creator: l('Творець', 'Создатель', 'Creator'),
        admin: l('Адміністратор', 'Администратор', 'Admin'),
        developer: l('Розробник', 'Разработчик', 'Developer'),
        moderator: l('Модератор', 'Модератор', 'Moderator'),
        player: l('Гравець', 'Игрок', 'Player'),
    };
};

const permLabels = (lang) => {
    const l = pick(lang);
    return {
        overview: l('Огляд і журнал', 'Обзор и журнал', 'Overview & audit'),
        releases: l('Релізи та збірки', 'Релизы и сборки', 'Releases & builds'),
        mods: l('Модерація модів', 'Модерация модов', 'Mod moderation'),
        users: l('Перегляд акаунтів', 'Просмотр аккаунтов', 'View accounts'),
        mail: l('Пошта та розсилки', 'Почта и рассылки', 'Mail & broadcasts'),
        integrations: l('Інтеграції (FB/DC)', 'Интеграции (FB/DC)', 'Integrations'),
        settings: l('Налаштування системи', 'Настройки системы', 'System settings'),
        deploy: l('Оновлення сайту', 'Обновление сайта', 'Site deploy'),
        roles: l('Керування правами', 'Управление правами', 'Manage roles'),
    };
};

export function AdminUsersPanel({ user, access, lang, t }) {
    const l = pick(lang);
    const rolesText = roleLabels(lang);
    const permsText = permLabels(lang);
    const canEditRoles = Boolean(access?.is_creator || access?.permissions?.includes('roles'));

    const [users, setUsers] = useState([]);
    const [rolePresets, setRolePresets] = useState({});
    const [allPerms, setAllPerms] = useState([]);
    const [audit, setAudit] = useState([]);
    const [search, setSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [loading, setLoading] = useState(true);
    const [msg, setMsg] = useState('');
    const [err, setErr] = useState('');

    // Modal state
    const [editing, setEditing] = useState(null);
    const [draftRole, setDraftRole] = useState('player');
    const [draftPerms, setDraftPerms] = useState([]);
    const [saving, setSaving] = useState(false);

    async function load() {
        setLoading(true);
        setErr('');
        try {
            const token = await user.getIdToken();
            const headers = { Accept: 'application/json', Authorization: 'Bearer ' + token };
            const [uRes, aRes] = await Promise.all([
                fetch('/users', { headers, cache: 'no-store' }),
                fetch('/audit', { headers, cache: 'no-store' }),
            ]);
            if (uRes.ok) {
                const uData = await uRes.json();
                setUsers(uData.users || []);
                setRolePresets(uData.roles || {});
                setAllPerms(uData.permissions || []);
            }
            if (aRes.ok) {
                const aData = await aRes.json();
                setAudit(aData.logs || []);
            }
        } catch {
            setErr(t.error);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        if (user) load();
    }, [user]);

    function openEditor(u) {
        setEditing(u);
        setDraftRole(u.role || 'player');
        setDraftPerms(u.permissions || []);
        setMsg('');
        setErr('');
    }

    function selectRolePreset(role) {
        setDraftRole(role);
        setDraftPerms(rolePresets[role] || []);
    }

    function togglePerm(p) {
        setDraftPerms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
    }

    async function saveAccess(e) {
        e.preventDefault();
        if (!editing || saving) return;
        setSaving(true);
        setErr('');
        setMsg('');
        try {
            const token = await user.getIdToken();
            const res = await fetch('/users/' + editing.id + '/access', {
                method: 'PUT',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')?.content || '',
                },
                body: JSON.stringify({ role: draftRole, permissions: draftPerms }),
            });
            const payload = await res.json().catch(() => null);
            if (!res.ok) throw new Error(payload?.message || String(res.status));
            setMsg(
                l(
                    `Права для UID #${editing.id} (${editing.name}) оновлено.`,
                    `Права для UID #${editing.id} (${editing.name}) обновлены.`,
                    `Access rights updated for UID #${editing.id} (${editing.name}).`,
                ),
            );
            setEditing(null);
            await load();
        } catch (ex) {
            setErr(ex?.message || t.error);
        } finally {
            setSaving(false);
        }
    }

    async function revokeUserDevices(u) {
        setErr('');
        setMsg('');
        try {
            const token = await user.getIdToken();
            const res = await fetch('/users/' + u.id + '/devices', {
                method: 'DELETE',
                headers: {
                    Accept: 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')?.content || '',
                },
            });
            if (res.ok) {
                setMsg(l(`Пристрої UID #${u.id} відкликано.`, `Устройства UID #${u.id} отозваны.`, `Devices revoked for UID #${u.id}.`));
                await load();
            }
        } catch {
            setErr(t.error);
        }
    }

    const filtered = users.filter((u) => {
        if (roleFilter !== 'all' && u.role !== roleFilter) return false;
        const q = search.trim().toLowerCase();
        return !q || [String(u.id), u.name, u.login || '', u.email || ''].join(' ').toLowerCase().includes(q);
    });

    const staffCount = users.filter((u) => u.role !== 'player').length;
    const emailCount = users.filter((u) => u.email).length;

    return (
        <div className="adm-stack">
            {msg && (
                <div className="status-msg" role="status">
                    {msg}
                </div>
            )}
            {err && (
                <div className="status-msg error" role="alert">
                    {err}
                </div>
            )}

            {/* Quick Summary */}
            <div className="adm-kpi-row">
                <div className="adm-kpi">
                    <div className="adm-kpi-top">
                        <span>{l('Усього акаунтів', 'Всего аккаунтов', 'Total accounts')}</span>
                        <Users size={16} className="cyan-ico" />
                    </div>
                    <strong>{users.length}</strong>
                    <small>{l('У базі MariaDB', 'В базе MariaDB', 'In MariaDB')}</small>
                </div>
                <div className="adm-kpi">
                    <div className="adm-kpi-top">
                        <span>{l('Команда / Права', 'Команда / Права', 'Staff & roles')}</span>
                        <Crown size={16} className="gold-ico" />
                    </div>
                    <strong>{staffCount}</strong>
                    <small>UID #1 Monsory · {rolesText.creator}</small>
                </div>
                <div className="adm-kpi">
                    <div className="adm-kpi-top">
                        <span>{l('З електронною поштою', 'С электронной почтой', 'With e-mail')}</span>
                        <Mail size={16} className="cyan-ico" />
                    </div>
                    <strong>{emailCount}</strong>
                    <small>{l('Доступно для розсилок', 'Доступно для рассылок', 'Reachable by mail')}</small>
                </div>
                <div className="adm-kpi">
                    <div className="adm-kpi-top">
                        <span>{l('Подій у журналі', 'Событий в журнале', 'Audit events')}</span>
                        <History size={16} className="gold-ico" />
                    </div>
                    <strong>{audit.length}</strong>
                    <small>{l('Останні дії адмінки', 'Последние действия админки', 'Recent admin actions')}</small>
                </div>
            </div>

            {/* Users & Access Table */}
            <section className="adm-panel">
                <div className="adm-panel-head">
                    <div className="adm-head-title">
                        <ShieldCheck size={18} className="gold-ico" />
                        <h3>{l('Акаунти та права доступу', 'Аккаунты и права доступа', 'Accounts & access control')}</h3>
                    </div>
                    <div className="adm-deploy-badges">
                        <label className="adm-search compact">
                            <Search size={14} />
                            <input
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={l('UID, нік, логін або e-mail…', 'UID, ник, логин или e-mail…', 'UID, name, login, or email…')}
                            />
                        </label>
                        <button type="button" className="btn outline xs" onClick={load} disabled={loading}>
                            <RefreshCw size={13} />
                        </button>
                    </div>
                </div>

                <div className="adm-filter-chips spaced-bottom">
                    {['all', 'creator', 'admin', 'developer', 'moderator', 'player'].map((r) => (
                        <button
                            key={r}
                            type="button"
                            className={roleFilter === r ? 'active' : ''}
                            onClick={() => setRoleFilter(r)}
                        >
                            {r === 'all' ? l('Усі', 'Все', 'All') : rolesText[r]}
                        </button>
                    ))}
                </div>

                <div className="adm-table-wrap">
                    <table className="adm-table">
                        <thead>
                            <tr>
                                <th>UID</th>
                                <th>{l('Користувач', 'Пользователь', 'User')}</th>
                                <th>E-mail</th>
                                <th>{l('Роль і права', 'Роль и права', 'Role & access')}</th>
                                <th>{l('Прив’язки / ПК', 'Привязки / ПК', 'Links / Devices')}</th>
                                <th>{l('Дії', 'Действия', 'Actions')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.map((u) => (
                                <tr key={u.id}>
                                    <td>
                                        <code>#{u.id}</code>
                                    </td>
                                    <td>
                                        <strong>
                                            {u.is_creator && <Crown size={13} className="gold-ico inline-ico" />} {u.name}
                                        </strong>
                                        {u.login && <div className="adm-sub-txt">@{u.login}</div>}
                                    </td>
                                    <td>
                                        {u.email ? (
                                            <div>
                                                <code>{u.email}</code>
                                                <div className="adm-sub-txt">
                                                    {u.marketing_opt_in
                                                        ? l('Підписаний на розсилку', 'Подписан на рассылку', 'Subscribed')
                                                        : l('Відписаний', 'Отписан', 'Unsubscribed')}
                                                </div>
                                            </div>
                                        ) : (
                                            <span className="adm-sub-txt">—</span>
                                        )}
                                    </td>
                                    <td>
                                        <span
                                            className={
                                                'adm-badge ' +
                                                (u.role === 'creator'
                                                    ? 'gold'
                                                    : u.role === 'admin'
                                                      ? 'cyan'
                                                      : u.role === 'player'
                                                        ? 'muted'
                                                        : 'gold')
                                            }
                                        >
                                            {rolesText[u.role] || u.role}
                                        </span>
                                        {u.role !== 'player' && (
                                            <div className="adm-sub-txt">
                                                {u.permissions.length} {l('дозволів', 'прав', 'perms')}
                                            </div>
                                        )}
                                    </td>
                                    <td>
                                        <div className="adm-deploy-badges">
                                            {u.discord && <span className="adm-badge cyan">DC</span>}
                                            {u.firebase && <span className="adm-badge gold">FB</span>}
                                            {u.devices > 0 && (
                                                <span className="adm-badge muted">
                                                    <Laptop size={11} /> {u.devices}
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td>
                                        <div className="adm-deploy-badges">
                                            {canEditRoles && (
                                                <button
                                                    type="button"
                                                    className="btn outline xs"
                                                    onClick={() => openEditor(u)}
                                                >
                                                    <KeyRound size={12} />
                                                    {l('Права', 'Права', 'Access')}
                                                </button>
                                            )}
                                            {u.devices > 0 && (
                                                <button
                                                    type="button"
                                                    className="btn danger-outline xs"
                                                    onClick={() => revokeUserDevices(u)}
                                                    title={l('Відкликати ігрові пристрої', 'Отозвать игровые устройства', 'Revoke game devices')}
                                                >
                                                    <Laptop size={12} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {!filtered.length && (
                                <tr>
                                    <td colSpan={6} className="adm-empty-cell">
                                        {loading ? t.check : l('Акаунтів не знайдено', 'Аккаунтов не найдено', 'No accounts match')}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* Audit Log */}
            <section className="adm-panel">
                <div className="adm-panel-head">
                    <div className="adm-head-title">
                        <History size={17} className="cyan-ico" />
                        <h3>{l('Журнал дій адміністрації', 'Журнал действий администрации', 'Admin audit log')}</h3>
                    </div>
                </div>
                {audit.length === 0 ? (
                    <p className="muted-copy small">
                        {l('Записів аудиту ще немає.', 'Записей аудита пока нет.', 'No audit entries yet.')}
                    </p>
                ) : (
                    <div className="adm-table-wrap">
                        <table className="adm-table">
                            <thead>
                                <tr>
                                    <th>{l('Хто', 'Кто', 'Actor')}</th>
                                    <th>{l('Дія', 'Действие', 'Action')}</th>
                                    <th>{l('Об’єкт', 'Объект', 'Target')}</th>
                                    <th>{l('Час', 'Время', 'Time')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {audit.slice(0, 25).map((item) => (
                                    <tr key={item.id}>
                                        <td>
                                            <strong>{item.actor_name}</strong>
                                        </td>
                                        <td>
                                            <code>{item.action}</code>
                                        </td>
                                        <td>{item.target || '—'}</td>
                                        <td>{(item.created_at || '').slice(0, 19)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {/* Role & Granular Permissions Modal */}
            {editing && (
                <div className="sheet-backdrop center" onClick={() => !saving && setEditing(null)}>
                    <form
                        className="adm-confirm-modal adm-panel adm-form"
                        onClick={(e) => e.stopPropagation()}
                        onSubmit={saveAccess}
                    >
                        <div className="adm-panel-head">
                            <div className="adm-head-title">
                                {editing.is_creator ? (
                                    <Crown size={18} className="gold-ico" />
                                ) : (
                                    <Shield size={18} className="cyan-ico" />
                                )}
                                <h3>
                                    {l('Права доступу', 'Права доступа', 'Access rights')} · #{editing.id} {editing.name}
                                </h3>
                            </div>
                            <button type="button" className="adm-icon-btn" onClick={() => setEditing(null)}>
                                <X size={16} />
                            </button>
                        </div>

                        {editing.is_creator ? (
                            <div className="adm-setup-box">
                                <div className="adm-setup-head">
                                    <Crown size={16} className="gold-ico" />
                                    <strong>{l('Захищений статус Творця (UID #1 Monsory)', 'Защищённый статус Создателя (UID #1 Monsory)', 'Protected Creator status (UID #1 Monsory)')}</strong>
                                </div>
                                <p className="muted-copy small">
                                    {l(
                                        'Обліковий запис Творця має повний необмежений доступ до всіх розділів, налаштувань, розсилок і деплою. Зняти або обмежити ці права неможливо.',
                                        'Аккаунт Создателя имеет полный неограниченный доступ ко всем разделам, настройкам, рассылкам и деплою. Снять или ограничить эти права невозможно.',
                                        'The Creator account holds permanent unrestricted access to all sections, settings, broadcasts, and deploys. It cannot be demoted.',
                                    )}
                                </p>
                            </div>
                        ) : (
                            <>
                                <label>
                                    {l('Базова роль', 'Базовая роль', 'Base role')}
                                    <select value={draftRole} onChange={(e) => selectRolePreset(e.target.value)}>
                                        {access?.is_creator && <option value="creator">{rolesText.creator}</option>}
                                        {access?.is_creator && <option value="admin">{rolesText.admin}</option>}
                                        <option value="developer">{rolesText.developer}</option>
                                        <option value="moderator">{rolesText.moderator}</option>
                                        <option value="player">{rolesText.player}</option>
                                    </select>
                                </label>

                                {draftRole !== 'player' && draftRole !== 'creator' && (
                                    <div>
                                        <span className="field-label">
                                            {l('Детальні дозволи розділів', 'Детальные разрешения разделов', 'Granular section permissions')}
                                        </span>
                                        <div className="adm-perm-grid">
                                            {allPerms.map((p) => {
                                                const active = draftPerms.includes(p);
                                                return (
                                                    <button
                                                        type="button"
                                                        key={p}
                                                        className={'adm-perm-chip ' + (active ? 'active' : '')}
                                                        onClick={() => togglePerm(p)}
                                                    >
                                                        {active ? <Check size={13} /> : <KeyRound size={12} />}
                                                        <span>{permsText[p] || p}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                <div className="adm-modal-actions">
                                    <button type="button" className="btn outline sm" onClick={() => setEditing(null)}>
                                        {l('Скасувати', 'Отмена', 'Cancel')}
                                    </button>
                                    <button type="submit" className="btn gold sm" disabled={saving}>
                                        <Check size={15} />
                                        {l('Зберегти права', 'Сохранить права', 'Save access')}
                                    </button>
                                </div>
                            </>
                        )}
                    </form>
                </div>
            )}
        </div>
    );
}
