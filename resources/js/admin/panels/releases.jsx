import { useRef, useState } from 'react';
import { Copy, Trash2, Upload } from 'lucide-react';
import { request } from '../../shared/api';
import { Dialog, Empty, Field, Loading, size, useAct, useAdmin, useData } from '../kit';

const chunk = 4 * 1024 * 1024;
const builds = { apk: ['Android', '.apk'], windows: ['Windows', '.exe,.msi,.msix,.zip'], macos: ['macOS', '.dmg,.pkg,.zip'], linux: ['Linux', '.deb,.rpm,.appimage,.tar.gz,.zip'] };
const stores = { google_play: 'Google Play', app_store: 'App Store', galaxy_store: 'Galaxy Store', app_gallery: 'AppGallery', xiaomi: 'GetApps', amazon: 'Amazon Appstore', microsoft_store: 'Microsoft Store' };

function Build({ id, catalog, onChange }) {
    const { l, say } = useAdmin();
    const [act, busy] = useAct();
    const [progress, setProgress] = useState(null);
    const [over, setOver] = useState(false);
    const [sure, ask] = useState(false);
    const input = useRef(null);
    const file = catalog.files?.[id];
    const send = async (f) => {
        if (!f || busy) return;
        const total = Math.ceil(f.size / chunk);
        if (!total || total > 256) return say(l('Файл має бути не більший за 1 ГБ', 'Файл должен быть не больше 1 ГБ', 'The file must be under 1 GB'), true);
        setProgress(0);
        const upload_id = crypto.randomUUID();
        const next = await act(async () => {
            let result;
            for (let index = 0; index < total; index++) {
                const form = new FormData();
                for (const [k, v] of Object.entries({ index, total, upload_id, name: f.name.replace(/[^a-zA-Z0-9._ -]/g, '_') })) form.append(k, v);
                form.append('chunk', f.slice(index * chunk, (index + 1) * chunk), 'part.bin');
                result = await request('/releases/' + id, 'POST', form);
                setProgress((index + 1) / total);
            }
            return result;
        }, l('Збірку викладено', 'Сборка выложена', 'Build published'));
        setProgress(null);
        if (next) onChange(next);
    };
    return (
        <li className={over ? 'over' : ''} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); send(e.dataTransfer.files[0]); }}>
            <h3>{builds[id][0]}</h3>
            {file ? (
                <p>{file.name}<small>{size(file.size)} · SHA-256 {file.sha256.slice(0, 12)}…
                    <button type="button" className="link" onClick={() => navigator.clipboard.writeText(file.sha256).then(() => say(l('Скопійовано', 'Скопировано', 'Copied')))}><Copy size={13} />{l('копіювати', 'копировать', 'copy')}</button></small></p>
            ) : <p className="muted">{catalog.links?.[id] ? l('Стоїть посилання', 'Стоит ссылка', 'External link is set') : l('Збірки немає', 'Сборки нет', 'No build')}</p>}
            {progress !== null && <progress value={progress} aria-label={l('Завантаження', 'Загрузка', 'Upload')}>{Math.round(progress * 100)}%</progress>}
            <div className="row">
                <button type="button" className="btn" disabled={busy} onClick={() => input.current.click()}><Upload size={16} />{progress !== null ? Math.round(progress * 100) + '%' : file ? l('Замінити', 'Заменить', 'Replace') : l('Викласти файл', 'Выложить файл', 'Upload')}</button>
                {file && !busy && (sure
                    ? <button type="button" className="btn danger" onClick={async () => { const next = await act(() => request(`/releases/${id}/${file.sha256}`, 'DELETE'), l('Збірку прибрано', 'Сборка убрана', 'Build removed')); ask(false); if (next) onChange(next); }}>{l('Так, прибрати', 'Да, убрать', 'Remove it')}</button>
                    : <button type="button" className="icon" aria-label={l('Прибрати збірку', 'Убрать сборку', 'Remove build')} onClick={() => ask(true)}><Trash2 size={16} /></button>)}
            </div>
            <input ref={input} type="file" hidden accept={builds[id][1]} onChange={(e) => { send(e.target.files[0]); e.target.value = ''; }} />
        </li>
    );
}

export default function Releases() {
    const { l, overview, reload } = useAdmin();
    const [local, setLocal] = useState(null);
    const [draft, edit] = useState(null);
    const [act, busy] = useAct();
    if (!overview) return <Loading />;
    const catalog = local || overview.release;
    const v = draft || { version: catalog.version || '', engine_version: catalog.engine_version || '', links: { ...catalog.links } };
    const change = (next) => { setLocal(next); reload(); };
    const link = (id, name) => <Field key={id} label={name}><input type="url" pattern="https://.*" placeholder="https://" value={v.links[id] || ''} onChange={(e) => edit({ ...v, links: { ...v.links, [id]: e.target.value } })} /></Field>;
    const save = async (e) => {
        e.preventDefault();
        const next = await act(() => request('/releases', 'PUT', { ...v, links: Object.fromEntries(Object.entries(v.links).filter(([, url]) => url)) }), l('Збережено', 'Сохранено', 'Saved'));
        if (next) { edit(null); change(next); }
    };
    return (
        <>
            <header className="title"><h1>{l('Збірки гри', 'Сборки игры', 'Game builds')}</h1></header>
            <ul className="builds">{Object.keys(builds).map((id) => <Build key={id} id={id} catalog={catalog} onChange={change} />)}</ul>
            <p className="note">{l('Файл можна перетягнути на картку. До 1 ГБ, завантажується частинами.', 'Файл можно перетащить на карточку. До 1 ГБ, загружается частями.', 'Drop a file on a card. Up to 1 GB, uploaded in parts.')}</p>
            <form className="card form" onSubmit={save}>
                <h2>{l('Версії та магазини', 'Версии и магазины', 'Versions and stores')}</h2>
                <div className="pair">
                    <Field label={l('Версія гри', 'Версия игры', 'Game version')}><input value={v.version} maxLength={32} placeholder="0.22.0" onChange={(e) => edit({ ...v, version: e.target.value })} /></Field>
                    <Field label={l('Версія рушія', 'Версия движка', 'Engine version')}><input value={v.engine_version} maxLength={32} onChange={(e) => edit({ ...v, engine_version: e.target.value })} /></Field>
                </div>
                <div className="grid">{Object.entries(stores).map(([id, name]) => link(id, name))}{Object.entries(builds).map(([id, [name]]) => link(id, l(`${name}: інше місце`, `${name}: другое место`, `${name}: elsewhere`)))}</div>
                <button className="btn main" disabled={busy || !draft}>{l('Зберегти', 'Сохранить', 'Save')}</button>
            </form>
        </>
    );
}

export function Dlc() {
    const { l } = useAdmin();
    const [data, , retry] = useData('/dlc');
    const [act, busy] = useAct();
    const [form, setForm] = useState({ user_id: '', slug: '' });
    const [drop, ask] = useState(null);
    if (!data) return <Loading data={data} retry={retry} />;
    const ready = data.packages.filter((p) => p.valid);
    const run = async (fn, done) => { if (await act(fn, done)) { retry(); ask(null); return true; } };
    return (
        <>
            <header className="title"><h1>{l('Доповнення', 'Дополнения', 'DLC')}</h1></header>
            <div className="cols two">
                <section className="card">
                    <h2>{l('Пакети на сервері', 'Пакеты на сервере', 'Packages on the server')}</h2>
                    {data.packages.length ? <ul className="lines">{data.packages.map((p) => <li key={p.slug}><span>{p.slug} v{p.version}</span><small>{p.valid ? size(p.bytes) : l('пошкоджений файл', 'повреждённый файл', 'damaged file')}</small></li>)}</ul>
                        : <p className="note">{l('Пакетів ще немає. Покладіть .vea і .vep у теку storage/app/private/dlc на сервері.', 'Пакетов ещё нет. Положите .vea и .vep в папку storage/app/private/dlc на сервере.', 'No packages yet. Put .vea and .vep files into storage/app/private/dlc on the server.')}</p>}
                </section>
                <form className="card form" onSubmit={async (e) => { e.preventDefault(); if (await run(() => request('/dlc/grant', 'POST', { user_id: Number(form.user_id), slug: form.slug }), l('Доповнення видано', 'Дополнение выдано', 'DLC granted'))) setForm({ user_id: '', slug: form.slug }); }}>
                    <h2>{l('Видати гравцю', 'Выдать игроку', 'Grant to a player')}</h2>
                    <Field label={l('Номер гравця', 'Номер игрока', 'Player ID')}><input type="number" min={1} required value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })} /></Field>
                    <Field label={l('Доповнення', 'Дополнение', 'DLC')}><select required value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })}><option value="" disabled>{l('Оберіть', 'Выберите', 'Choose')}</option>{ready.map((p) => <option key={p.slug}>{p.slug}</option>)}</select></Field>
                    <button className="btn main" disabled={busy || !ready.length}>{l('Видати', 'Выдать', 'Grant')}</button>
                </form>
            </div>
            <h2 className="sub">{l('Кому видано', 'Кому выдано', 'Granted')}</h2>
            {!data.grants.length ? <Empty>{l('Ще нікому.', 'Ещё никому.', 'Nobody yet.')}</Empty> : (
                <div className="table"><table><thead><tr><th>{l('Гравець', 'Игрок', 'Player')}</th><th>{l('Доповнення', 'Дополнение', 'DLC')}</th><th className="num">{l('Розмір', 'Размер', 'Size')}</th><th /></tr></thead>
                    <tbody>{data.grants.map((g) => <tr key={g.user_id + g.slug}><td>{g.user_name} <small>№ {g.user_id}</small></td><td>{g.slug}</td><td className="num">{size(g.bytes)}</td><td><button type="button" className="btn" onClick={() => ask(g)}>{l('Забрати', 'Забрать', 'Revoke')}</button></td></tr>)}</tbody></table></div>
            )}
            <Dialog open={Boolean(drop)} onClose={() => ask(null)} title={l('Забрати доповнення?', 'Забрать дополнение?', 'Revoke this DLC?')}>
                {drop && <><p>{drop.user_name}: {drop.slug}. {l('Гра видалить його під час наступного входу.', 'Игра удалит его при следующем входе.', 'The game removes it at the next sign-in.')}</p>
                    <div className="row"><button type="button" className="btn danger" disabled={busy} onClick={() => run(() => request(`/dlc/${drop.user_id}/${drop.slug}`, 'DELETE'), l('Забрано', 'Забрано', 'Revoked'))}>{l('Так, забрати', 'Да, забрать', 'Revoke')}</button><button type="button" className="btn" onClick={() => ask(null)}>{l('Скасувати', 'Отмена', 'Cancel')}</button></div></>}
            </Dialog>
        </>
    );
}
