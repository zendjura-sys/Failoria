import { useState } from 'react';
import { Check, Flag, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { api, readNsfw, slug, writeNsfw } from '../../shared/api';
import { Dialog, Face, Stars, Wait, capabilities, categories, coverUrl, date, explain, players, useL, useLoad, useSite } from '../core';
import { Prose } from './news';

const reasons = (l) => [
    ['spam', l('Реклама або сміття', 'Реклама или мусор', 'Spam')],
    ['abuse', l('Образи', 'Оскорбления', 'Abuse')],
    ['adult', l('18+ без позначки', '18+ без отметки', '18+ without a label')],
    ['stolen', l('Чужа робота', 'Чужая работа', 'Stolen work')],
    ['broken', l('Не працює', 'Не работает', 'It’s broken')],
    ['other', l('Інше', 'Другое', 'Something else')],
];

function Report({ target, onClose }) {
    const l = useL();
    const [reason, setReason] = useState('spam');
    const [body, setBody] = useState('');
    const [note, setNote] = useState('');
    const send = async (e) => {
        e.preventDefault();
        try {
            await api('reports', 'POST', { ...target, reason, body });
            setNote(l('Дякуємо. Ми перевіримо.', 'Спасибо. Мы проверим.', 'Thank you. We’ll look into it.'));
        } catch (x) {
            setNote(l(explain(x)));
        }
    };
    return (
        <Dialog open={!!target} onClose={onClose} label={l('Поскаржитися', 'Пожаловаться', 'Report')} className="form-dialog">
            <form onSubmit={send}>
                <h2>{l('Що не так?', 'Что не так?', 'What’s wrong?')}</h2>
                {reasons(l).map(([id, t]) => <label className="check" key={id}><input type="radio" name="reason" checked={reason === id} onChange={() => setReason(id)} />{t}</label>)}
                <label className="field"><span>{l('Подробиці, якщо треба', 'Подробности, если нужно', 'Details, if needed')}</span><textarea value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} /></label>
                {note && <p className="note" role="status">{note}</p>}
                <div className="row"><button className="btn main">{l('Надіслати', 'Отправить', 'Send')}</button><button type="button" className="btn text" onClick={onClose}>{l('Закрити', 'Закрыть', 'Close')}</button></div>
            </form>
        </Dialog>
    );
}

function Reviews({ mod, reloadMod, report }) {
    const l = useL();
    const { lang, account } = useSite();
    const [list, setList, retry] = useLoad(`catalog/${slug}/reviews`, [account.user?.id]);
    const mine = (list || []).find?.((r) => r.mine);
    const [stars, setStars] = useState(0);
    const [body, setBody] = useState(null);
    const [note, setNote] = useState('');
    const value = stars || mine?.stars || 0;
    const send = async (method) => {
        setNote('');
        try {
            setList(await api(`catalog/${slug}/reviews`, method, method === 'PUT' ? { stars: value, body: body ?? mine?.body ?? '' } : undefined));
            if (method === 'DELETE') {
                setStars(0);
                setBody('');
            }
            reloadMod();
        } catch (e) {
            setNote(e.status === 409 ? l('Оцінити можна мод, який є у вашій бібліотеці.', 'Оценить можно мод, который есть в вашей библиотеке.', 'You can rate a mod once it’s in your library.') : l(explain(e)));
        }
    };
    return (
        <section className="reviews">
            <h2>{l('Відгуки', 'Отзывы', 'Reviews')}</h2>
            {account.user && !mod.mine && mod.installed && (
                <form className="card" onSubmit={(e) => { e.preventDefault(); send('PUT'); }}>
                    <div className="rate" role="radiogroup" aria-label={l('Оцінка', 'Оценка', 'Rating')}>
                        {[1, 2, 3, 4, 5].map((n) => <button type="button" role="radio" aria-checked={value === n} key={n} aria-label={`${n} / 5`} onClick={() => setStars(n)}><Star size={30} fill={n <= value ? 'currentColor' : 'none'} /></button>)}
                    </div>
                    <label className="field"><span>{l('Що сподобалося, а що ні', 'Что понравилось, а что нет', 'What worked and what didn’t')}</span><textarea maxLength={1200} value={body ?? mine?.body ?? ''} onChange={(e) => setBody(e.target.value)} /></label>
                    <div className="row"><button className="btn main sm" disabled={!value}>{mine ? l('Оновити відгук', 'Обновить отзыв', 'Update review') : l('Залишити відгук', 'Оставить отзыв', 'Post review')}</button>{mine && <button type="button" className="btn text sm" onClick={() => send('DELETE')}>{l('Видалити', 'Удалить', 'Delete')}</button>}</div>
                </form>
            )}
            {note && <p className="note" role="status">{note}</p>}
            <Wait data={list} retry={retry} empty={<p>{mod.installed || mod.mine ? l('Відгуків ще немає.', 'Отзывов пока нет.', 'No reviews yet.') : l('Відгуків ще немає. Додайте мод до бібліотеки, щоб залишити перший.', 'Отзывов пока нет. Добавьте мод в библиотеку, чтобы оставить первый.', 'No reviews yet. Add the mod to your library to leave the first one.')}</p>}>
                <ul>
                    {(Array.isArray(list) ? list : []).map((r) => (
                        <li key={r.id}>
                            <Face avatar={r.avatar} name={r.author} />
                            <div>
                                <strong>{r.author}</strong> <Stars value={r.stars} /> <time>{date(r.date, lang)}</time>
                                {r.hidden && <span className="pill">{l('Приховано модератором', 'Скрыто модератором', 'Hidden by a moderator')}</span>}
                                {r.body && <p>{r.body}</p>}
                            </div>
                            {account.user && !r.mine && <button type="button" className="round" aria-label={l('Поскаржитися на відгук', 'Пожаловаться на отзыв', 'Report this review')} onClick={() => report({ kind: 'review', target: String(r.id) })}><Flag size={17} /></button>}
                        </li>
                    ))}
                </ul>
            </Wait>
        </section>
    );
}

export default function Mod() {
    const l = useL();
    const { lang, account } = useSite();
    const [mod, setMod, retry] = useLoad('catalog/' + slug, [account.user?.id]);
    const [all] = useLoad('catalog', [account.user?.id]);
    const [adult, setAdult] = useState(readNsfw);
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState('');
    const [report, setReport] = useState(null);

    if (mod === 404) return <div className="wrap page blank"><h1>{l('Мод не знайдено', 'Мод не найден', 'Mod not found')}</h1><p>{l('Автор міг його приховати, або в адресі помилка.', 'Автор мог его скрыть, или в адресе ошибка.', 'The author may have hidden it, or the address is wrong.')}</p><a className="btn line" href="/mods">{l('До всіх модів', 'Ко всем модам', 'All mods')}</a></div>;
    if (!mod) return <div className="wrap page"><Wait data={mod} retry={retry} /></div>;
    const p = mod.portal || {};
    if (p.nsfw && !adult && !mod.mine)
        return (
            <div className="wrap page blank">
                <h1>{l('Це мод для дорослих', 'Это мод для взрослых', 'This mod is for adults')}</h1>
                <p>{l('Автор позначив його як 18+.', 'Автор отметил его как 18+.', 'The author marked it 18+.')}</p>
                <div className="row"><button type="button" className="btn main" onClick={() => { writeNsfw(true); setAdult(true); }}>{l('Мені є 18', 'Мне есть 18', 'I’m 18 or older')}</button><a className="btn line" href="/mods">{l('Назад', 'Назад', 'Go back')}</a></div>
            </div>
        );

    const list = all || [];
    const names = (ids) => ids.map((id) => list.find((m) => m.id === id) || { id, name: id });
    const needs = names([...new Set([...(mod.requires || []), ...(p.extra_requires || [])])]);
    const clash = names([...new Set([...(mod.conflicts || []), ...(p.extra_conflicts || [])])]);
    const toggle = async () => {
        if (!account.user) return location.assign('/account');
        setBusy(true);
        setNote('');
        try {
            await api('library/' + slug, mod.installed ? 'DELETE' : 'PUT');
            setMod(await api('catalog/' + slug));
            setNote(mod.installed ? l('Прибрано з бібліотеки.', 'Убрано из библиотеки.', 'Removed from your library.') : l('Додано. Мод з’явиться в грі після входу в цей акаунт.', 'Добавлено. Мод появится в игре после входа в этот аккаунт.', 'Added. The mod will appear in the game when you sign in with this account.'));
        } catch (e) {
            setNote(e.status === 409 ? l('Спершу додайте моди, які потрібні цьому. Або приберіть ті, що з ним сваряться.', 'Сначала добавьте моды, которые нужны этому. Или уберите те, что с ним ссорятся.', 'Add the mods this one needs first, or remove the ones it clashes with.') : l(explain(e)));
        }
        setBusy(false);
        return undefined;
    };
    const hide = async () => {
        if (!confirm(l('Приховати мод з каталогу? У тих, хто вже додав, він лишиться.', 'Скрыть мод из каталога? У тех, кто уже добавил, он останется.', 'Hide the mod from the catalogue? People who already added it will keep it.'))) return;
        await api('catalog/' + slug, 'DELETE').catch((e) => setNote(l(explain(e))));
        retry();
    };
    return (
        <>
            <header className="mod-head">
                <img src={coverUrl(p.cover)} alt="" />
                <div className="wrap">
                    <h1>{mod.name}</h1>
                    <p>{l('Автор', 'Автор', 'By')} <a href={'/creators/' + mod.author_id}>{mod.author}</a>{mod.rating && <> · <Stars value={mod.rating} /> {mod.rating} ({mod.reviews})</>} · {players(mod.installs, lang)}</p>
                    <div className="row">
                        <button type="button" className={'btn ' + (mod.installed ? 'glass' : 'main')} disabled={busy || (!mod.listed && !mod.installed)} onClick={toggle}>{mod.installed ? <Check size={19} /> : <Plus size={19} />}{mod.installed ? l('У бібліотеці. Прибрати?', 'В библиотеке. Убрать?', 'In library. Remove?') : l('Додати до гри', 'Добавить в игру', 'Add to game')}</button>
                        {mod.canEdit && <a className="btn glass" href={'/mods/create?edit=' + mod.id}><Pencil size={18} />{l('Редагувати', 'Редактировать', 'Edit')}</a>}
                    </div>
                    {note && <p className="note" role="status">{note}</p>}
                </div>
            </header>
            <div className="wrap page mod-body">
                <div>
                    <div className="prose"><Prose text={p.description || mod.about || l('Автор ще не додав опис.', 'Автор ещё не добавил описание.', 'The author hasn’t written a description yet.')} /></div>
                    {p.changelog && <section className="prose"><h2>{l('Що змінилося', 'Что изменилось', 'What’s changed')}</h2><Prose text={p.changelog} /></section>}
                    {mod.listed && <Reviews mod={mod} reloadMod={retry} report={setReport} />}
                </div>
                <aside>
                    <dl>
                        <dt>{l('Версія', 'Версия', 'Version')}</dt><dd>{mod.version}</dd>
                        <dt>{l('Оновлено', 'Обновлено', 'Updated')}</dt><dd>{date(mod.updated_at, lang)}</dd>
                        <dt>{l('Для гри', 'Для игры', 'Game version')}</dt><dd>{p.game_version}</dd>
                        <dt>{l('Категорії', 'Категории', 'Categories')}</dt><dd>{(p.categories || []).map((c) => l(categories.find(([id]) => id === c)?.[1] || [c, c, c])).join(', ')}</dd>
                        <dt>{l('Що змінює', 'Что меняет', 'Changes')}</dt><dd>{(p.capabilities || []).map((c) => l(capabilities.find(([id]) => id === c)?.[1] || [c, c, c])).join(', ')}</dd>
                        {needs.length > 0 && <><dt>{l('Потрібні моди', 'Нужны моды', 'Needs')}</dt><dd>{needs.map((m) => <a key={m.id} href={'/mods/' + m.id}>{m.installed && <Check size={15} />}{m.name}</a>)}</dd></>}
                        {clash.length > 0 && <><dt>{l('Не працює разом з', 'Не работает вместе с', 'Doesn’t work with')}</dt><dd>{clash.map((m) => <a key={m.id} href={'/mods/' + m.id}>{m.name}</a>)}</dd></>}
                    </dl>
                    {account.user && !mod.mine && <button type="button" className="btn text sm" onClick={() => setReport({ kind: 'mod', target: slug })}><Flag size={17} />{l('Поскаржитися', 'Пожаловаться', 'Report')}</button>}
                    {mod.canHide && mod.listed && <button type="button" className="btn text sm" onClick={hide}><Trash2 size={17} />{l('Приховати з каталогу', 'Скрыть из каталога', 'Hide from catalogue')}</button>}
                </aside>
            </div>
            <Report key={report?.target} target={report} onClose={() => setReport(null)} />
        </>
    );
}
