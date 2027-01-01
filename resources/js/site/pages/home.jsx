import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Download, Heart, Languages, RotateCcw } from 'lucide-react';
import { api, portal } from '../../shared/api';
import { trackEvent } from '../../shared/firebase';
import skills from '../../skills.json';
import { bg, cast, date, explain, icon, moods, newsCover, person, pose, useL, useLoad, useSite } from '../core';
import prologue from '../data/prologue.json';
import story from '../data/story.json';
import { Poll } from '../poll';

const showApp = portal.show_app_page !== false;

function Hero() {
    const l = useL();
    const { theme } = useSite();
    return (
        <section className="hero" data-theme-art={theme}>
            <img className="hero-day" src={bg('cover')} alt={l('Герой падає з неба, а богиня тягне до нього руку', 'Герой падает с неба, а богиня тянет к нему руку', 'The hero tumbles out of the sky while a goddess reaches after him')} fetchPriority="high" />
            {theme === 'night' && (
                <div className="hero-night" aria-hidden="true">
                    <img src={bg('capital_gate_night')} alt="" />
                    <img className="n1" src={pose('kaede_travel', 'joy')} alt="" />
                    <img className="n3" src={pose('toru', 'thoughtful')} alt="" />
                    <img className="n2" src={pose('hero', 'joy')} alt="" />
                </div>
            )}
            <div className="wrap hero-in">
                <h1>{l('Не той призов, не та Система', 'Не тот призыв, не та Система', 'Wrong summon, wrong System')}</h1>
                <p>{l(
                    'Богиня хотіла врятувати іншого. Врятувала тебе. Тепер у тебе шість зламаних навичок, один черевик і цілий світ попереду.',
                    'Богиня хотела спасти другого. Спасла тебя. Теперь у тебя шесть сломанных навыков, один ботинок и целый мир впереди.',
                    'The goddess meant to save someone else. She saved you. Now you have six broken skills, one shoe and a whole world ahead.',
                )}</p>
                <div className="row">
                    {showApp && <a className="btn main" href="/app"><Download size={19} />{l('Завантажити гру', 'Скачать игру', 'Download the game')}</a>}
                    <a className="btn glass" href="#prologue">{l('Зіграти пролог', 'Сыграть пролог', 'Play the prologue')}</a>
                </div>
            </div>
        </section>
    );
}

/* Пролог: справжні репліки зі сценарію гри, номер — рядок у prologue.json. */
const script = [
    ['n', 67, 'thoughtful'],
    ['n', 69, 'thoughtful'],
    ['e', 70, 'joy'],
    ['n', 72, 'confused'],
    ['e', 73, 'confused'],
    ['h', 74, 'shock'],
    ['e', 75, 'scared'],
    ['n', 77, 'scared'],
    ['?', 80, 'scared', [[81, [['h', 82, 'shock'], ['e', 83, 'shy']]], [84, [['e', 85, 'sorrow']]]]],
    ['h', 87, 'shock'],
    ['e', 88, 'cry'],
    ['e', 89, 'sorry'],
    ['h', 90, 'sorry'],
    ['e', 91, 'scared'],
    ['h', 92, 'shock'],
];

function Prologue() {
    const l = useL();
    const { lang } = useSite();
    const [lines, setLines] = useState(script);
    const [at, setAt] = useState(0);
    const [shown, setShown] = useState(0);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const line = lines[at];
    const text = line ? prologue[line[1]][lang] : '';
    const full = still || shown >= text.length;

    useEffect(() => {
        setShown(0);
    }, [at, lang]);
    useEffect(() => {
        if (full) return undefined;
        const t = setTimeout(() => setShown((n) => n + 2), 26);
        return () => clearTimeout(t);
    }, [shown, full]);

    const next = () => {
        if (!full) return setShown(text.length);
        if (line[0] !== '?') setAt(at + 1);
        return undefined;
    };
    const choose = (extra) => {
        setLines([...lines.slice(0, at + 1), ...extra, ...lines.slice(at + 1)]);
        setAt(at + 1);
    };
    const mood = line ? line[2] : 'joy';
    const who = { e: l(person('elia').name), h: l('Герой', 'Герой', 'Hero'), n: '', '?': '' };

    return (
        <section className="novel" id="prologue" aria-label={l('Пролог', 'Пролог', 'Prologue')}>
            <img className="novel-bg" src={bg('hall')} alt="" loading="lazy" />
            <img className="novel-who" key={mood} src={pose('elia', ['confused', 'joy', 'shock', 'scared', 'shy', 'sorrow', 'sorry', 'cry', 'thoughtful'].includes(mood) ? mood : 'joy')} alt={l(person('elia').name)} loading="lazy" />
            <div className="wrap">
                {line ? (
                    <div className="say" data-kind={line[0]}>
                        {who[line[0]] && <b className="say-name">{who[line[0]]}</b>}
                        <p aria-live="polite"><span>{still ? text : text.slice(0, shown)}</span><span className="ghost" aria-hidden="true">{still ? '' : text.slice(shown)}</span></p>
                        {line[0] === '?' ? (
                            <div className="say-choices">
                                {line[3].map(([id, extra]) => <button type="button" key={id} onClick={() => choose(extra)}>{prologue[id][lang]}</button>)}
                            </div>
                        ) : (
                            <button type="button" className="say-next" onClick={next}>
                                {full ? l('Далі', 'Дальше', 'Next') : l('Показати все', 'Показать всё', 'Show all')}<ArrowRight size={17} />
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="say end">
                        <p>{l('Далі богиня відчиняє сховище навичок. Обери свої шість або продовжуй у грі.', 'Дальше богиня открывает хранилище навыков. Выбери свои шесть или продолжай в игре.', 'Next, the goddess opens the vault of skills. Pick your six, or carry on in the game.')}</p>
                        <div className="row">
                            <a className="btn main" href="/wiki#sim">{l('Обрати навички', 'Выбрать навыки', 'Pick skills')}</a>
                            <button type="button" className="btn line" onClick={() => { setLines(script); setAt(0); }}><RotateCcw size={17} />{l('Спочатку', 'Сначала', 'Restart')}</button>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}

function Party({ site, reload }) {
    const l = useL();
    const { account } = useSite();
    const party = cast.filter((c) => c.group === 'party');
    const [id, setId] = useState('elia');
    const [mood, setMood] = useState('joy');
    const [note, setNote] = useState('');
    const who = person(id);
    const votes = site?.votes || {};
    const pick = (next) => {
        setId(next);
        setMood(person(next).poses.includes('joy') ? 'joy' : person(next).poses[0]);
    };
    const vote = async () => {
        if (!account.user) return location.assign('/account');
        try {
            await api('vote/hero', 'PUT', { hero: id });
            reload();
        } catch (e) {
            setNote(l(explain(e)));
        }
        return undefined;
    };
    return (
        <section className="party">
            <div className="wrap party-in">
                <div className="party-stage">
                    <img className="party-bg" src={bg(who.bg)} alt="" loading="lazy" />
                    <img className="party-who" key={id + mood} src={pose(id, mood)} alt={`${l(who.name)}: ${l(moods[mood])}`} loading="lazy" />
                </div>
                <div className="party-text">
                    <h2>{l('З ким ітимеш', 'С кем пойдёшь', 'Who walks with you')}</h2>
                    <div className="party-pick" role="group" aria-label={l('Оберіть героя', 'Выберите героя', 'Choose a character')}>
                        {party.map((c) => (
                            <button type="button" key={c.id} aria-pressed={c.id === id} aria-label={l(c.name)} title={l(c.name)} onClick={() => pick(c.id)}>
                                <img src={pose(c.id, 'base-s')} alt="" loading="lazy" />
                            </button>
                        ))}
                    </div>
                    <h3>{l(who.name)}</h3>
                    <p className="role">{l(who.role)}</p>
                    <p>{l(who.bio)}</p>
                    <div className="moods">
                        {who.poses.slice(0, 6).map((m) => <button type="button" key={m} aria-pressed={m === mood} onClick={() => setMood(m)}>{l(moods[m])}</button>)}
                    </div>
                    <div className="row">
                        <button type="button" className="btn line" aria-pressed={site?.my_hero === id} onClick={vote}>
                            <Heart size={18} fill={site?.my_hero === id ? 'currentColor' : 'none'} />
                            {site?.my_hero === id ? l('Ваш улюблений', 'Ваш любимый', 'Your favourite') : l('Улюблений герой', 'Любимый герой', 'Make favourite')}
                            {votes[id] > 0 && <em>{votes[id]}</em>}
                        </button>
                        <a className="more" href="/characters">{l(`Усі ${cast.length} героїв і монстрів`, `Все ${cast.length} героев и монстров`, `All ${cast.length} heroes and monsters`)}<ArrowRight size={17} /></a>
                    </div>
                    {note && <p role="status">{note}</p>}
                </div>
            </div>
        </section>
    );
}

function Chapters() {
    const l = useL();
    return (
        <section className="chapters">
            <div className="wrap head">
                <h2>{l('Перша дія вже написана', 'Первый акт уже написан', 'Act one is already written')}</h2>
                <p>{l('Пролог і п’ять розділів: від стогу сіна до столиці. Друга дія — в роботі.', 'Пролог и пять глав: от стога сена до столицы. Второй акт — в работе.', 'A prologue and five chapters, from a haystack to the capital. Act two is in the works.')}</p>
            </div>
            <ol className="strip">
                {story.chapters.map((c, i) => (
                    <li key={c.bg} tabIndex={0} data-next={i === 6 || undefined}>
                        <img src={bg(i === 6 ? 'capital_gate_night' : c.bg)} alt="" loading="lazy" />
                        <div><small>{l(c.label)}</small><strong>{l(c.title)}</strong></div>
                    </li>
                ))}
            </ol>
        </section>
    );
}

const speakers = [
    ['rat', 'rage', 'rats', 0], ['minotaur', 'rage', 'elite', 2], ['kraken', 'rage', 'kraken', 1], ['mushroom', 'confused', 'golems', 2],
    ['dog', 'rage', 'dog', 0], ['skeleton', 'smug', 'elite', 1], ['dragon', 'indifferent', 'dragon', 0], ['golem', 'confused', 'golems', 0], ['ant_queen', 'rage', 'queen', 1], ['rat', 'confused', 'rats', 1],
];

function Tongues() {
    const l = useL();
    const [at, setAt] = useState(0);
    const [known, setKnown] = useState(false);
    const [who, mood, key, n] = speakers[at];
    const noise = [l('ГР-Р-Р-Р!', 'ГР-Р-Р-Р!', 'GRRRR!'), l('Р-Р-РА-А-А!', 'Р-Р-РА-А-А!', 'RRRAAAH!'), l('БУЛЬ-БУЛЬ!', 'БУЛЬ-БУЛЬ!', 'BLUB BLUB!'), l('Пф-ф-ф…', 'Пф-ф-ф…', 'Pfff…')][who === 'kraken' ? 2 : who === 'mushroom' ? 3 : at % 2];
    return (
        <section className="tongues">
            <img className="tongues-bg" src={bg('dungeon_core')} alt="" loading="lazy" />
            <div className="wrap tongues-in">
                <div className="tongues-foe">
                    <p className="bubble" key={at + String(known)} data-loud={!known || undefined}>{known ? l(story.growls[key][n]) : noise}</p>
                    <img key={at} src={pose(who, mood)} alt={l(person(who).name)} loading="lazy" />
                </div>
                <div className="tongues-text">
                    <h2>{l('У бою слухай уважно', 'В бою слушай внимательно', 'Listen closely in battle')}</h2>
                    <p>{l(
                        'Навичок дев’ятнадцять, обереш шість. З Мовою Всіх Рас ти почуєш, про що насправді гарчать монстри.',
                        'Навыков девятнадцать, выберешь шесть. С Языком Всех Рас ты услышишь, о чём на самом деле рычат монстры.',
                        'There are nineteen skills and you pick six. With the Tongue of All Races you’ll hear what the monsters are really growling about.',
                    )}</p>
                    <div className="row">
                        <button type="button" className="btn gold" aria-pressed={known} onClick={() => setKnown(!known)}>
                            <Languages size={19} />{known ? l('Вимкнути навичку', 'Выключить навык', 'Turn the skill off') : l('Увімкнути навичку', 'Включить навык', 'Turn the skill on')}
                        </button>
                        <button type="button" className="btn glass" onClick={() => setAt((at + 1) % speakers.length)}>{l('Інший монстр', 'Другой монстр', 'Another monster')}</button>
                    </div>
                    <a className="skill-row" href="/wiki#sim" aria-label={l('Симулятор призову', 'Симулятор призыва', 'Summon simulator')}>
                        {skills.slice(0, 12).map((s) => <img key={s.id} src={icon(s.id)} alt="" loading="lazy" />)}
                    </a>
                    <a className="more" href="/wiki#sim">{l('Зібрати свою шістку', 'Собрать свою шестёрку', 'Build your six')}<ArrowRight size={17} /></a>
                </div>
            </div>
        </section>
    );
}

function Fresh({ site, setSite }) {
    const l = useL();
    const { lang } = useSite();
    const [news] = useLoad('news');
    const items = (news || []).slice(0, 3);
    const doing = (site?.roadmap || []).filter((x) => x.status === 'doing').slice(0, 3);
    const poll = site?.polls?.[0];
    if (!items.length && !doing.length && !poll) return null;
    return (
        <section className="fresh wrap">
            {items.length > 0 && (
                <div className="fresh-news">
                    <div className="head"><h2>{l('Новини', 'Новости', 'News')}</h2><a className="more" href="/news">{l('Усі новини', 'Все новости', 'All news')}<ArrowRight size={17} /></a></div>
                    <div className="news-grid">
                        {items.map((n) => (
                            <a className="news-card" key={n.id} href={'/news/' + n.slug}>
                                <img src={newsCover(n)} alt="" loading="lazy" />
                                <time dateTime={n.published_at}>{date(n.published_at, lang)}</time>
                                <strong>{n.title[lang]}</strong>
                            </a>
                        ))}
                    </div>
                </div>
            )}
            {(doing.length > 0 || poll) && (
                <div className="fresh-side">
                    {doing.length > 0 && (
                        <div>
                            <h3>{l('Зараз робимо', 'Сейчас делаем', 'In the works')}</h3>
                            <ul className="doing">{doing.map((x) => <li key={x.id}>{x.title[lang]}</li>)}</ul>
                            <a className="more" href="/roadmap">{l('Усі плани', 'Все планы', 'Full roadmap')}<ArrowRight size={17} /></a>
                        </div>
                    )}
                    {poll && <Poll poll={poll} onChange={(p) => setSite({ ...site, polls: site.polls.map((x) => (x.id === p.id ? p : x)) })} />}
                </div>
            )}
        </section>
    );
}

function Landing({ land }) {
    const l = useL();
    return (
        <section className="landing">
            <img className="landing-bg" src={bg('meadow')} alt="" loading="lazy" />
            <img className="landing-shoe" ref={land} src="/art/w/shoe.webp" alt={l('Загублений черевик', 'Потерянный ботинок', 'The lost shoe')} loading="lazy" />
            <div className="wrap">
                <h2>{l('Черевик приземлився. Твоя черга', 'Ботинок приземлился. Твоя очередь', 'The shoe has landed. Your turn')}</h2>
                {showApp && <a className="btn main" href="/app" onClick={() => trackEvent('cta_download')}><Download size={19} />{l('Завантажити для Android', 'Скачать для Android', 'Download for Android')}</a>}
            </div>
        </section>
    );
}

/** Черевик вилітає з першого екрана й падає поруч зі сторінкою аж до лугу. */
function Shoe({ land }) {
    const ref = useRef(null);
    useEffect(() => {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
        let queued = 0;
        const draw = () => {
            queued = 0;
            const el = ref.current;
            const goal = land.current;
            if (!el || !goal) return;
            if (innerWidth < 1380) {
                el.style.opacity = 0;
                goal.style.opacity = 1;
                return;
            }
            const r = goal.getBoundingClientRect();
            const from = innerHeight * 0.55;
            const until = r.top + scrollY - innerHeight * 0.62;
            const p = Math.min(1, Math.max(0, (scrollY - from) / (until - from)));
            const y = innerHeight * 0.16 + (r.top - innerHeight * 0.16) * p ** 3;
            const edge = innerWidth - 104 + Math.sin(p * 22) * 12;
            const x = edge + (r.left - edge) * p ** 8;
            el.style.opacity = scrollY > from && p < 1 ? 1 : 0;
            goal.style.opacity = p < 1 ? 0 : 1;
            el.style.transform = `translate(${x}px, ${y}px) rotate(${p * 1440}deg)`;
        };
        const ask = () => {
            queued ||= requestAnimationFrame(draw);
        };
        draw();
        window.addEventListener('scroll', ask, { passive: true });
        window.addEventListener('resize', ask);
        return () => {
            cancelAnimationFrame(queued);
            window.removeEventListener('scroll', ask);
            window.removeEventListener('resize', ask);
        };
    }, []);
    return <img className="shoe" ref={ref} src="/art/w/shoe.webp" alt="" aria-hidden="true" />;
}

export default function Home() {
    const { account } = useSite();
    const [site, setSite, reload] = useLoad('site', [account.user?.id]);
    const land = useRef(null);
    return (
        <>
            <Hero />
            <Prologue />
            <Party site={site || null} reload={reload} />
            <Chapters />
            <Tongues />
            <Fresh site={site || null} setSite={setSite} />
            <Landing land={land} />
            <Shoe land={land} />
        </>
    );
}
