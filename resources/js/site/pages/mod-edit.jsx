import { useEffect, useState } from 'react';
import { FileArchive, Upload } from 'lucide-react';
import { allowNsfw, api, maxModMb, release } from '../../shared/api';
import { Banner, Field, capabilities, categories, coverUrl, covers, explain, useL, useSite } from '../core';

const ids = (text) => [...new Set(text.toLowerCase().split(/[,\s]+/).map((x) => x.replace(/[^a-z0-9_-]/g, '')).filter(Boolean))].slice(0, 16);

export default function ModEdit() {
    const l = useL();
    const { account } = useSite();
    const edit = new URLSearchParams(location.search).get('edit') || '';
    const [name, setName] = useState('');
    const [form, setForm] = useState({
        categories: ['story'], capabilities: ['scenes_audio'], nsfw: false, cover: 'hall', description: '', changelog: '',
        game_version: (release.version || '0.22') + '+', engine_version: release.engine_version || '1.0.0', requires: '', conflicts: '',
    });
    const [zip, setZip] = useState(null);
    const [over, setOver] = useState(false);
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState('');
    const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
    const flip = (key, id) => setForm({ ...form, [key]: form[key].includes(id) ? form[key].filter((x) => x !== id) : [...form[key], id] });

    useEffect(() => {
        if (!edit || !account.user) return;
        api('catalog/' + edit).then((m) => {
            const p = m.portal;
            setName(m.name);
            setForm((f) => ({ ...f, ...p, description: p.description || m.about || '', changelog: p.changelog || '', requires: (p.extra_requires || []).join(', '), conflicts: (p.extra_conflicts || []).join(', ') }));
        }).catch((e) => setNote(l(explain(e))));
    }, [edit, account.user?.id]);

    const take = (file) => {
        if (!file) return;
        if (!/\.zip$/i.test(file.name)) return setNote(l('Потрібен файл ZIP.', 'Нужен файл ZIP.', 'This needs to be a ZIP file.'));
        if (file.size > maxModMb * 1048576) return setNote(l(`Файл більший за ${maxModMb} МБ.`, `Файл больше ${maxModMb} МБ.`, `The file is over ${maxModMb} MB.`));
        setNote('');
        return setZip(file);
    };

    const submit = async (e) => {
        e.preventDefault();
        if (!edit && !zip) return setNote(l('Додайте ZIP з модом.', 'Добавьте ZIP с модом.', 'Add the ZIP with your mod.'));
        if (!form.categories.length) return setNote(l('Оберіть хоча б одну категорію.', 'Выберите хотя бы одну категорию.', 'Pick at least one category.'));
        setBusy(true);
        setNote(zip ? l('Завантажуємо й перевіряємо архів…', 'Загружаем и проверяем архив…', 'Uploading and checking the archive…') : '');
        try {
            const id = zip ? (await api('catalog', 'POST', zip)).id : edit;
            const { requires, conflicts, extra_requires: a, extra_conflicts: b, ...page } = form;
            await api(`catalog/${id}/page`, 'PUT', { ...page, nsfw: allowNsfw && form.nsfw, extra_requires: ids(requires), extra_conflicts: ids(conflicts) });
            location.assign('/mods/' + id);
        } catch (x) {
            setNote({
                409: l('Такий мод уже є, або версія в mod.json не більша за попередню.', 'Такой мод уже есть, или версия в mod.json не больше предыдущей.', 'That mod already exists, or the version in mod.json isn’t higher than the last one.'),
                422: l('Архів не пройшов перевірку. Подивіться mod.json і story/main.txt.', 'Архив не прошёл проверку. Посмотрите mod.json и story/main.txt.', 'The archive didn’t pass the check. Look at mod.json and story/main.txt.'),
                503: l('Перевірка архівів зараз не працює. Спробуйте пізніше.', 'Проверка архивов сейчас не работает. Попробуйте позже.', 'The archive check is down right now. Try again later.'),
            }[x.status] || l(explain(x)));
            setBusy(false);
        }
        return undefined;
    };

    const title = edit ? l('Сторінка мода', 'Страница мода', 'Mod page') + (name ? ': ' + name : '') : l('Викласти мод', 'Выложить мод', 'Upload a mod');
    if (!account.user)
        return <div className="wrap page blank"><h1>{title}</h1>{!account.busy && <><p>{l('Щоб викласти мод, увійдіть в акаунт.', 'Чтобы выложить мод, войдите в аккаунт.', 'Sign in to upload a mod.')}</p><a className="btn main" href="/account">{l('Увійти', 'Войти', 'Sign in')}</a></>}</div>;

    return (
        <>
            <Banner art="atelier" who="tailor/love" title={title} lead={l('Архів перевіримо одразу. Сторінку можна змінити будь-коли.', 'Архив проверим сразу. Страницу можно изменить в любой момент.', 'We check the archive right away. You can change the page any time.')} />
            <form className="wrap page edit" onSubmit={submit}>
                <label className="drop" data-over={over || undefined} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}>
                    {zip ? <FileArchive size={34} /> : <Upload size={34} />}
                    <strong>{zip ? zip.name : edit ? l('Нова версія архіву, якщо є', 'Новая версия архива, если есть', 'A new version of the archive, if you have one') : l('Перетягніть ZIP сюди або натисніть', 'Перетащите ZIP сюда или нажмите', 'Drop the ZIP here or click')}</strong>
                    <small>{zip ? (zip.size / 1048576).toFixed(1) + ' MB' : l(`До ${maxModMb} МБ. Назву й версію беремо з mod.json.`, `До ${maxModMb} МБ. Название и версию берём из mod.json.`, `Up to ${maxModMb} MB. The name and version come from mod.json.`)}</small>
                    <input type="file" accept=".zip,application/zip" onChange={(e) => take(e.target.files[0])} />
                </label>
                <Field label={l('Про що мод', 'О чём мод', 'What it’s about')}><textarea rows={7} maxLength={4000} value={form.description} onChange={set('description')} /></Field>
                <Field label={l('Що змінилося в цій версії', 'Что изменилось в этой версии', 'What’s new in this version')}><textarea maxLength={2000} value={form.changelog} onChange={set('changelog')} /></Field>
                <fieldset><legend>{l('Обкладинка', 'Обложка', 'Cover')}</legend>
                    <div className="cover-pick">{covers.map((c) => <label key={c}><input type="radio" name="cover" checked={form.cover === c} onChange={() => setForm({ ...form, cover: c })} /><img src={coverUrl(c, true)} alt={c} loading="lazy" /></label>)}</div>
                </fieldset>
                <fieldset><legend>{l('Категорії', 'Категории', 'Categories')}</legend><div className="chips">{categories.map(([id, t]) => <label key={id}><input type="checkbox" checked={form.categories.includes(id)} onChange={() => flip('categories', id)} />{l(t)}</label>)}</div></fieldset>
                <fieldset><legend>{l('Що змінює мод', 'Что меняет мод', 'What it changes')}</legend><div className="chips">{capabilities.map(([id, t]) => <label key={id}><input type="checkbox" checked={form.capabilities.includes(id)} onChange={() => flip('capabilities', id)} />{l(t)}</label>)}</div></fieldset>
                {allowNsfw && <label className="check"><input type="checkbox" className="switch" checked={form.nsfw} onChange={(e) => setForm({ ...form, nsfw: e.target.checked })} />{l('Це мод 18+', 'Это мод 18+', 'This mod is 18+')}</label>}
                <details><summary>{l('Сумісність', 'Совместимость', 'Compatibility')}</summary>
                    <div className="pair">
                        <Field label={l('Версія гри', 'Версия игры', 'Game version')}><input maxLength={32} value={form.game_version} onChange={set('game_version')} /></Field>
                        <Field label={l('Версія рушія Valkyrie', 'Версия движка Valkyrie', 'Valkyrie engine version')}><input maxLength={32} value={form.engine_version} onChange={set('engine_version')} /></Field>
                        <Field label={l('Потрібні моди', 'Нужные моды', 'Needed mods')} hint={l('Адреси модів через кому, наприклад lantern', 'Адреса модов через запятую, например lantern', 'Mod ids separated by commas, e.g. lantern')}><input value={form.requires} onChange={set('requires')} /></Field>
                        <Field label={l('Не працює разом з', 'Не работает вместе с', 'Doesn’t work with')}><input value={form.conflicts} onChange={set('conflicts')} /></Field>
                    </div>
                </details>
                {note && <p className="note" role="status">{note}</p>}
                <div className="row"><button className="btn main" disabled={busy}>{edit ? l('Зберегти', 'Сохранить', 'Save') : l('Викласти мод', 'Выложить мод', 'Upload the mod')}</button><a className="more" href="/developers">{l('Як зібрати архів', 'Как собрать архив', 'How to build the archive')}</a></div>
            </form>
        </>
    );
}
