import { DownloadPage, ReleaseEditor } from './releases';
import { useEffect, useState } from 'react';
import {
    ArrowUpRight,
    BookOpen,
    Check,
    Code2,
    Copy,
    FileText,
    ShieldCheck,
    Library,
    Search,
    Users,
    UserRound,
} from 'lucide-react';
import skills from './skills.json';

export const page = document.getElementById('app').dataset.page;
const firebase = JSON.parse(document.getElementById('app').dataset.firebase);
const enabled = Boolean(firebase?.appId && firebase.apiKey && firebase.projectId && firebase.authDomain);
const strings = {
    admin: ['Керування Failoria', 'Управление Failoria', 'Failoria administration'],
    denied: [
        'Цей акаунт не має прав адміністратора.',
        'У этого аккаунта нет прав администратора.',
        'This account has no administrator access.',
    ],
    ready: ['Доступно', 'Доступно', 'Available'],
    pending: ['Не опубліковано', 'Не опубликовано', 'Unpublished'],
    check: ['Перевірка доступу…', 'Проверка доступа…', 'Checking access…'],
    community: ['Спільнота', 'Сообщество', 'Community'],
    wiki: ['Вікі', 'Вики', 'Wiki'],
    docs: ['Документація', 'Документация', 'Documentation'],
    developers: ['Портал розробників', 'Портал разработчиков', 'Developer portal'],
    rules: ['Правила спільноти', 'Правила сообщества', 'Community rules'],
    privacy: ['Політика конфіденційності', 'Политика конфиденциальности', 'Privacy Policy'],
    terms: ['Умови використання', 'Условия использования', 'Terms of Use'],
    operator: ['Оператор і володілець даних', 'Оператор и владелец данных', 'Operator and data controller'],
    app: ['Завантажити гру', 'Скачать игру', 'Download game'],
    account: ['Акаунт', 'Аккаунт', 'Account'],
    login: ['Увійти', 'Войти', 'Sign in'],
    logout: ['Вийти', 'Выйти', 'Sign out'],
    guest: ['Гостьовий режим', 'Гостевой режим', 'Guest mode'],
    offline: [
        'Вхід через Google ще не підключено. Завантаження, моди та Вікі доступні без акаунта.',
        'Вход через Google пока не подключён. Загрузки, моды и Вики доступны без аккаунта.',
        'Google sign-in is not yet connected. Downloads, mods and the Wiki are open to guests.',
    ],
    error: [
        'Не вдалося під’єднатися. Спробуй ще раз.',
        'Не удалось подключиться. Попробуй ещё раз.',
        'Connection failed. Try again.',
    ],
    search: ['Знайти навичку', 'Найти навык', 'Find a skill'],
    nothing: ['Нічого не знайдено', 'Ничего не найдено', 'No matches'],
    earned: ['Здобувається за сюжетом', 'Открывается по сюжету', 'Story unlock'],
    build: ['Збери свою комбінацію', 'Собери свою комбинацию', 'Build your loadout'],
    share: [
        'Вибери шість навичок і поділися посиланням з друзями. У грі богиня пропонує випадкові 12 із 18.',
        'Выбери шесть навыков и поделись ссылкой с друзьями. В игре богиня предлагает случайные 12 из 18.',
        'Pick six skills and share your link with friends. In the game the goddess offers a random 12 out of 18.',
    ],
    link: ['Копіювати посилання', 'Скопировать ссылку', 'Copy link'],
    copied: ['Скопійовано', 'Скопировано', 'Copied'],
    intro: ['Початок гри', 'Начало игры', 'Getting started'],
    guide: [
        'Натисни «Завантажити гру» й обери магазин або файл для свого пристрою. Для прямого завантаження звір розмір і SHA-256 файлу перед установленням.',
        'Нажми «Скачать игру» и выбери магазин или файл для своего устройства. При прямой загрузке сверь размер и SHA-256 файла перед установкой.',
        'Select “Download game” and choose a store or file for your device. For direct downloads, check the file size and SHA-256 before installing.',
    ],
    create: ['Створення мода', 'Создание мода', 'Create a mod'],
    steps: [
        'Розпакуй приклад. У mod.json зміни id, name та author. Збережи game = wrong-system і format = 1.|У story/01-lantern.txt почни з label start. Напиши репліки трьома мовами через ¦ або залиш одну мову. Ілюстрації додай до images/.|Запакуй вміст так, щоб mod.json був у корені ZIP. Перевір обидва фінали в меню «Моди».',
        'Распакуй пример. В mod.json измени id, name и author. Сохрани game = wrong-system и format = 1.|В story/01-lantern.txt начни с label start. Напиши реплики на трёх языках через ¦ или оставь один язык. Иллюстрации добавь в images/.|Упакуй содержимое так, чтобы mod.json был в корне ZIP. Проверь оба финала в меню «Моды».',
        'Unzip the sample. Change id, name and author in mod.json. Keep game = wrong-system and format = 1.|Begin story/01-lantern.txt with label start. Separate translations with ¦ or use a single language. Add artwork to images/.|Zip the contents with mod.json at the archive root. Test both endings from the Mods menu.',
    ],
    conduct: [
        'Позначай спойлери. Поважай інших гравців і не публікуй чужі особисті дані. Поширюй лише моди, на які маєш права. Не додавай до архівів виконуваних файлів.',
        'Отмечай спойлеры. Уважай других игроков и не публикуй чужие личные данные. Распространяй только моды, на которые имеешь права. Не добавляй в архивы исполняемые файлы.',
        'Mark spoilers. Respect other players and keep private information private. Only share mods you have rights to distribute. Do not include executables.',
    ],
};
export const portalCopy = (lang) => Object.fromEntries(Object.entries(strings).map(([k, v]) => [k, v[lang]]));

const legal = document.getElementById('legal')?.dataset;
const sections = legal ? JSON.parse(legal.sections) : [];

function LegalDocument({ lang, t }) {
    return (
        <article className="legal">
            {sections.map(([heading, body], index) => (
                <section key={index}>
                    <h2>{heading[lang]}</h2>
                    <p>{body[lang]}</p>
                </section>
            ))}
            <h2>{t.operator}</h2>
            <p>
                {legal.operator} · <a href={'mailto:' + legal.email}>{legal.email}</a>
            </p>
            <div className="directory">
                {[page === 'privacy' ? 'terms' : 'privacy', 'rules'].map((id) => (
                    <a href={'/' + id} key={id}>
                        {t[id]}
                        <ArrowUpRight />
                    </a>
                ))}
            </div>
        </article>
    );
}

export function useAccount(t) {
    const [session, set] = useState({});
    const [busy, wait] = useState(enabled);
    const [error, fail] = useState(false);
    useEffect(() => {
        if (!enabled) return;
        let disposed = false,
            unsubscribe;
        Promise.all([
            import(/* @vite-ignore */ 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'),
            import(/* @vite-ignore */ 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'),
        ])
            .then(async ([app, sdk]) => {
                if (disposed) return;
                const auth = sdk.getAuth(app.initializeApp(firebase));
                if (page === 'admin') await sdk.setPersistence(auth, sdk.browserSessionPersistence);
                if (disposed) return;
                unsubscribe = sdk.onAuthStateChanged(auth, (user) => {
                    set({ user, auth, sdk });
                    wait(false);
                });
            })
            .catch(() => {
                fail(true);
                wait(false);
            });
        return () => {
            disposed = true;
            unsubscribe?.();
        };
    }, []);
    const { user, auth, sdk } = session;
    async function change() {
        wait(true);
        fail(false);
        try {
            if (user) await sdk.signOut(auth);
            else await sdk.signInWithPopup(auth, new sdk.GoogleAuthProvider());
        } catch (e) {
            if (e.code !== 'auth/popup-closed-by-user') fail(true);
        } finally {
            wait(false);
        }
    }
    return {
        user,
        control: (
            <div className="account">
                <UserRound />
                <h3>{user?.displayName || (enabled ? t.account : t.guest)}</h3>
                {!enabled && <p>{t.offline}</p>}
                {enabled && auth && (
                    <button disabled={busy} className="btn gold" onClick={change}>
                        {user ? t.logout : t.login + ' · Google'}
                    </button>
                )}
                {error && <p role="alert">{t.error}</p>}
                {['privacy', 'terms'].map((id) => (
                    <a key={id} href={(page === 'admin' ? 'https://failoria.sbs' : '') + '/' + id}>
                        {t[id]}
                    </a>
                ))}
            </div>
        ),
    };
}

function Skills({ t, lang }) {
    const planning = page === 'community';
    const [query, search] = useState('');
    const [feedback, notify] = useState('');
    const available = skills.filter((s) => !planning || s.id !== 'oath');
    const [picked, pick] = useState(() =>
        available
            .filter((s) => location.hash.slice(1).split(',').includes(s.id))
            .slice(0, 6)
            .map((s) => s.id),
    );
    const items = available.filter((s) =>
        [s.rank, s.name[lang], s.info[lang]].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
    );
    function change(id) {
        const next = picked.includes(id) ? picked.filter((k) => k !== id) : [...picked, id];
        pick(next);
        notify('');
        history.replaceState(null, '', location.pathname + (next.length ? '#' + next.join(',') : ''));
    }
    async function share() {
        try {
            await navigator.clipboard.writeText(location.href);
            notify(t.copied);
        } catch {
            notify(location.href);
        }
    }
    return (
        <>
            {planning && (
                <>
                    <h3>{t.build}</h3>
                    <p>{t.share}</p>
                </>
            )}
            <div className="tools">
                <label>
                    <Search size={19} />
                    <input
                        type="search"
                        value={query}
                        placeholder={t.search}
                        aria-label={t.search}
                        onChange={(e) => search(e.target.value)}
                    />
                </label>
                {planning && (
                    <>
                        <strong>{picked.length} / 6</strong>
                        <button className="btn gold" disabled={picked.length !== 6} onClick={share}>
                            <Copy size={16} />
                            {t.link}
                        </button>
                    </>
                )}
            </div>
            <output>{feedback}</output>
            <div className="skills">
                {items.map((s) => {
                    const checked = picked.includes(s.id);
                    const Tag = planning ? 'button' : 'article';
                    const action = planning
                        ? {
                              onClick: () => change(s.id),
                              'aria-pressed': checked,
                              disabled: !checked && picked.length === 6,
                          }
                        : {};
                    return (
                        <Tag key={s.id} {...action}>
                            <strong>
                                {s.rank} {s.id === 'oath' && t.earned}{' '}
                                {checked && planning && <Check size={16} />}
                            </strong>
                            <h3>{s.name[lang]}</h3>
                            <p>{s.info[lang]}</p>
                        </Tag>
                    );
                })}
            </div>
            {!items.length && <p>{t.nothing}</p>}
        </>
    );
}

export function Portal({ t, lang, account, mod }) {
    return (
        <main className="wrap subpage">
            <a href="/">{t.nav[0]}</a> / {t[page]}
            <h1>{t[page]}</h1>
            {page === 'app' && <DownloadPage t={t} lang={lang} />}
            {page === 'account' && account}
            {page === 'mods' && (
                <>
                    {mod}
                    <a className="btn" href="/developers">
                        <Code2 />
                        {t.create}
                    </a>
                </>
            )}
            {page === 'developers' && (
                <>
                    <h3>{t.create}</h3>
                    <ol>
                        {t.steps.split('|').map((x) => (
                            <li key={x}>{x}</li>
                        ))}
                    </ol>
                    <pre>
                        label start{'\n'}scene pier dissolve{'\n'}&gt; {t.mod}
                    </pre>
                    <a className="btn gold" download href="/lantern.zip">
                        {t.download} ZIP
                    </a>
                </>
            )}
            {page === 'docs' && (
                <>
                    <h3>{t.intro}</h3>
                    <p>{t.guide}</p>
                    <a className="btn gold" href="/app">
                        {t.app}
                    </a>
                    <h3>{t.mods}</h3>
                    <p>{t.install}</p>
                    <div className="directory">
                        {Object.entries({
                            wiki: Library,
                            mods: BookOpen,
                            community: Users,
                            developers: Code2,
                            privacy: ShieldCheck,
                            terms: FileText,
                        }).map(([id, Icon]) => {
                            return (
                                <a key={id} href={'/' + id}>
                                    <Icon />
                                    {t[id]}
                                    <ArrowUpRight />
                                </a>
                            );
                        })}
                    </div>
                </>
            )}
            {page === 'rules' && <p>{t.conduct}</p>}
            {legal && <LegalDocument lang={lang} t={t} />}
            {['wiki', 'community'].includes(page) && <Skills lang={lang} t={t} />}
        </main>
    );
}

export function Admin({ account, t, lang, changeLang }) {
    const [result, setResult] = useState(null);
    const user = account.user;
    useEffect(() => {
        if (!user) return;
        const controller = new AbortController();
        async function load() {
            try {
                const token = await user.getIdToken();
                const response = await fetch('/overview', {
                    headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
                    signal: controller.signal,
                    cache: 'no-store',
                });
                if (!response.ok) {
                    setResult({ user, error: response.status === 403 ? 'denied' : 'error' });
                    return;
                }
                const data = await response.json();
                if (!controller.signal.aborted) setResult({ user, data });
            } catch {
                if (!controller.signal.aborted) setResult({ user, error: 'error' });
            }
        }
        load();
        return () => controller.abort();
    }, [user]);
    const state = user && result?.user === user ? result : null;
    const data = state?.data;
    return (
        <main className="admin wrap">
            <div className="adminbar">
                <img src="/art/logo.webp" alt="Failoria" />
                <select
                    aria-label={t.language}
                    value={['uk', 'ru', 'en'][lang]}
                    onChange={(e) => changeLang(e.target.selectedIndex)}
                >
                    <option value="uk">Українська</option>
                    <option value="ru">Русский</option>
                    <option value="en">English</option>
                </select>
            </div>
            <h1>{t.admin}</h1>
            {user && !state && <p role="status">{t.check}</p>}
            {state?.error && <p role="alert">{t[state.error]}</p>}
            {data && (
                <div className="adminlist">
                    {[
                        [t.mods, '/mods', data.mod ? t.ready : t.pending],
                        [t.wiki, '/wiki', data.wiki],

                        [t.docs, '/docs', t.ready],
                    ].map(([name, url, value]) => (
                        <a key={url} href={data.site + url}>
                            {name}
                            <span>{value}</span>
                            <ArrowUpRight size={17} />
                        </a>
                    ))}
                </div>
            )}
            {data && <ReleaseEditor initial={data.release} user={user} lang={lang} t={t} />}
            {account.control}
        </main>
    );
}
