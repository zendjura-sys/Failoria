import { useState } from 'react';
import { Check, TriangleAlert } from 'lucide-react';
import { request } from '../../shared/api';
import { Field, Loading, Switch, Tabs, Tag, useAct, useAdmin, useData } from '../kit';

/* [ключ, вид, назва, підказка, варіанти]. Вид: t текст, a довгий текст, b перемикач, n число, u адреса, d дата, e пошта, p пароль, s вибір. */
const sections = {
    general: [
        [['Сайт', 'Сайт', 'Website'], [
            ['site_name', 't', ['Назва', 'Название', 'Name']],
            ['default_locale', 's', ['Мова для нових гостей', 'Язык для новых гостей', 'Default language'], null, { uk: 'Українська', ru: 'Русский', en: 'English' }],
            ['site_tagline', 't', ['Короткий підпис', 'Короткая подпись', 'Tagline']],
            ['site_description', 'a', ['Опис для пошуку', 'Описание для поиска', 'Search description'], ['До 300 знаків, видно в Google', 'До 300 знаков, видно в Google', 'Up to 300 characters, shown in Google']],
            ['seo_same_as', 'a', ['Сторінки в соцмережах', 'Страницы в соцсетях', 'Social pages'], ['По одній адресі з https:// на рядок', 'По одному адресу с https:// на строку', 'One https:// address per line']],
            ['analytics_ga_id', 't', ['Код Google Analytics', 'Код Google Analytics', 'Google Analytics ID'], ['Починається з G-. Порожньо — вимкнено', 'Начинается с G-. Пусто — выключено', 'Starts with G-. Empty turns it off']],
        ]],
        [['Що працює', 'Что работает', 'What is on'], [
            ['registration_enabled', 'b', ['Можна створити акаунт', 'Можно создать аккаунт', 'New accounts']],
            ['show_app_page', 'b', ['Сторінка завантаження', 'Страница скачивания', 'Download page']],
            ['allow_nsfw_mods', 'b', ['Моди 18+', 'Моды 18+', '18+ mods'], ['Гість сам вмикає їх показ', 'Гость сам включает их показ', 'Visitors opt in to see them']],
            ['cookie_banner_enabled', 'b', ['Питати про cookie', 'Спрашивать о cookie', 'Cookie question']],
            ['maintenance_mode', 'b', ['Закрити сайт на ремонт', 'Закрыть сайт на ремонт', 'Maintenance mode'], ['Гості бачать лише повідомлення, адмінка працює', 'Гости видят только сообщение, админка работает', 'Visitors only see a message; this panel keeps working']],
            ['maintenance_message', 'a', ['Повідомлення на час ремонту', 'Сообщение на время ремонта', 'Maintenance message']],
        ]],
        [['Смуга вгорі сайту', 'Полоса вверху сайта', 'Top banner'], [
            ['announcement_enabled', 'b', ['Показувати', 'Показывать', 'Show it']],
            ['announcement_text', 't', ['Текст', 'Текст', 'Text']],
            ['announcement_url', 't', ['Куди веде', 'Куда ведёт', 'Link'], ['/mods або https://…', '/mods или https://…', '/mods or https://…']],
            ['announcement_tone', 's', ['Колір', 'Цвет', 'Colour'], null, { gold: ['Жовтий — новина', 'Жёлтый — новость', 'Yellow: news'], cyan: ['Синій — інформація', 'Синий — информация', 'Blue: info'], danger: ['Червоний — важливо', 'Красный — важно', 'Red: important'] }],
        ]],
        [['Де взяти гру', 'Где взять игру', 'Where to get the game'], [
            ['play_store_enabled', 'b', ['Кнопка Google Play', 'Кнопка Google Play', 'Google Play button']],
            ['play_store_url', 'u', ['Адреса в Google Play', 'Адрес в Google Play', 'Google Play address']],
            ['play_store_badge', 's', ['Напис на кнопці', 'Надпись на кнопке', 'Button text'], null, { get: ['Завантажити', 'Скачать', 'Download'], preregister: ['Попередня реєстрація', 'Предрегистрация', 'Pre-register'] }],
            ['steam_url', 'u', ['Steam', 'Steam', 'Steam']],
            ['itch_url', 'u', ['itch.io', 'itch.io', 'itch.io']],
            ['android_fallback_url', 'u', ['Запасна адреса APK', 'Запасной адрес APK', 'Backup APK address'], ['Якщо файла на сайті немає', 'Если файла на сайте нет', 'Used when no file is uploaded']],
        ]],
    ],
    legal: [
        [['Хто відповідає за сайт', 'Кто отвечает за сайт', 'Site operator'], [
            ['legal_operator', 't', ['Назва або ФОП', 'Название или ФОП', 'Operator']],
            ['legal_email', 'e', ['Пошта', 'Почта', 'Email']],
            ['legal_address', 't', ['Адреса', 'Адрес', 'Address']],
            ['legal_country', 't', ['Країна', 'Страна', 'Country']],
            ['legal_tax_id', 't', ['РНОКПП', 'РНОКПП', 'Tax ID'], ['8–10 цифр', '8–10 цифр', '8–10 digits']],
            ['legal_registry', 't', ['Запис у ЄДР', 'Запись в ЕГР', 'Registry entry']],
            ['legal_tax_status', 't', ['Податковий статус', 'Налоговый статус', 'Tax status']],
            ['legal_phone', 't', ['Телефон', 'Телефон', 'Phone'], ['На сайті не показуємо', 'На сайте не показываем', 'Never shown on the site']],
            ['legal_updated', 'd', ['Документи оновлено', 'Документы обновлены', 'Documents updated']],
        ]],
        [['Запасний доступ', 'Запасной доступ', 'Backup access'], [
            ['admin_ids', 't', ['Номери адміністраторів', 'Номера администраторов', 'Administrator IDs'], ['Через кому. Звичайні ролі видавайте в розділі «Гравці»', 'Через запятую. Обычные роли выдавайте в разделе «Игроки»', 'Comma-separated. Give regular roles in Players']],
        ]],
    ],
    integrations: [
        [['Вхід через Google (Firebase)', 'Вход через Google (Firebase)', 'Google sign-in (Firebase)'], [
            ['firebase_auth_enabled', 'b', ['Вхід через Google', 'Вход через Google', 'Google sign-in']],
            ['firebase_analytics_enabled', 'b', ['Аналітика Firebase', 'Аналитика Firebase', 'Firebase Analytics']],
            ['firebase_api_key', 't', ['API key', 'API key', 'API key'], ['Це публічний ключ сайту, не секрет', 'Это публичный ключ сайта, не секрет', 'A public web key, not a secret']],
            ['firebase_auth_domain', 't', ['Auth domain', 'Auth domain', 'Auth domain']],
            ['firebase_project_id', 't', ['Project ID', 'Project ID', 'Project ID']],
            ['firebase_storage_bucket', 't', ['Storage bucket', 'Storage bucket', 'Storage bucket']],
            ['firebase_messaging_sender_id', 't', ['Sender ID', 'Sender ID', 'Sender ID']],
            ['firebase_app_id', 't', ['App ID', 'App ID', 'App ID']],
            ['firebase_measurement_id', 't', ['Measurement ID', 'Measurement ID', 'Measurement ID']],
        ]],
        [['Вхід через Discord', 'Вход через Discord', 'Discord sign-in'], [
            ['discord_enabled', 'b', ['Вхід через Discord', 'Вход через Discord', 'Discord sign-in']],
            ['discord_client_id', 't', ['Client ID', 'Client ID', 'Client ID']],
            ['discord_client_secret', 'p', ['Client secret', 'Client secret', 'Client secret'], 'clear_discord_secret'],
            ['discord_redirect_uri', 'u', ['Redirect URI', 'Redirect URI', 'Redirect URI']],
            ['discord_invite_url', 'u', ['Запрошення на сервер', 'Приглашение на сервер', 'Server invite']],
        ]],
        [['Перевірка модів', 'Проверка модов', 'Mod checks'], [
            ['mod_compiler', 't', ['Шлях до програми перевірки', 'Путь к программе проверки', 'Path to the checker'], ['Файл на сервері', 'Файл на сервере', 'A file on the server']],
            ['mod_max_mb', 'n', ['Найбільший мод, МБ', 'Самый большой мод, МБ', 'Largest mod, MB'], ['Від 1 до 256', 'От 1 до 256', '1 to 256']],
        ]],
    ],
    mail: [
        [['Поштовий сервер', 'Почтовый сервер', 'Mail server'], [
            ['mail_mailer', 's', ['Як надсилати', 'Как отправлять', 'Delivery'], null, { smtp: 'SMTP', sendmail: 'sendmail', log: ['Не надсилати, лише записувати', 'Не отправлять, только записывать', 'Do not send, only log'] }],
            ['mail_host', 't', ['Сервер', 'Сервер', 'Host']],
            ['mail_port', 'n', ['Порт', 'Порт', 'Port']],
            ['mail_encryption', 's', ['Захист', 'Защита', 'Encryption'], null, { tls: 'TLS', ssl: 'SSL', none: ['Без захисту', 'Без защиты', 'None'] }],
            ['mail_username', 't', ['Логін', 'Логин', 'Username']],
            ['mail_password', 'p', ['Пароль', 'Пароль', 'Password'], 'clear_mail_password'],
            ['mail_from_address', 'e', ['Від якої пошти', 'С какой почты', 'From address']],
            ['mail_from_name', 't', ['Від кого', 'От кого', 'From name']],
        ]],
    ],
};
const bools = (rows) => rows.filter((r) => r[1] === 'b');

export function SettingsForm({ group }) {
    const { l, overview, reload } = useAdmin();
    const [saved, setSaved] = useState(null);
    const [draft, edit] = useState({});
    const [act, busy] = useAct();
    const now = saved || overview?.settings;
    if (!now) return <Loading />;
    const value = (key) => draft[key] ?? now[key] ?? '';
    const put = (key, v) => edit((old) => {
        const next = { ...old, [key]: v };
        if (v === (now[key] ?? '') || v === undefined) delete next[key];
        return next;
    });
    const dirty = Object.keys(draft).length;
    const save = async (e) => {
        e.preventDefault();
        const next = await act(() => request('/settings', 'PUT', draft), l('Налаштування збережено', 'Настройки сохранены', 'Settings saved'));
        if (!next) return;
        setSaved(next.settings || next);
        edit({});
        reload();
    };
    const input = ([key, kind, name, hint, options]) => {
        const text = { value: value(key), onChange: (e) => put(key, kind === 'n' ? Number(e.target.value) : e.target.value) };
        if (kind === 'p') {
            return (
                <Field key={key} label={l(name)} hint={draft[hint] ? l('Буде стерто після збереження', 'Будет стёрт после сохранения', 'Will be removed when you save') : now['has_' + key] ? l('Збережено: ', 'Сохранено: ', 'Saved: ') + now[key + '_hint'] + l('. Порожнє поле нічого не змінить', '. Пустое поле ничего не изменит', '. Leave empty to keep it') : l('Ще не задано', 'Ещё не задано', 'Not set')}>
                    <span className="row tight"><input type="password" autoComplete="new-password" {...text} />
                        {now['has_' + key] && <button type="button" className="btn" onClick={() => put(hint, draft[hint] ? undefined : true)}>{draft[hint] ? l('Лишити', 'Оставить', 'Keep') : l('Стерти', 'Стереть', 'Clear')}</button>}</span>
                </Field>
            );
        }
        return (
            <Field key={key} label={l(name)} hint={hint && l(hint)} wide={kind === 'a'}>
                {kind === 'a' ? <textarea rows={3} {...text} />
                    : kind === 's' ? <select {...text}>{Object.entries(options).map(([k, v]) => <option key={k} value={k}>{Array.isArray(v) ? l(v) : v}</option>)}</select>
                      : <input type={{ u: 'url', d: 'date', e: 'email', n: 'number' }[kind] || 'text'} placeholder={kind === 'u' ? 'https://' : undefined} {...text} />}
            </Field>
        );
    };
    return (
        <form className="form" onSubmit={save}>
            {sections[group].map(([title, rows]) => (
                <section className="card form" key={title[1]}>
                    <h2>{l(title)}</h2>
                    {bools(rows).length > 0 && <div className="switches">{bools(rows).map(([key, , name, hint]) => <Switch key={key} label={l(name)} hint={hint && l(hint)} checked={Boolean(value(key))} onChange={(v) => put(key, v)} />)}</div>}
                    <div className="grid">{rows.filter((r) => r[1] !== 'b').map(input)}</div>
                </section>
            ))}
            {dirty > 0 && (
                <div className="savebar" role="status">
                    <span>{l(`Незбережених змін: ${dirty}`, `Несохранённых изменений: ${dirty}`, `Unsaved changes: ${dirty}`)}</span>
                    <button type="button" className="btn" onClick={() => edit({})}>{l('Скасувати', 'Отменить', 'Discard')}</button>
                    <button className="btn main" disabled={busy}>{l('Зберегти', 'Сохранить', 'Save')}</button>
                </div>
            )}
        </form>
    );
}

export default function Settings({ arg }) {
    const { l, go } = useAdmin();
    const group = arg === 'legal' ? 'legal' : 'general';
    return (
        <>
            <header className="title"><h1>{l('Налаштування', 'Настройки', 'Settings')}</h1></header>
            <div className="filters"><Tabs label={l('Розділ', 'Раздел', 'Section')} value={group} onChange={(x) => go('settings/' + x)} items={[['general', l('Сайт', 'Сайт', 'Website')], ['legal', l('Реквізити', 'Реквизиты', 'Legal')]]} /></div>
            <SettingsForm key={group} group={group} />
        </>
    );
}

const services = { firebase: ['Google', 'Google', 'Google'], discord: ['Discord', 'Discord', 'Discord'], modkit: ['Перевірка модів', 'Проверка модов', 'Mod checks'], mail: ['Пошта', 'Почта', 'Mail'] };
export function Checks({ list }) {
    const { l } = useAdmin();
    return <ul className="checks-list">{list.map((c) => <li key={c.id}>{c.ok ? <Check size={18} className="good" /> : <TriangleAlert size={18} className="warn" />}<span><strong>{l(services[c.id] || [c.id, c.id, c.id])}</strong><small>{c.detail}</small></span><Tag>{c.ok ? (c.status === 'disabled' ? l('вимкнено', 'выключено', 'off') : l('готово', 'готово', 'ready')) : l('не налаштовано', 'не настроено', 'not set up')}</Tag></li>)}</ul>;
}

export function Integrations() {
    const { l } = useAdmin();
    const [act, busy] = useAct();
    const [list, set] = useState(null);
    return (
        <>
            <header className="title"><h1>{l('Підключення', 'Подключения', 'Integrations')}</h1>
                <button type="button" className="btn" disabled={busy} onClick={async () => { const r = await act(() => request('/integrations/test', 'POST')); if (r) set(r.checks); }}>{l('Перевірити зараз', 'Проверить сейчас', 'Check now')}</button></header>
            {list && <section className="card"><Checks list={list} /></section>}
            <SettingsForm group="integrations" />
        </>
    );
}

export function System() {
    const { l } = useAdmin();
    const [h, , retry] = useData('/system/health');
    const [act, busy] = useAct();
    const [sure, ask] = useState('');
    if (!h) return <Loading data={h} retry={retry} />;
    const run = async (path, done) => { await act(() => request('/system/' + path, 'POST'), done); ask(''); retry(); };
    const risky = (id, name, done) => sure === id
        ? <button type="button" className="btn danger" disabled={busy} onClick={() => run(id, done)}>{l('Так, точно', 'Да, точно', 'Yes, do it')}</button>
        : <button type="button" className="btn" onClick={() => ask(id)}>{name}</button>;
    const yes = (ok) => (ok ? <><Check size={16} className="good" /> {l('так', 'да', 'yes')}</> : <><TriangleAlert size={16} className="warn" /> {l('ні', 'нет', 'no')}</>);
    const free = h.storage.disk_total_mb ? Math.round((h.storage.disk_free_mb / h.storage.disk_total_mb) * 100) : null;
    return (
        <>
            <header className="title"><h1>{l('Стан сервера', 'Состояние сервера', 'Server health')}</h1><div className="row"><button type="button" className="btn" onClick={retry}>{l('Оновити', 'Обновить', 'Refresh')}</button><button type="button" className="btn" disabled={busy} onClick={() => run('cache-clear', l('Кеш очищено', 'Кэш очищен', 'Cache cleared'))}>{l('Очистити кеш', 'Очистить кэш', 'Clear cache')}</button></div></header>
            <div className="cols">
                <section className="card"><h2>{l('Сервер', 'Сервер', 'Server')}</h2><dl className="facts">
                    <dt>{l('База працює', 'База работает', 'Database is up')}</dt><dd>{yes(h.database.ok)}</dd>
                    <dt>{l('Відповідь бази', 'Ответ базы', 'Database latency')}</dt><dd>{h.database.latency_ms} ms</dd>
                    <dt>{l('Вільне місце', 'Свободное место', 'Free disk')}</dt><dd>{free === null ? '—' : `${(h.storage.disk_free_mb / 1024).toFixed(1)} GB · ${free}%`}</dd>
                    <dt>{l('Можна записувати файли', 'Можно записывать файлы', 'Files are writable')}</dt><dd>{yes(h.storage.storage_writable && h.storage.cache_writable && h.storage.covers_dir_ready)}</dd>
                    <dt>{l('Режим налагодження вимкнено', 'Режим отладки выключен', 'Debug mode is off')}</dt><dd>{yes(!h.runtime.debug)}</dd>
                    <dt>PHP / Laravel</dt><dd>{h.runtime.php} / {h.runtime.laravel}</dd>
                    <dt>{l('Найбільший файл', 'Самый большой файл', 'Upload limit')}</dt><dd>{h.runtime.upload_max}</dd>
                </dl></section>
                <section className="card"><h2>{l('Підключення', 'Подключения', 'Integrations')}</h2><Checks list={h.integrations} /></section>
                <section className="card"><h2>{l('Завдання у фоні', 'Задачи в фоне', 'Background jobs')}</h2>
                    <dl className="facts"><dt>{l('У черзі', 'В очереди', 'Queued')}</dt><dd>{h.queue.pending}</dd><dt>{l('Не виконано', 'Не выполнено', 'Failed')}</dt><dd>{h.queue.failed_total}</dd></dl>
                    {h.queue.failed_total > 0 && <><ul className="lines">{h.queue.failed.slice(0, 5).map((j) => <li key={j.uuid}><span>{j.job}</span><small>{j.error}</small></li>)}</ul><div className="row"><button type="button" className="btn" disabled={busy} onClick={() => run('queue/retry', l('Повторюємо', 'Повторяем', 'Retrying'))}>{l('Повторити', 'Повторить', 'Retry')}</button>{risky('queue/flush', l('Прибрати', 'Убрать', 'Remove'), l('Прибрано', 'Убрано', 'Removed'))}</div></>}
                </section>
            </div>
            <section className="card"><div className="title"><h2>{l('Останні помилки', 'Последние ошибки', 'Recent errors')}</h2>{h.log.entries.length > 0 && risky('log-clear', l('Очистити', 'Очистить', 'Clear'), l('Журнал очищено', 'Журнал очищен', 'Log cleared'))}</div>
                {h.log.entries.length ? <pre className="log" tabIndex={0}>{h.log.entries.join('\n')}</pre> : <p className="note">{l('Помилок немає.', 'Ошибок нет.', 'No errors.')}</p>}</section>
        </>
    );
}
