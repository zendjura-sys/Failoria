import { useEffect, useState } from 'react';
import { BarChart3, Check, Cookie, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';

const STORAGE_KEY = 'failoria_consent_v1';
const COOKIE_NAME = 'failoria_consent';
const CONSENT_VERSION = 1;
const COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // 180 days

function parseCookieString() {
    try {
        const match = document.cookie
            .split(';')
            .map((part) => part.trim())
            .find((part) => part.startsWith(COOKIE_NAME + '='));
        if (!match) return null;
        const decoded = decodeURIComponent(match.slice(COOKIE_NAME.length + 1));
        const parsed = JSON.parse(decoded);
        if (parsed && parsed.v === CONSENT_VERSION) return parsed;
    } catch {
        /* ignore malformed cookie */
    }
    return null;
}

export function getConsent() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.v === CONSENT_VERSION) return parsed;
        }
    } catch {
        /* ignore storage error */
    }
    return parseCookieString();
}

export function hasAnalyticsConsent() {
    return Boolean(getConsent()?.analytics);
}

export function saveConsent({ analytics = false, preferences = true } = {}) {
    const payload = {
        v: CONSENT_VERSION,
        necessary: true,
        preferences: Boolean(preferences),
        analytics: Boolean(analytics),
        ts: Date.now(),
    };
    const serialized = JSON.stringify(payload);
    try {
        localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
        /* ignore */
    }
    try {
        const secure = location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = `${COOKIE_NAME}=${encodeURIComponent(serialized)}; Max-Age=${COOKIE_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
    } catch {
        /* ignore */
    }
    window.dispatchEvent(new CustomEvent('failoria:consent-changed', { detail: payload }));
    return payload;
}

export function openCookieSettings() {
    window.dispatchEvent(new CustomEvent('failoria:open-cookies'));
}

const cookieCopy = [
    {
        badge: 'Файли cookie',
        title: 'Налаштування конфіденційності',
        desc: 'Ми використовуємо необхідні cookie для входу, безпеки та збереження мови. Статистика вмикається лише за вашою згодою.',
        acceptAll: 'Прийняти все',
        essentialOnly: 'Лише необхідні',
        customize: 'Налаштувати',
        save: 'Зберегти',
        privacy: 'Політика конфіденційності',
        close: 'Закрити',
        alwaysOn: 'Завжди увімк.',
        cats: {
            necessary: {
                title: 'Необхідні',
                desc: 'Вхід в акаунт, захист даних і стабільна робота сайту.',
            },
            preferences: {
                title: 'Налаштування',
                desc: 'Збереження вибраної мови та параметрів відображення.',
            },
            analytics: {
                title: 'Статистика відвідувань',
                desc: 'Знеособлені дані про перегляди, які допомагають покращувати сайт.',
            },
        },
    },
    {
        badge: 'Файлы cookie',
        title: 'Настройки конфиденциальности',
        desc: 'Мы используем необходимые cookie для входа, безопасности и языка интерфейса. Статистика включается только с вашего согласия.',
        acceptAll: 'Принять все',
        essentialOnly: 'Только необходимые',
        customize: 'Настроить',
        save: 'Сохранить',
        privacy: 'Политика конфиденциальности',
        close: 'Закрыть',
        alwaysOn: 'Всегда вкл.',
        cats: {
            necessary: {
                title: 'Необходимые',
                desc: 'Вход в аккаунт, безопасность и базовая работа сайта.',
            },
            preferences: {
                title: 'Настройки',
                desc: 'Сохранение выбранного языка и параметров отображения.',
            },
            analytics: {
                title: 'Статистика посещений',
                desc: 'Обезличенные данные о просмотрах, помогающие улучшать сайт.',
            },
        },
    },
    {
        badge: 'Cookies',
        title: 'Privacy preferences',
        desc: 'We use essential cookies for sign-in, security, and language preference. Visit statistics are enabled only with your consent.',
        acceptAll: 'Accept all',
        essentialOnly: 'Essential only',
        customize: 'Customize',
        save: 'Save',
        privacy: 'Privacy policy',
        close: 'Close',
        alwaysOn: 'Always on',
        cats: {
            necessary: {
                title: 'Essential',
                desc: 'Account sign-in, security, and core site functionality.',
            },
            preferences: {
                title: 'Preferences',
                desc: 'Remembers your chosen language and display settings.',
            },
            analytics: {
                title: 'Visit statistics',
                desc: 'Anonymous usage insights that help us improve the site.',
            },
        },
    },
];

export function CookieBanner({ lang = 0, enabled = true }) {
    const [consent, setConsent] = useState(() => getConsent());
    const [open, setOpen] = useState(() => enabled && !getConsent());
    const [customizing, setCustomizing] = useState(false);
    const [prefs, setPrefs] = useState(() => ({
        preferences: consent?.preferences ?? true,
        analytics: consent?.analytics ?? false,
    }));

    const c = cookieCopy[lang] || cookieCopy[0];

    useEffect(() => {
        const onOpen = () => {
            const current = getConsent();
            setConsent(current);
            setPrefs({
                preferences: current?.preferences ?? true,
                analytics: current?.analytics ?? false,
            });
            setCustomizing(true);
            setOpen(true);
        };
        const onKey = (e) => {
            if (e.key === 'Escape' && consent) {
                setOpen(false);
                setCustomizing(false);
            }
        };
        window.addEventListener('failoria:open-cookies', onOpen);
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('failoria:open-cookies', onOpen);
            window.removeEventListener('keydown', onKey);
        };
    }, [consent]);

    if (!open) return null;

    const applyChoice = (next) => {
        const saved = saveConsent(next);
        setConsent(saved);
        setPrefs({ preferences: saved.preferences, analytics: saved.analytics });
        setOpen(false);
        setCustomizing(false);
    };

    return (
        <aside
            className={'cookie-banner ' + (customizing ? 'expanded' : '')}
            role="dialog"
            aria-modal="false"
            aria-label={c.title}
        >
            <div className="cookie-head">
                <div className="cookie-title-row">
                    <span className="cookie-ico" aria-hidden="true">
                        <Cookie size={18} />
                    </span>
                    <div>
                        <span className="cookie-eyebrow">{c.badge}</span>
                        <h3>{c.title}</h3>
                    </div>
                </div>
                {consent && (
                    <button
                        type="button"
                        className="icon-btn cookie-close"
                        aria-label={c.close}
                        onClick={() => {
                            setOpen(false);
                            setCustomizing(false);
                        }}
                    >
                        <X size={15} />
                    </button>
                )}
            </div>

            <p className="cookie-desc">
                {c.desc}{' '}
                <a className="inline-link" href="/privacy">
                    {c.privacy}
                </a>
            </p>

            {customizing && (
                <div className="cookie-cats">
                    <div className="cookie-cat locked">
                        <div className="cookie-cat-info">
                            <div className="cookie-cat-head">
                                <ShieldCheck size={15} className="gold-ico" />
                                <strong>{c.cats.necessary.title}</strong>
                                <span className="pill gold cookie-pill">{c.alwaysOn}</span>
                            </div>
                            <span>{c.cats.necessary.desc}</span>
                        </div>
                        <input type="checkbox" className="switch-input cyan" checked disabled readOnly />
                    </div>

                    <label className="cookie-cat">
                        <div className="cookie-cat-info">
                            <div className="cookie-cat-head">
                                <SlidersHorizontal size={15} className="cyan-ico" />
                                <strong>{c.cats.preferences.title}</strong>
                            </div>
                            <span>{c.cats.preferences.desc}</span>
                        </div>
                        <input
                            type="checkbox"
                            className="switch-input cyan"
                            checked={prefs.preferences}
                            onChange={(e) => setPrefs((prev) => ({ ...prev, preferences: e.target.checked }))}
                        />
                    </label>

                    <label className="cookie-cat">
                        <div className="cookie-cat-info">
                            <div className="cookie-cat-head">
                                <BarChart3 size={15} className="cyan-ico" />
                                <strong>{c.cats.analytics.title}</strong>
                            </div>
                            <span>{c.cats.analytics.desc}</span>
                        </div>
                        <input
                            type="checkbox"
                            className="switch-input cyan"
                            checked={prefs.analytics}
                            onChange={(e) => setPrefs((prev) => ({ ...prev, analytics: e.target.checked }))}
                        />
                    </label>
                </div>
            )}

            <div className="cookie-actions">
                <button
                    type="button"
                    className="btn gold sm"
                    onClick={() => applyChoice({ analytics: true, preferences: true })}
                >
                    <Check size={15} />
                    <span>{c.acceptAll}</span>
                </button>
                <button
                    type="button"
                    className="btn outline sm"
                    onClick={() => applyChoice({ analytics: false, preferences: true })}
                >
                    {c.essentialOnly}
                </button>
                {customizing ? (
                    <button
                        type="button"
                        className="btn cyan-outline sm"
                        onClick={() => applyChoice(prefs)}
                    >
                        {c.save}
                    </button>
                ) : (
                    <button
                        type="button"
                        className="btn ghost sm"
                        onClick={() => setCustomizing(true)}
                    >
                        <SlidersHorizontal size={14} />
                        <span>{c.customize}</span>
                    </button>
                )}
            </div>
        </aside>
    );
}
