import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../shared/api';
import skills from '../skills.json';
import { Dialog, cast, icon, pose, useL, useSite } from './core';
import story from './data/story.json';

/** Один пошук по всьому: герої, навички, предмети, моди, новини, сторінки. */
export function Finder({ open, onClose }) {
    const l = useL();
    const { lang } = useSite();
    const [text, setText] = useState('');
    const [at, setAt] = useState(0);
    const [remote, setRemote] = useState([]);
    const list = useRef(null);
    const query = useDeferredValue(text.trim().toLowerCase());

    useEffect(() => {
        if (!open || remote.length) return;
        Promise.all([api('catalog').catch(() => []), api('news').catch(() => [])]).then(([mods, news]) =>
            setRemote([
                ...mods.filter((m) => m.listed && !m.portal?.nsfw).map((m) => ({ kind: 3, name: Array(3).fill(m.name), href: '/mods/' + m.id })),
                ...news.map((n) => ({ kind: 4, name: n.title, href: '/news/' + n.slug })),
            ]),
        );
    }, [open]);

    const kinds = [
        l('Герой', 'Герой', 'Character'),
        l('Навичка', 'Навык', 'Skill'),
        l('Предмет', 'Предмет', 'Item'),
        l('Мод', 'Мод', 'Mod'),
        l('Новина', 'Новость', 'News'),
        l('Сторінка', 'Страница', 'Page'),
    ];
    const all = useMemo(
        () => [
            ...[
                ['/app', ['Завантажити гру', 'Скачать игру', 'Download the game']],
                ['/wiki#sim', ['Симулятор призову', 'Симулятор призыва', 'Summon simulator']],
                ['/gallery', ['Шпалери', 'Обои', 'Wallpapers']],
                ['/roadmap', ['Плани й опитування', 'Планы и опросы', 'Roadmap and polls']],
                ['/support', ['Підтримка', 'Поддержка', 'Support']],
                ['/account', ['Мій акаунт', 'Мой аккаунт', 'My account']],
                ['/developers', ['Розробникам', 'Разработчикам', 'For developers']],
            ].map(([href, name]) => ({ kind: 5, name, href })),
            ...cast.map((c) => ({ kind: 0, name: c.name, href: '/characters/' + c.id, img: pose(c.id, 'base-s') })),
            ...skills.map((s) => ({ kind: 1, name: s.name, href: '/wiki#skills', img: icon(s.id) })),
            ...story.items.map((i) => ({ kind: 2, name: i.name, href: '/wiki#items', img: icon(i.id) })),
            ...remote,
        ],
        [remote],
    );
    const found = useMemo(() => (query ? all.filter((x) => x.name.some((n) => n.toLowerCase().includes(query))) : all.filter((x) => x.kind === 5)).slice(0, 12), [query, all]);
    useEffect(() => setAt(0), [query]);

    const keys = (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setAt((n) => (n + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % Math.max(1, found.length));
        }
        if (e.key === 'Enter' && found[at]) location.assign(found[at].href);
    };

    return (
        <Dialog open={open} onClose={onClose} label={l('Пошук', 'Поиск', 'Search')} className="finder">
            <label className="finder-in">
                <Search size={20} />
                <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={keys}
                    placeholder={l('Герой, предмет, мод…', 'Герой, предмет, мод…', 'Character, item, mod…')} aria-label={l('Що шукаєте', 'Что ищете', 'What are you looking for')} />
            </label>
            <div className="finder-list" ref={list}>
                {found.map((x, i) => (
                    <a key={x.href + x.name[0]} href={x.href} data-on={i === at || undefined} onMouseEnter={() => setAt(i)}>
                        {x.img ? <img src={x.img} alt="" loading="lazy" /> : <span />}
                        <b>{x.name[lang]}</b>
                        <small>{kinds[x.kind]}</small>
                    </a>
                ))}
                {!found.length && <p>{l('Нічого не знайшлося.', 'Ничего не нашлось.', 'Nothing found.')}</p>}
            </div>
        </Dialog>
    );
}
