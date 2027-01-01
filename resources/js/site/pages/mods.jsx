import { useMemo, useState } from 'react';
import { Plus, Search, Star } from 'lucide-react';
import { allowNsfw, readNsfw, slug, writeNsfw } from '../../shared/api';
import { Banner, Face, Tabs, Wait, categories, coverUrl, date, players, teaser, useL, useLoad, useSite } from '../core';

export function ModCard({ mod }) {
    const l = useL();
    const { lang } = useSite();
    const p = mod.portal || {};
    return (
        <a className="mod-card" href={'/mods/' + mod.id}>
            <span className="mod-cover">
                <img src={coverUrl(p.cover, true)} alt="" loading="lazy" />
                {mod.featured && <b className="pill gold">{l('Вибір редакції', 'Выбор редакции', 'Editor’s pick')}</b>}
                {p.nsfw && <b className="pill red">18+</b>}
                {mod.installed && <b className="pill">{l('У бібліотеці', 'В библиотеке', 'In library')}</b>}
                {!mod.listed && <b className="pill">{l('Приховано', 'Скрыто', 'Hidden')}</b>}
            </span>
            <strong>{mod.name}</strong>
            <small>{mod.author}{mod.rating && <> · <Star size={13} fill="currentColor" /> {mod.rating}</>} · {players(mod.installs, lang)}</small>
            <p>{teaser(p.description || mod.about)}</p>
        </a>
    );
}

export default function Mods() {
    const l = useL();
    const { account } = useSite();
    const [mods, , retry] = useLoad('catalog', [account.user?.id]);
    const query = new URLSearchParams(location.search);
    const [text, setText] = useState(query.get('q') || '');
    const [kind, setKind] = useState(query.get('kind') || 'all');
    const [sort, setSort] = useState('fresh');
    const [adult, setAdult] = useState(readNsfw);
    const list = useMemo(() => {
        const q = text.trim().toLowerCase();
        const by = {
            fresh: (a, b) => b.updated_at.localeCompare(a.updated_at),
            top: (a, b) => (b.rating || 0) - (a.rating || 0) || b.reviews - a.reviews,
            popular: (a, b) => b.installs - a.installs,
        };
        return (mods || [])
            .filter((m) => adult || !m.portal?.nsfw || m.mine)
            .filter((m) => kind === 'all' || (kind === 'mine' ? m.mine : kind === 'library' ? m.installed : m.portal?.categories?.includes(kind)))
            .filter((m) => !q || [m.name, m.author, m.about, m.portal?.description].join(' ').toLowerCase().includes(q))
            .sort((a, b) => (sort === 'fresh' ? Number(b.featured) - Number(a.featured) : 0) || by[sort](a, b));
    }, [mods, text, kind, sort, adult]);
    return (
        <>
            <Banner art="market" who="merchant/joy" title={l('Моди', 'Моды', 'Mods')} lead={l('Історії, образи й музика від гравців. Додай до бібліотеки — і мод з’явиться в грі.', 'Истории, образы и музыка от игроков. Добавь в библиотеку — и мод появится в игре.', 'Stories, looks and music made by players. Add one to your library and it appears in the game.')}>
                <a className="btn gold" href="/mods/create"><Plus size={19} />{l('Викласти свій мод', 'Выложить свой мод', 'Upload your mod')}</a>
            </Banner>
            <div className="wrap page">
                <div className="tools">
                    <label className="search"><Search size={18} /><input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={l('Назва або автор', 'Название или автор', 'Name or author')} aria-label={l('Пошук мода', 'Поиск мода', 'Find a mod')} /></label>
                    <label className="field inline"><span>{l('Спочатку', 'Сначала', 'Show first')}</span>
                        <select value={sort} onChange={(e) => setSort(e.target.value)}>
                            <option value="fresh">{l('Нові', 'Новые', 'Newest')}</option>
                            <option value="top">{l('З високою оцінкою', 'С высокой оценкой', 'Top rated')}</option>
                            <option value="popular">{l('Популярні', 'Популярные', 'Most players')}</option>
                        </select>
                    </label>
                    {allowNsfw && <label className="check"><input type="checkbox" className="switch" checked={adult} onChange={(e) => { setAdult(e.target.checked); writeNsfw(e.target.checked); }} />{l('Мені є 18', 'Мне есть 18', 'I’m 18 or older')}</label>}
                </div>
                <Tabs label={l('Категорії', 'Категории', 'Categories')} value={kind} onChange={setKind} items={[
                    ['all', l('Усі', 'Все', 'All')],
                    ...categories.map(([id, t]) => [id, l(t)]),
                    ...(account.user ? [['library', l('Моя бібліотека', 'Моя библиотека', 'My library')], ['mine', l('Мої моди', 'Мои моды', 'My mods')]] : []),
                ]} />
                <Wait data={mods} retry={retry} empty={<><p>{l('Модів ще немає. Твій може бути першим.', 'Модов пока нет. Твой может быть первым.', 'No mods yet. Yours could be the first.')}</p><a className="btn line sm" href="/developers">{l('Як зробити мод', 'Как сделать мод', 'How to make a mod')}</a></>}>
                    <div className="mod-grid">{list.map((m) => <ModCard key={m.id} mod={m} />)}</div>
                    {!list.length && <div className="blank"><p>{l('За цими умовами нічого немає.', 'По этим условиям ничего нет.', 'Nothing matches these filters.')}</p><button type="button" className="btn line sm" onClick={() => { setText(''); setKind('all'); }}>{l('Показати всі', 'Показать все', 'Show all')}</button></div>}
                </Wait>
            </div>
        </>
    );
}

export function Creator() {
    const l = useL();
    const { lang } = useSite();
    const [who, , retry] = useLoad('creators/' + slug);
    if (who === 404) return <div className="wrap page blank"><h1>{l('Автора не знайдено', 'Автор не найден', 'Creator not found')}</h1><a className="btn line" href="/mods">{l('До модів', 'К модам', 'Back to mods')}</a></div>;
    return (
        <Wait data={who} retry={retry}>
            {who && (
                <div className="wrap page">
                    <header className="creator"><Face avatar={who.avatar} name={who.name} /><div><h1>{who.name}</h1><p>{l('З нами від', 'С нами с', 'With us since')} {date(who.since, lang)} · {l('модів', 'модов', 'mods')}: {who.mods.length}</p></div></header>
                    <div className="mod-grid">{who.mods.filter((m) => !m.portal?.nsfw || readNsfw()).map((m) => <ModCard key={m.id} mod={m} />)}</div>
                </div>
            )}
        </Wait>
    );
}
