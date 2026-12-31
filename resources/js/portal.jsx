import { useMemo, useState } from 'react';
import {
    ArrowUpRight,
    BookOpen,
    Check,
    Code2,
    Copy,
    Download,
    FileText,
    Layers,
    Library,
    Plus,
    RefreshCw,
    Search,
    Share2,
    ShieldCheck,
    Sparkles,
    Terminal,
    Users,
} from 'lucide-react';
import { AccountPage, Catalog, ModCreatePage, ModDetailPage } from './player';
import { DownloadPage } from './releases';
import { trackEvent } from './firebase';
import skills from './skills.json';

export { Admin } from './admin';
export { useAccount } from './player';

const appEl = document.getElementById('app');
export const page = appEl.dataset.page;
export const modSlug = appEl.dataset.slug || '';
export const releaseInfo = (() => {
    try {
        return JSON.parse(appEl.dataset.release || 'null') || {};
    } catch {
        return {};
    }
})();

const pick = (lang) => (uk, ru, en) => [uk, ru, en][lang];

const strings = {
    admin: ['Панель керування Failoria', 'Панель управления Failoria', 'Failoria Admin'],
    denied: [
        'Цей акаунт не має прав адміністратора.',
        'У этого аккаунта нет прав администратора.',
        'This account has no administrator access.',
    ],
    ready: ['Доступно', 'Доступно', 'Available'],
    pending: ['Не опубліковано', 'Не опубликовано', 'Unpublished'],
    check: ['Перевірка доступу…', 'Проверка доступа…', 'Checking access…'],
    community: ['Симулятор призову', 'Симулятор призыва', 'Summon Simulator'],
    wiki: ['Вікі', 'Вики', 'Wiki'],
    docs: ['Документація', 'Документация', 'Documentation'],
    developers: ['Розробникам', 'Разработчикам', 'Developers'],
    rules: ['Правила спільноти', 'Правила сообщества', 'Community rules'],
    privacy: ['Політика конфіденційності', 'Политика конфиденциальности', 'Privacy Policy'],
    terms: ['Умови використання', 'Условия использования', 'Terms of Use'],
    operator: ['Оператор і володілець даних', 'Оператор и владелец данных', 'Operator and data controller'],
    app: ['Завантажити гру', 'Скачать игру', 'Download game'],
    account: ['Акаунт', 'Аккаунт', 'Account'],
    login: ['Увійти', 'Войти', 'Sign in'],
    logout: ['Вийти', 'Выйти', 'Sign out'],
    guest: ['Гостьовий режим', 'Гостевой режим', 'Guest mode'],
    error: [
        'Не вдалося під’єднатися. Спробуй ще раз.',
        'Не удалось подключиться. Попробуй ещё раз.',
        'Connection failed. Try again.',
    ],
    search: ['Знайти навичку…', 'Найти навык…', 'Find a skill…'],
    nothing: ['Нічого не знайдено', 'Ничего не найдено', 'No matches'],
    earned: ['Сюжетне пробудження', 'Сюжетное пробуждение', 'Story unlock'],
    build: ['Симулятор призову · 6 із 12', 'Симулятор призыва · 6 из 12', 'Summon Simulator · 6 of 12'],
    share: [
        'У грі Елія видає 12 випадкових навичок із 18, а ти обираєш 6. Випробуй механіку тут і поділися білдом.',
        'В игре Элия выдаёт 12 случайных навыков из 18, а ты выбираешь 6. Испытай механику здесь и поделись билдом.',
        'In Failoria, Elia deals 12 random skills out of 18 and you pick 6. Try the mechanic here and share your draft.',
    ],
    link: ['Поділитися білдом', 'Поделиться билдом', 'Share build'],
    copied: ['Посилання скопійовано', 'Ссылка скопирована', 'Link copied'],
    intro: ['Початок гри', 'Начало игры', 'Getting started'],
    guide: [
        'Натисни «Завантажити гру» й обери магазин або файл для свого пристрою. Для прямого завантаження звір розмір і SHA-256 перед установленням.',
        'Нажми «Скачать игру» и выбери магазин или файл для своего устройства. При прямой загрузке сверь размер и SHA-256 перед установкой.',
        'Select “Download game” and choose a store or installer for your device. For direct downloads, verify file size and SHA-256.',
    ],
    create: ['Оформлення сторінки мода', 'Оформление страницы мода', 'Create mod page'],
    conduct: [
        'Позначай спойлери та контент 18+. Поважай інших гравців і не публікуй чужі особисті дані. Поширюй лише моди, на які маєш права. Не додавай до архівів виконуваних файлів.',
        'Отмечай спойлеры и контент 18+. Уважай других игроков и не публикуй чужие личные данные. Распространяй только моды, на которые имеешь права. Не добавляй в архивы исполняемые файлы.',
        'Tag spoilers and 18+ content. Respect other players and never share private data. Only distribute mods you have rights to share. No executables.',
    ],
    'mod-create': ['Оформлення сторінки мода', 'Оформление страницы мода', 'Create mod page'],
    'mod-detail': ['Бібліотека модів', 'Библиотека модов', 'Mod Library'],
};

export const portalCopy = (lang) => Object.fromEntries(Object.entries(strings).map(([k, v]) => [k, v[lang]]));

const legal = document.getElementById('legal')?.dataset;
const legalSections = legal ? JSON.parse(legal.sections) : [];

function LegalDocument({ lang, t }) {
    return (
        <article className="legal-doc surface-card">
            {legalSections.map(([heading, body], index) => (
                <section key={index}>
                    <h2>{heading[lang]}</h2>
                    <p>{body[lang]}</p>
                </section>
            ))}
            <h2>{t.operator}</h2>
            <p>
                {legal.operator} · <a href={'mailto:' + legal.email}>{legal.email}</a>
            </p>
            <div className="legal-links-row">
                {[page === 'privacy' ? 'terms' : 'privacy', 'rules'].map((id) => (
                    <a className="btn outline sm" href={'/' + id} key={id}>
                        {t[id]}
                        <ArrowUpRight size={15} />
                    </a>
                ))}
            </div>
        </article>
    );
}

/* ============================================================================
   WIKI & SUMMON SIMULATOR (6 of 12 random roll from 18 EX/SSS skills)
   ============================================================================ */
function rollTwelve(pool) {
    const copyPool = [...pool];
    for (let i = copyPool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copyPool[i], copyPool[j]] = [copyPool[j], copyPool[i]];
    }
    return copyPool.slice(0, 12).map((s) => s.id);
}

function WikiAndSimulator({ t, lang }) {
    const l = pick(lang);
    const starterPool = useMemo(() => skills.filter((s) => s.id !== 'oath'), []);
    const hashPicked = useMemo(
        () =>
            starterPool
                .filter((s) => location.hash.slice(1).split(',').includes(s.id))
                .slice(0, 6)
                .map((s) => s.id),
        [starterPool],
    );

    const [mode, setMode] = useState(page === 'community' || hashPicked.length > 0 ? 'sim' : 'sim');
    const [rankFilter, setRankFilter] = useState('all');
    const [query, setQuery] = useState('');
    const [feedback, setFeedback] = useState('');
    const [rolledIds, setRolledIds] = useState(() => {
        if (hashPicked.length > 0) {
            const rest = starterPool
                .map((s) => s.id)
                .filter((id) => !hashPicked.includes(id));
            return [...hashPicked, ...rest.slice(0, 12 - hashPicked.length)];
        }
        return rollTwelve(starterPool);
    });
    const [picked, setPicked] = useState(hashPicked);

    const reroll = () => {
        const nextRoll = rollTwelve(starterPool);
        setRolledIds(nextRoll);
        setPicked([]);
        setFeedback('');
        history.replaceState(null, '', location.pathname);
        trackEvent('summon_roll', { count: 12 });
    };

    const togglePick = (id) => {
        const next = picked.includes(id)
            ? picked.filter((k) => k !== id)
            : picked.length < 6
              ? [...picked, id]
              : picked;
        setPicked(next);
        setFeedback('');
        history.replaceState(null, '', location.pathname + (next.length ? '#' + next.join(',') : ''));
    };

    const shareBuild = async () => {
        trackEvent('summon_share', { skills: picked.join(',') });
        try {
            await navigator.clipboard.writeText(location.href);
            setFeedback(t.copied);
        } catch {
            setFeedback(location.href);
        }
    };

    const visibleSkills = useMemo(() => {
        const base =
            mode === 'sim'
                ? rolledIds.map((id) => starterPool.find((s) => s.id === id)).filter(Boolean)
                : skills;
        const q = query.trim().toLowerCase();
        return base.filter((s) => {
            if (rankFilter !== 'all' && s.rank !== rankFilter) return false;
            return !q || [s.rank, s.name[lang], s.info[lang]].join(' ').toLowerCase().includes(q);
        });
    }, [mode, rolledIds, starterPool, rankFilter, query, lang]);

    const pickedObjects = picked.map((id) => skills.find((s) => s.id === id)).filter(Boolean);

    return (
        <section className="wiki-section">
            <div className="sub-hero">
                <div className="sub-hero-bg" aria-hidden="true">
                    <img src="/art/hall.webp" alt="" />
                </div>
                <div className="sub-hero-inner">
                    <div>
                        <div className="crumb">
                            <a href="/">{t.nav[0]}</a> / <span>{t.wiki}</span>
                        </div>
                        <h1>{l('Вікі та Симулятор призову', 'Вики и Симулятор призыва', 'Wiki & Summon Simulator')}</h1>
                        <p className="lead-text">{t.share}</p>
                    </div>
                    <div className="seg-tabs">
                        <button type="button" className={mode === 'sim' ? 'active' : ''} onClick={() => setMode('sim')}>
                            <Sparkles size={15} />
                            {l('Симулятор призову (6 із 12)', 'Симулятор призыва (6 из 12)', 'Summon Simulator (6/12)')}
                        </button>
                        <button type="button" className={mode === 'all' ? 'active' : ''} onClick={() => setMode('all')}>
                            <Library size={15} />
                            {l('Усі 19 навичок', 'Все 19 навыков', 'All 19 skills')}
                        </button>
                        <button type="button" className={mode === 'lore' ? 'active' : ''} onClick={() => setMode('lore')}>
                            <BookOpen size={15} />
                            {l('Бої та довіра', 'Бои и доверие', 'Combat & bonds')}
                        </button>
                    </div>
                </div>
            </div>

            {mode === 'lore' ? (
                <div className="lore-grid">
                    <article className="surface-card">
                        <h3>◆ {l('Система довіри (0–100)', 'Система доверия (0–100)', 'Companion bond (0–100)')}</h3>
                        <ul className="clean-list">
                            <li><strong>21+</strong> — {l('Товариші: відкриваються нові репліки в дорозі.', 'Товарищи: открываются новые реплики в пути.', 'Companions: unlocks new road dialogues.')}</li>
                            <li><strong>46+</strong> — {l('Особлива довіра: особиста сцена й парний прийом у бою.', 'Особое доверие: личная сцена и парный приём в бою.', 'Deep trust: personal scene & combo battle skill.')}</li>
                            <li><strong>71+</strong> — {l('Закоханість (лише для дорослих супутниць) або найміцніша дружба.', 'Влюблённость (только для взрослых спутниц) или крепкая дружба.', 'Romance (adult companions only) or unbreakable friendship.')}</li>
                            <li><strong>90+</strong> — {l('Союз сердець: зменшує шкоду в бою на 10%.', 'Союз сердец: снижает урон в бою на 10%.', 'Union of hearts: reduces incoming battle damage by 10%.')}</li>
                        </ul>
                    </article>
                    <article className="surface-card">
                        <h3>◆ {l('Приручення та бої', 'Приручение и бои', 'Taming & battles')}</h3>
                        <p className="detail-prose">
                            {l(
                                'У першій дії сім ключових боїв, включно з боєм проти Червоного дракона, Кракена та Королеви мурах. Поразка в бою не карає — Елія перемотує час, щоб ви могли спробувати іншу тактику.',
                                'В первом акте семь ключевых боёв, включая битву с Красным драконом, Кракеном и Королевой муравьёв. Поражение не наказывает — Элия отматывает время, чтобы попробовать другую тактику.',
                                'Act I features seven key battles including the Red Dragon, Kraken, and Ant Queen. Defeat never punishes you—Elia rewinds time so you can try a new strategy.',
                            )}
                        </p>
                    </article>
                </div>
            ) : (
                <div className="sim-layout">
                    {/* Left: 12-card roll or full 19-skill encyclopedia */}
                    <div className="surface-card sim-board">
                        <div className="sim-board-head">
                            <div>
                                <h3>
                                    {mode === 'sim'
                                        ? l('Випало 12 навичок від Елії · Оберіть 6', 'Выпало 12 навыков от Элии · Выберите 6', 'Elia dealt 12 skills · Pick 6')
                                        : l('Усі 19 навичок Системи (EX та SSS)', 'Все 19 навыков Системы (EX и SSS)', 'All 19 System skills (EX & SSS)')}
                                </h3>
                            </div>
                            <div className="sim-controls">
                                {mode === 'sim' && (
                                    <span className="pill cyan">
                                        {l('Обрано', 'Выбрано', 'Picked')}: {picked.length} / 6
                                    </span>
                                )}
                                <div className="mini-filter">
                                    {['all', 'EX', 'SSS'].map((rk) => (
                                        <button
                                            type="button"
                                            key={rk}
                                            className={rankFilter === rk ? 'active' : ''}
                                            onClick={() => setRankFilter(rk)}
                                        >
                                            {rk === 'all' ? l('Усі', 'Все', 'All') : rk}
                                        </button>
                                    ))}
                                </div>
                                <label className="search-field compact">
                                    <Search size={14} />
                                    <input
                                        type="search"
                                        value={query}
                                        onChange={(e) => setQuery(e.target.value)}
                                        placeholder={t.search}
                                    />
                                </label>
                                {mode === 'sim' && (
                                    <button type="button" className="btn gold sm" onClick={reroll}>
                                        <RefreshCw size={15} />
                                        {l('Кинути нові 12', 'Бросить новые 12', 'Roll 12 new')}
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="skill-cards-grid">
                            {visibleSkills.map((s) => {
                                const isPicked = mode === 'sim' && picked.includes(s.id);
                                const disabled = mode === 'sim' && !isPicked && picked.length >= 6;
                                const Tag = mode === 'sim' ? 'button' : 'article';
                                return (
                                    <Tag
                                        key={s.id}
                                        type={mode === 'sim' ? 'button' : undefined}
                                        disabled={disabled}
                                        aria-pressed={mode === 'sim' ? isPicked : undefined}
                                        className={'skill-tile ' + (isPicked ? 'picked' : '')}
                                        onClick={mode === 'sim' ? () => togglePick(s.id) : undefined}
                                    >
                                        <div className="skill-tile-top">
                                            <span className={'rank-badge ' + (s.rank === 'EX' ? 'ex' : 'sss')}>
                                                {s.rank}
                                            </span>
                                            {s.id === 'oath' && <span className="story-tag">{t.earned}</span>}
                                            {isPicked && (
                                                <span className="picked-check">
                                                    <Check size={14} />
                                                </span>
                                            )}
                                        </div>
                                        <h4>{s.name[lang]}</h4>
                                        <p>{s.info[lang]}</p>
                                    </Tag>
                                );
                            })}
                        </div>
                        {!visibleSkills.length && <p className="muted-copy">{t.nothing}</p>}
                    </div>

                    {/* Right: Goddess Elia Panel & 6 Slots */}
                    <aside className="surface-card elia-panel">
                        <div className="elia-stage">
                            <img src="/art/elia.webp" alt="Elia" />
                            <blockquote>
                                {l(
                                    '«Упс… здається, бланк трохи не той! Обирай шість — решта пробудиться у пригодах.»',
                                    '«Упс… кажется, бланк немного не тот! Выбирай шесть — остальные пробудятся в приключениях.»',
                                    '“Oops… wrong summoning form! Pick six—the rest can awaken during your journey.”',
                                )}
                            </blockquote>
                        </div>
                        <div className="elia-draft">
                            <h4>{l('Твоя стартова шістка · Пробний білд', 'Твоя стартовая шестёрка · Пробный билд', 'Your starting six · Draft build')}</h4>
                            <div className="six-slots">
                                {Array.from({ length: 6 }).map((_, idx) => {
                                    const skill = pickedObjects[idx];
                                    return (
                                        <button
                                            type="button"
                                            key={idx}
                                            className={'draft-slot ' + (skill ? 'filled' : '')}
                                            onClick={() => skill && togglePick(skill.id)}
                                            title={skill ? skill.name[lang] : ''}
                                        >
                                            {skill ? (
                                                <>
                                                    <span className={'rank-mini ' + (skill.rank === 'EX' ? 'ex' : 'sss')}>
                                                        {skill.rank}
                                                    </span>
                                                    <small>{skill.name[lang].split(':')[0]}</small>
                                                </>
                                            ) : (
                                                <span>+{idx + 1}</span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                            <p className="sim-disclaimer">
                                ◆{' '}
                                {l(
                                    'Інтерактивна проба механіки · Не змінює збереження у грі',
                                    'Интерактивная проба механики · Не меняет сохранения в игре',
                                    'Interactive mechanic preview · Does not modify game saves',
                                )}
                            </p>
                            <div className="side-btn-row">
                                <button
                                    type="button"
                                    className="btn cyan-outline sm full"
                                    disabled={picked.length !== 6}
                                    onClick={shareBuild}
                                >
                                    <Share2 size={15} />
                                    {t.link}
                                </button>
                                <button
                                    type="button"
                                    className="btn outline sm"
                                    disabled={!picked.length}
                                    onClick={() => {
                                        setPicked([]);
                                        history.replaceState(null, '', location.pathname);
                                    }}
                                >
                                    {l('Скинути', 'Сбросить', 'Reset')}
                                </button>
                            </div>
                            {feedback && (
                                <div className="status-msg" role="status">
                                    {feedback}
                                </div>
                            )}
                        </div>
                    </aside>
                </div>
            )}
        </section>
    );
}

/* ============================================================================
   DEVELOPERS HUB (/developers) — Approved clean v1 layout + subtle engine version
   ============================================================================ */
function DevelopersHub({ t, lang }) {
    const l = pick(lang);
    const engineVersion = releaseInfo.engine_version || '1.0.0';
    const gameVersion = releaseInfo.version || '0.22';
    const [docFilter, setDocFilter] = useState('');
    const [codeTab, setCodeTab] = useState('story');
    const [copied, setCopied] = useState(false);

    const snippets = {
        story: `label start\nscene valley\nsound tap\n> ${t.mod}\nchoice "Підійти" -> dock | "Почекати" -> watch\nend`,
        mod: `{\n  "id": "lantern",\n  "version": 1,\n  "game": "wrong-system",\n  "format": 1,\n  "name": "${t.mod}",\n  "requires": [],\n  "conflicts": []\n}`,
        lua: `function update(dt)\n  if Valkyrie.hasDlc("bonus") then\n    Valkyrie.draw{"image", "dlc/bonus/images/cover.jpg", 0, 0, 1280, 720}\n  end\nend`,
    };

    const copySnippet = async () => {
        try {
            await navigator.clipboard.writeText(snippets[codeTab]);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
        } catch {
            /* ignore */
        }
    };

    const sidebarGroups = [
        {
            title: l('ПОЧАТОК РОБОТИ', 'НАЧАЛО РАБОТЫ', 'GETTING STARTED'),
            items: [
                { id: 'start', label: l('Швидкий старт', 'Быстрый старт', 'Quick start') },
                { id: 'modkit', label: l('Структура ModKit ZIP', 'Структура ModKit ZIP', 'ModKit ZIP layout') },
                { id: 'example', label: l('Приклад lantern.zip', 'Пример lantern.zip', 'Example lantern.zip') },
            ],
        },
        {
            title: l('МАЙСТЕРНЯ МОДІВ', 'МАСТЕРСКАЯ МОДОВ', 'MOD WORKSHOP'),
            items: [
                { id: 'publish', label: l('Оформлення сторінки мода', 'Оформление страницы мода', 'Create mod page'), href: '/mods/create' },
                { id: 'deps', label: l('Залежності та сумісність', 'Зависимости и совместимость', 'Dependencies & compatibility') },
                { id: 'cats', label: l('Категорії (UI, Персонажі, 18+)', 'Категории (UI, Персонажи, 18+)', 'Categories (UI, Characters, 18+)') },
            ],
        },
        {
            title: l('API ТА РУШІЙ', 'API И ДВИЖОК', 'API & ENGINE'),
            items: [
                { id: 'api', label: 'Portal REST API' },
                { id: 'lua', label: 'Valkyrie Lua API' },
                { id: 'media', label: l('Сцени та власні ресурси', 'Сцены и свои ресурсы', 'Scenes & custom media') },
                { id: 'formats', label: l('Формати VEG / VEP / VEA', 'Форматы VEG / VEP / VEA', 'VEG / VEP / VEA formats') },
            ],
        },
    ];

    return (
        <div className="dev-layout">
            {/* Clean Left Documentation Sidebar (v1 style — no bulky version dropdown box) */}
            <aside className="dev-sidebar">
                <label className="search-field compact">
                    <Search size={14} />
                    <input
                        type="search"
                        value={docFilter}
                        onChange={(e) => setDocFilter(e.target.value)}
                        placeholder={l('Пошук по API та ModKit…', 'Поиск по API и ModKit…', 'Search API & ModKit…')}
                    />
                </label>

                {sidebarGroups.map((group) => {
                    const filtered = group.items.filter((i) =>
                        i.label.toLowerCase().includes(docFilter.trim().toLowerCase()),
                    );
                    if (!filtered.length) return null;
                    return (
                        <div className="dev-nav-group" key={group.title}>
                            <div className="dev-nav-title">{group.title}</div>
                            {filtered.map((item, idx) => (
                                <a
                                    key={item.id}
                                    href={item.href || '#' + item.id}
                                    className={'dev-nav-link ' + (group === sidebarGroups[0] && idx === 0 ? 'active' : '')}
                                >
                                    {group === sidebarGroups[0] && idx === 0 && <span className="nav-diamond">◆</span>}
                                    {item.label}
                                </a>
                            ))}
                        </div>
                    );
                })}
            </aside>

            {/* Right Clean Main Workspace */}
            <div className="dev-main">
                {/* Clean Hero Banner with subtle Valkyrie Engine version */}
                <section className="dev-hero" id="start">
                    <div className="dev-hero-copy">
                        <div className="crumb">
                            <a href="/">{t.nav[0]}</a> / <span>{t.developers}</span>
                            <span className="dev-crumb-ver">
                                ◆ Valkyrie Engine v{engineVersion} · Failoria v{gameVersion}
                            </span>
                        </div>
                        <h1>{l('Для розробників і моддерів', 'Для разработчиков и моддеров', 'For developers & modders')}</h1>
                        <p className="lead-text">
                            {l(
                                'Створюйте сюжетні розширення, UI-теми, образи персонажів та системні моди для Failoria на рушії Valkyrie.',
                                'Создавайте сюжетные расширения, UI-темы, образы персонажей и системные моды для Failoria на движке Valkyrie.',
                                'Build story expansions, UI themes, character packs, and system mods for Failoria on Valkyrie Engine.',
                            )}
                        </p>
                        <div className="spotlight-actions">
                            <a className="btn gold" href="/mods/create">
                                <Plus size={17} />
                                {l('Оформити і завантажити мод', 'Оформить и загрузить мод', 'Create & upload mod')}
                            </a>
                            <a className="btn cyan-outline" download href="/example-mod.zip">
                                <Download size={16} />
                                {l('Завантажити lantern.zip', 'Скачать lantern.zip', 'Download lantern.zip')}
                            </a>
                        </div>
                    </div>

                    <div className="dev-hero-emblem">
                        <img src="/art/valkyrie-gold.png" alt="Valkyrie Game Engine" />
                        <span className="engine-ver-pill">v{engineVersion}</span>
                        <small>C++20 · SDL3 · Lua 5.4 · ModKit</small>
                    </div>
                </section>

                {/* Three Clean Pillar Cards */}
                <section className="dev-pillars" id="modkit">
                    <article className="surface-card">
                        <h3>◆ {l('Майстерня модів', 'Мастерская модов', 'Mod Workshop')}</h3>
                        <p>
                            {l(
                                'Публікація ZIP до 256 МіБ, власні фони WebP і звуки Ogg, залежності, сумісність версій та категорії UI / Персонажі / 18+.',
                                'Публикация ZIP до 256 МиБ, свои фоны WebP и звуки Ogg, зависимости, совместимость версий и категории UI / Персонажи / 18+.',
                                'Publish ZIPs up to 256 MiB, custom WebP backdrops and Ogg audio, dependencies, version targeting, and UI / Character / 18+ tags.',
                            )}
                        </p>
                        <span className="pillar-meta">ModKit v1 · ≤ 256 MiB ZIP</span>
                    </article>

                    <article className="surface-card" id="formats">
                        <h3>◆ Portal REST API</h3>
                        <p>
                            {l(
                                'Авторизація Sanctum, Discord OAuth2 та Firebase Auth, каталог модів, особиста бібліотека та потокова синхронізація пристроїв.',
                                'Авторизация Sanctum, Discord OAuth2 и Firebase Auth, каталог модов, личная библиотека и потоковая синхронизация устройств.',
                                'Sanctum, Discord OAuth2 & Firebase Auth, mod catalog, personal library, and streaming launcher device sync.',
                            )}
                        </p>
                        <span className="pillar-meta">REST API v1 · MariaDB</span>
                    </article>

                    <article className="surface-card">
                        <h3>◆ {l('Формати Valkyrie', 'Форматы Valkyrie', 'Valkyrie Formats')}</h3>
                        <p>
                            {l(
                                'Специфікації game.veg (VEG v1), індексовані пакети медіа VEP1 з CRC32, налаштування VEC та ізольовані DLC (VEA).',
                                'Спецификации game.veg (VEG v1), индексированные пакеты медиа VEP1 с CRC32, настройки VEC и изолированные DLC (VEA).',
                                'Specs for game.veg (VEG v1), CRC32-indexed VEP1 media packs, VEC settings, and isolated VEA DLC descriptors.',
                            )}
                        </p>
                        <span className="pillar-meta">Valkyrie v{engineVersion} · VEG / VEP / VEA</span>
                    </article>
                </section>

                {/* Bottom Two-Column Technical Reference */}
                <section className="dev-ref-grid" id="api">
                    <div className="surface-card" id="media">
                        <div className="card-head">
                            <h3>◆ {l('Приклад ModKit · Сцени та ресурси', 'Пример ModKit · Сцены и ресурсы', 'ModKit Example · Scenes & media')}</h3>
                            <button type="button" className="icon-btn" onClick={copySnippet} title={t.link}>
                                {copied ? <Check size={15} /> : <Copy size={15} />}
                            </button>
                        </div>
                        <div className="code-tabs">
                            {[
                                ['story', 'story/main.txt'],
                                ['mod', 'mod.json'],
                                ['lua', 'Valkyrie Lua'],
                            ].map(([id, label]) => (
                                <button
                                    type="button"
                                    key={id}
                                    className={codeTab === id ? 'active' : ''}
                                    onClick={() => setCodeTab(id)}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        <pre className="code-block">{snippets[codeTab]}</pre>
                        <div className="media-chips">
                            <span>
                                <strong>{l('Вбудовані сцени', 'Встроенные сцены', 'Built-in scenes')}:</strong> pier · hall · tavern · market · dungeon · mountains · road
                            </span>
                            <span>
                                <strong>{l('Власні медіа', 'Свои медиа', 'Custom media')}:</strong> {l('до 256 файлів (WebP 16:9, Ogg ≤ 2 с, 40 МіБ/файл)', 'до 256 файлов (WebP 16:9, Ogg ≤ 2 с, 40 МиБ/файл)', 'up to 256 files (WebP 16:9, Ogg ≤ 2s, 40 MiB/file)')}
                            </span>
                        </div>
                    </div>

                    <div className="surface-card">
                        <div className="card-head">
                            <h3>◆ {l('Portal API · Основні ендпоінти', 'Portal API · Основные эндпоинты', 'Portal API · Core endpoints')}</h3>
                        </div>
                        <div className="endpoint-list">
                            {[
                                ['GET', 'cyan', '/api/failoria/catalog', l('Каталог і метадані модів', 'Каталог и метаданные модов', 'Mod catalog & metadata')],
                                ['POST', 'gold', '/api/failoria/catalog', l('Публікація ZIP (≤ 256 МіБ)', 'Публикация ZIP (≤ 256 МиБ)', 'Publish ZIP (≤ 256 MiB)')],
                                ['PUT', 'gold', '/api/failoria/catalog/{slug}/page', l('Оформлення сторінки мода', 'Оформление страницы мода', 'Update mod page details')],
                                ['PUT', 'gold', '/api/failoria/library/{slug}', l('Додати у бібліотеку гравця', 'Добавить в библиотеку игрока', 'Add to player library')],
                                ['POST', 'cyan', '/api/failoria/device/sync', l('Синхронізація лаунчера і DLC', 'Синхронизация лаунчера и DLC', 'Launcher & DLC sync')],
                            ].map(([method, tone, path, desc]) => (
                                <div className="endpoint-row" key={method + path}>
                                    <span className={'http-pill ' + tone}>{method}</span>
                                    <code>{path}</code>
                                    <span>{desc}</span>
                                </div>
                            ))}
                        </div>
                        <div className="cli-hint">
                            <Terminal size={14} />
                            <code>python3 -IB compile_mod.py --pack example-mod.zip out.bin</code>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}

/* ============================================================================
   PORTAL ROUTER FOR SUBPAGES
   ============================================================================ */
export function Portal({ t, lang, account, user }) {
    if (page === 'mods') {
        return (
            <main className="page-container">
                <Catalog user={user} lang={lang} t={t} />
            </main>
        );
    }
    if (page === 'mod-detail') {
        return (
            <main className="page-container">
                <ModDetailPage slug={modSlug} user={user} lang={lang} t={t} />
            </main>
        );
    }
    if (page === 'mod-create') {
        return (
            <main className="page-container">
                <ModCreatePage user={user} lang={lang} t={t} release={releaseInfo} />
            </main>
        );
    }
    if (page === 'developers') {
        return (
            <main className="page-container wide">
                <DevelopersHub t={t} lang={lang} />
            </main>
        );
    }
    if (page === 'wiki' || page === 'community') {
        return (
            <main className="page-container">
                <WikiAndSimulator t={t} lang={lang} />
            </main>
        );
    }
    if (page === 'account') {
        return (
            <main className="page-container">
                <div className="crumb">
                    <a href="/">{t.nav[0]}</a> / <span>{t.account}</span>
                </div>
                <AccountPage account={account} lang={lang} t={t} />
            </main>
        );
    }

    return (
        <main className="page-container">
            <div className="crumb">
                <a href="/">{t.nav[0]}</a> / <span>{t[page]}</span>
            </div>
            <h1 className="page-h1">{t[page]}</h1>

            {page === 'app' && <DownloadPage t={t} lang={lang} />}

            {page === 'docs' && (
                <div className="docs-grid">
                    <section className="surface-card">
                        <h3>◆ {t.intro}</h3>
                        <p className="detail-prose">{t.guide}</p>
                        <a className="btn gold sm" href="/app">
                            <Download size={16} />
                            {t.app}
                        </a>
                    </section>
                    <section className="surface-card">
                        <h3>◆ {t.mods}</h3>
                        <p className="detail-prose">{t.install}</p>
                        <a className="btn outline sm" href="/mods">
                            <BookOpen size={16} />
                            {t.mods}
                        </a>
                    </section>
                    <div className="directory-grid">
                        {Object.entries({
                            wiki: Library,
                            mods: BookOpen,
                            community: Users,
                            developers: Code2,
                            privacy: ShieldCheck,
                            terms: FileText,
                        }).map(([id, Icon]) => (
                            <a className="dir-card" key={id} href={'/' + id}>
                                <Icon size={18} />
                                <span>{t[id]}</span>
                                <ArrowUpRight size={16} />
                            </a>
                        ))}
                    </div>
                </div>
            )}

            {page === 'rules' && (
                <section className="surface-card">
                    <p className="detail-prose">{t.conduct}</p>
                </section>
            )}

            {legal && <LegalDocument lang={lang} t={t} />}
        </main>
    );
}
