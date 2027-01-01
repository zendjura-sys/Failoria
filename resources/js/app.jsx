import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { animate, stagger } from 'animejs';
import {
    ShieldCheck,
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
import { copy, heroEmotions, heroMarks, heroRoles, heroes, languages, worldScenes } from './copy';
import { page, portalCopy, releaseInfo, useAccount } from './portal-core';
import { initAnalytics, trackEvent } from './firebase';
import { CookieBanner, openCookieSettings } from './cookies';

const Admin = lazy(() => import('./admin').then((m) => ({ default: m.Admin })));
const Portal = lazy(() => import('./portal').then((m) => ({ default: m.Portal })));

function CharacterCarousel({ t, lang }) {
    const [activeHero, setActiveHero] = useState(0);
    const [activeEmotion, setActiveEmotion] = useState(0);
    const touchStartX = useRef(0);
    const total = heroes.length;

    const selectHero = (idx) => {
        const next = ((idx % total) + total) % total;
        setActiveHero(next);
        setActiveEmotion(0);
        trackEvent('character_view', { character: heroes[next] });
    };

    const getPosClass = (i) => {
        const offset = (i - activeHero + total) % total;
        if (offset === 0) return 'center';
        if (offset === 1) return 'right-1';
        if (offset === 2) return 'right-2';
        if (offset === total - 1) return 'left-1';
        if (offset === total - 2) return 'left-2';
        return 'hidden';
    };

    const currentEmotions = heroEmotions[activeHero][lang];

    return (
        <section
            id="characters"
            className="char-stage char-carousel-stage reveal-item"
            data-reveal=""
            onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') selectHero(activeHero - 1);
                else if (e.key === 'ArrowRight') selectHero(activeHero + 1);
            }}
        >
            <div className="char-carousel-inner">
                <div className="char-carousel-header">
                    <span className="eyebrow-sm">{t.nav[1]}</span>
                    <div className="char-carousel-watermark" key={'wm-' + heroes[activeHero]} aria-hidden="true">
                        {heroMarks[activeHero]}
                    </div>
                </div>

                <div
                    className="char-3d-viewport"
                    onTouchStart={(e) => {
                        touchStartX.current = e.changedTouches[0].screenX;
                    }}
                    onTouchEnd={(e) => {
                        const diff = touchStartX.current - e.changedTouches[0].screenX;
                        if (Math.abs(diff) > 44) selectHero(activeHero + (diff > 0 ? 1 : -1));
                    }}
                >
                    <button
                        type="button"
                        className="char-nav-arrow left"
                        aria-label={t.back}
                        onClick={() => selectHero(activeHero - 1)}
                    >
                        <ChevronLeft size={20} />
                    </button>

                    <div className="char-3d-track">
                        {heroes.map((id, idx) => {
                            const pos = getPosClass(idx);
                            return (
                                <button
                                    type="button"
                                    key={id}
                                    className={'char-3d-card ' + pos}
                                    aria-label={t.names[idx]}
                                    aria-pressed={idx === activeHero}
                                    onClick={() => selectHero(idx)}
                                >
                                    <img src={'/art/' + id + '.webp'} alt={t.names[idx]} loading="lazy" />
                                    <span className="char-3d-card-label">{t.shortNames[idx]}</span>
                                </button>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        className="char-nav-arrow right"
                        aria-label={t.next}
                        onClick={() => selectHero(activeHero + 1)}
                    >
                        <ChevronRight size={20} />
                    </button>
                </div>

                <div className="char-dossier" key={'dossier-' + heroes[activeHero]}>
                    <h2 className="char-dossier-name">{t.names[activeHero]}</h2>
                    <div className="char-dossier-role">{heroRoles[activeHero][lang]}</div>
                    <p className="char-dossier-bio">{t.bios[activeHero]}</p>

                    <div className="emotion-pills centered">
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

                    <div className="char-dots" role="tablist" aria-label={t.nav[1]}>
                        {heroes.map((id, idx) => (
                            <button
                                type="button"
                                role="tab"
                                key={id}
                                aria-selected={idx === activeHero}
                                aria-label={t.names[idx]}
                                className={'char-dot ' + (idx === activeHero ? 'active' : '')}
                                onClick={() => selectHero(idx)}
                            />
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}

function WorldSceneShowcase({ t, lang, onOpenWorld }) {
    const [activeIndex, setActiveIndex] = useState(0);
    const touchStartX = useRef(0);
    const total = worldScenes.length;

    const stepScene = (nextIdx) => {
        setActiveIndex(((nextIdx % total) + total) % total);
    };

    const active = worldScenes[activeIndex];
    const upcoming = [];
    for (let offset = 1; offset <= 4; offset++) {
        upcoming.push({ scene: worldScenes[(activeIndex + offset) % total], idx: (activeIndex + offset) % total });
    }

    return (
        <section className="home-band world-showcase-wrap reveal-item" data-reveal="">
            <div
                className="world-showcase"
                onTouchStart={(e) => {
                    touchStartX.current = e.changedTouches[0].screenX;
                }}
                onTouchEnd={(e) => {
                    const diff = touchStartX.current - e.changedTouches[0].screenX;
                    if (Math.abs(diff) > 48) stepScene(activeIndex + (diff > 0 ? 1 : -1));
                }}
            >
                {worldScenes.map((scene, idx) => (
                    <img
                        key={scene.id}
                        src={scene.image}
                        alt=""
                        loading="lazy"
                        className={'world-stage-bg ' + (idx === activeIndex ? 'active' : '')}
                    />
                ))}
                <div className="world-stage-scrim" aria-hidden="true" />

                <div className="world-stage-grid">
                    <div className="world-details" key={active.id}>
                        <span className="world-rule" aria-hidden="true" />
                        <div className="world-region">{active.region[lang]}</div>
                        <h2 className="world-title">{active.title[lang]}</h2>
                        <p className="world-desc">{active.desc[lang]}</p>
                        <div className="world-cta-row">
                            <a className="btn gold sm" href="/app">
                                <Download size={16} />
                                <span>{t.worldDiscover}</span>
                            </a>
                            <button type="button" className="btn outline sm" onClick={onOpenWorld}>
                                <span>{t.about}</span>
                                <ArrowRight size={15} />
                            </button>
                        </div>
                    </div>

                    <div className="world-deck-col">
                        <div className="world-deck" role="list" aria-label={t.worldEyebrow}>
                            {upcoming.map(({ scene, idx }) => (
                                <button
                                    type="button"
                                    key={scene.id}
                                    className="world-deck-card"
                                    onClick={() => stepScene(idx)}
                                    aria-label={scene.title[lang]}
                                >
                                    <img src={scene.image} alt="" loading="lazy" />
                                    <div className="world-deck-scrim" aria-hidden="true" />
                                    <div className="world-deck-meta">
                                        <span className="world-deck-rule" aria-hidden="true" />
                                        <small>{scene.region[lang]}</small>
                                        <strong>{scene.title[lang]}</strong>
                                    </div>
                                </button>
                            ))}
                        </div>

                        <div className="world-controls">
                            <div className="world-arrows">
                                <button
                                    type="button"
                                    className="world-arrow"
                                    aria-label={t.back}
                                    onClick={() => stepScene(activeIndex - 1)}
                                >
                                    <ChevronLeft size={18} />
                                </button>
                                <button
                                    type="button"
                                    className="world-arrow"
                                    aria-label={t.next}
                                    onClick={() => stepScene(activeIndex + 1)}
                                >
                                    <ChevronRight size={18} />
                                </button>
                            </div>
                            <div className="world-progress-track" aria-hidden="true">
                                <span
                                    className="world-progress-fill"
                                    style={{ width: `${((activeIndex + 1) / total) * 100}%` }}
                                />
                            </div>
                            <div className="world-counter" aria-live="polite">
                                <strong>{String(activeIndex + 1).padStart(2, '0')}</strong>
                                <span>/ {String(total).padStart(2, '0')}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}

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
    const [anchor, setAnchor] = useState(location.hash.slice(1));
    useEffect(() => {
        const changed = () => setAnchor(location.hash.slice(1));
        window.addEventListener('hashchange', changed);
        return () => window.removeEventListener('hashchange', changed);
    }, []);
    const [scrolled, setScrolled] = useState(false);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [worldModal, setWorldModal] = useState(false);
    const showDownload = portalSettings.show_app_page !== false;
    const [newsItems, setNewsItems] = useState([]);
    const introRef = useRef(null);
    const dialogRef = useRef(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const trigger = document.activeElement;
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        dialog.querySelector('button')?.focus();
        function keepFocus(event) {
            if (event.key !== 'Tab') return;
            const controls = dialog.querySelectorAll('button:not(:disabled), a[href]');
            const first = controls[0];
            const last = controls[controls.length - 1];
            if (document.activeElement === (event.shiftKey ? first : last)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            }
        }
        dialog.addEventListener('keydown', keepFocus);
        return () => {
            dialog.removeEventListener('keydown', keepFocus);
            document.body.style.overflow = overflow;
            trigger?.focus({ preventScroll: true });
        };
    }, [sheetOpen, worldModal]);

    const t = Object.fromEntries(
        Object.entries(copy).map(([k, v]) => [k, v[lang].includes('|') ? v[lang].split('|') : v[lang]]),
    );
    Object.assign(t, portalCopy(lang), { mods: t.nav[2] });
    const account = useAccount(t, lang);

    const gameVersion = releaseInfo.version || '0.22';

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
        const onScroll = () => setScrolled(window.scrollY > 28);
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

    const adminLabel = ['Керування сайтом', 'Управление сайтом', 'Site administration'][lang];
    const adminLink = account.user?.can_admin && (
        <a className="staff-link" href="https://admin.failoria.sbs/" title={adminLabel} aria-label={adminLabel}>
            <ShieldCheck size={18} /><span>{adminLabel}</span>
        </a>
    );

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
        if (page === 'home' && ['characters', 'news'].includes(anchor)) return id === anchor;
        return page === id;
    };


    return (
        <>
            <a className="skip-link" href="#main-content">
                {lang === 2 ? 'Skip to content' : lang === 1 ? 'Перейти к содержимому' : 'Перейти до вмісту'}
            </a>
            {/* Clean Player-Only Top Navigation Bar */}
            <header className={'site-header ' + (scrolled || page !== 'home' ? 'solid' : '')}>
                <div className="header-inner">
                    <a className="brand-lockup" href="/">
                        <img className="brand-gcdev" src="/art/gcdev.webp" alt="GCDEV Studio" />
                        <span className="brand-sep" aria-hidden="true" />
                        <img className="brand-failoria" src="/art/logo.webp" alt="Failoria" />
                    </a>

                    <nav className="desktop-nav" aria-label={t.menu}>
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
                        {showDownload && (
                            <a className="header-download" href="/app" title={t.app} aria-label={t.app}><Download size={16} /><span>{t.app}</span></a>
                        )}
                        {adminLink}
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
                            aria-label={account.user ? account.user.name : t.login} title={account.user?.name || t.login}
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
                        <Portal t={t} lang={lang} account={account} user={account.user} showDownload={showDownload} />
                    </Suspense>
                </div>
            ) : (
                <main id="main-content" className="home-main">
                    {/* 1. Edge-to-Edge Cinematic Hero */}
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
                        <div className="hero-inner" ref={introRef}>
                            <div className="hero-eyebrow" data-hero-stagger="">
                                <span>GCDEV Studio</span>
                                <span className="hero-sep" aria-hidden="true">/</span>
                                <span>{t.genre}</span>
                            </div>
                            <h1 className="hero-logo" data-hero-stagger="">
                                <img src="/art/logo.webp" alt="Failoria" />
                            </h1>
                            <p className="hero-tagline" data-hero-stagger="">{t.tagline}</p>
                            <p className="hero-hook" data-hero-stagger="">{t.hook}</p>
                            <div className="hero-cta-row" data-hero-stagger="">
                                {showDownload && <a
                                    className="btn gold lg"
                                    href="/app"
                                    onClick={() => trackEvent('download_click', { location: 'hero' })}
                                >
                                    <Download size={19} />
                                    <span>{t.app}</span>
                                    <span className="plat-mini" aria-hidden="true">
                                        <Smartphone size={14} />
                                        <Monitor size={14} />
                                    </span>
                                </a>}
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

                    {/* 2. Asymmetric 3-Card Bento Strip */}
                    <section className="home-band bento-strip">
                        <a className="bento-card wide reveal-item" data-reveal="" style={{ '--reveal-delay': '0ms' }} href={showDownload ? '/app' : '/wiki#lore'}>
                            <img className="bento-bg" src="/art/luntatta.webp" alt="" loading="lazy" />
                            <div className="bento-content">
                                <span className="eyebrow-sm">Failoria · v{gameVersion}</span>
                                <h3>{t.act}</h3>
                                <p>{t.chapters}</p>
                            </div>
                        </a>

                        <a className="bento-card reveal-item" data-reveal="" style={{ '--reveal-delay': '80ms' }} href="/wiki#sim">
                            <div className="bento-head">
                                <Sparkles size={19} className="cyan-ico" />
                            </div>
                            <h3>{t.simTitle}</h3>
                            <p>{t.simShort}</p>
                            <span className="bento-link">
                                {t.trySim} <ArrowRight size={15} />
                            </span>
                        </a>

                        <a className="bento-card reveal-item" data-reveal="" style={{ '--reveal-delay': '160ms' }} href="/mods">
                            <div className="bento-head">
                                <BookOpen size={19} className="gold-ico" />
                            </div>
                            <h3>{t.mods}</h3>
                            <p>{t.install}</p>
                            <span className="bento-link">
                                {t.openLibrary} <ArrowRight size={15} />
                            </span>
                        </a>
                    </section>

                    {/* 3. 3D Character Coverflow Showcase */}
                    <CharacterCarousel t={t} lang={lang} />

                    {/* 4. Interactive World Scene Opening Showcase */}
                    <WorldSceneShowcase t={t} lang={lang} onOpenWorld={() => setWorldModal(true)} />

                    {/* 4. Lower Editorial Band: Mod Library Preview + News */}
                    <section className="home-band lower-editorial" id="news">
                        <div className="surface-card lower-mods reveal-item" data-reveal="" style={{ '--reveal-delay': '0ms' }}>
                            <div className="card-head">
                                <div>
                                    <h2>{t.mods}</h2>
                                </div>
                                <a className="inline-link" href="/mods">
                                    {t.openLibrary} <ArrowUpRight size={16} />
                                </a>
                            </div>
                            <p className="muted-copy">{t.install}</p>
                            <div className="home-mod-pair">
                                {[
                                    ['story', 'lantern.jpg', ['Нові історії', 'Новые истории', 'New stories']],
                                    ['characters', 'guild.webp', ['Образи героїв', 'Образы героев', 'Character outfits']],
                                ].map(([category, cover, title]) => (
                                    <a className="mini-poster" key={category} href={'/mods?category=' + category}>
                                        <img src={'/art/' + cover} alt="" loading="lazy" />
                                        <div><strong>{title[lang]}</strong></div>
                                    </a>
                                ))}
                            </div>
                        </div>

                        <div className="surface-card lower-news reveal-item" data-reveal="" style={{ '--reveal-delay': '100ms' }}>
                            <div className="card-head">
                                <div>
                                    <span className="eyebrow-sm">{t.nav[4]}</span>
                                    <h2>{t.nav[4]}</h2>
                                </div>
                                <span className="pill gold">v{gameVersion}</span>
                            </div>
                            <div className="news-stack">
                                {newsItems.length > 0 ? (
                                    newsItems.slice(0, 4).map((item) => (
                                        <article className="news-item" key={item.id}>
                                            <img src={item.cover_url || newsCovers[item.cover] || '/art/guild.webp'} alt="" loading="lazy" />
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
                                                <span className="news-tag">{lang === 2 ? 'Update' : lang === 1 ? 'Обновление' : 'Оновлення'}</span>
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

            {/* Clean Minimalist Footer */}
            <footer className="site-footer">
                <div className="footer-inner">
                    <div className="footer-brand">
                        <img src="/art/gcdev.webp" alt="GCDEV Studio" loading="lazy" />
                        <span>© GCDEV Studio · Failoria</span>
                    </div>

                    <div className="footer-devs">
                        <a href="/developers" className="footer-dev-lead">
                            <Code2 size={15} />
                            {lang === 2 ? 'For mod creators' : lang === 1 ? 'Для авторов модов' : 'Для авторів модів'}
                        </a>
                        <span>·</span>
                        <a href="/mods/create">{t.create}</a>
                    </div>

                    <div className="footer-legal">
                        {showDownload && <a href="/app">{t.app}</a>}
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
            <nav className="mobile-tabbar portal-tabbar" aria-label={t.menu}>
                <a href="/" className={isCurrent('home') ? 'active' : ''}>
                    <Home size={19} />
                    <span>{t.nav[0]}</span>
                </a>
                <a href="/#characters" className={isCurrent('characters') ? 'active' : ''}>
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
                <button type="button" aria-expanded={sheetOpen} className={sheetOpen ? 'active' : ''} onClick={() => setSheetOpen(!sheetOpen)}>
                    <Menu size={19} />
                    <span>{t.menu}</span>
                </button>
            </nav>

            {/* Mobile Slide-Up Menu Sheet */}
            {sheetOpen && (
                <div className="sheet-backdrop" onClick={() => setSheetOpen(false)}>
                    <div
                        className="bottom-sheet" ref={dialogRef}
                        role="dialog"
                        aria-modal="true"
                        aria-label={t.menu}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="sheet-handle" />
                        <div className="sheet-head">
                            <strong>Failoria · {t.menu}</strong>
                            <button type="button" aria-label={t.close} className="icon-btn" onClick={() => setSheetOpen(false)}>
                                <X size={16} />
                            </button>
                        </div>
                        <div className="sheet-list">
                            {adminLink}
                            {showDownload && (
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
                                <span>{lang === 2 ? 'For mod creators' : lang === 1 ? 'Для авторов модов' : 'Для авторів модів'}</span>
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
                    <article ref={dialogRef} role="dialog" aria-modal="true" aria-label={t.about} className="world-modal surface-card" onClick={(e) => e.stopPropagation()}>
                        <div className="card-head">
                            <h3>{t.about}</h3>
                            <button type="button" aria-label={t.close} className="icon-btn" onClick={() => setWorldModal(false)}>
                                <X size={17} />
                            </button>
                        </div>
                        <p className="detail-prose">{t.aboutText}</p>
                        <p className="muted-copy">{t.chapters}</p>
                        <div className="spotlight-actions">
                            {showDownload && <a className="btn gold" href="/app">
                                <Download size={17} />
                                {t.app}
                            </a>}
                            <a className="btn outline" href="/wiki#sim">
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
