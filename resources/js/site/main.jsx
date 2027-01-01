import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Download, Menu, Moon, Search, Sun, UserRound, X } from 'lucide-react';
import { languages, page, portal, release, request, store, stored } from '../shared/api';
import { useAccount } from '../shared/account';
import { CookieBanner, openCookieSettings } from '../shared/cookies';
import { initAnalytics } from '../shared/firebase';
import { Dialog, Face, Site, useSite, useL } from './core';
import { Finder } from './finder';
import Home from './pages/home';

const views = {
    character: lazy(() => import('./pages/characters').then((m) => ({ default: m.Character }))),
    characters: lazy(() => import('./pages/characters')),
    wiki: lazy(() => import('./pages/wiki')),
    news: lazy(() => import('./pages/news')),
    'news-item': lazy(() => import('./pages/news').then((m) => ({ default: m.Article }))),
    gallery: lazy(() => import('./pages/gallery')),
    mods: lazy(() => import('./pages/mods')),
    'mod-detail': lazy(() => import('./pages/mod')),
    'mod-create': lazy(() => import('./pages/mod-edit')),
    creator: lazy(() => import('./pages/mods').then((m) => ({ default: m.Creator }))),
    account: lazy(() => import('./pages/account')),
    support: lazy(() => import('./pages/support')),
    roadmap: lazy(() => import('./pages/roadmap')),
    developers: lazy(() => import('./pages/developers')),
    app: lazy(() => import('./pages/download')),
    docs: lazy(() => import('./pages/texts').then((m) => ({ default: m.Guide }))),
    rules: lazy(() => import('./pages/texts').then((m) => ({ default: m.Rules }))),
    privacy: lazy(() => import('./pages/texts').then((m) => ({ default: m.Legal }))),
    terms: lazy(() => import('./pages/texts').then((m) => ({ default: m.Legal }))),
};
views.community = views.wiki;

const showApp = portal.show_app_page !== false;

const menu = (l) => [
    ['/characters', l('Герої', 'Герои', 'Characters')],
    ['/wiki', l('Світ', 'Мир', 'World')],
    ['/mods', l('Моди', 'Моды', 'Mods')],
    ['/news', l('Новини', 'Новости', 'News')],
    ['/gallery', l('Галерея', 'Галерея', 'Gallery')],
];

function Header() {
    const l = useL();
    const { lang, setLang, theme, setTheme, account, find } = useSite();
    const [open, setOpen] = useState(false);
    const { user } = account;
    const here = (href) => (location.pathname === href || location.pathname.startsWith(href + '/') ? 'page' : undefined);

    const tools = (
        <>
            <select className="lang" value={lang} onChange={(e) => setLang(Number(e.target.value))} aria-label={l('Мова', 'Язык', 'Language')}>
                {['Укр', 'Рус', 'Eng'].map((x, i) => <option key={x} value={i}>{x}</option>)}
            </select>
            <button type="button" className="round" onClick={() => setTheme(theme === 'day' ? 'night' : 'day')}
                aria-label={theme === 'day' ? l('Увімкнути ніч', 'Включить ночь', 'Switch to night') : l('Увімкнути день', 'Включить день', 'Switch to day')}>
                {theme === 'day' ? <Moon size={19} /> : <Sun size={19} />}
            </button>
        </>
    );

    return (
        <div className="top" data-over={page === 'home' || undefined}>
            <div className="top-in">
                <a className="logo" href="/" aria-label="Failoria"><img src="/art/w/logo.webp" alt="" width="132" height="44" /></a>
                <nav className="top-nav" aria-label={l('Головне меню', 'Главное меню', 'Main menu')}>
                    {menu(l).map(([href, text]) => <a key={href} href={href} aria-current={here(href)}>{text}</a>)}
                </nav>
                <div className="top-tools">
                    <button type="button" className="round" onClick={find} aria-label={l('Пошук', 'Поиск', 'Search')}><Search size={19} /></button>
                    <span className="wide">{tools}</span>
                    <a className={'round' + (user ? ' has-face' : '')} href="/account" aria-label={user ? user.name : l('Увійти', 'Войти', 'Sign in')}>
                        {user ? <Face avatar={user.avatar} name={user.name} /> : <UserRound size={19} />}
                    </a>
                    {showApp && <a className="btn main sm wide" href="/app"><Download size={17} />{l('Грати', 'Играть', 'Play')}</a>}
                    <button type="button" className="round burger" onClick={() => setOpen(true)} aria-label={l('Меню', 'Меню', 'Menu')}><Menu size={21} /></button>
                </div>
            </div>
            <Dialog open={open} onClose={() => setOpen(false)} label={l('Меню', 'Меню', 'Menu')} className="sheet">
                <div className="sheet-top">
                    {tools}
                    <button type="button" className="round" onClick={() => setOpen(false)} aria-label={l('Закрити', 'Закрыть', 'Close')}><X size={21} /></button>
                </div>
                <nav>
                    {[...menu(l), ['/roadmap', l('Плани', 'Планы', 'Roadmap')], ['/support', l('Підтримка', 'Поддержка', 'Support')]].map(([href, text]) => (
                        <a key={href} href={href} aria-current={here(href)}>{text}</a>
                    ))}
                </nav>
                {showApp && <a className="btn main" href="/app"><Download size={18} />{l('Завантажити гру', 'Скачать игру', 'Download the game')}</a>}
            </Dialog>
        </div>
    );
}

function Footer() {
    const l = useL();
    const column = (title, links) => (
        <div>
            <strong>{title}</strong>
            {links.map(([href, text]) => <a key={href} href={href}>{text}</a>)}
        </div>
    );
    const socials = portal.seo_same_as || [];
    return (
        <footer className="foot">
            <div className="wrap foot-in">
                <div className="foot-brand">
                    <img src="/art/w/logo.webp" alt="Failoria" width="180" height="60" loading="lazy" />
                    <p>{l('Фентезійна візуальна новела, де все почалося з помилки.', 'Фэнтезийная визуальная новелла, где всё началось с ошибки.', 'A fantasy visual novel that began with a mistake.')}</p>
                </div>
                {column(l('Гра', 'Игра', 'Game'), [
                    ...(showApp ? [['/app', l('Завантажити', 'Скачать', 'Download')]] : []),
                    ['/docs', l('Як грати', 'Как играть', 'How to play')],
                    ['/news', l('Новини', 'Новости', 'News')],
                    ['/roadmap', l('Плани', 'Планы', 'Roadmap')],
                ])}
                {column(l('Світ', 'Мир', 'World'), [
                    ['/characters', l('Герої та монстри', 'Герои и монстры', 'Heroes and monsters')],
                    ['/wiki', l('Вікі', 'Вики', 'Wiki')],
                    ['/wiki#sim', l('Симулятор призову', 'Симулятор призыва', 'Summon simulator')],
                    ['/gallery', l('Шпалери', 'Обои', 'Wallpapers')],
                ])}
                {column(l('Спільнота', 'Сообщество', 'Community'), [
                    ['/mods', l('Моди', 'Моды', 'Mods')],
                    ['/developers', l('Розробникам', 'Разработчикам', 'For developers')],
                    ['/rules', l('Правила', 'Правила', 'Rules')],
                    ['/support', l('Підтримка', 'Поддержка', 'Support')],
                    ...(portal.discord_invite_url ? [[portal.discord_invite_url, 'Discord']] : []),
                    ...socials.map((url) => [url, new URL(url).hostname.replace('www.', '')]),
                ])}
            </div>
            <div className="wrap foot-end">
                <span>© {new Date().getFullYear()} GCDEV Studio</span>
                <a href="/privacy">{l('Конфіденційність', 'Конфиденциальность', 'Privacy')}</a>
                <a href="/terms">{l('Умови', 'Условия', 'Terms')}</a>
                <button type="button" onClick={openCookieSettings}>Cookie</button>
            </div>
        </footer>
    );
}

/** Сайт закрито на ремонт. Команда заходить через /account і бачить усе. */
function Closed({ text }) {
    const { lang } = useSite();
    const l = (...t) => t[lang];
    return (
        <main id="main" className="shut">
            <img src="/art/w/logo.webp" alt="Failoria" width="210" height="70" />
            <h1>{l('У нас привал', 'У нас привал', 'We’re at camp')}</h1>
            <p>{text || l('Оновлюємо сайт. Загляньте трохи пізніше.', 'Обновляем сайт. Загляните чуть позже.', 'We’re updating the site. Come back a little later.')}</p>
            <p><a href="/account">{l('Вхід для команди', 'Вход для команды', 'Team sign-in')}</a></p>
        </main>
    );
}

function App() {
    const [lang, setLangState] = useState(() => {
        const saved = languages.indexOf(stored('locale'));
        return saved >= 0 ? saved : Math.max(0, languages.indexOf(portal.default_locale || 'uk'));
    });
    const [theme, setThemeState] = useState(() => document.documentElement.dataset.theme);
    const [finding, setFinding] = useState(false);
    const account = useAccount();

    const setLang = (i) => {
        store('locale', languages[i]);
        setLangState(i);
    };
    const setTheme = (next) => {
        const swap = () => {
            document.documentElement.dataset.theme = next;
            setThemeState(next);
        };
        store('failoria.theme', next);
        if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(swap);
        else swap();
    };

    useEffect(() => {
        document.documentElement.lang = languages[lang];
    }, [lang]);

    useEffect(() => {
        request('/api/failoria/hit', 'POST', { page }).catch(() => {});
        initAnalytics();
        const consent = () => initAnalytics();
        const keys = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
                e.preventDefault();
                setFinding(true);
            }
        };
        window.addEventListener('failoria:consent-changed', consent);
        window.addEventListener('keydown', keys);
        return () => {
            window.removeEventListener('failoria:consent-changed', consent);
            window.removeEventListener('keydown', keys);
        };
    }, []);

    const value = useMemo(() => ({ lang, setLang, theme, setTheme, account, release, find: () => setFinding(true) }), [lang, theme, account]);
    const View = views[page];
    const notice = portal.announcement_enabled ? portal.announcement_text : '';
    const closed = portal.maintenance_mode;
    const shut = closed && !account.user?.can_admin && !['account', 'privacy', 'terms'].includes(page);
    const l = (...t) => t[lang];

    return (
        <Site.Provider value={value}>
            <a className="skip" href="#main">{l('До вмісту', 'К содержанию', 'Skip to content')}</a>
            {!shut && (closed || notice) && (
                <div className={'notice ' + (closed ? 'danger' : portal.announcement_tone)} role="status">
                    {closed ? portal.maintenance_message || l('На сайті тривають роботи. Дещо може не відкриватися.', 'На сайте идут работы. Кое-что может не открываться.', 'We’re working on the site. Some things may not open.')
                        : portal.announcement_url ? <a href={portal.announcement_url}>{notice}</a> : notice}
                </div>
            )}
            {shut ? <Closed text={portal.maintenance_message} /> : <>
            <Header />
            <main id="main" data-page={page}>
                {View ? <Suspense fallback={<div className="wait page"><i /><i /><i /></div>}><View /></Suspense> : <Home />}
            </main>
            <Footer />
            <Finder open={finding} onClose={() => setFinding(false)} />
            </>}
            <CookieBanner lang={lang} enabled={!shut && portal.cookie_banner_enabled !== false} />
        </Site.Provider>
    );
}

createRoot(document.getElementById('app')).render(<App />);
