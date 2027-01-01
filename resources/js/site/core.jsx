import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../shared/api';
import cast from './data/cast.json';

export const Site = createContext(null);
export const useSite = () => useContext(Site);
/** l('укр', 'рус', 'eng') або l([укр, рус, eng]) */
export const useL = () => {
    const { lang } = useSite();
    return (a, b, c) => (Array.isArray(a) ? a[lang] : [a, b, c][lang]);
};

export const bg = (name, small) => `/art/w/bg/${name}${small ? '-s' : ''}.webp`;
export const pose = (who, emotion = 'base') => `/art/w/cast/${who}/${emotion}.webp`;
export const icon = (name) => `/art/w/icon/${name}.webp`;
export const person = (id) => cast.find((c) => c.id === id);
export { cast };

export const moods = {
    base: ['Звичайний вигляд', 'Обычный вид', 'Neutral'],
    angry: ['Гнів', 'Гнев', 'Angry'],
    carry: ['Несе здобич', 'Несёт добычу', 'Carrying loot'],
    confused: ['Розгубленість', 'Растерянность', 'Confused'],
    cook: ['За вечерею', 'За ужином', 'At dinner'],
    cry: ['Сльози', 'Слёзы', 'Crying'],
    gloomy: ['Похмурість', 'Мрачность', 'Gloomy'],
    grateful: ['Вдячність', 'Благодарность', 'Grateful'],
    indifferent: ['Спокій', 'Спокойствие', 'Calm'],
    joy: ['Радість', 'Радость', 'Joy'],
    laugh: ['Сміх', 'Смех', 'Laughing'],
    love: ['Захват', 'Восторг', 'Adoring'],
    offended: ['Образа', 'Обида', 'Offended'],
    proud: ['Гордість', 'Гордость', 'Proud'],
    rage: ['Лють', 'Ярость', 'Rage'],
    sad: ['Смуток', 'Грусть', 'Sad'],
    scared: ['Страх', 'Страх', 'Scared'],
    shock: ['Подив', 'Изумление', 'Shocked'],
    shy: ['Ніяковість', 'Смущение', 'Shy'],
    sleep: ['Сон', 'Сон', 'Asleep'],
    smile: ['Усмішка', 'Улыбка', 'Smile'],
    smug: ['Самовдоволення', 'Самодовольство', 'Smug'],
    sneeze: ['Апчхи', 'Апчхи', 'Sneezing'],
    soap: ['У піні', 'В пене', 'In foam'],
    sorrow: ['Туга', 'Тоска', 'Sorrow'],
    sorry: ['Каяття', 'Раскаяние', 'Sorry'],
    sweet: ['Солодке', 'Сладкое', 'Treat'],
    thoughtful: ['Задума', 'Задумчивость', 'Thoughtful'],
};

export const groups = [
    ['party', ['Твій загін', 'Твой отряд', 'Your party']],
    ['spirits', ['Духи й боги', 'Духи и боги', 'Spirits and gods']],
    ['fangs', ['«Білі ікла»', '«Белые клыки»', 'The White Fangs']],
    ['folk', ['Люди Армана', 'Люди Армана', 'People of Arman']],
    ['foes', ['Монстри', 'Монстры', 'Monsters']],
];

export const categories = [
    ['story', ['Сюжет', 'Сюжет', 'Story']],
    ['characters', ['Персонажі', 'Персонажи', 'Characters']],
    ['ui', ['Інтерфейс', 'Интерфейс', 'Interface']],
    ['system', ['Ігровий процес', 'Игровой процесс', 'Gameplay']],
    ['audio', ['Звук і музика', 'Звук и музыка', 'Music and sound']],
];

export const capabilities = [
    ['scenes_audio', ['Сцени і звук', 'Сцены и звук', 'Scenes and audio']],
    ['sprites', ['Образи героїв', 'Образы героев', 'Character art']],
    ['ui_theme', ['Оформлення меню', 'Оформление меню', 'Menu theme']],
    ['system_hooks', ['Ігрові механіки', 'Игровые механики', 'Game mechanics']],
];

export const covers = ['luntatta', 'guild', 'tavern', 'hall', 'mountains', 'lantern', 'meadow', 'market', 'capital_gate', 'crater', 'dungeon_core', 'mushroom_hall', 'throne', 'ruins_bridge'];
export const coverUrl = (id, small) => (id === 'lantern' ? '/art/lantern.jpg' : bg(covers.includes(id) ? id : 'guild', small));
/** Нова велика картинка замість старої дрібної, власні обкладинки — як є. */
export const newsCover = (item) => (covers.includes(item.cover) || item.cover === 'cover' ? coverUrl(item.cover === 'cover' ? 'meadow' : item.cover) : item.cover_url);

const words = {
    banned: ['Цей акаунт заблоковано. Напишіть у підтримку.', 'Этот аккаунт заблокирован. Напишите в поддержку.', 'This account is blocked. Please contact support.'],
    401: ['Логін або пароль не підходить.', 'Логин или пароль не подходит.', 'That username or password is not right.'],
    403: ['Сюди немає доступу.', 'Сюда нет доступа.', 'You don’t have access to this.'],
    409: ['Таке вже зайнято або підключено.', 'Такое уже занято или подключено.', 'Already taken or connected.'],
    413: ['Файл завеликий.', 'Файл слишком большой.', 'The file is too large.'],
    422: ['Перевірте поля: щось заповнено не так.', 'Проверьте поля: что-то заполнено не так.', 'Check the fields: something is not right.'],
    429: ['Забагато спроб. Зачекайте хвилину.', 'Слишком много попыток. Подождите минуту.', 'Too many tries. Wait a minute.'],
    error: ['Не вийшло. Перевірте зв’язок і спробуйте ще раз.', 'Не получилось. Проверьте связь и попробуйте ещё раз.', 'That didn’t work. Check your connection and try again.'],
};
export const explain = (e) => words[typeof e === 'string' ? e : e?.status] || words.error;

/** Дані з сервера: null — ще йде, false — не вийшло. */
export function useLoad(path, deps = []) {
    const [data, setData] = useState(null);
    const [turn, setTurn] = useState(0);
    useEffect(() => {
        let live = true;
        if (!path) return undefined;
        setData((old) => old || null);
        api(path)
            .then((x) => live && setData(x))
            .catch((e) => live && setData(e.status === 404 ? 404 : false));
        return () => {
            live = false;
        };
    }, [path, turn, ...deps]);
    return [data, setData, () => setTurn((n) => n + 1)];
}

export function Wait({ data, retry, children, empty }) {
    const l = useL();
    if (data === null) return <div className="wait" role="status" aria-label={l('Завантаження', 'Загрузка', 'Loading')}><i /><i /><i /></div>;
    if (data === false)
        return (
            <div className="blank">
                <p>{l('Не вдалося завантажити.', 'Не удалось загрузить.', 'Couldn’t load this.')}</p>
                <button type="button" className="btn line sm" onClick={retry}>{l('Спробувати ще', 'Попробовать ещё', 'Try again')}</button>
            </div>
        );
    if (Array.isArray(data) && !data.length) return <div className="blank">{empty}</div>;
    return children;
}

export function Banner({ art = 'meadow', title, lead, children, who, tall }) {
    return (
        <header className={'banner' + (tall ? ' tall' : '')}>
            <img className="banner-bg" src={bg(art)} alt="" fetchPriority="high" />
            <div className="wrap banner-in">
                <div className="banner-text">
                    <h1>{title}</h1>
                    {lead && <p>{lead}</p>}
                    {children}
                </div>
                {who && <img className="banner-who" src={pose(...who.split('/'))} alt="" />}
            </div>
        </header>
    );
}

export const Tabs = ({ items, value, onChange, label }) => (
    <div className="tabs" role="group" aria-label={label}>
        {items.map(([id, text, count]) => (
            <button type="button" key={id} aria-pressed={value === id} onClick={() => onChange(id)}>
                {text}
                {count !== undefined && <em>{count}</em>}
            </button>
        ))}
    </div>
);

export const Field = ({ label, hint, children }) => (
    <label className="field">
        <span>{label}</span>
        {children}
        {hint && <small>{hint}</small>}
    </label>
);

/** Рідне вікно dialog: фокус, Escape і тло робить браузер. */
export function Dialog({ open, onClose, label, className = '', children }) {
    const ref = useRef(null);
    useEffect(() => {
        const d = ref.current;
        if (open && !d.open) d.showModal();
        if (!open && d.open) d.close();
    }, [open]);
    return (
        <dialog ref={ref} aria-label={label} className={className} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
            {open && children}
        </dialog>
    );
}

export const Face = ({ avatar, name }) =>
    avatar ? <img className="face" src={`/art/w/cast/${avatar}.webp`} alt="" /> : <span className="face" aria-hidden="true">{(name || '?').slice(0, 1).toUpperCase()}</span>;

/** Перший абзац, обрізаний по слову. */
export function teaser(text, max = 120) {
    const line = (text || '').trim().split(/\n\s*\n/)[0].replace(/\s+/g, ' ');
    return line.length <= max ? line : line.slice(0, line.lastIndexOf(' ', max)) + '…';
}

const forms = [
    { one: 'гравець', few: 'гравці', many: 'гравців', other: 'гравців' },
    { one: 'игрок', few: 'игрока', many: 'игроков', other: 'игроков' },
    { one: 'player', other: 'players' },
];
export const players = (n, lang) => `${n} ${forms[lang][new Intl.PluralRules(['uk', 'ru', 'en'][lang]).select(n)]}`;

export const Stars = ({ value }) => (
    <span className="stars" role="img" aria-label={`${value} / 5`} style={{ '--v': value }}>★★★★★</span>
);

export const date = (value, lang) =>
    new Date(value.length > 10 ? value.replace(' ', 'T') + (/[Z+]/.test(value) ? '' : 'Z') : value).toLocaleDateString(['uk', 'ru', 'en'][lang], { day: 'numeric', month: 'long', year: 'numeric' });
