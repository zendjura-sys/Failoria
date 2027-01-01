import { useRef, useState } from 'react';
import {
    ArrowUpRight,
    Check,
    Copy,
    Download,
    ExternalLink,
    Monitor,
    Smartphone,
    Trash2,
    Upload,
} from 'lucide-react';

export const platforms = {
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
    recommended: ['Рекомендовано для пристрою', 'Рекомендовано для устройства', 'Recommended for your device'],
    version: ['Версія гри (Failoria)', 'Версия игры (Failoria)', 'Game version (Failoria)'],
    engineVersion: ['Версія рушія (Valkyrie)', 'Версия движка (Valkyrie)', 'Engine version (Valkyrie)'],
    save: ['Зберегти налаштування', 'Сохранить настройки', 'Save settings'],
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
    buildsTitle: [
        'Збірки платформ · Chunked Upload до 1 GiB',
        'Сборки платформ · Chunked Upload до 1 GiB',
        'Platform builds · Chunked Upload up to 1 GiB',
    ],
    storesTitle: ['Версії та зовнішні магазини', 'Версии и внешние магазины', 'Versions & external stores'],
    dropHint: [
        'Перетягніть APK / ZIP / TAR.GZ або оберіть файл · Завантаження частинами по 4 МіБ',
        'Перетащите APK / ZIP / TAR.GZ или выберите файл · Загрузка частями по 4 МиБ',
        'Drop APK / ZIP / TAR.GZ or pick a file · Chunked upload in 4 MiB parts',
    ],
    chooseFile: ['Обрати файл', 'Выбрать файл', 'Choose file'],
    published: ['Опубліковано', 'Опубликовано', 'Published'],
    linkOnly: ['Лише посилання', 'Только ссылка', 'Link only'],
    empty: ['Не завантажено', 'Не загружено', 'Not uploaded'],
    uploading: ['Завантаження', 'Загрузка', 'Uploading'],
    copied: ['SHA-256 скопійовано', 'SHA-256 скопирован', 'SHA-256 copied'],
    colPlatform: ['Платформа', 'Платформа', 'Platform'],
    colFile: ['Файл збірки', 'Файл сборки', 'Build file'],
    colSize: ['Розмір', 'Размер', 'Size'],
    colStatus: ['Статус', 'Статус', 'Status'],
    colActions: ['Дії', 'Действия', 'Actions'],
};

function device() {
    const ua = navigator.userAgent;
    if (/Android/i.test(ua)) return mobile.filter((key) => key !== 'app_store');
    if (/iPad|iPhone|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return ['app_store'];
    if (/Windows/.test(ua)) return ['microsoft_store', 'windows'];
    if (/Macintosh/.test(ua)) return ['macos', 'app_store'];
    return /Linux/.test(ua) ? ['linux'] : [];
}

export function DownloadPage({ lang, t }) {
    const appEl = document.getElementById('app');
    const raw = appEl?.dataset.release;
    const rawSettings = appEl?.dataset.settings;
    const { version, links = {}, files = {} } = raw ? JSON.parse(raw) : {};
    const pSettings = rawSettings ? JSON.parse(rawSettings) : {};
    const mergedLinks = { ...links };
    if (pSettings.play_store_enabled && pSettings.play_store_url && !mergedLinks.google_play) {
        mergedLinks.google_play = pSettings.play_store_url;
    }
    if (pSettings.steam_url) mergedLinks.steam = pSettings.steam_url;
    if (pSettings.itch_url) mergedLinks.itch = pSettings.itch_url;
    const displayNames = { ...platforms, steam: 'Steam', itch: 'itch.io' };
    const desktopWithStores = [...desktop, 'steam', 'itch'];

    const [shot, show] = useState(0);
    const names = labels.shots[lang].split('|');
    const available = (k) => files[k] || mergedLinks[k];
    const preferred = device().find(available);
    const hasDesktop = desktopWithStores.some(available);
    const groups = [mobile, desktopWithStores];
    const pcLater = [
        'ПК-версія вийде згодом — перший реліз зосереджено на Android.',
        'ПК-версия выйдет позже — первый релиз сосредоточен на Android.',
        'The PC version will arrive later — the first release focuses on Android.',
    ][lang];

    return (
        <div className="release-grid">
            <div className="release-main">
                <div className="version-row">
                    <span className="pill gold">Failoria {version ? 'v' + version : 'v0.22'}</span>
                    <span className="pill cyan">Android</span>
                </div>
                <p className="lead-text">{t.chapters}</p>
                {!Object.keys(displayNames).some(available) && <p className="callout-box">{labels.pending[lang]}</p>}
                {groups.map((group) => {
                    const keys = group
                        .filter(available)
                        .sort((a, b) => Number(b === preferred) - Number(a === preferred));
                    if (!keys.length) return null;
                    return (
                        <section key={group[0]} className="platform-group">
                            <h3>
                                {group === desktopWithStores ? <Monitor size={20} /> : <Smartphone size={20} />}
                                {(group === desktopWithStores ? labels.desktop : labels.phone)[lang]}
                            </h3>
                            <div className="build-cards">
                                {keys.map((k) => {
                                    const file = files[k];
                                    const badge = k === 'google_play' && pSettings.play_store_badge === 'preregister'
                                        ? ['Передреєстрація', 'Предрегистрация', 'Pre-register'][lang]
                                        : null;
                                    return (
                                        <div className={'build-card ' + (preferred === k ? 'featured' : '')} key={k}>
                                            <div className="build-card-top">
                                                <div>
                                                    <div className="build-name">{displayNames[k]}</div>
                                                    {preferred === k && <span className="pill cyan">{labels.recommended[lang]}</span>}
                                                    {badge && <span className="pill gold">{badge}</span>}
                                                </div>
                                                <a
                                                    className={'btn ' + (preferred === k ? 'gold' : 'outline')}
                                                    href={file ? '/app/files/' + k + '/' + file.sha256 : mergedLinks[k]}
                                                    target={file ? undefined : '_blank'}
                                                    rel={file ? undefined : 'noreferrer'}
                                                >
                                                    {file ? <Download size={18} /> : <ExternalLink size={18} />}
                                                    {t.download}
                                                </a>
                                            </div>
                                            {file && (
                                                <div className="build-meta">
                                                    <span>
                                                        {file.name} · {(file.size / 1048576).toFixed(1)} MB
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    );
                })}
                {!hasDesktop && <p className="muted-copy small">{pcLater}</p>}
                <div className="release-links">
                    <a className="inline-link" href="/docs">
                        {t.docs} <ArrowUpRight size={16} />
                    </a>
                    <a className="inline-link" href="/mods">
                        {t.mods} <ArrowUpRight size={16} />
                    </a>
                </div>
            </div>
            <section className="release-screens">
                <div className="screen-frame">
                    <img src={'/art/screen-' + shots[shot] + '.webp'} alt={names[shot]} />
                </div>
                <div className="screen-thumbs">
                    {shots.map((id, i) => (
                        <button
                            type="button"
                            aria-label={names[i]}
                            key={id}
                            aria-pressed={i === shot}
                            onClick={() => show(i)}
                        >
                            <img alt="" src={'/art/screen-' + id + '.webp'} />
                            <span>{names[i]}</span>
                        </button>
                    ))}
                </div>
            </section>
        </div>
    );
}

export function ReleaseEditor({ initial, user, lang, t, onChange }) {
    const [catalog, set] = useState(initial);
    const [platform, choose] = useState('apk');
    const [busy, wait] = useState(false);
    const [message, report] = useState('');
    const [progress, update] = useState(null);
    const [copiedSha, setCopiedSha] = useState('');
    const [dragOver, setDragOver] = useState(false);
    const fileInput = useRef(null);

    async function request(method, path, body) {
        const headers = {
            Accept: 'application/json',
            Authorization: 'Bearer ' + (await user.getIdToken()),
            'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')?.content || '',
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
            const next = await action();
            set(next);
            onChange?.(next);
            report(labels.saved[lang]);
        } catch {
            report(labels.error[lang]);
        } finally {
            wait(false);
            update(null);
        }
    }

    async function upload(file, targetPlatform = platform) {
        const size = 4194304;
        const total = Math.ceil(file.size / size);
        const upload_id = crypto.randomUUID();
        if (!total || total > 256) throw Error('size');
        let result;
        for (let index = 0; index < total; index++) {
            const data = new FormData();
            for (const [k, v] of Object.entries({ index, total, upload_id, name: file.name })) data.append(k, v);
            data.append('chunk', file.slice(index * size, (index + 1) * size), 'part.bin');
            result = await request('POST', '/' + targetPlatform, data);
            update((index + 1) / total);
        }
        if (!result.complete) throw Error('incomplete');
        if (fileInput.current) fileInput.current.value = '';
        return result;
    }

    const copySha = async (sha) => {
        try {
            await navigator.clipboard.writeText(sha);
            setCopiedSha(sha);
            report(labels.copied[lang]);
            setTimeout(() => setCopiedSha(''), 1800);
        } catch {
            /* Clipboard unavailable. */
        }
    };

    const filePlatforms = Object.keys(types);

    return (
        <div className="adm-split">
            <section className="adm-panel">
                <div className="adm-panel-head">
                    <h3>{labels.buildsTitle[lang]}</h3>
                    <div className="adm-platform-pills">
                        {filePlatforms.map((k) => (
                            <button
                                type="button"
                                key={k}
                                className={'adm-chip ' + (platform === k ? 'active' : '')}
                                onClick={() => choose(k)}
                            >
                                {platforms[k]}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Desktop Table */}
                <div className="adm-table-wrap">
                    <table className="adm-table">
                        <thead>
                            <tr>
                                <th>{labels.colPlatform[lang]}</th>
                                <th>{labels.colFile[lang]}</th>
                                <th>{labels.colSize[lang]}</th>
                                <th>SHA-256</th>
                                <th>{labels.colStatus[lang]}</th>
                                <th>{labels.colActions[lang]}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filePlatforms.map((k) => {
                                const file = catalog.files?.[k];
                                const link = catalog.links?.[k];
                                const uploadingHere = busy && progress !== null && platform === k;
                                return (
                                    <tr key={k} className={platform === k ? 'selected' : ''}>
                                        <td>
                                            <span className="adm-plat">
                                                {k === 'apk' ? <Smartphone size={15} /> : <Monitor size={15} />}
                                                {platforms[k]}
                                            </span>
                                        </td>
                                        <td className="mono">{file ? file.name : link ? 'HTTPS URL' : '—'}</td>
                                        <td>{file ? (file.size / 1048576).toFixed(1) + ' MiB' : '—'}</td>
                                        <td>
                                            {file ? (
                                                <button
                                                    type="button"
                                                    className="adm-sha"
                                                    onClick={() => copySha(file.sha256)}
                                                    title={file.sha256}
                                                >
                                                    <code>{file.sha256.slice(0, 6)}…{file.sha256.slice(-4)}</code>
                                                    {copiedSha === file.sha256 ? <Check size={13} /> : <Copy size={13} />}
                                                </button>
                                            ) : (
                                                '—'
                                            )}
                                        </td>
                                        <td>
                                            {uploadingHere ? (
                                                <span className="adm-badge gold">
                                                    {labels.uploading[lang]} {Math.round(progress * 100)}%
                                                </span>
                                            ) : file ? (
                                                <span className="adm-badge cyan">{labels.published[lang]}</span>
                                            ) : link ? (
                                                <span className="adm-badge gold">{labels.linkOnly[lang]}</span>
                                            ) : (
                                                <span className="adm-badge muted">{labels.empty[lang]}</span>
                                            )}
                                        </td>
                                        <td>
                                            <div className="adm-row-actions">
                                                {file && (
                                                    <>
                                                        <a
                                                            className="adm-icon-btn"
                                                            href={'/app/files/' + k + '/' + file.sha256}
                                                            title={t.download}
                                                        >
                                                            <Download size={15} />
                                                        </a>
                                                        <button
                                                            type="button"
                                                            className="adm-icon-btn danger"
                                                            disabled={busy}
                                                            title={labels.remove[lang]}
                                                            onClick={() => {
                                                                if (confirm(labels.remove[lang]))
                                                                    submit(() => request('DELETE', '/' + k + '/' + file.sha256));
                                                            }}
                                                        >
                                                            <Trash2 size={15} />
                                                        </button>
                                                    </>
                                                )}
                                                <button
                                                    type="button"
                                                    className="adm-mini-btn"
                                                    disabled={busy}
                                                    onClick={() => {
                                                        choose(k);
                                                        setTimeout(() => fileInput.current?.click(), 0);
                                                    }}
                                                >
                                                    <Upload size={13} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* Mobile Stacked Build Cards */}
                <div className="adm-mobile-cards">
                    {filePlatforms.map((k) => {
                        const file = catalog.files?.[k];
                        const link = catalog.links?.[k];
                        const uploadingHere = busy && progress !== null && platform === k;
                        return (
                            <div className="adm-mcard" key={k}>
                                <div className="adm-mcard-top">
                                    <span className="adm-plat">
                                        {k === 'apk' ? <Smartphone size={16} /> : <Monitor size={16} />}
                                        {platforms[k]}
                                    </span>
                                    {uploadingHere ? (
                                        <span className="adm-badge gold">{Math.round(progress * 100)}%</span>
                                    ) : file ? (
                                        <span className="adm-badge cyan">{labels.published[lang]}</span>
                                    ) : link ? (
                                        <span className="adm-badge gold">{labels.linkOnly[lang]}</span>
                                    ) : (
                                        <span className="adm-badge muted">{labels.empty[lang]}</span>
                                    )}
                                </div>
                                <div className="adm-mcard-meta">
                                    {file ? `${file.name} · ${(file.size / 1048576).toFixed(1)} MiB` : link || labels.empty[lang]}
                                </div>
                                {file && (
                                    <button type="button" className="adm-sha full" onClick={() => copySha(file.sha256)}>
                                        <code>SHA-256: {file.sha256.slice(0, 18)}…</code>
                                        <Copy size={14} />
                                    </button>
                                )}
                                <div className="adm-mcard-actions">
                                    <button
                                        type="button"
                                        className="btn gold sm"
                                        disabled={busy}
                                        onClick={() => {
                                            choose(k);
                                            setTimeout(() => fileInput.current?.click(), 0);
                                        }}
                                    >
                                        <Upload size={15} />
                                        {labels.publish[lang]}
                                    </button>
                                    {file && (
                                        <button
                                            type="button"
                                            className="btn danger-outline sm"
                                            disabled={busy}
                                            onClick={() => {
                                                if (confirm(labels.remove[lang]))
                                                    submit(() => request('DELETE', '/' + k + '/' + file.sha256));
                                            }}
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Dropzone for chunked upload */}
                <div
                    className={'adm-dropzone ' + (dragOver ? 'over' : '')}
                    onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                        e.preventDefault();
                        setDragOver(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file) submit(() => upload(file, platform));
                    }}
                >
                    <input
                        ref={fileInput}
                        key={platform}
                        type="file"
                        hidden
                        accept={types[platform]}
                        onChange={(e) => {
                            const file = e.currentTarget.files?.[0];
                            if (file) submit(() => upload(file, platform));
                        }}
                    />
                    <div className="adm-drop-copy">
                        <strong>
                            {platforms[platform]} · {types[platform]}
                        </strong>
                        <span>{labels.dropHint[lang]}</span>
                    </div>
                    <button
                        type="button"
                        className="btn outline sm"
                        disabled={busy}
                        onClick={() => fileInput.current?.click()}
                    >
                        <Upload size={15} />
                        {labels.chooseFile[lang]}
                    </button>
                </div>

                {progress !== null && (
                    <div className="adm-progress">
                        <div className="adm-progress-bar" style={{ width: Math.round(progress * 100) + '%' }} />
                    </div>
                )}
                {message && <div className="adm-status" role="status">{message}</div>}
            </section>

            {/* Right Panel: Game Version, Engine Version, External Stores */}
            <section className="adm-panel">
                <div className="adm-panel-head">
                    <h3>{labels.storesTitle[lang]}</h3>
                </div>
                <form
                    className="adm-form"
                    onSubmit={(e) => {
                        e.preventDefault();
                        const data = new FormData(e.currentTarget);
                        const version = data.get('version') || null;
                        const engine_version = data.get('engine_version') || '1.0.0';
                        data.delete('version');
                        data.delete('engine_version');
                        submit(() =>
                            request('PUT', '', {
                                version,
                                engine_version,
                                links: Object.fromEntries(data),
                            }),
                        );
                    }}
                >
                    <fieldset disabled={busy}>
                        <div className="adm-field-pair">
                            <label>
                                {labels.version[lang]}
                                <input name="version" defaultValue={catalog.version || ''} placeholder="0.22" />
                            </label>
                            <label>
                                {labels.engineVersion[lang]}
                                <input
                                    name="engine_version"
                                    defaultValue={catalog.engine_version || '1.0.0'}
                                    placeholder="1.0.0"
                                />
                            </label>
                        </div>
                        <div className="adm-links-list">
                            {Object.entries(platforms).map(([id, name]) => (
                                <label key={id}>
                                    <span>{name}</span>
                                    <input
                                        name={id}
                                        type="url"
                                        pattern="https://.+"
                                        defaultValue={catalog.links?.[id] || ''}
                                        placeholder="https://"
                                    />
                                </label>
                            ))}
                        </div>
                        <button className="btn gold full" disabled={busy}>
                            {labels.save[lang]}
                        </button>
                    </fieldset>
                </form>
            </section>
        </div>
    );
}
