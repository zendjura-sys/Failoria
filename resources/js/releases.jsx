import { useState } from 'react';
import { ArrowUpRight, Download, Monitor, Smartphone, Upload, Trash2 } from 'lucide-react';

const platforms = {
    google_play: 'Google Play',
    app_store: 'App Store',
    galaxy_store: 'Galaxy Store',
    app_gallery: 'AppGallery',
    xiaomi: 'GetApps',
    amazon: 'Amazon Appstore',
    apk: 'Android APK',
    microsoft_store: 'Microsoft Store',
    windows: 'Windows',
    macos: 'macOS',
    linux: 'Linux',
};
const types = {
    apk: '.apk',
    windows: '.exe,.msi,.msix,.zip',
    macos: '.dmg,.pkg,.zip',
    linux: '.deb,.rpm,.appimage,.tar.gz,.zip',
};
const mobile = ['google_play', 'app_store', 'galaxy_store', 'app_gallery', 'xiaomi', 'amazon', 'apk'];
const desktop = ['microsoft_store', 'windows', 'macos', 'linux'];
const shots = ['main-uk', 'updates', 'language'];
const labels = {
    phone: ['На телефон', 'На телефон', 'Mobile'],
    desktop: ['На комп’ютер', 'На компьютер', 'Desktop'],
    pending: [
        'Готуємо першу збірку. Щойно гра стане доступною, тут з’являться посилання для завантаження.',
        'Готовим первую сборку. Как только игра станет доступна, здесь появятся ссылки для скачивания.',
        'The first build is in preparation. Download links will appear here when the game is available.',
    ],
    recommended: ['Для твого пристрою', 'Для твоего устройства', 'For your device'],
    version: ['Версія', 'Версия', 'Version'],
    save: ['Зберегти посилання', 'Сохранить ссылки', 'Save links'],
    publish: ['Опублікувати файл', 'Опубликовать файл', 'Publish file'],
    remove: [
        'Прибрати файл? Якщо є посилання, воно знову стане активним.',
        'Убрать файл? Если задана ссылка, она снова станет активной.',
        'Remove file? A configured link will become active again.',
    ],
    error: [
        'Не вдалося зберегти. Перевір дані, розмір файлу та доступ.',
        'Не удалось сохранить. Проверь данные, размер файла и доступ.',
        'Save failed. Check the fields, file size and access.',
    ],
    saved: ['Збережено', 'Сохранено', 'Saved'],
    shots: [
        'Головне меню|Оновлення|Вибір мови',
        'Главное меню|Обновления|Выбор языка',
        'Main menu|Updates|Language selection',
    ],
};
function device() {
    const ua = navigator.userAgent;
    if (/Android/i.test(ua)) return mobile.filter((key) => key !== 'app_store');
    if (/iPad|iPhone|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1))
        return ['app_store'];
    if (/Windows/.test(ua)) return ['microsoft_store', 'windows'];
    if (/Macintosh/.test(ua)) return ['macos', 'app_store'];
    return /Linux/.test(ua) ? ['linux'] : [];
}
export function DownloadPage({ lang, t }) {
    const { version, links, files } = JSON.parse(document.getElementById('app').dataset.release);
    const [shot, show] = useState(0);
    const names = labels.shots[lang].split('|');
    const available = (k) => files[k] || links[k];
    const preferred = device().find(available);
    const groups = desktop.includes(preferred) ? [desktop, mobile] : [mobile, desktop];
    return (
        <div className="release">
            <div>
                <strong>Failoria {version && '· ' + version}</strong>
                <p>{t.chapters}</p>
                {!Object.keys(platforms).some(available) && <p className="notice">{labels.pending[lang]}</p>}
                {groups.map((group) => {
                    const keys = group
                        .filter(available)
                        .sort((a, b) => Number(b === preferred) - Number(a === preferred));
                    if (!keys.length) return null;
                    return (
                        <section key={group[0]}>
                            <h3>
                                {group === desktop ? <Monitor /> : <Smartphone />}
                                {(group === desktop ? labels.desktop : labels.phone)[lang]}
                            </h3>
                            {keys.map((k) => {
                                const file = files[k];
                                return (
                                    <div className="build" key={k}>
                                        <a
                                            className={'btn ' + (preferred === k ? 'gold' : '')}
                                            href={file ? '/app/files/' + k + '/' + file.sha256 : links[k]}
                                        >
                                            {file ? <Download size={19} /> : <ArrowUpRight size={19} />}
                                            {platforms[k]}
                                        </a>
                                        {preferred === k && <small>{labels.recommended[lang]}</small>}
                                        {file && (
                                            <details>
                                                <summary>
                                                    {file.name} · {(file.size / 1048576).toFixed(2)} MiB
                                                </summary>
                                                <code>SHA-256 · {file.sha256}</code>
                                            </details>
                                        )}
                                    </div>
                                );
                            })}
                        </section>
                    );
                })}
                <a href="/docs">
                    {t.docs} <ArrowUpRight size={16} />
                </a>
            </div>
            <section className="screens">
                <img src={'/art/screen-' + shots[shot] + '.webp'} alt={names[shot]} />
                <div className="slider">
                    {shots.map((id, i) => (
                        <button
                            aria-label={names[i]}
                            key={id}
                            aria-pressed={i === shot}
                            onClick={() => show(i)}
                        >
                            <img alt="" src={'/art/screen-' + id + '.webp'} />
                        </button>
                    ))}
                </div>
            </section>
        </div>
    );
}

export function ReleaseEditor({ initial, user, lang, t }) {
    const [catalog, set] = useState(initial);
    const [platform, choose] = useState('apk');
    const [busy, wait] = useState(false);
    const [message, report] = useState('');
    const [progress, update] = useState(null);
    const selected = catalog.files[platform];
    async function request(method, path, body) {
        const headers = {
            Accept: 'application/json',
            Authorization: 'Bearer ' + (await user.getIdToken()),
            'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]').content,
        };
        if (method === 'PUT') {
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify(body);
        }
        const res = await fetch('/releases' + path, { method, headers, body });
        if (!res.ok) throw Error(String(res.status));
        return res.json();
    }
    async function submit(action) {
        if (busy) return;
        wait(true);
        report('');
        try {
            set(await action());
            report(labels.saved[lang]);
        } catch {
            report(labels.error[lang]);
        } finally {
            wait(false);
            update(null);
        }
    }
    async function upload(form, file) {
        const size = 4194304,
            total = Math.ceil(file.size / size),
            upload_id = crypto.randomUUID();
        if (!total || total > 256) throw Error('size');
        let result;
        for (let index = 0; index < total; index++) {
            const data = new FormData();
            for (const [k, v] of Object.entries({ index, total, upload_id, name: file.name }))
                data.append(k, v);
            data.append('chunk', file.slice(index * size, (index + 1) * size), 'part.bin');
            result = await request('POST', '/' + platform, data);
            update((index + 1) / total);
        }
        if (!result.complete) throw Error('incomplete');
        form.reset();
        return result;
    }
    return (
        <section className="editor">
            <h3>{t.app}</h3>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    const version = data.get('version');
                    data.delete('version');
                    submit(() => request('PUT', '', { version, links: Object.fromEntries(data) }));
                }}
            >
                <fieldset disabled={busy}>
                    <label>
                        {labels.version[lang]}
                        <input name="version" defaultValue={catalog.version || ''} placeholder="0.22" />
                    </label>
                    {Object.entries(platforms).map(([id, name]) => (
                        <label key={id}>
                            {name}
                            <input
                                name={id}
                                type="url"
                                pattern="https://.+"
                                defaultValue={catalog.links[id] || ''}
                                placeholder="https://"
                            />
                        </label>
                    ))}
                    <button className="btn">{labels.save[lang]}</button>
                </fieldset>
            </form>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const file = form.elements.file.files[0];
                    if (file) submit(() => upload(form, file));
                }}
            >
                <fieldset disabled={busy}>
                    <select aria-label="Platform" value={platform} onChange={(e) => choose(e.target.value)}>
                        {Object.keys(types).map((k) => (
                            <option key={k} value={k}>
                                {platforms[k]}
                            </option>
                        ))}
                    </select>
                    <input
                        key={platform}
                        type="file"
                        name="file"
                        required
                        aria-label={labels.publish[lang]}
                        accept={types[platform]}
                    />
                    <button className="btn gold">
                        <Upload size={18} />
                        {labels.publish[lang]}
                    </button>
                </fieldset>
            </form>
            {progress !== null && <progress value={progress} max="1" />}
            {selected && (
                <button
                    disabled={busy}
                    onClick={() => {
                        if (confirm(labels.remove[lang]))
                            submit(() => request('DELETE', '/' + platform + '/' + selected.sha256));
                    }}
                >
                    <Trash2 size={18} />
                    {selected.name}
                </button>
            )}
            <output>{message}</output>
        </section>
    );
}
