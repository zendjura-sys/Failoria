import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { request } from '../../shared/api';
import { Dialog, Field, Loading, size, useAct, useAdmin, useData, when } from '../kit';

const part = 1000000;

/** Читаємо архів просто в браузері: список із кінця файла, самі файли — лише потрібні. */
async function unzip(file) {
    const tail = new DataView(await file.slice(Math.max(0, file.size - 65557)).arrayBuffer());
    let end = tail.byteLength - 22;
    while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw Error('zip');
    const from = tail.getUint32(end + 16, true);
    const list = new DataView(await file.slice(from, from + tail.getUint32(end + 12, true)).arrayBuffer());
    const entries = new Map();
    for (let at = 0; at + 46 <= list.byteLength && list.getUint32(at, true) === 0x02014b50;) {
        const length = list.getUint16(at + 28, true);
        const name = new TextDecoder().decode(new Uint8Array(list.buffer, at + 46, length));
        entries.set(name, { packed: list.getUint16(at + 10, true), bytes: list.getUint32(at + 20, true), at: list.getUint32(at + 42, true) });
        at += 46 + length + list.getUint16(at + 30, true) + list.getUint16(at + 32, true);
    }
    return async (name) => {
        const entry = entries.get(name);
        if (!entry) throw Error('zip');
        const head = new DataView(await file.slice(entry.at, entry.at + 30).arrayBuffer());
        const start = entry.at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
        const body = file.slice(start, start + entry.bytes);
        return new Blob([entry.packed ? await new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer() : await body.arrayBuffer()]);
    };
}

export default function ContentUpdate() {
    const { l, lang, say } = useAdmin();
    const [data, set, retry] = useData('/content-update');
    const [act, busy] = useAct();
    const [draft, edit] = useState(null);
    const [progress, setProgress] = useState(null);
    const [sure, ask] = useState(false);
    const input = useRef(null);
    if (!data) return <Loading data={data} retry={retry} />;
    const now = data.current;
    const send = async (file) => {
        if (!file || busy) return;
        let open;
        try {
            open = await unzip(file);
            await open('manifest.bin');
        } catch {
            return say(l('Це не архів оновлення: усередині немає manifest.bin', 'Это не архив обновления: внутри нет manifest.bin', 'Not an update archive: no manifest.bin inside'), true);
        }
        setProgress(0);
        const done = await act(async () => {
            const packet = await open('manifest.bin');
            const { missing } = await request('/content-update', 'POST', packet);
            let sent = 0;
            const queue = [...missing];
            await Promise.all([1, 2, 3, 4].map(async () => {
                for (let sha = queue.pop(); sha; sha = queue.pop()) {
                    const body = await open('objects/' + sha);
                    for (let at = 0; at < body.size; at += part) await request(`/content-update/objects/${sha}?at=${at}`, 'PUT', body.slice(at, at + part));
                    setProgress(++sent / missing.length);
                }
            }));
            return missing.length ? request('/content-update', 'POST', packet) : { published: true };
        }, l('Оновлення викладено. Гравці отримають його під час запуску гри', 'Обновление выложено. Игроки получат его при запуске игры', 'Published. Players get it at the next start'));
        setProgress(null);
        if (done) retry();
    };
    return (
        <>
            <header className="title"><h1>{l('Оновлення гри', 'Обновление игры', 'Game update')}</h1></header>
            <section className="card" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); send(e.dataTransfer.files[0]); }}>
                <h2>{now ? l('Зараз гравці отримують', 'Сейчас игроки получают', 'Players get now') + ' ' + now.version : l('Оновлень ще не було', 'Обновлений ещё не было', 'No updates yet')}</h2>
                <p className="note">{now ? `${when(now.published_at, lang)} · ${now.files} ${l('файлів', 'файлов', 'files')}, ${size(now.bytes)}. ${l('Телефон завантажує лише змінене.', 'Телефон загружает только изменённое.', 'A phone downloads only what has changed.')}`
                    : l('Гра працює на тому, що вшито в застосунок.', 'Игра работает на том, что вшито в приложение.', 'The game plays what the application carries.')}</p>
                {progress !== null && <progress value={progress} aria-label={l('Завантаження', 'Загрузка', 'Upload')}>{Math.round(progress * 100)}%</progress>}
                <div className="row">
                    <button type="button" className="btn main" disabled={busy || !data.key} onClick={() => input.current.click()}><Upload size={16} />{progress !== null ? Math.round(progress * 100) + '%' : l('Викласти архів', 'Выложить архив', 'Upload an archive')}</button>
                    {now && <button type="button" className="btn" disabled={busy} onClick={() => ask(true)}>{l('Прибрати оновлення', 'Убрать обновление', 'Withdraw')}</button>}
                </div>
                <input ref={input} type="file" hidden accept=".zip" onChange={(e) => { send(e.target.files[0]); e.target.value = ''; }} />
                <p className="note">{l('Архів failoria-content робить складання на GitHub, канал content. Воно вміє й саме відправити оновлення сюди.', 'Архив failoria-content делает сборка на GitHub, канал content. Она умеет и сама отправить обновление сюда.', 'The failoria-content archive comes from the GitHub build, channel content. It can also send the update here by itself.')}</p>
            </section>
            <form className="card form" onSubmit={async (e) => { e.preventDefault(); const next = await act(() => request('/content-update/key', 'PUT', { key: draft.trim() }), l('Ключ збережено', 'Ключ сохранён', 'Key saved')); if (next) { set(next); edit(null); } }}>
                <h2>{l('Публічний ключ', 'Публичный ключ', 'Public key')}</h2>
                <Field label={l('64 знаки з підсумку складання (publicKey)', '64 знака из итога сборки (publicKey)', '64 characters from the build summary (publicKey)')}><input required pattern="\s*[0-9a-fA-F]{64}\s*" spellCheck={false} autoComplete="off" value={draft ?? data.key ?? ''} onChange={(e) => edit(e.target.value)} /></Field>
                <p className="note">{l('Сайт приймає лише оновлення, підписані парним таємним ключем. Сам таємний ключ сюди не вставляйте.', 'Сайт принимает только обновления, подписанные парным секретным ключом. Сам секретный ключ сюда не вставляйте.', 'The site takes only updates signed with the matching private key. Never paste the private key here.')}</p>
                <button className="btn main" disabled={busy || draft === null}>{l('Зберегти', 'Сохранить', 'Save')}</button>
            </form>
            <Dialog open={sure} onClose={() => ask(false)} title={l('Прибрати оновлення?', 'Убрать обновление?', 'Withdraw the update?')}>
                <p>{l('Нові гравці гратимуть у версію з застосунку. У кого оновлення вже є, в тих воно лишиться. Щоб виправити помилку для всіх, викладіть наступне оновлення.', 'Новые игроки будут играть в версию из приложения. У кого обновление уже есть, у тех оно останется. Чтобы исправить ошибку для всех, выложите следующее обновление.', 'New players get the version inside the application. Those who have the update keep it. To fix a mistake for everyone, publish the next update.')}</p>
                <div className="row"><button type="button" className="btn danger" disabled={busy} onClick={async () => { const next = await act(() => request('/content-update', 'DELETE'), l('Прибрано', 'Убрано', 'Withdrawn')); ask(false); if (next) set(next); }}>{l('Так, прибрати', 'Да, убрать', 'Withdraw')}</button><button type="button" className="btn" onClick={() => ask(false)}>{l('Скасувати', 'Отмена', 'Cancel')}</button></div>
            </Dialog>
        </>
    );
}
