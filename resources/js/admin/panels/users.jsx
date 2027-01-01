import { useEffect, useState } from 'react';
import { Download, LogOut, Search } from 'lucide-react';
import { download, request } from '../../shared/api';
import { Face } from '../../site/core';
import { Empty, Field, Loading, Tag, siteUrl, useAct, useAdmin, useData, when, Dialog } from '../kit';
import { permissions, roles } from '../words';

function Access({ person, lists, onSaved }) {
    const { l } = useAdmin();
    const [act, busy] = useAct();
    const [role, setRole] = useState(person.role);
    const [extra, setExtra] = useState(person.custom_permissions);
    const base = lists.roles[role] || [];
    if (person.is_creator) return <p className="note">{l('Творець має всі права. Зняти їх не можна.', 'У создателя все права. Снять их нельзя.', 'The creator has every permission and cannot be demoted.')}</p>;
    const save = async () => {
        if (await act(() => request(`/users/${person.id}/access`, 'PUT', { role, permissions: extra }), l('Права збережено', 'Права сохранены', 'Permissions saved'))) onSaved();
    };
    return (
        <>
            <Field label={l('Роль', 'Роль', 'Role')}>
                <select value={role} onChange={(e) => setRole(e.target.value)}>{Object.keys(lists.roles).map((r) => <option key={r} value={r}>{l(roles[r])}</option>)}</select>
            </Field>
            {role !== 'player' && role !== 'creator' && (
                <fieldset className="checks">
                    <legend>{l('Що можна робити', 'Что можно делать', 'What they can do')}</legend>
                    {lists.permissions.map((p) => (
                        <label key={p}><input type="checkbox" disabled={base.includes(p)} checked={base.includes(p) || extra.includes(p)} onChange={(e) => setExtra(e.target.checked ? [...extra, p] : extra.filter((x) => x !== p))} />{l(permissions[p])}</label>
                    ))}
                </fieldset>
            )}
            <button type="button" className="btn main" disabled={busy} onClick={save}>{l('Зберегти права', 'Сохранить права', 'Save permissions')}</button>
        </>
    );
}

function Card({ id, row, lists, reload }) {
    const { l, lang, can, go } = useAdmin();
    const [p, set, retry] = useData('/users/' + id);
    const [act, busy] = useAct();
    const [note, setNote] = useState(null);
    const [reason, setReason] = useState('');
    const [ban, askBan] = useState(false);
    if (!p) return <Loading data={p} retry={retry} />;
    const put = async (data, done) => {
        const next = await act(() => request('/users/' + id, 'PUT', data), done);
        if (next) {
            set(next);
            reload();
        }
        return next;
    };
    return (
        <div className="person">
            <div className="person-head">
                <Face avatar={p.avatar} name={p.name} />
                <div><strong>{p.name}</strong><small>№ {p.id} · {p.login || '—'} · {p.email || l('без пошти', 'без почты', 'no email')}</small></div>
                <Tag tone={p.role !== 'player' ? 'blue' : ''}>{l(roles[p.role] || roles.player)}</Tag>
                {p.banned_at && <Tag tone="red">{l('Заблоковано', 'Заблокирован', 'Banned')}</Tag>}
            </div>
            <dl className="facts">
                <dt>{l('З нами від', 'С нами с', 'Joined')}</dt><dd>{when(p.created_at, lang, false)}</dd>
                <dt>{l('Останній вхід', 'Последний вход', 'Last sign-in')}</dt><dd>{when(p.last_login, lang)}</dd>
                <dt>{l('Вхід через', 'Вход через', 'Sign-in methods')}</dt><dd>{[p.login && l('пароль', 'пароль', 'password'), p.discord && 'Discord', p.firebase && 'Google'].filter(Boolean).join(', ')}</dd>
                <dt>{l('Пристроїв із грою', 'Устройств с игрой', 'Devices with the game')}</dt><dd>{p.devices}</dd>
                <dt>{l('Модів у бібліотеці', 'Модов в библиотеке', 'Mods in library')}</dt><dd>{p.library.length}</dd>
                <dt>{l('Доповнення', 'Дополнения', 'DLC')}</dt><dd>{p.dlc.join(', ') || '—'}</dd>
                {p.banned_at && <><dt>{l('Причина блокування', 'Причина блокировки', 'Ban reason')}</dt><dd>{p.ban_reason || '—'}</dd></>}
            </dl>
            {p.saves.length > 0 && <section><h3>{l('Збереження', 'Сохранения', 'Saves')}</h3><ul className="lines">{p.saves.map((s) => <li key={s.profile_slot + s.slot_key}><span>{s.chapter || s.slot_key}</span><small>{s.progress_pct}% · {Math.round(s.playtime_sec / 60)} {l('хв', 'мин', 'min')} · {when(s.updated_at, lang)}</small></li>)}</ul></section>}
            {p.mods.length > 0 && <section><h3>{l('Свої моди', 'Свои моды', 'Published mods')}</h3><ul className="lines">{p.mods.map((m) => <li key={m.slug}><a href={siteUrl('/mods/' + m.slug)} target="_blank" rel="noreferrer">{m.slug}</a>{!m.listed && <small>{l('приховано', 'скрыт', 'hidden')}</small>}</li>)}</ul></section>}
            {p.tickets.length > 0 && <section><h3>{l('Звернення', 'Обращения', 'Requests')}</h3><ul className="lines">{p.tickets.map((t) => <li key={t.id}><button type="button" className="link" disabled={!can('support')} onClick={() => go('support/' + t.id)}>{t.title}</button></li>)}</ul></section>}
            <section>
                <Field label={l('Нотатка для команди', 'Заметка для команды', 'Team note')} hint={l('Гравець її не бачить', 'Игрок её не видит', 'The player cannot see it')}>
                    <textarea rows={3} maxLength={4000} value={note ?? p.note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                <button type="button" className="btn" disabled={busy || note === null || note === p.note} onClick={() => put({ note }, l('Нотатку збережено', 'Заметка сохранена', 'Note saved'))}>{l('Зберегти нотатку', 'Сохранить заметку', 'Save note')}</button>
            </section>
            {can('roles') && lists && <section><h3>{l('Права', 'Права', 'Permissions')}</h3><Access key={JSON.stringify([row?.role, row?.custom_permissions])} person={row || { ...p, custom_permissions: [] }} lists={lists} onSaved={() => { retry(); reload(); }} /></section>}
            <section className="row">
                {p.devices > 0 && <button type="button" className="btn" disabled={busy} onClick={async () => { await act(() => request(`/users/${id}/devices`, 'DELETE'), l('Пристрої відключено', 'Устройства отключены', 'Devices signed out')); retry(); }}><LogOut size={16} />{l('Відключити пристрої', 'Отключить устройства', 'Sign out devices')}</button>}
                {p.role !== 'creator' && (p.banned_at
                    ? <button type="button" className="btn" disabled={busy} onClick={() => put({ banned: false }, l('Розблоковано', 'Разблокирован', 'Unbanned'))}>{l('Розблокувати', 'Разблокировать', 'Unban')}</button>
                    : !ban && <button type="button" className="btn danger" onClick={() => askBan(true)}>{l('Заблокувати', 'Заблокировать', 'Ban')}</button>)}
            </section>
            {ban && !p.banned_at && (
                <section className="confirm">
                    <Field label={l('Чому блокуємо', 'Почему блокируем', 'Reason')} hint={l('Гравець не зможе ввійти на сайт і в гру. Моди й збереження лишаться.', 'Игрок не сможет войти на сайт и в игру. Моды и сохранения останутся.', 'They will not be able to sign in. Mods and saves stay.')}>
                        <input value={reason} maxLength={240} onChange={(e) => setReason(e.target.value)} />
                    </Field>
                    <div className="row">
                        <button type="button" className="btn danger" disabled={busy} onClick={async () => (await put({ banned: true, ban_reason: reason }, l('Заблоковано', 'Заблокирован', 'Banned'))) && askBan(false)}>{l('Так, заблокувати', 'Да, заблокировать', 'Ban this player')}</button>
                        <button type="button" className="btn" onClick={() => askBan(false)}>{l('Скасувати', 'Отмена', 'Cancel')}</button>
                    </div>
                </section>
            )}
        </div>
    );
}

export default function Users({ arg }) {
    const { l, lang, go } = useAdmin();
    const [typed, setTyped] = useState('');
    const [q, setQ] = useState('');
    const [role, setRole] = useState('');
    const [data, , retry] = useData(`/users?q=${encodeURIComponent(q)}&role=${role}`);
    const [act] = useAct();
    useEffect(() => {
        const t = setTimeout(() => setQ(typed), 300);
        return () => clearTimeout(t);
    }, [typed]);
    const row = data?.users.find((u) => String(u.id) === arg);
    return (
        <>
            <header className="title">
                <h1>{l('Гравці', 'Игроки', 'Players')}</h1>
                <button type="button" className="btn" onClick={() => act(() => download('/export/users', 'failoria-users.csv'))}><Download size={16} />CSV</button>
            </header>
            <div className="filters">
                <label className="search"><Search size={17} /><input type="search" aria-label={l('Пошук гравців', 'Поиск игроков', 'Search players')} placeholder={l('Ім’я, логін, пошта або номер', 'Имя, логин, почта или номер', 'Name, login, email or ID')} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
                <select aria-label={l('Роль', 'Роль', 'Role')} value={role} onChange={(e) => setRole(e.target.value)}><option value="">{l('Усі ролі', 'Все роли', 'All roles')}</option>{Object.keys(roles).map((r) => <option key={r} value={r}>{l(roles[r])}</option>)}</select>
            </div>
            {!data ? <Loading data={data} retry={retry} /> : !data.users.length ? <Empty>{l('Нікого не знайшли.', 'Никого не нашли.', 'Nobody found.')}</Empty> : (
                <div className="table">
                    <table>
                        <thead><tr><th>{l('Гравець', 'Игрок', 'Player')}</th><th>{l('Пошта', 'Почта', 'Email')}</th><th>{l('Роль', 'Роль', 'Role')}</th><th className="num">{l('Моди', 'Моды', 'Mods')}</th><th className="num">{l('Пристрої', 'Устройства', 'Devices')}</th><th>{l('З нами від', 'С нами с', 'Joined')}</th></tr></thead>
                        <tbody>
                            {data.users.map((u) => (
                                <tr key={u.id}>
                                    <td><button type="button" className="who" onClick={() => go('users/' + u.id)}><Face avatar={u.avatar} name={u.name} /><span><strong>{u.name}</strong><small>№ {u.id}{u.login && ' · ' + u.login}</small></span></button></td>
                                    <td>{u.email || '—'}</td>
                                    <td>{u.banned ? <Tag tone="red">{l('Заблоковано', 'Заблокирован', 'Banned')}</Tag> : u.role === 'player' ? l(roles.player) : <Tag tone="blue">{l(roles[u.role] || [u.role, u.role, u.role])}</Tag>}</td>
                                    <td className="num">{u.mods || '—'}</td><td className="num">{u.devices || '—'}</td><td>{when(u.created_at, lang, false)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {data?.users.length === 200 && <p className="note">{l('Показано перші 200. Решту знайде пошук.', 'Показаны первые 200. Остальных найдёт поиск.', 'Showing the first 200. Use search for the rest.')}</p>}
            <Dialog wide open={Boolean(arg)} onClose={() => go('users')} title={l('Картка гравця', 'Карточка игрока', 'Player card')}>{arg && <Card key={arg} id={arg} row={row} lists={data} reload={retry} />}</Dialog>
        </>
    );
}
