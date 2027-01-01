import { useRef, useState } from 'react';
import { ExternalLink, Pin, Plus, Trash2, Upload } from 'lucide-react';
import { request } from '../../shared/api';
import { coverUrl, covers, newsCover } from '../../site/core';
import { Dialog, Empty, Field, Loading, Switch, Tag, Tri, siteUrl, size, toLocal, toUtc, useAct, useAdmin, useData, when } from '../kit';

const langs = ['uk', 'ru', 'en'];
const triple = (item, key) => langs.map((x) => item[`${key}_${x}`] || '');
const later = (item) => new Date(item.published_at.replace(' ', 'T') + 'Z') > new Date();

function useUpload(done) {
    const [act, busy] = useAct();
    const input = useRef(null);
    const pick = (
        <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif" onChange={async (e) => {
            const file = e.target.files[0];
            e.target.value = '';
            if (!file) return;
            const form = new FormData();
            form.append('image', file);
            const result = await act(() => request('/news/cover', 'POST', form));
            if (result) done(result.cover, result.cover_url);
        }} />
    );
    return [pick, () => input.current.click(), busy];
}

function Editor({ item, own, onDone }) {
    const { l } = useAdmin();
    const [act, busy] = useAct();
    const [v, set] = useState({ title: triple(item, 'title'), body: triple(item, 'body'), cover: item.cover || 'guild', pinned: item.pinned ?? false, published: item.published ?? true, at: toLocal(item.published_at) });
    const [mine, setMine] = useState(own);
    const [sure, ask] = useState(false);
    const [pick, choose, sending] = useUpload((id, url) => {
        setMine([{ id, url }, ...mine]);
        set((old) => ({ ...old, cover: id }));
    });
    const save = async (e) => {
        e.preventDefault();
        const data = { cover: v.cover, pinned: v.pinned, published: v.published, published_at: toUtc(v.at) };
        langs.forEach((x, i) => Object.assign(data, { ['title_' + x]: v.title[i], ['body_' + x]: v.body[i] }));
        if (await act(() => request('/news' + (item.id ? '/' + item.id : ''), item.id ? 'PUT' : 'POST', data), !v.published ? l('Чернетку збережено', 'Черновик сохранён', 'Draft saved') : new Date(v.at) > new Date() ? l('Новина вийде в обраний час', 'Новость выйдет в выбранное время', 'Scheduled') : l('Новина на сайті', 'Новость на сайте', 'Published'))) onDone();
    };
    return (
        <form className="form" onSubmit={save}>
            <Tri required label={l('Заголовок', 'Заголовок', 'Title')} value={v.title} max={160} onChange={(title) => set({ ...v, title })} />
            <Tri required rows={10} label={l('Текст', 'Текст', 'Text')} value={v.body} max={12000} onChange={(body) => set({ ...v, body })} />
            <p className="note">{l('Порожній рядок робить новий абзац. Рядки з «- » стають списком.', 'Пустая строка делает новый абзац. Строки с «- » становятся списком.', 'A blank line starts a paragraph. Lines starting with “- ” become a list.')}</p>
            <fieldset className="covers">
                <legend>{l('Картинка', 'Картинка', 'Cover')}</legend>
                <button type="button" className="add" disabled={sending} onClick={choose}><Upload size={18} />{sending ? l('Завантажуємо…', 'Загружаем…', 'Uploading…') : l('Своя', 'Своя', 'Upload')}</button>{pick}
                {[...mine.map((c) => [c.id, c.url]), ...covers.map((c) => [c, coverUrl(c, true)])].map(([id, url]) => <button type="button" key={id} aria-pressed={v.cover === id} aria-label={id} onClick={() => set({ ...v, cover: id })}><img src={url} alt="" loading="lazy" /></button>)}
            </fieldset>
            <div className="pair">
                <Field label={l('Коли показати', 'Когда показать', 'Publish at')} hint={l('Можна поставити майбутній час', 'Можно поставить будущее время', 'A future time schedules it')}><input type="datetime-local" required value={v.at} onChange={(e) => set({ ...v, at: e.target.value })} /></Field>
                <div>
                    <Switch label={l('Опублікувати', 'Опубликовать', 'Published')} hint={l('Вимкнено — чернетка', 'Выключено — черновик', 'Off keeps it a draft')} checked={v.published} onChange={(published) => set({ ...v, published })} />
                    <Switch label={l('Закріпити зверху', 'Закрепить сверху', 'Pin to top')} checked={v.pinned} onChange={(pinned) => set({ ...v, pinned })} />
                </div>
            </div>
            <footer className="row">
                <button className="btn main" disabled={busy}>{l('Зберегти', 'Сохранить', 'Save')}</button>
                {item.id && (sure
                    ? <button type="button" className="btn danger" disabled={busy} onClick={async () => (await act(() => request('/news/' + item.id, 'DELETE'), l('Новину видалено', 'Новость удалена', 'News deleted'))) && onDone()}>{l('Так, видалити', 'Да, удалить', 'Delete for good')}</button>
                    : <button type="button" className="btn" onClick={() => ask(true)}><Trash2 size={16} />{l('Видалити', 'Удалить', 'Delete')}</button>)}
            </footer>
        </form>
    );
}

export default function News() {
    const { l, lang } = useAdmin();
    const [data, , retry] = useData('/news');
    const [item, edit] = useState(null);
    return (
        <>
            <header className="title"><h1>{l('Новини', 'Новости', 'News')}</h1><button type="button" className="btn main" disabled={!data} onClick={() => edit({})}><Plus size={16} />{l('Написати новину', 'Написать новость', 'Write news')}</button></header>
            {!data ? <Loading data={data} retry={retry} /> : !data.items.length ? <Empty>{l('Новин ще немає. Розкажіть, що змінилося в грі.', 'Новостей ещё нет. Расскажите, что изменилось в игре.', 'No news yet. Tell players what changed.')}</Empty> : (
                <ul className="news">{data.items.map((n) => (
                    <li key={n.id}>
                        <button type="button" onClick={() => edit(n)}>
                            <img src={newsCover(n)} alt="" loading="lazy" />
                            <span><strong>{n.title[lang]}</strong><small>{when(n.published_at, lang)}</small></span>
                        </button>
                        <div className="row tight">
                            {n.pinned && <Pin size={15} aria-label={l('Закріплено', 'Закреплено', 'Pinned')} />}
                            {!n.published ? <Tag>{l('Чернетка', 'Черновик', 'Draft')}</Tag> : later(n) ? <Tag tone="gold">{l('Вийде пізніше', 'Выйдет позже', 'Scheduled')}</Tag> : <a className="icon" href={siteUrl('/news/' + n.slug)} target="_blank" rel="noreferrer" aria-label={l('Відкрити на сайті', 'Открыть на сайте', 'Open on the site')}><ExternalLink size={16} /></a>}
                        </div>
                    </li>
                ))}</ul>
            )}
            <Dialog wide open={Boolean(item)} onClose={() => edit(null)} title={item?.id ? l('Змінити новину', 'Изменить новость', 'Edit news') : l('Нова новина', 'Новая новость', 'New article')}>
                {item && <Editor item={item} own={data.custom_covers} onDone={() => { edit(null); retry(); }} />}
            </Dialog>
        </>
    );
}

export function Media() {
    const { l, lang } = useAdmin();
    const [list, set, retry] = useData('/media');
    const [act, busy] = useAct();
    const [sure, ask] = useState('');
    const [pick, choose, sending] = useUpload(retry);
    return (
        <>
            <header className="title"><h1>{l('Картинки', 'Картинки', 'Images')}</h1><button type="button" className="btn main" disabled={sending} onClick={choose}><Upload size={16} />{sending ? l('Завантажуємо…', 'Загружаем…', 'Uploading…') : l('Завантажити', 'Загрузить', 'Upload')}</button>{pick}</header>
            <p className="note">{l('Обкладинки для новин: JPG, PNG, WebP або GIF до 5 МБ.', 'Обложки для новостей: JPG, PNG, WebP или GIF до 5 МБ.', 'News covers: JPG, PNG, WebP or GIF, up to 5 MB.')}</p>
            {!list ? <Loading data={list} retry={retry} /> : !list.length ? <Empty>{l('Своїх картинок ще немає.', 'Своих картинок ещё нет.', 'No uploads yet.')}</Empty> : (
                <ul className="media">{list.map((m) => (
                    <li key={m.id}>
                        <img src={m.url} alt="" loading="lazy" />
                        <p>{m.used ? <strong>{m.used}</strong> : l('Ніде не стоїть', 'Нигде не стоит', 'Not used')}<small>{m.width}×{m.height} · {size(m.bytes)} · {when(m.date, lang, false)}</small></p>
                        {!m.used && (sure === m.id
                            ? <button type="button" className="btn danger" disabled={busy} onClick={async () => { const next = await act(() => request('/media/' + m.id, 'DELETE'), l('Видалено', 'Удалено', 'Deleted')); if (next) set(next); }}>{l('Так, видалити', 'Да, удалить', 'Delete')}</button>
                            : <button type="button" className="icon" aria-label={l('Видалити', 'Удалить', 'Delete')} onClick={() => ask(m.id)}><Trash2 size={16} /></button>)}
                    </li>
                ))}</ul>
            )}
        </>
    );
}
