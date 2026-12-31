import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { animate, stagger } from 'animejs';
import {
    ArrowRight,
    ArrowUpRight,
    BookOpen,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Code2,
    Cookie,
    Download,
    Globe,
    Home,
    Library,
    Menu,
    Monitor,
    Newspaper,
    Smartphone,
    Sparkles,
    UserRound,
    Users,
    X,
} from 'lucide-react';
import { copy, heroEmotions, heroMarks, heroRoles, heroes, languages } from './copy';
import { page, portalCopy, releaseInfo, useAccount } from './portal-core';
import { initAnalytics, trackEvent } from './firebase';
import { CookieBanner, openCookieSettings } from './cookies';

const Admin = lazy(() => import('./admin').then((m) => ({ default: m.Admin })));
const Portal = lazy(() => import('./portal').then((m) => ({ default: m.Portal })));

const root = document.getElementById('app');
const portalSettings = (() => {
    try {
        return JSON.parse(root.dataset.portal || 'null') || {};
    } catch {
        return {};
    }
})();
const landscapes = ['cover.webp', 'luntatta.webp', 'guild.webp', 'mountains.webp'];
const newsCovers = {
    cover: '/art/cover.webp',
    luntatta: '/art/luntatta.webp',
    guild: '/art/guild.webp',
    tavern: '/art/tavern.webp',
    hall: '/art/hall.webp',
    mountains: '/art/mountains.webp',
    lantern: '/art/lantern.jpg',
};
const languageNames = ['Українська', 'Русский', 'English'];

function enter(element) {
    if (!element || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const targets = element.querySelectorAll('[data-hero-stagger]');
    const animation = targets.length
        ? animate(targets, {
              opacity: [0, 1],
              y: [22, 0],
              duration: 620,
              delay: stagger(85, { start: 40 }),
              ease: 'outExpo',
          })
        : animate(element, { opacity: [0, 1], y: [14, 0], duration: 480, ease: 'outQuad' });
    return () => animation.revert();
}

function App() {
    const [lang, changeLang] = useState(() => {
        try {
            const saved = localStorage.getItem('locale');
            if (saved && languages.includes(saved)) return languages.indexOf(saved);
        } catch {
            /* ignore */
        }
        return Math.max(0, languages.indexOf(portalSettings.default_locale || 'uk'));
    });
    const [slide, setSlide] = useState(0);
    const [heroPaused, setHeroPaused] = useState(false);
    const [activeHero, setActiveHero] = useState(0);
    const [activeEmotion, setActiveEmotion] = useState(0);
    const [scrolled, setScrolled] = useState(false);
    const [scrollProgress, setScrollProgress] = useState(0);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [worldModal, setWorldModal] = useState(false);
    const [newsItems, setNewsItems] = useState([]);
    const introRef = useRef(null);

    const t = Object.fromEntries(
        Object.entries(copy).map(([k, v]) => [k, v[lang].includes('|') ? v[lang].split('|') : v[lang]]),
    );
    Object.assign(t, portalCopy(lang), { mods: t.nav[2] });
    const account = useAccount(t, lang);

    const gameVersion = releaseInfo.version || '0.22';
    const engineVersion = releaseInfo.engine_version || '1.0.0';

    useEffect(() => {
        document.documentElement.lang = languages[lang];
        document.title = (portalSettings.site_name || 'Failoria') + ' — ' + (page === 'home' ? t.tagline : t[page] || t.tagline);
        try {
            localStorage.setItem('locale', languages[lang]);
        } catch {
            /* Session only */
        }
    }, [lang]);

    useEffect(() => {
        initAnalytics();
        trackEvent('page_view', { page_path: location.pathname, page_key: page });
        const onConsent = (e) => {
            if (e?.detail?.analytics) {
                initAnalytics();
                trackEvent('page_view', { page_path: location.pathname, page_key: page });
            }
        };
        window.addEventListener('failoria:consent-changed', onConsent);
        if (page === 'home') {
            fetch('/api/failoria/news', { headers: { Accept: 'application/json' } })
                .then((r) => (r.ok ? r.json() : []))
                .then((list) => Array.isArray(list) && setNewsItems(list))
                .catch(() => {});
        }
        return () => window.removeEventListener('failoria:consent-changed', onConsent);
    }, []);

    useEffect(() => {
        const onScroll = () => {
            setScrolled(window.scrollY > 28);
            const docHeight = document.documentElement.scrollHeight - window.innerHeight;
            setScrollProgress(docHeight > 0 ? Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100)) : 0);
        };
        const onKey = (e) => {
            if (e.key === 'Escape') {
                setSheetOpen(false);
                setWorldModal(false);
            }
        };
        onScroll();
        addEventListener('scroll', onScroll, { passive: true });
        addEventListener('keydown', onKey);
        const cancel = enter(introRef.current);
        return () => {
            cancel?.();
            removeEventListener('scroll', onScroll);
            removeEventListener('keydown', onKey);
        };
    }, []);

    useEffect(() => {
        if (page !== 'home' || heroPaused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const timer = setInterval(() => {
            setSlide((prev) => (prev + 1) % landscapes.length);
        }, 7200);
        return () => clearInterval(timer);
    }, [heroPaused]);

    useEffect(() => {
        if (page === 'admin') return;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const nodes = document.querySelectorAll('[data-reveal]');
        if (!nodes.length) return;
        if (reduced || typeof IntersectionObserver === 'undefined') {
            nodes.forEach((el) => el.classList.add('is-visible'));
            return;
        }
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('is-visible');
                        observer.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
        );
        nodes.forEach((el) => observer.observe(el));
        return () => observer.disconnect();
    }, [newsItems.length]);

    if (page === 'admin') {
        return (
            <Suspense fallback={<div className="adm-shell adm-auth-screen"><div className="adm-loading">{t.check}</div></div>}>
                <Admin account={account} t={t} lang={lang} changeLang={changeLang} />
            </Suspense>
        );
    }

    if (portalSettings.maintenance_mode) {
        return (
            <main className="maintenance-screen">
                <div className="maintenance-card surface-card">
                    <img src="/art/logo.webp" alt="Failoria" className="maint-logo" />
                    <span className="pill gold">Failoria · Maintenance</span>
                    <h1>{lang === 2 ? 'Scheduled Maintenance' : lang === 1 ? 'Технические работы' : 'Технічні роботи'}</h1>
                    <p className="muted-copy">
                        {lang === 2
                            ? 'We are updating the Failoria portal. Please check back shortly.'
                            : lang === 1
                              ? 'Обновляем портал Failoria. Загляните чуть позже.'
                              : 'Оновлюємо портал Failoria. Завітайте трохи пізніше.'}
                    </p>
                    {portalSettings.discord_invite_url && (
                        <a className="btn gold sm" href={portalSettings.discord_invite_url} target="_blank" rel="noreferrer">
                            Discord <ArrowUpRight size={15} />
                        </a>
                    )}
                </div>
            </main>
        );
    }

    // Player-only top navigation (Developers lives cleanly in the footer & mobile More sheet)
    const navLinks = [
        { id: 'home', href: '/', label: t.nav[0] },
        { id: 'characters', href: '/#characters', label: t.nav[1] },
        { id: 'mods', href: '/mods', label: t.nav[2] },
        { id: 'wiki', href: '/wiki', label: t.nav[3] },
        { id: 'news', href: '/#news', label: t.nav[4] },
    ];

    const isCurrent = (id) => {
        if (id === 'mods' && ['mods', 'mod-detail', 'mod-create'].includes(page)) return true;
        if (id === 'wiki' && ['wiki', 'community'].includes(page)) return true;
        return page === id;
    };

    const currentEmotions = heroEmotions[activeHero][lang];

    return (
        <>
            <a className="skip-link" href="#main-content">
                {lang === 2 ? 'Skip to content' : lang === 1 ? 'Перейти к содержимому' : 'Перейти до вмісту'}
            </a>
            {/* Clean Player-Only Top Navigation Bar */}
            <header className={'site-header ' + (scrolled || page !== 'home' ? 'solid' : '')}>
                <div className="header-progress" style={{ width: `${scrollProgress}%` }} aria-hidden="true" />
                <div className="header-inner">
                    <a className="brand-lockup" href="/">
                        <img className="brand-gcdev" src="/art/gcdev.webp" alt="GCDEV Studio" />
                        <span className="brand-sep" aria-hidden="true" />
                        <img className="brand-failoria" src="/art/logo.webp" alt="Failoria" />
                    </a>

                    <nav className="desktop-nav" aria-label="Primary">
                        {navLinks.map((item) => (
                            <a
                                key={item.id}
                                href={item.href}
                                aria-current={isCurrent(item.id) ? 'page' : undefined}
                            >
                                {item.label}
                            </a>
                        ))}
                    </nav>

                    <div className="header-right">
                        {portalSettings.discord_invite_url && (
                            <a
                                className="lang-pill"
                                href={portalSettings.discord_invite_url}
                                target="_blank"
                                rel="noreferrer"
                                title="Discord"
                            >
                                <span>Discord</span>
                                <ArrowUpRight size={13} />
                            </a>
                        )}
                        <label className="lang-pill">
                            <Globe size={15} />
                            <span>{lang === 0 ? 'UA' : languages[lang].toUpperCase()}</span>
                            <ChevronDown size={13} />
                            <select
                                aria-label={t.language}
                                value={lang}
                                onChange={(e) => changeLang(Number(e.target.value))}
                            >
                                {languageNames.map((name, i) => (
                                    <option key={name} value={i}>
                                        {name}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <a
                            className={'account-pill ' + (page === 'account' ? 'active' : '')}
                            href="/account"
                            aria-label={account.user ? account.user.name : t.login}
                        >
                            <UserRound size={15} />
                            <span>{account.user ? account.user.name : t.account}</span>
                        </a>
                    </div>
                </div>
            </header>

            {page !== 'home' ? (
                <div id="main-content" className="page-transition">
                    <Suspense fallback={<main className="subpage-shell"><div className="adm-loading">{t.check}</div></main>}>
                        <Portal t={t} lang={lang} account={account} user={account.user} />
                    </Suspense>
                </div>
            ) : (
                <main id="main-content" className="home-main">
                    {/* 1. Edge-to-Edge Cinematic Hero (NO launcher connect button!) */}
                    <section
                        id="home"
                        className="hero-stage"
                        onMouseEnter={() => setHeroPaused(true)}
                        onMouseLeave={() => setHeroPaused(false)}
                    >
                        {landscapes.map((file, i) => (
                            <img
                                key={file}
                                alt=""
                                className={'hero-bg ' + (slide === i ? 'shown' : '')}
                                src={'/art/' + file}
                                fetchPriority={i === 0 ? 'high' : 'low'}
                            />
                        ))}
                        <div className="hero-vignette" aria-hidden="true" />
                        <div className="hero-grid-accent" aria-hidden="true" />
                        <div className="hero-inner" ref={introRef}>
                            <div className="hero-eyebrow" data-hero-stagger="">
                                <span className="eyebrow-pulse" aria-hidden="true" />
                                <span>Valkyrie Engine v{engineVersion}</span>
                                <i className="diamond">◆</i>
                                <span>{t.genre}</span>
                            </div>
                            <h1 className="hero-logo" data-hero-stagger="">
                                <img src="/art/logo.webp" alt="Failoria" />
                            </h1>
                            <p className="hero-tagline" data-hero-stagger="">{t.tagline}</p>
                            <p className="hero-hook" data-hero-stagger="">{t.hook}</p>
                            <div className="hero-cta-row" data-hero-stagger="">
                                <a
                                    className="btn gold lg btn-shimmer"
                                    href="/app"
                                    onClick={() => trackEvent('download_click', { location: 'hero' })}
                                >
                                    <Download size={19} />
                                    <span>{t.app}</span>
                                    <span className="plat-mini" aria-hidden="true">
                                        <Smartphone size={14} />
                                        <Monitor size={14} />
                                    </span>
                                </a>
                                <button type="button" className="btn ghost lg btn-hero-about" onClick={() => setWorldModal(true)}>
                                    <span>{t.about}</span>
                                    <ArrowRight size={17} />
                                </button>
                            </div>
                        </div>

                        {/* Subtle Hero Slide Switcher */}
                        <div className="hero-thumbs" aria-label={t.gallery}>
                            <button
                                type="button"
                                className="thumb-arrow"
                                aria-label={t.back}
                                onClick={() => setSlide((slide - 1 + landscapes.length) % landscapes.length)}
                            >
                                <ChevronLeft size={16} />
                            </button>
                            {landscapes.map((file, i) => (
                                <button
                                    type="button"
                                    key={file}
                                    className={'thumb-btn ' + (slide === i ? 'active' : '')}
                                    aria-label={t.locations[i]}
                                    aria-pressed={slide === i}
                                    onClick={() => setSlide(i)}
                                >
                                    <img src={'/art/' + file} alt="" />
                                    {slide === i && !heroPaused && <span className="thumb-progress" key={slide} />}
                                </button>
                            ))}
                            <button
                                type="button"
                                className="thumb-arrow"
                                aria-label={t.next}
                                onClick={() => setSlide((slide + 1) % landscapes.length)}
                            >
                                <ChevronRight size={16} />
                            </button>
                        </div>
                    </section>

                    {/* 2. Asymmetric Modern 3-Card Bento Strip */}
                    <section className="home-band bento-strip">
                        <a className="bento-card wide reveal-item" data-reveal="" style={{ '--reveal-delay': '0ms' }} href="/app">
                            <img className="bento-bg" src="/art/luntatta.webp" alt="" loading="lazy" />
                            <div className="bento-content">
                                <span className="eyebrow-sm">Failoria v{gameVersion} ◆ UA / RU / EN</span>
                                <h3>{t.act}</h3>
                                <p>{t.chapters}</p>
                            </div>
                        </a>

                        <a className="bento-card reveal-item" data-reveal="" style={{ '--reveal-delay': '90ms' }} href="/wiki">
                            <div className="bento-head">
                                <Sparkles size={20} className="cyan-ico" />
                                <span className="pill gold">EX / SSS</span>
                            </div>
                            <h3>{t.simTitle}</h3>
                            <p>{t.simShort}</p>
                            <span className="bento-link">
                                {t.trySim} <ArrowRight size={15} />
                            </span>
                        </a>

                        <a className="bento-card reveal-item" data-reveal="" style={{ '--reveal-delay': '180ms' }} href="/mods">
                            <div className="bento-head">
                                <BookOpen size={20} className="gold-ico" />
                                <span className="pill cyan">Auto-Sync</span>
                            </div>
                            <h3>{t.mods}</h3>
                            <p>{t.install}</p>
                            <span className="bento-link">
                                {t.openLibrary} <ArrowRight size={15} />
                            </span>
                        </a>
                    </section>

                    {/* 3. Borderless Open-Stage Character Showcase */}
                    <section id="characters" className="char-stage reveal-item" data-reveal="">
                        <div className="char-stage-inner">
                            <div className="char-watermark" key={'wm-' + heroes[activeHero]} aria-hidden="true">
                                {heroMarks[activeHero]}
                            </div>

                            <div className="char-info">
                                <span className="eyebrow-sm">◆ {t.nav[1]}</span>
                                <h2 className="char-name" key={'nm-' + heroes[activeHero]}>{t.names[activeHero]}</h2>
                                <div className="char-role">{heroRoles[activeHero][lang]}</div>
                                <p className="char-bio">{t.bios[activeHero]}</p>

                                <div className="emotion-pills">
                                    {currentEmotions.map((emo, idx) => (
                                        <button
                                            type="button"
                                            key={emo}
                                            className={'emo-pill ' + (activeEmotion === idx ? 'active' : '')}
                                            onClick={() => setActiveEmotion(idx)}
                                        >
                                            {emo}
                                        </button>
                                    ))}
                                </div>

                                <div className="char-avatars" role="tablist" aria-label={t.nav[1]}>
                                    {heroes.map((id, idx) => (
                                        <button
                                            type="button"
                                            role="tab"
                                            aria-selected={activeHero === idx}
                                            key={id}
                                            className={'char-avatar-btn ' + (activeHero === idx ? 'active' : '')}
                                            onClick={() => {
                                                setActiveHero(idx);
                                                setActiveEmotion(0);
                                                trackEvent('character_view', { character: id });
                                            }}
                                        >
                                            <span className="avatar-ring">
                                                <img src={'/art/' + id + '.webp'} alt={t.shortNames[idx]} />
                                            </span>
                                            <small>{t.shortNames[idx]}</small>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="char-portrait" key={heroes[activeHero]}>
                                <div className="char-constellation" aria-hidden="true" />
                                <img src={'/art/' + heroes[activeHero] + '.webp'} alt={t.names[activeHero]} />
                            </div>
                        </div>
                    </section>

                    {/* 4. Lower Editorial Band: Player Mod Library Preview + News (NO mod upload form!) */}
                    <section className="home-band lower-editorial" id="news">
                        <div className="surface-card lower-mods reveal-item" data-reveal="" style={{ '--reveal-delay': '0ms' }}>
                            <div className="card-head">
                                <div>
                                    <span className="eyebrow-sm">◆ {t.mods}</span>
                                    <h2>{t.mods}</h2>
                                </div>
                                <a className="inline-link" href="/mods">
                                    {t.openLibrary} <ArrowUpRight size={16} />
                                </a>
                            </div>
                            <p className="muted-copy">{t.install}</p>
                            <div className="home-mod-pair">
                                <a className="mini-poster" href="/mods">
                                    <img src="/art/lantern.jpg" alt={t.mod} loading="lazy" />
                                    <div>
                                        <strong>{t.mod}</strong>
                                        <span>ModKit · v1</span>
                                    </div>
                                </a>
                                <a className="mini-poster" href="/mods">
                                    <img src="/art/guild.webp" alt="" loading="lazy" />
                                    <div>
                                        <strong>{t.nav[2]}</strong>
                                        <span>UI · Story · Sprites</span>
                                    </div>
                                </a>
                            </div>
                        </div>

                        <div className="surface-card lower-news reveal-item" data-reveal="" style={{ '--reveal-delay': '120ms' }}>
                            <div className="card-head">
                                <div>
                                    <span className="eyebrow-sm">◆ {t.nav[4]}</span>
                                    <h2>{t.nav[4]}</h2>
                                </div>
                                <span className="pill gold">v{gameVersion}</span>
                            </div>
                            <div className="news-stack">
                                {newsItems.length > 0 ? (
                                    newsItems.slice(0, 4).map((item) => (
                                        <article className="news-item" key={item.id}>
                                            <img src={newsCovers[item.cover] || '/art/guild.webp'} alt="" loading="lazy" />
                                            <div>
                                                <span className="news-tag">{item.tag}</span>
                                                <h3>{item.title[lang] || item.title[0]}</h3>
                                                <p>{item.body[lang] || item.body[0]}</p>
                                            </div>
                                        </article>
                                    ))
                                ) : (
                                    <>
                                        <article className="news-item">
                                            <img src="/art/guild.webp" alt="" loading="lazy" />
                                            <div>
                                                <span className="news-tag">Valkyrie v{engineVersion}</span>
                                                <h3>{t.newsTitle}</h3>
                                                <p>{t.update}</p>
                                            </div>
                                        </article>
                                        <article className="news-item">
                                            <img src="/art/mountains.webp" alt="" loading="lazy" />
                                            <div>
                                                <span className="news-tag">Failoria v{gameVersion}</span>
                                                <h3>{t.act}</h3>
                                                <p>{t.chapters}</p>
                                            </div>
                                        </article>
                                    </>
                                )}
                            </div>
                        </div>
                    </section>
                </main>
            )}

            {/* Clean Minimalist Footer (Developers lives HERE!) */}
            <footer className="site-footer">
                <div className="footer-inner">
                    <div className="footer-brand">
                        <img src="/art/gcdev.webp" alt="GCDEV Studio" loading="lazy" />
                        <span>© GCDEV Studio · Failoria · Valkyrie Engine v{engineVersion}</span>
                    </div>

                    <div className="footer-devs">
                        <a href="/developers" className="footer-dev-lead">
                            <Code2 size={15} />
                            {t.developers}: ModKit · API
                        </a>
                        <span>·</span>
                        <a href="/mods/create">{t.create}</a>
                    </div>

                    <div className="footer-legal">
                        {portalSettings.show_app_page !== false && <a href="/app">{t.app}</a>}
                        {portalSettings.discord_invite_url && (
                            <a href={portalSettings.discord_invite_url} target="_blank" rel="noreferrer">
                                Discord
                            </a>
                        )}
                        <a href="/docs">{t.docs}</a>
                        <a href="/rules">{t.rules}</a>
                        <a href="/privacy">{t.privacy}</a>
                        <a href="/terms">{t.terms}</a>
                        <button type="button" className="footer-cookie-btn" onClick={openCookieSettings}>
                            <Cookie size={13} />
                            <span>Cookies</span>
                        </button>
                    </div>
                </div>
            </footer>

            {/* Mobile Thumb-Zone Bottom Tab Bar */}
            <nav className="mobile-tabbar portal-tabbar" aria-label="Mobile navigation">
                <a href="/" className={page === 'home' ? 'active' : ''}>
                    <Home size={19} />
                    <span>{t.nav[0]}</span>
                </a>
                <a href="/#characters">
                    <Users size={19} />
                    <span>{t.nav[1]}</span>
                </a>
                <a href="/mods" className={['mods', 'mod-detail', 'mod-create'].includes(page) ? 'active' : ''}>
                    <BookOpen size={19} />
                    <span>{lang === 2 ? 'Mods' : lang === 1 ? 'Моды' : 'Моди'}</span>
                </a>
                <a href="/wiki" className={['wiki', 'community'].includes(page) ? 'active' : ''}>
                    <Library size={19} />
                    <span>{t.wiki}</span>
                </a>
                <button type="button" className={sheetOpen ? 'active' : ''} onClick={() => setSheetOpen(!sheetOpen)}>
                    <Menu size={19} />
                    <span>{t.menu}</span>
                </button>
            </nav>

            {/* Mobile Slide-Up Menu Sheet */}
            {sheetOpen && (
                <div className="sheet-backdrop" onClick={() => setSheetOpen(false)}>
                    <div
                        className="bottom-sheet"
                        role="dialog"
                        aria-modal="true"
                        aria-label={t.menu}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="sheet-handle" />
                        <div className="sheet-head">
                            <strong>Failoria · {t.menu}</strong>
                            <button type="button" className="icon-btn" onClick={() => setSheetOpen(false)}>
                                <X size={16} />
                            </button>
                        </div>
                        <div className="sheet-list">
                            {portalSettings.show_app_page !== false && (
                                <a href="/app" onClick={() => setSheetOpen(false)}>
                                    <Download size={17} />
                                    <span>{t.app}</span>
                                </a>
                            )}
                            <a href="/#news" onClick={() => setSheetOpen(false)}>
                                <Newspaper size={17} />
                                <span>{t.nav[4]}</span>
                            </a>
                            <a href="/account" onClick={() => setSheetOpen(false)}>
                                <UserRound size={17} />
                                <span>{account.user ? account.user.name : t.account}</span>
                            </a>
                            {portalSettings.discord_invite_url && (
                                <a
                                    href={portalSettings.discord_invite_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={() => setSheetOpen(false)}
                                >
                                    <ArrowUpRight size={17} />
                                    <span>Discord</span>
                                </a>
                            )}
                            <a href="/docs" onClick={() => setSheetOpen(false)}>
                                <BookOpen size={17} />
                                <span>{t.docs}</span>
                            </a>
                            <a href="/developers" onClick={() => setSheetOpen(false)}>
                                <Code2 size={17} />
                                <span>{t.developers} · ModKit & API</span>
                            </a>
                            <a href="/mods/create" onClick={() => setSheetOpen(false)}>
                                <Sparkles size={17} />
                                <span>{t.create}</span>
                            </a>
                            <button
                                type="button"
                                onClick={() => {
                                    setSheetOpen(false);
                                    openCookieSettings();
                                }}
                            >
                                <Cookie size={17} />
                                <span>Cookies</span>
                            </button>
                        </div>
                        <div className="sheet-lang">
                            {languageNames.map((name, i) => (
                                <button
                                    type="button"
                                    key={name}
                                    className={lang === i ? 'active' : ''}
                                    onClick={() => changeLang(i)}
                                >
                                    {name}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* About World Modal */}
            {worldModal && (
                <div className="sheet-backdrop center" onClick={() => setWorldModal(false)}>
                    <article className="world-modal surface-card" onClick={(e) => e.stopPropagation()}>
                        <div className="card-head">
                            <h3>{t.about}</h3>
                            <button type="button" className="icon-btn" onClick={() => setWorldModal(false)}>
                                <X size={17} />
                            </button>
                        </div>
                        <p className="detail-prose">{t.aboutText}</p>
                        <p className="muted-copy">{t.chapters}</p>
                        <div className="spotlight-actions">
                            <a className="btn gold" href="/app">
                                <Download size={17} />
                                {t.app}
                            </a>
                            <a className="btn outline" href="/wiki">
                                <Sparkles size={16} />
                                {t.simTitle}
                            </a>
                        </div>
                    </article>
                </div>
            )}

            <CookieBanner lang={lang} enabled={portalSettings.cookie_banner_enabled !== false} />
        </>
    );
}

createRoot(root).render(<App />);
