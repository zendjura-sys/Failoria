import { useEffect, useState } from 'react';
import {
    Activity,
    ArrowUpRight,
    CheckCircle2,
    Database,
    Globe,
    HardDrive,
    KeyRound,
    Megaphone,
    RefreshCw,
    RotateCcw,
    Save,
    Scale,
    Server,
    Settings,
    Smartphone,
    Terminal,
    Trash2,
    Wrench,
    XCircle,
} from 'lucide-react';

const pick = (lang) => (uk, ru, en) => [uk, ru, en][lang];

export function AdminSettingsPanel({
    user,
    data,
    engineVer,
    settingsDraft,
    updateDraft,
    saveSettings,
    savingSettings,
    settingsMsg,
    settingsErr,
    lang,
    t,
}) {
    const l = pick(lang);
    const [subtab, setSubtab] = useState('general');
    const [health, setHealth] = useState(null);
    const [healthBusy, setHealthBusy] = useState(false);
    const [sysMsg, setSysMsg] = useState('');
    const [sysErr, setSysErr] = useState('');
    const [intTest, setIntTest] = useState(null);

    const csrf = () => document.querySelector('meta[name=csrf-token]')?.content || '';

    async function loadHealth() {
        if (!user || healthBusy) return;
        setHealthBusy(true);
        setSysErr('');
        try {
            const token = await user.getIdToken();
            const res = await fetch('/system/health', {
                headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
                cache: 'no-store',
            });
            if (!res.ok) throw new Error(String(res.status));
            const json = await res.json();
            setHealth(json);
            if (Array.isArray(json.integrations)) setIntTest(json.integrations);
        } catch (e) {
            setSysErr(l('Не вдалося отримати діагностику сервера: ', 'Не удалось получить диагностику сервера: ', 'Failed to load server health: ') + (e?.message || t.error));
        } finally {
            setHealthBusy(false);
        }
    }

    async function runSystemAction(path, successText) {
        if (!user || healthBusy) return;
        setHealthBusy(true);
        setSysMsg('');
        setSysErr('');
        try {
            const token = await user.getIdToken();
            const res = await fetch(path, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-CSRF-TOKEN': csrf(),
                },
            });
            const json = await res.json().catch(() => null);
            if (!res.ok) throw new Error(json?.message || String(res.status));
            if (Array.isArray(json?.checks)) setIntTest(json.checks);
            setSysMsg(successText);
            await loadHealth();
        } catch (e) {
            setSysErr(e?.message || t.error);
        } finally {
            setHealthBusy(false);
        }
    }

    useEffect(() => {
        if (subtab === 'system' && !health) {
            loadHealth();
        }
    }, [subtab]);

    const diag = settingsDraft?.diagnostics || {};
    const subtabs = [
        { id: 'general', icon: Globe, label: l('Загальне та SEO', 'Общее и SEO', 'General & SEO') },
        { id: 'promo', icon: Megaphone, label: l('Оголошення та магазини', 'Объявления и магазины', 'Banner & stores') },
        { id: 'legal', icon: Scale, label: l('Реквізити і доступ', 'Реквизиты и доступ', 'Legal & access') },
        { id: 'system', icon: Activity, label: l('Система, кеш і логи', 'Система, кэш и логи', 'System & health') },
    ];

    const saveGeneral = (e) => {
        e.preventDefault();
        saveSettings({
            site_name: settingsDraft.site_name || 'Failoria',
            site_tagline: settingsDraft.site_tagline || null,
            site_description: settingsDraft.site_description || '',
            seo_same_as: settingsDraft.seo_same_as || null,
            analytics_ga_id: settingsDraft.analytics_ga_id || null,
            default_locale: settingsDraft.default_locale || 'uk',
            maintenance_mode: Boolean(settingsDraft.maintenance_mode),
            maintenance_message: settingsDraft.maintenance_message || null,
            registration_enabled: Boolean(settingsDraft.registration_enabled),
            show_app_page: Boolean(settingsDraft.show_app_page),
            allow_nsfw_mods: Boolean(settingsDraft.allow_nsfw_mods),
            cookie_banner_enabled: settingsDraft.cookie_banner_enabled !== false,
        });
    };

    const savePromoAndStores = (e) => {
        e.preventDefault();
        saveSettings({
            announcement_enabled: Boolean(settingsDraft.announcement_enabled),
            announcement_text: settingsDraft.announcement_text || null,
            announcement_url: settingsDraft.announcement_url || null,
            announcement_tone: settingsDraft.announcement_tone || 'gold',
            play_store_enabled: Boolean(settingsDraft.play_store_enabled),
            play_store_url: settingsDraft.play_store_url || null,
            play_store_badge: settingsDraft.play_store_badge || 'get',
            steam_url: settingsDraft.steam_url || null,
            itch_url: settingsDraft.itch_url || null,
            android_fallback_url: settingsDraft.android_fallback_url || null,
        });
    };

    const saveLegalAndAccess = (e) => {
        e.preventDefault();
        saveSettings({
            admin_ids: settingsDraft.admin_ids || '',
            legal_operator: settingsDraft.legal_operator || null,
            legal_email: settingsDraft.legal_email || null,
            legal_address: settingsDraft.legal_address || null,
            legal_country: settingsDraft.legal_country || null,
            legal_updated: settingsDraft.legal_updated || null,
            legal_tax_id: settingsDraft.legal_tax_id || null,
            legal_registry: settingsDraft.legal_registry || null,
            legal_phone: settingsDraft.legal_phone || null,
            legal_tax_status: settingsDraft.legal_tax_status || null,
        });
    };

    return (
        <div className="adm-stack">
            {/* Sub-section Navigation Pills */}
            <div className="adm-subtabs" role="tablist" aria-label={l('Розділи налаштувань', 'Разделы настроек', 'Settings sections')}>
                {subtabs.map((item) => {
                    const Icon = item.icon;
                    return (
                        <button
                            type="button"
                            role="tab"
                            key={item.id}
                            aria-selected={subtab === item.id}
                            className={'adm-subtab ' + (subtab === item.id ? 'active' : '')}
                            onClick={() => {
                                setSubtab(item.id);
                                setSysMsg('');
                                setSysErr('');
                            }}
                        >
                            <Icon size={15} />
                            <span>{item.label}</span>
                        </button>
                    );
                })}
            </div>

            {settingsMsg && <div className="status-msg" role="status">{settingsMsg}</div>}
            {settingsErr && <div className="status-msg error" role="alert">{settingsErr}</div>}
            {sysMsg && <div className="status-msg" role="status">{sysMsg}</div>}
            {sysErr && <div className="status-msg error" role="alert">{sysErr}</div>}

            {/* 1. GENERAL, SEO & FEATURE FLAGS */}
            {subtab === 'general' && (
                <form className="adm-split-even" onSubmit={saveGeneral}>
                    <section className="adm-panel adm-form">
                        <div className="adm-panel-head">
                            <div className="adm-head-title">
                                <Globe size={17} className="gold-ico" />
                                <h3>{l('Ідентичність та SEO', 'Идентичность и SEO', 'Identity & SEO')}</h3>
                            </div>
                        </div>

                        <div className="adm-field-pair">
                            <label>
                                {l('Назва порталу', 'Название портала', 'Portal name')}
                                <input
                                    value={settingsDraft.site_name || ''}
                                    onChange={(e) => updateDraft('site_name', e.target.value)}
                                    placeholder="Failoria"
                                    maxLength={64}
                                />
                            </label>
                            <label>
                                {l('Мова за замовчуванням', 'Язык по умолчанию', 'Default language')}
                                <select
                                    value={settingsDraft.default_locale || 'uk'}
                                    onChange={(e) => updateDraft('default_locale', e.target.value)}
                                >
                                    <option value="uk">Українська (uk)</option>
                                    <option value="ru">Русский (ru)</option>
                                    <option value="en">English (en)</option>
                                </select>
                            </label>
                        </div>

                        <label>
                            {l('Слоган для заголовків і соцмереж', 'Слоган для заголовков и соцсетей', 'Site tagline')}
                            <input
                                value={settingsDraft.site_tagline || ''}
                                onChange={(e) => updateDraft('site_tagline', e.target.value)}
                                placeholder={l('Не той призов, не та Система', 'Не тот призыв, не та Система', 'Wrong Summon, Wrong System')}
                                maxLength={140}
                            />
                        </label>

                        <label>
                            {l('Опис сайту (SEO meta description)', 'Описание сайта (SEO meta description)', 'Site meta description')}
                            <textarea
                                rows={3}
                                maxLength={300}
                                value={settingsDraft.site_description || ''}
                                onChange={(e) => updateDraft('site_description', e.target.value)}
                            />
                        </label>

                        <label>
                            {l('Офіційні сторінки в соцмережах (JSON-LD sameAs, по 1 HTTPS-посиланню на рядок)', 'Официальные страницы в соцсетях (JSON-LD sameAs, по 1 HTTPS-ссылке в строку)', 'Official social links (JSON-LD sameAs, one HTTPS URL per line)')}
                            <textarea
                                rows={3}
                                value={settingsDraft.seo_same_as || ''}
                                onChange={(e) => updateDraft('seo_same_as', e.target.value)}
                                placeholder={'https://discord.gg/...\nhttps://t.me/...\nhttps://youtube.com/@...'}
                            />
                        </label>

                        <label>
                            {l('Google Analytics ID (необов’язково)', 'Google Analytics ID (необязательно)', 'Google Analytics ID (optional)')}
                            <input
                                value={settingsDraft.analytics_ga_id || ''}
                                onChange={(e) => updateDraft('analytics_ga_id', e.target.value)}
                                placeholder="G-XXXXXXXXXX"
                            />
                        </label>
                    </section>

                    <section className="adm-panel adm-form">
                        <div className="adm-panel-head">
                            <div className="adm-head-title">
                                <Settings size={17} className="cyan-ico" />
                                <h3>{l('Режими роботи та доступи', 'Режимы работы и доступы', 'Modes & feature flags')}</h3>
                            </div>
                        </div>

                        <div className="adm-toggle-stack">
                            <label className={'adm-toggle-card ' + (settingsDraft.maintenance_mode ? 'danger-card' : '')}>
                                <div>
                                    <strong>{l('Режим технічних робіт', 'Режим технических работ', 'Maintenance mode')}</strong>
                                    <span>{l('Тимчасово закриває публічний сайт, залишаючи адмінку доступною.', 'Временно закрывает публичный сайт, оставляя админку доступной.', 'Shows maintenance screen on public site while keeping admin open.')}</span>
                                </div>
                                <input
                                    type="checkbox"
                                    className="switch-input danger"
                                    checked={Boolean(settingsDraft.maintenance_mode)}
                                    onChange={(e) => updateDraft('maintenance_mode', e.target.checked)}
                                />
                            </label>

                            <label>
                                {l('Повідомлення під час технічних робіт', 'Сообщение при технических работах', 'Custom maintenance message')}
                                <textarea
                                    rows={2}
                                    maxLength={500}
                                    value={settingsDraft.maintenance_message || ''}
                                    onChange={(e) => updateDraft('maintenance_message', e.target.value)}
                                    placeholder={l('Оновлюємо портал Failoria. Повернемося за кілька хвилин.', 'Обновляем портал Failoria. Вернёмся через несколько минут.', 'Updating Failoria portal. Back in a few minutes.')}
                                />
                            </label>

                            <label className="adm-toggle-card">
                                <div>
                                    <strong>{l('Реєстрація нових акаунтів', 'Регистрация новых аккаунтов', 'New user registrations')}</strong>
                                    <span>{l('Дозволяє створення нових акаунтів на /account.', 'Разрешает создание новых аккаунтов на /account.', 'Allow new players to register on /account.')}</span>
                                </div>
                                <input
                                    type="checkbox"
                                    className="switch-input cyan"
                                    checked={Boolean(settingsDraft.registration_enabled)}
                                    onChange={(e) => updateDraft('registration_enabled', e.target.checked)}
                                />
                            </label>

                            <label className="adm-toggle-card">
                                <div>
                                    <strong>{l('Сторінка завантаження /app', 'Страница загрузки /app', 'Show /app download page')}</strong>
                                    <span>{l('Публічний доступ до релізів і магазинів.', 'Публичный доступ к релизам и магазинам.', 'Public access to releases and store links.')}</span>
                                </div>
                                <input
                                    type="checkbox"
                                    className="switch-input cyan"
                                    checked={Boolean(settingsDraft.show_app_page)}
                                    onChange={(e) => updateDraft('show_app_page', e.target.checked)}
                                />
                            </label>

                            <label className="adm-toggle-card">
                                <div>
                                    <strong>{l('Категорія модів 18+ у каталозі', 'Категория модов 18+ в каталоге', 'Allow 18+ mod category')}</strong>
                                    <span>{l('Якщо вимкнено — фільтр 18+ та дорослі моди приховані.', 'Если выключено — фильтр 18+ и взрослые моды скрыты.', 'When disabled, 18+ filter and tagged mods are hidden globally.')}</span>
                                </div>
                                <input
                                    type="checkbox"
                                    className="switch-input cyan"
                                    checked={Boolean(settingsDraft.allow_nsfw_mods)}
                                    onChange={(e) => updateDraft('allow_nsfw_mods', e.target.checked)}
                                />
                            </label>

                            <label className="adm-toggle-card">
                                <div>
                                    <strong>{l('Банер згоди на файли cookie', 'Баннер согласия на файлы cookie', 'Cookie consent banner')}</strong>
                                    <span>{l('Показує запит на згоду та керує аналітикою.', 'Показывает запрос согласия и управляет аналитикой.', 'Displays cookie prompt and gates analytics.')}</span>
                                </div>
                                <input
                                    type="checkbox"
                                    className="switch-input cyan"
                                    checked={settingsDraft.cookie_banner_enabled !== false}
                                    onChange={(e) => updateDraft('cookie_banner_enabled', e.target.checked)}
                                />
                            </label>
                        </div>

                        <button type="submit" className="btn gold full" disabled={savingSettings}>
                            <Save size={16} />
                            {l('Зберегти загальні налаштування', 'Сохранить общие настройки', 'Save general settings')}
                        </button>
                    </section>
                </form>
            )}

            {/* 2. SITE-WIDE ANNOUNCEMENT BANNER & STORE LINKS */}
            {subtab === 'promo' && (
                <form className="adm-split-even" onSubmit={savePromoAndStores}>
                    <section className="adm-panel adm-form">
                        <div className="adm-panel-head">
                            <div className="adm-head-title">
                                <Megaphone size={17} className="gold-ico" />
                                <h3>{l('Верхній банер оголошень', 'Верхний баннер объявлений', 'Top announcement bar')}</h3>
                            </div>
                        </div>

                        <label className="adm-toggle-card">
                            <div>
                                <strong>{l('Показувати оголошення на сайті', 'Показывать объявление на сайте', 'Show site-wide banner')}</strong>
                                <span>{l('Смуга сповіщення у верхній частині публічних сторінок.', 'Полоса уведомления в верхней части публичных страниц.', 'Dismissible notification bar at the top of public pages.')}</span>
                            </div>
                            <input
                                type="checkbox"
                                className="switch-input cyan"
                                checked={Boolean(settingsDraft.announcement_enabled)}
                                onChange={(e) => updateDraft('announcement_enabled', e.target.checked)}
                            />
                        </label>

                        <label>
                            {l('Текст оголошення', 'Текст объявления', 'Announcement text')}
                            <input
                                maxLength={240}
                                value={settingsDraft.announcement_text || ''}
                                onChange={(e) => updateDraft('announcement_text', e.target.value)}
                                placeholder={l('Вийшло оновлення Failoria v0.22 — спробуйте нові моди!', 'Вышло обновление Failoria v0.22 — попробуйте новые моды!', 'Failoria v0.22 is live — explore new community mods!')}
                            />
                        </label>

                        <div className="adm-field-pair">
                            <label>
                                {l('Посилання (відносне /mods або https://...)', 'Ссылка (относительная /mods или https://...)', 'Link (/mods or https://...)')}
                                <input
                                    maxLength={300}
                                    value={settingsDraft.announcement_url || ''}
                                    onChange={(e) => updateDraft('announcement_url', e.target.value)}
                                    placeholder="/app"
                                />
                            </label>
                            <label>
                                {l('Стиль смуги', 'Стиль полосы', 'Banner tone')}
                                <select
                                    value={settingsDraft.announcement_tone || 'gold'}
                                    onChange={(e) => updateDraft('announcement_tone', e.target.value)}
                                >
                                    <option value="gold">{l('Золотий (анонс / реліз)', 'Золотой (анонс / релиз)', 'Gold (announcement)')}</option>
                                    <option value="cyan">{l('Блакитний (інформація)', 'Голубой (информация)', 'Cyan (info)')}</option>
                                    <option value="danger">{l('Кармін (важливе попередження)', 'Кармин (важное предупреждение)', 'Carmine (alert)')}</option>
                                </select>
                            </label>
                        </div>

                        {settingsDraft.announcement_text && (
                            <div className={'site-announcement preview ' + (settingsDraft.announcement_tone || 'gold')}>
                                <span>{settingsDraft.announcement_text}</span>
                                {settingsDraft.announcement_url && <ArrowUpRight size={14} />}
                            </div>
                        )}
                    </section>

                    <section className="adm-panel adm-form">
                        <div className="adm-panel-head">
                            <div className="adm-head-title">
                                <Smartphone size={17} className="cyan-ico" />
                                <h3>{l('Магазини та зовнішні посилання', 'Магазины и внешние ссылки', 'Storefronts & download links')}</h3>
                            </div>
                        </div>

                        <label className="adm-toggle-card">
                            <div>
                                <strong>Google Play</strong>
                                <span>{l('Показувати посилання на Google Play на сторінці завантаження.', 'Показывать ссылку на Google Play на странице загрузки.', 'Display Google Play link on the download page.')}</span>
                            </div>
                            <input
                                type="checkbox"
                                className="switch-input cyan"
                                checked={Boolean(settingsDraft.play_store_enabled)}
                                onChange={(e) => updateDraft('play_store_enabled', e.target.checked)}
                            />
                        </label>

                        <div className="adm-field-pair">
                            <label>
                                Google Play URL (HTTPS)
                                <input
                                    type="url"
                                    value={settingsDraft.play_store_url || ''}
                                    onChange={(e) => updateDraft('play_store_url', e.target.value)}
                                    placeholder="https://play.google.com/store/apps/details?id=..."
                                />
                            </label>
                            <label>
                                {l('Режим кнопки Google Play', 'Режим кнопки Google Play', 'Google Play badge mode')}
                                <select
                                    value={settingsDraft.play_store_badge || 'get'}
                                    onChange={(e) => updateDraft('play_store_badge', e.target.value)}
                                >
                                    <option value="get">{l('Завантажити', 'Скачать', 'Download')}</option>
                                    <option value="preregister">{l('Попередня реєстрація', 'Предрегистрация', 'Pre-register')}</option>
                                </select>
                            </label>
                        </div>

                        <div className="adm-field-pair">
                            <label>
                                Steam URL (HTTPS)
                                <input
                                    type="url"
                                    value={settingsDraft.steam_url || ''}
                                    onChange={(e) => updateDraft('steam_url', e.target.value)}
                                    placeholder="https://store.steampowered.com/app/..."
                                />
                            </label>
                            <label>
                                itch.io URL (HTTPS)
                                <input
                                    type="url"
                                    value={settingsDraft.itch_url || ''}
                                    onChange={(e) => updateDraft('itch_url', e.target.value)}
                                    placeholder="https://gcdev.itch.io/failoria"
                                />
                            </label>
                        </div>

                        <label>
                            {l('Запасне посилання Android APK (HTTPS)', 'Запасная ссылка Android APK (HTTPS)', 'Fallback Android APK URL (HTTPS)')}
                            <input
                                type="url"
                                value={settingsDraft.android_fallback_url || ''}
                                onChange={(e) => updateDraft('android_fallback_url', e.target.value)}
                                placeholder="https://..."
                            />
                        </label>

                        <button type="submit" className="btn gold full" disabled={savingSettings}>
                            <Save size={16} />
                            {l('Зберегти банер та магазини', 'Сохранить баннер и магазины', 'Save banner & store links')}
                        </button>
                    </section>
                </form>
            )}

            {/* 3. FULL LEGAL REQUISITES & ADMIN ACCESS */}
            {subtab === 'legal' && (
                <form className="adm-split-even" onSubmit={saveLegalAndAccess}>
                    <section className="adm-panel adm-form">
                        <div className="adm-panel-head">
                            <div className="adm-head-title">
                                <Scale size={17} className="gold-ico" />
                                <h3>{l('Відомості про оператора / ФОП', 'Сведения об операторе / ФОП', 'Operator & seller details')}</h3>
                            </div>
                        </div>

                        <label>
                            {l('Оператор даних / Продавець (/privacy, /terms)', 'Оператор данных / Продавец (/privacy, /terms)', 'Legal operator (/privacy, /terms)')}
                            <input
                                value={settingsDraft.legal_operator || ''}
                                onChange={(e) => updateDraft('legal_operator', e.target.value)}
                                placeholder="ФОП Шепченко Марк Тарасович"
                            />
                        </label>

                        <div className="adm-field-pair">
                            <label>
                                {l('РНОКПП (ІПН, 8–10 цифр)', 'РНОКПП (ИНН, 8–10 цифр)', 'Tax ID (8–10 digits)')}
                                <input
                                    value={settingsDraft.legal_tax_id || ''}
                                    onChange={(e) => updateDraft('legal_tax_id', e.target.value)}
                                    placeholder="1234567890"
                                />
                            </label>
                            <label>
                                {l('Запис в ЄДР', 'Запись в ЕГР', 'Registry entry')}
                                <input
                                    value={settingsDraft.legal_registry || ''}
                                    onChange={(e) => updateDraft('legal_registry', e.target.value)}
                                />
                            </label>
                        </div>

                        <label>
                            {l('Податковий статус', 'Налоговый статус', 'Tax status')}
                            <input
                                value={settingsDraft.legal_tax_status || ''}
                                onChange={(e) => updateDraft('legal_tax_status', e.target.value)}
                                placeholder={l('Платник єдиного податку 3 групи, не є платником ПДВ', 'Плательщик единого налога 3 группы, не плательщик НДС', 'Single tax payer')}
                            />
                        </label>

                        <div className="adm-field-pair">
                            <label>
                                {l('Юридичний e-mail', 'Юридический e-mail', 'Legal contact e-mail')}
                                <input
                                    type="email"
                                    value={settingsDraft.legal_email || ''}
                                    onChange={(e) => updateDraft('legal_email', e.target.value)}
                                    placeholder="support@failoria.sbs"
                                />
                            </label>
                            <label>
                                {l('Телефон (приватний, не показується на сайті)', 'Телефон (приватный, не показывается на сайте)', 'Private phone (not shown publicly)')}
                                <input
                                    value={settingsDraft.legal_phone || ''}
                                    onChange={(e) => updateDraft('legal_phone', e.target.value)}
                                    placeholder="+380..."
                                />
                            </label>
                        </div>

                        <div className="adm-field-pair">
                            <label>
                                {l('Адреса реєстрації', 'Адрес регистрации', 'Registered address')}
                                <input
                                    value={settingsDraft.legal_address || ''}
                                    onChange={(e) => updateDraft('legal_address', e.target.value)}
                                />
                            </label>
                            <label>
                                {l('Країна юрисдикції', 'Страна юрисдикции', 'Jurisdiction country')}
                                <input
                                    value={settingsDraft.legal_country || ''}
                                    onChange={(e) => updateDraft('legal_country', e.target.value)}
                                    placeholder="Ukraine"
                                />
                            </label>
                        </div>

                        <label>
                            {l('Дата редакції документів (YYYY-MM-DD)', 'Дата редакции документов (YYYY-MM-DD)', 'Document revision date (YYYY-MM-DD)')}
                            <input
                                type="date"
                                value={settingsDraft.legal_updated || ''}
                                onChange={(e) => updateDraft('legal_updated', e.target.value)}
                            />
                        </label>
                    </section>

                    <section className="adm-panel adm-form">
                        <div className="adm-panel-head">
                            <div className="adm-head-title">
                                <KeyRound size={17} className="cyan-ico" />
                                <h3>{l('Доступ адміністраторів', 'Доступ администраторов', 'Administrator access')}</h3>
                            </div>
                        </div>

                        <label>
                            {l('ID адміністраторів (users.id через кому)', 'ID администраторов (users.id через запятую)', 'Administrator IDs (comma-separated users.id)')}
                            <input
                                value={settingsDraft.admin_ids || ''}
                                onChange={(e) => updateDraft('admin_ids', e.target.value)}
                                placeholder="1, 2"
                            />
                            <small className="muted-copy small">
                                {l('Ваш поточний ID та UID #1 (Творець) захищені від випадкового видалення.', 'Ваш текущий ID и UID #1 (Создатель) защищены от случайного удаления.', 'Your current ID and UID #1 (Creator) are protected against lockout.')}
                            </small>
                        </label>

                        <div className="adm-links-grid">
                            {[
                                [t.privacy, '/privacy'],
                                [t.terms, '/terms'],
                                [t.rules, '/rules'],
                            ].map(([label, path]) => (
                                <a key={path} className="adm-link-row" href={(data?.site || '') + path} target="_blank" rel="noreferrer">
                                    <span>{label}</span>
                                    <ArrowUpRight size={15} />
                                </a>
                            ))}
                        </div>

                        <button type="submit" className="btn gold full" disabled={savingSettings}>
                            <Save size={16} />
                            {l('Зберегти реквізити та доступи', 'Сохранить реквизиты и доступы', 'Save legal & access settings')}
                        </button>
                    </section>
                </form>
            )}

            {/* 4. SYSTEM HEALTH, CACHE, QUEUE, INTEGRATIONS TEST & ERROR LOG */}
            {subtab === 'system' && (
                <div className="adm-stack">
                    <div className="adm-split-even">
                        <section className="adm-panel">
                            <div className="adm-panel-head">
                                <div className="adm-head-title">
                                    <Server size={17} className="gold-ico" />
                                    <h3>{l('Здоров’я сервера та БД', 'Здоровье сервера и БД', 'Server & database health')}</h3>
                                </div>
                                <button type="button" className="btn outline xs" disabled={healthBusy} onClick={loadHealth}>
                                    <RefreshCw size={13} /> {l('Оновити', 'Обновить', 'Refresh')}
                                </button>
                            </div>

                            <div className="adm-diag-box">
                                <div>
                                    <span>PHP / Laravel</span>
                                    <code>{health?.runtime?.php || diag.php_version} / {health?.runtime?.laravel || diag.laravel_version}</code>
                                </div>
                                <div>
                                    <span>{l('Середовище / Debug', 'Окружение / Debug', 'Env / Debug')}</span>
                                    <code>{health?.runtime?.env || 'prod'} · debug={health?.runtime?.debug ? 'ON' : 'OFF'}</code>
                                </div>
                                <div>
                                    <span>{l('База даних', 'База данных', 'Database')}</span>
                                    <strong className={health?.database?.ok === false ? 'danger-txt' : 'cyan-txt'}>
                                        {health?.database?.driver || diag.db_connection}
                                        {health?.database?.latency_ms != null ? ` · ${health.database.latency_ms} ms` : ''}
                                    </strong>
                                </div>
                                <div>
                                    <span>{l('Ліміти PHP upload / post / mem', 'Лимиты PHP upload / post / mem', 'PHP upload / post / mem')}</span>
                                    <code>{health?.runtime ? `${health.runtime.upload_max} / ${health.runtime.post_max} / ${health.runtime.memory_limit}` : '—'}</code>
                                </div>
                                <div>
                                    <span><HardDrive size={12} /> {l('Вільний диск (storage)', 'Свободно на диске (storage)', 'Disk free (storage)')}</span>
                                    <code>
                                        {health?.storage?.disk_free_mb != null
                                            ? `${health.storage.disk_free_mb} MB / ${health.storage.disk_total_mb} MB`
                                            : '—'}
                                    </code>
                                </div>
                                <div>
                                    <span>{l('Права запису', 'Права записи', 'Writable dirs')}</span>
                                    <strong className="cyan-txt">
                                        storage:{(health?.storage?.storage_writable ?? diag.storage_writable) ? '✓' : '✗'} · cache:{health?.storage?.cache_writable ? '✓' : '✗'} · covers:{health?.storage?.covers_dir_ready ? '✓' : '✗'}
                                    </strong>
                                </div>
                            </div>

                            {health?.database?.tables && (
                                <div className="adm-health-pills">
                                    {Object.entries(health.database.tables)
                                        .filter(([, count]) => count !== null)
                                        .map(([tbl, count]) => (
                                            <span key={tbl} className="adm-badge muted">
                                                <Database size={11} /> {tbl}: {count}
                                            </span>
                                        ))}
                                </div>
                            )}

                            <div className="adm-action-bar">
                                <button
                                    type="button"
                                    className="btn outline sm"
                                    disabled={healthBusy}
                                    onClick={() =>
                                        runSystemAction(
                                            '/system/cache-clear',
                                            l('Кеш застосунку, шаблонів та налаштувань очищено.', 'Кэш приложения, шаблонов и настроек очищен.', 'Application, view, and settings caches cleared.'),
                                        )
                                    }
                                >
                                    <Wrench size={14} />
                                    {l('Очистити кеш', 'Очистить кэш', 'Clear cache')}
                                </button>
                                <button
                                    type="button"
                                    className="btn outline sm"
                                    disabled={healthBusy}
                                    onClick={() =>
                                        runSystemAction(
                                            '/integrations/test',
                                            l('Самодіагностику інтеграцій виконано.', 'Самодиагностика интеграций выполнена.', 'Integration diagnostics completed.'),
                                        )
                                    }
                                >
                                    <Activity size={14} />
                                    {l('Перевірити інтеграції', 'Проверить интеграции', 'Test integrations')}
                                </button>
                            </div>
                        </section>

                        <section className="adm-panel">
                            <div className="adm-panel-head">
                                <div className="adm-head-title">
                                    <CheckCircle2 size={17} className="cyan-ico" />
                                    <h3>{l('Статус інтеграцій та черги', 'Статус интеграций и очереди', 'Integrations & queue status')}</h3>
                                </div>
                            </div>

                            <div className="adm-stack">
                                {(intTest || []).map((chk) => (
                                    <div key={chk.id} className="adm-toggle-card" style={{ cursor: 'default' }}>
                                        <div>
                                            <strong style={{ textTransform: 'uppercase' }}>{chk.id}</strong>
                                            <span>{chk.detail}</span>
                                        </div>
                                        <span className={'adm-badge ' + (chk.ok ? 'cyan' : 'gold')}>
                                            {chk.ok ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {chk.status}
                                        </span>
                                    </div>
                                ))}

                                {health?.queue && (
                                    <div className="adm-toggle-card" style={{ cursor: 'default' }}>
                                        <div>
                                            <strong>{l('Черга задач (Queue)', 'Очередь задач (Queue)', 'Background queue')}</strong>
                                            <span>
                                                {l('У черзі', 'В очереди', 'Pending')}: {health.queue.pending} ·{' '}
                                                {l('Збоїв', 'Ошибок', 'Failed')}: {health.queue.failed_total}
                                            </span>
                                        </div>
                                        {health.queue.failed_total > 0 && (
                                            <div className="adm-deploy-badges">
                                                <button
                                                    type="button"
                                                    className="btn outline xs"
                                                    disabled={healthBusy}
                                                    onClick={() =>
                                                        runSystemAction(
                                                            '/system/queue/retry',
                                                            l('Усі невдалі задачі повернено в чергу.', 'Все упавшие задачи возвращены в очередь.', 'All failed jobs re-queued.'),
                                                        )
                                                    }
                                                >
                                                    <RotateCcw size={12} /> Retry
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn danger-outline xs"
                                                    disabled={healthBusy}
                                                    onClick={() =>
                                                        runSystemAction(
                                                            '/system/queue/flush',
                                                            l('Список невдалих задач очищено.', 'Список упавших задач очищен.', 'Failed jobs flushed.'),
                                                        )
                                                    }
                                                >
                                                    <Trash2 size={12} /> Flush
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>

                    {/* Sanitized Laravel Error Log Viewer */}
                    <section className="adm-panel">
                        <div className="adm-panel-head">
                            <div className="adm-head-title">
                                <Terminal size={17} className="gold-ico" />
                                <h3>
                                    {l('Останні записи журналу (laravel.log)', 'Последние записи журнала (laravel.log)', 'Recent server log (laravel.log)')}
                                </h3>
                            </div>
                            <div className="adm-deploy-badges">
                                <span className="adm-badge muted">{health?.log?.size_kb ?? 0} KB</span>
                                <button
                                    type="button"
                                    className="btn danger-outline xs"
                                    disabled={healthBusy || !(health?.log?.size_kb > 0)}
                                    onClick={() =>
                                        runSystemAction(
                                            '/system/log-clear',
                                            l('Журнал laravel.log очищено.', 'Журнал laravel.log очищен.', 'laravel.log cleared.'),
                                        )
                                    }
                                >
                                    <Trash2 size={12} /> {l('Очистити лог', 'Очистить лог', 'Clear log')}
                                </button>
                            </div>
                        </div>

                        {health?.log?.entries?.length ? (
                            <pre className="adm-log-box">{health.log.entries.join('\n')}</pre>
                        ) : (
                            <p className="muted-copy small">
                                {l('Свіжих помилок у журналі немає.', 'Свежих ошибок в журнале нет.', 'No recent error entries in laravel.log.')}
                            </p>
                        )}
                    </section>
                </div>
            )}
        </div>
    );
}
