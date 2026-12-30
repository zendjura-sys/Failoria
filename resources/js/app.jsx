import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { animate } from 'animejs';
import {
    BookOpen,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Download,
    Globe,
    Menu,
    Play,
    X,
} from 'lucide-react';
import { copy, languages, heroes, sections } from './copy';
import script from './prologue.json';

const root = document.getElementById('app');
const download = root.dataset.download;
const landscapes = ['cover.jpg', 'luntatta.webp', 'mountains.webp'];
const languageNames = ['Українська', 'Русский', 'English'];

function enter(element) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animation = animate(element, { opacity: [0, 1], y: [12, 0], duration: 460, ease: 'outQuad' });
    return () => animation.revert();
}

function Heading({ children }) {
    return (
        <h2>
            <i />
            {children}
            <i />
        </h2>
    );
}

function Modal({ title, close, children, wide }) {
    const ref = useRef(null);
    useEffect(() => {
        const dialog = ref.current;
        dialog.showModal();
        const cancel = enter(dialog);
        return () => {
            cancel?.();
            dialog.close();
        };
    }, []);
    return (
        <dialog
            ref={ref}
            aria-labelledby="panel-title"
            className={wide ? 'wide' : ''}
            onCancel={close}
            onClick={(e) => {
                if (e.target === ref.current) close();
            }}
        >
            <article>
                <button className="close" aria-label={title} onClick={close}>
                    <X />
                </button>
                {children}
            </article>
        </dialog>
    );
}

function Prologue({ t, lang }) {
    const [path, setPath] = useState([67]);
    const line = path.at(-1);
    const next = {
        67: 69,
        69: 70,
        70: 72,
        72: 73,
        73: 74,
        74: 75,
        75: 77,
        77: 80,
        82: 83,
        83: 87,
        85: 87,
        87: 88,
        88: 89,
        89: 90,
        90: 91,
        91: 92,
        92: 0,
    };
    const speaker = [70, 73, 75, 83, 85, 88, 89, 91].includes(line)
        ? t.names[1]
        : [74, 82, 87, 90, 92].includes(line)
          ? t.names[0]
          : '';
    return (
        <div className="scene">
            <h3 id="panel-title">{t.sample}</h3>
            <img src="/art/elia.webp" alt="" />
            <div className="speech">
                <div aria-live="polite">
                    <strong>{speaker}</strong>
                    <p>{line ? script[line][lang] : t.end}</p>
                </div>
                <div className="actions">
                    {path.length > 1 && (
                        <button
                            className="icon"
                            aria-label={t.back}
                            onClick={() => setPath(path.slice(0, -1))}
                        >
                            <ChevronLeft />
                        </button>
                    )}
                    {line === 80 ? (
                        [81, 84].map((id) => (
                            <button key={id} className="btn" onClick={() => setPath([...path, id + 1])}>
                                {script[id][lang]}
                            </button>
                        ))
                    ) : (
                        <button
                            className="btn gold"
                            onClick={() => setPath(line ? [...path, next[line]] : [67])}
                        >
                            {line ? t.next : t.restart}
                            <ChevronRight />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

function App() {
    const [lang, changeLang] = useState(() => {
        try {
            return Math.max(0, languages.indexOf(localStorage.getItem('locale')));
        } catch {
            return 0;
        }
    });
    const [panel, open] = useState(null);
    const [menu, toggle] = useState(false);
    const [active, highlight] = useState('home');
    const [slide, select] = useState(0);
    const intro = useRef(null);
    const t = Object.fromEntries(
        Object.entries(copy).map(([k, v]) => [k, v[lang].includes('|') ? v[lang].split('|') : v[lang]]),
    );
    const play = (
        <button className="btn gold" onClick={() => open('play')}>
            <Play size={18} fill="currentColor" />
            {t.play}
        </button>
    );
    const android = /^https:\/\//.test(download) && (
        <a className="btn gold" href={download}>
            <Download size={19} />
            {t.download} · Android
        </a>
    );
    useEffect(() => {
        document.documentElement.lang = languages[lang];
        document.title = 'Failoria — ' + t.tagline;
        try {
            localStorage.setItem('locale', languages[lang]);
        } catch {
            /* Session only. */
        }
    }, [lang]);
    useEffect(() => {
        const update = () =>
            highlight(
                window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2
                    ? 'mods'
                    : sections
                          .filter(
                              (id) =>
                                  document.getElementById(id).getBoundingClientRect().top <=
                                  innerHeight * 0.38,
                          )
                          .at(-1) || 'home',
            );
        const escape = (e) => {
            if (e.key === 'Escape') toggle(false);
        };
        update();
        addEventListener('scroll', update, { passive: true });
        addEventListener('keydown', escape);
        const cancel = enter(intro.current);
        return () => {
            cancel?.();
            removeEventListener('scroll', update);
            removeEventListener('keydown', escape);
        };
    }, []);
    const move = (delta) => select((slide + delta + landscapes.length) % landscapes.length);
    return (
        <>
            <header>
                <div className="bar">
                    <a href="#home" onClick={() => toggle(false)}>
                        <img src="/art/logo.webp" alt="Failoria" />
                    </a>
                    <nav className={menu ? 'open' : ''}>
                        {sections.map((id, i) => (
                            <a
                                key={id}
                                href={'#' + id}
                                aria-current={active === id ? 'location' : undefined}
                                onClick={() => toggle(false)}
                            >
                                {t.nav[i]}
                            </a>
                        ))}
                    </nav>
                    <label className="language">
                        <Globe size={18} />
                        {lang === 0 ? 'UA' : languages[lang].toUpperCase()}
                        <ChevronDown size={15} />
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
                    <button
                        className="hamburger"
                        aria-label={t.menu}
                        aria-expanded={menu}
                        onClick={() => toggle(!menu)}
                    >
                        {menu ? <X /> : <Menu />}
                    </button>
                </div>
            </header>
            <main>
                <section id="home">
                    {landscapes.map((file, i) => (
                        <img
                            key={file}
                            alt=""
                            className={'landscape ' + (slide === i ? 'shown' : '')}
                            src={'/art/' + file}
                            fetchPriority={i ? 'low' : 'high'}
                        />
                    ))}
                    <div className="stars" aria-hidden="true" />
                    <div className="intro" ref={intro}>
                        <span className="eyebrow">
                            <i />
                            {t.genre}
                            <i />
                        </span>
                        <h1>
                            <img src="/art/logo.webp" alt="Failoria" />
                        </h1>
                        <p>{t.tagline}</p>
                        <div className="actions">
                            {play}
                            <button className="btn" onClick={() => open('about')}>
                                <BookOpen size={20} />
                                {t.about}
                            </button>
                        </div>
                    </div>
                    <div className="slider">
                        <button aria-label={t.back} onClick={() => move(-1)}>
                            <ChevronLeft />
                        </button>
                        {landscapes.map((file, i) => (
                            <button
                                key={file}
                                aria-label={String(i + 1)}
                                aria-pressed={slide === i}
                                onClick={() => select(i)}
                            >
                                <span />
                            </button>
                        ))}
                        <button aria-label={t.next} onClick={() => move(1)}>
                            <ChevronRight />
                        </button>
                    </div>
                </section>
                <section id="characters" className="wrap">
                    <Heading>{t.nav[1]}</Heading>
                    <div className="cast">
                        {heroes.map((id, i) => (
                            <button key={id} onClick={() => open(i)}>
                                <img src={'/art/' + id + '.webp'} alt="" />
                                <span>{t.names[i]}</span>
                            </button>
                        ))}
                    </div>
                </section>
                <section id="news" className="wrap">
                    <Heading>{t.nav[2]}</Heading>
                    <div className="news">
                        {[t.newsTitle, t.act].map((title, i) => (
                            <article key={i}>
                                <img loading="lazy" src={'/art/' + landscapes[2 - i]} alt="" />
                                <div>
                                    <strong>v0.{22 - i}</strong>
                                    <h3>{title}</h3>
                                    <p>{i ? t.chapters : t.update}</p>
                                </div>
                            </article>
                        ))}
                    </div>
                </section>
                <section id="mods" className="wrap">
                    <Heading>{t.nav[3]}</Heading>
                    <article className="mod">
                        <img loading="lazy" src="/art/lantern.jpg" alt="" />
                        <div>
                            <h3>{t.mod}</h3>
                            <p>{t.install}</p>
                            <a className="btn" href="/lantern.zip" download>
                                <Download size={18} />
                                {t.download} ZIP
                            </a>
                        </div>
                    </article>
                </section>
            </main>
            <footer>
                <img src="/art/gcdev.webp" alt="GCDEV Studio" loading="lazy" />© GCDEV Studio · Failoria{' '}
                {android}
            </footer>
            {panel !== null && (
                <Modal key={panel} wide={panel === 'play'} title={t.close} close={() => open(null)}>
                    {panel === 'play' ? (
                        <Prologue lang={lang} t={t} />
                    ) : panel === 'about' ? (
                        <div className="details">
                            <h3 id="panel-title">{t.about}</h3>
                            <p>{t.aboutText}</p>
                            <p>{t.chapters}</p>
                            <div className="actions">
                                {play}
                                {android}
                            </div>
                        </div>
                    ) : (
                        <div className="details bio">
                            <img alt="" src={'/art/' + heroes[panel] + '.webp'} />
                            <h3 id="panel-title">{t.names[panel]}</h3>
                            <p>{t.bios[panel]}</p>
                            <div className="actions">
                                {[-1, 1].map((n) => (
                                    <button
                                        key={n}
                                        className="icon"
                                        aria-label={n < 0 ? t.back : t.next}
                                        onClick={() => open((panel + n + heroes.length) % heroes.length)}
                                    >
                                        {n < 0 ? <ChevronLeft /> : <ChevronRight />}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </Modal>
            )}
        </>
    );
}
createRoot(root).render(<App />);
