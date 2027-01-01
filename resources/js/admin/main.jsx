import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, ArrowUpRight, Download, Flag, Gauge, Image, LifeBuoy, LogOut, Mail, Menu, Moon, Newspaper, Package, Plug, Puzzle, Rocket, ScrollText, Search, Settings, Sun, Text, Users, Gift } from 'lucide-react';
import { useAccount } from '../shared/account';
import { languages, request, store, stored } from '../shared/api';
import { Face } from '../site/core';
import { Admin, Loading, siteUrl } from './kit';

const view = (load, name = 'default') => lazy(() => load().then((m) => ({ default: m[name] })));
const mods = () => import('./panels/mods');
const news = () => import('./panels/news');
const releases = () => import('./panels/releases');
const settings = () => import('./panels/settings');
/* [адреса, права, назва, значок, панель, лічильник] */
const menu = [
    [null, [
        ['home', 'overview', ['Огляд', 'Обзор', 'Overview'], Gauge, view(() => import('./panels/dashboard'))],
        ['support', 'support', ['Звернення', 'Обращения', 'Requests'], LifeBuoy, view(() => import('./panels/support')), 'tickets'],
        ['moderation', 'mods', ['Скарги', 'Жалобы', 'Reports'], Flag, view(mods, 'Moderation'), 'reports'],
    ]],
    [['Спільнота', 'Сообщество', 'Community'], [
        ['users', 'users', ['Гравці', 'Игроки', 'Players'], Users, view(() => import('./panels/users'))],
        ['mods', 'mods', ['Моди', 'Моды', 'Mods'], Puzzle, view(mods)],
        ['mail', 'mail', ['Розсилки', 'Рассылки', 'Mailing'], Mail, view(() => import('./panels/mail'))],
    ]],
    [['Сайт', 'Сайт', 'Website'], [
        ['news', 'content|mods', ['Новини', 'Новости', 'News'], Newspaper, view(news)],
        ['content', 'content', ['Тексти', 'Тексты', 'Texts'], Text, view(() => import('./panels/content'))],
        ['media', 'content', ['Картинки', 'Картинки', 'Images'], Image, view(news, 'Media')],
    ]],
    [['Гра', 'Игра', 'Game'], [
        ['releases', 'releases', ['Збірки', 'Сборки', 'Builds'], Package, view(releases)],
        ['content-update', 'releases', ['Оновлення гри', 'Обновление игры', 'Game update'], Download, view(() => import('./panels/content-update'))],
        ['dlc', 'releases', ['Доповнення', 'Дополнения', 'DLC'], Gift, view(releases, 'Dlc')],
    ]],
    [['Керування', 'Управление', 'System'], [
        ['settings', 'settings', ['Налаштування', 'Настройки', 'Settings'], Settings, view(settings)],
        ['integrations', 'integrations', ['Підключення', 'Подключения', 'Integrations'], Plug, view(settings, 'Integrations')],
        ['update', 'deploy', ['Оновлення сайту', 'Обновление сайта', 'Site update'], Rocket, view(() => import('./panels/update'))],
        ['system', 'settings', ['Стан сервера', 'Состояние сервера', 'Server health'], Activity, view(settings, 'System')],
        ['audit', 'overview', ['Журнал дій', 'Журнал действий', 'Audit log'], ScrollText, view(() => import('./panels/audit'))],
    ]],
];

function Login({ account, l, denied }) {
    const [v, set] = useState({ login: '', password: '' });
    const notes = { 401: l('Логін або пароль не підходять.', 'Логин или пароль не подходят.', 'Wrong login or password.'), 403: l('Вхід закрито.', 'Вход закрыт.', 'Sign-in is closed.'), banned: l('Акаунт заблоковано.', 'Аккаунт заблокирован.', 'This account is banned.'), 429: l('Забагато спроб. Зачекайте хвилину.', 'Слишком много попыток. Подождите минуту.', 'Too many attempts. Wait a minute.') };
    return (
        <main className="gate">
            <form onSubmit={(e) => { e.preventDefault(); account.sign(v, false); }}>
                <img src="/art/w/logo.webp" alt="Failoria" width="210" height="70" />
                <h1>{l('Керування сайтом', 'Управление сайтом', 'Site control')}</h1>
                {denied ? (
                    <><p role="alert">{l('Цей акаунт не має доступу сюди.', 'У этого аккаунта нет доступа сюда.', 'This account has no access here.')}</p><button type="button" className="btn main" onClick={account.logout}>{l('Увійти в інший', 'Войти в другой', 'Use another account')}</button></>
                ) : (
                    <>
                        <label className="field"><span>{l('Логін', 'Логин', 'Login')}</span><input required autoFocus autoComplete="username" value={v.login} onChange={(e) => set({ ...v, login: e.target.value })} /></label>
                        <label className="field"><span>{l('Пароль', 'Пароль', 'Password')}</span><input required type="password" autoComplete="current-password" value={v.password} onChange={(e) => set({ ...v, password: e.target.value })} /></label>
                        {account.note && <p role="alert">{notes[account.note] || l('Не вдалося ввійти. Спробуйте ще.', 'Не удалось войти. Попробуйте ещё.', 'Could not sign in. Try again.')}</p>}
                        <button className="btn main" disabled={account.busy}>{l('Увійти', 'Войти', 'Sign in')}</button>
                        {account.google && <button type="button" className="btn" disabled={account.busy} onClick={account.googleSign}>{l('Увійти через Google', 'Войти через Google', 'Sign in with Google')}</button>}
                    </>
                )}
                <a href={siteUrl('/')}>{l('На сайт', 'На сайт', 'To the site')}</a>
            </form>
        </main>
    );
}

/** Ctrl+K: розділи, гравці, моди. */
function Palette({ open, close, items, ctx }) {
    const { l, can, go, overview } = ctx;
    const [q, setQ] = useState('');
    const [at, setAt] = useState(0);
    const [people, setPeople] = useState([]);
    const ref = useRef(null);
    useEffect(() => {
        if (open) ref.current.showModal();
        else if (ref.current.open) ref.current.close();
        setQ('');
    }, [open]);
    useEffect(() => {
        setAt(0);
        setPeople([]);
        if (!can('users') || q.trim().length < 2) return;
        const t = setTimeout(() => request('/users?q=' + encodeURIComponent(q.trim())).then((r) => setPeople(r.users.slice(0, 6)), () => {}), 250);
        return () => clearTimeout(t);
    }, [q]);
    const has = (text) => text.toLowerCase().includes(q.trim().toLowerCase());
    const found = [
        ...items.filter((i) => has(l(i[2]))).map((i) => [i[0], l(i[2]), '']),
        ...people.map((u) => ['users/' + u.id, u.name, l('гравець', 'игрок', 'player') + ' № ' + u.id]),
        ...(q.trim() ? (overview?.mods || []).filter((m) => has(m.name)).slice(0, 5).map((m) => ['mods', m.name, l('мод', 'мод', 'mod')]) : []),
    ];
    const pick = (to) => { go(to); close(); };
    const key = (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setAt((i) => (i + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % Math.max(1, found.length));
        } else if (e.key === 'Enter' && found[at]) pick(found[at][0]);
    };
    return (
        <dialog ref={ref} className="palette" onClose={close} onClick={(e) => e.target === ref.current && close()} aria-label={l('Швидкий перехід', 'Быстрый переход', 'Jump to')}>
            {open && <>
                <label className="search"><Search size={18} /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} placeholder={l('Розділ, гравець або мод', 'Раздел, игрок или мод', 'Section, player or mod')} aria-label={l('Що знайти', 'Что найти', 'Search')} /></label>
                <ul>{found.map(([to, text, hint], i) => <li key={to + text}><button type="button" aria-current={i === at || undefined} onPointerMove={() => setAt(i)} onClick={() => pick(to)}>{text}<small>{hint}</small></button></li>)}{!found.length && <li className="empty">{l('Нічого не знайшли', 'Ничего не нашли', 'Nothing found')}</li>}</ul>
            </>}
        </dialog>
    );
}

/** Поверх усього, навіть відкритого вікна: для цього popover. */
function Toast({ note }) {
    const ref = useRef(null);
    useEffect(() => {
        if (ref.current.matches(':popover-open')) ref.current.hidePopover();
        if (note) ref.current.showPopover();
    }, [note]);
    return <div ref={ref} popover="manual" className="toast" role="status">{note && <p className={note.bad ? 'bad' : ''}>{note.text}</p>}</div>;
}

function App() {
    const account = useAccount();
    const [lang, setLang] = useState(() => Math.max(0, languages.indexOf(stored('locale') || document.documentElement.lang)));
    const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'day');
    const [route, setRoute] = useState(location.hash.slice(1) || 'home');
    const [overview, setOverview] = useState(null);
    const [todo, setTodo] = useState({});
    const [denied, deny] = useState(false);
    const [note, setNote] = useState(null);
    const [open, setOpen] = useState(false);
    const [jump, setJump] = useState(false);
    const l = (a, b, c) => (Array.isArray(a) ? a[lang] : [a, b, c][lang]);

    useEffect(() => { document.documentElement.lang = languages[lang]; store('locale', languages[lang]); }, [lang]);
    useEffect(() => { document.documentElement.dataset.theme = theme; store('failoria.theme', theme); }, [theme]);
    useEffect(() => {
        const hash = () => setRoute(location.hash.slice(1) || 'home');
        const key = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); setJump(true); }
        };
        addEventListener('hashchange', hash);
        addEventListener('keydown', key);
        return () => { removeEventListener('hashchange', hash); removeEventListener('keydown', key); };
    }, []);
    useEffect(() => {
        if (!note) return;
        const t = setTimeout(() => setNote(null), note.bad ? 7000 : 3500);
        return () => clearTimeout(t);
    }, [note]);

    const user = account.user;
    const reload = async () => {
        try {
            const next = await request('/overview');
            setOverview(next);
            deny(false);
            const p = next.access;
            if (p.is_creator || p.permissions.includes('overview')) request('/stats?days=7').then((s) => setTodo(s.todo), () => {});
        } catch (e) {
            if (e.status === 401) account.forget();
            else if (e.status === 403) deny(true);
            else setNote({ text: l('Сервер не відповідає', 'Сервер не отвечает', 'The server is not responding'), bad: true });
        }
    };
    useEffect(() => { if (user) reload(); else { setOverview(null); deny(false); } }, [user?.id]);

    const access = overview?.access;
    const can = (p) => Boolean(access && (access.is_creator || p.split('|').some((x) => access.permissions.includes(x))));
    const go = (to) => { location.hash = to; setOpen(false); };
    const items = useMemo(() => menu.flatMap(([, list]) => list).filter((i) => can(i[1])), [access]);
    if (!user) return account.busy ? <div className="wait" /> : <Login account={account} l={l} />;
    if (denied) return <Login account={account} l={l} denied />;
    if (!overview) return <div className="wait" />;

    const [page, arg] = route.split('/');
    const current = items.find((i) => i[0] === page) || items[0];
    const View = current?.[4];
    const ctx = { l, lang, user, overview, access, can, go, reload, expired: account.forget, say: (text, bad) => setNote({ text, bad }) };
    return (
        <Admin.Provider value={ctx}>
            <a className="skip" href="#work" onClick={(e) => { e.preventDefault(); document.getElementById('work').focus(); }}>{l('До вмісту', 'К содержимому', 'Skip to content')}</a>
            <header className="bar">
                <button type="button" className="icon burger" aria-expanded={open} aria-controls="menu" aria-label={l('Меню', 'Меню', 'Menu')} onClick={() => setOpen(!open)}><Menu size={20} /></button>
                <a href="#home" className="brand"><img src="/art/w/logo.webp" alt="Failoria" width="120" height="40" /></a>
                <button type="button" className="jump" onClick={() => setJump(true)}><Search size={16} /><span>{l('Знайти', 'Найти', 'Search')}</span><kbd>Ctrl K</kbd></button>
                <select aria-label={l('Мова', 'Язык', 'Language')} value={lang} onChange={(e) => setLang(Number(e.target.value))}>{['Укр', 'Рус', 'Eng'].map((x, i) => <option key={x} value={i}>{x}</option>)}</select>
                <button type="button" className="icon" aria-label={theme === 'night' ? l('Світлий вигляд', 'Светлый вид', 'Light theme') : l('Темний вигляд', 'Тёмный вид', 'Dark theme')} onClick={() => setTheme(theme === 'night' ? 'day' : 'night')}>{theme === 'night' ? <Sun size={18} /> : <Moon size={18} />}</button>
                <Face avatar={user.avatar} name={user.name} />
            </header>
            <nav id="menu" className={open ? 'open' : ''} aria-label={l('Розділи', 'Разделы', 'Sections')}>
                {menu.map(([name, list]) => {
                    const shown = list.filter((i) => can(i[1]));
                    return shown.length > 0 && (
                        <section key={name?.[2] || 'top'}>
                            {name && <h2>{l(name)}</h2>}
                            {shown.map(([id, , text, Icon, , count]) => <a key={id} href={'#' + id} aria-current={current[0] === id ? 'page' : undefined} onClick={() => setOpen(false)}><Icon size={18} />{l(text)}{todo[count] > 0 && <b>{todo[count]}</b>}</a>)}
                        </section>
                    );
                })}
                <section className="leave">
                    <a href={siteUrl('/')} target="_blank" rel="noreferrer"><ArrowUpRight size={18} />{l('Відкрити сайт', 'Открыть сайт', 'Open the site')}</a>
                    <button type="button" onClick={account.logout}><LogOut size={18} />{l('Вийти', 'Выйти', 'Sign out')}</button>
                </section>
            </nav>
            {open && <button type="button" className="shade" aria-label={l('Закрити меню', 'Закрыть меню', 'Close menu')} onClick={() => setOpen(false)} />}
            <main id="work" tabIndex={-1}><Suspense fallback={<Loading />}>{View ? <View key={current[0]} arg={arg} /> : <p className="empty">{l('Для вашої ролі ще не відкрили жодного розділу.', 'Для вашей роли ещё не открыли ни одного раздела.', 'Your role has no sections yet.')}</p>}</Suspense></main>
            <Palette open={jump} close={() => setJump(false)} items={items} ctx={ctx} />
            <Toast note={note} />
        </Admin.Provider>
    );
}

createRoot(document.getElementById('app')).render(<App />);
