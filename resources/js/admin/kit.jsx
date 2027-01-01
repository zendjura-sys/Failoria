import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { request } from '../shared/api';

export const Admin = createContext(null);
export const useAdmin = () => useContext(Admin);

/** Час із бази — UTC. */
const utc = (value) => new Date(/Z|[+-]\d\d:?\d\d$/.test(value) ? value : value.replace(' ', 'T') + 'Z');
export const when = (value, lang, time = true) =>
    value ? utc(value).toLocaleString(['uk', 'ru', 'en-GB'][lang], { day: 'numeric', month: 'short', year: 'numeric', ...(time && { hour: '2-digit', minute: '2-digit' }) }) : '—';
/** '2027-01-05 10:00:00' (UTC) → значення для <input type="datetime-local">, і назад. */
export const toLocal = (value) => {
    const d = value ? utc(value) : new Date();
    return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const toUtc = (value) => new Date(value).toISOString().slice(0, 19);
export const size = (bytes) => (bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB');

/** Адреса сторінки на головному сайті. */
export const siteUrl = (path) => location.protocol + '//' + location.host.replace(/^admin\./, '') + path;

/** Дані панелі: undefined — ще читаємо, null — не вийшло. */
export function useData(url) {
    const { expired } = useAdmin();
    const [data, set] = useState();
    const load = useCallback(async () => {
        try {
            set(await request(url));
        } catch (e) {
            if (e.status === 401) expired();
            else set((old) => old ?? null);
        }
    }, [url]);
    useEffect(() => {
        set(undefined);
        load();
    }, [load]);
    return [data, set, load];
}

/** Дія з повідомленням у кутку. Повертає відповідь або null. */
export function useAct() {
    const { l, say, expired } = useAdmin();
    const [busy, wait] = useState(false);
    const act = async (fn, done) => {
        wait(true);
        try {
            const result = (await fn()) ?? true;
            if (done) say(done);
            return result;
        } catch (e) {
            if (e.status === 401) expired();
            say(
                e.status === 403 && !e.info ? l('На це немає прав', 'На это нет прав', 'You do not have permission')
                    : e.status === 413 ? l('Файл завеликий', 'Файл слишком большой', 'The file is too large')
                      : e.status === 429 ? l('Забагато дій поспіль. Зачекайте хвилину', 'Слишком много действий подряд. Подождите минуту', 'Too many actions. Wait a minute')
                        : e.info || l('Не вийшло. Перевірте поля й спробуйте ще', 'Не получилось. Проверьте поля и попробуйте ещё', 'That did not work. Check the fields and try again'),
                true,
            );
            return null;
        } finally {
            wait(false);
        }
    };
    return [act, busy];
}

export function Loading({ data, retry }) {
    const { l } = useAdmin();
    return data === null ? (
        <div className="empty">
            <p>{l('Не вдалося завантажити.', 'Не удалось загрузить.', 'Could not load this.')}</p>
            <button type="button" className="btn" onClick={retry}>{l('Спробувати ще', 'Попробовать ещё', 'Try again')}</button>
        </div>
    ) : (
        <div className="bones" role="status" aria-label={l('Завантаження', 'Загрузка', 'Loading')}><i /><i /><i /></div>
    );
}

export const Empty = ({ children }) => <p className="empty">{children}</p>;

export function Field({ label, hint, children, wide }) {
    return (
        <label className={'field' + (wide ? ' wide' : '')}>
            <span>{label}</span>
            {children}
            {hint && <small>{hint}</small>}
        </label>
    );
}

export function Switch({ label, hint, checked, onChange, disabled }) {
    return (
        <label className="switch">
            <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
            <i />
            <span>{label}{hint && <small>{hint}</small>}</span>
        </label>
    );
}

export const Tag = ({ tone = '', children }) => <span className={'tag ' + tone}>{children}</span>;

export function Tabs({ items, value, onChange, label }) {
    return (
        <div className="tabs" role="group" aria-label={label}>
            {items.map(([key, text, count]) => (
                <button type="button" key={key} aria-pressed={key === value} onClick={() => onChange(key)}>
                    {text}{count > 0 && <b>{count}</b>}
                </button>
            ))}
        </div>
    );
}

export function Dialog({ open, onClose, title, children, wide }) {
    const ref = useRef(null);
    useEffect(() => {
        if (open && !ref.current.open) ref.current.showModal();
        if (!open && ref.current.open) ref.current.close();
    }, [open]);
    const { l } = useAdmin();
    return (
        <dialog ref={ref} className={wide ? 'wide' : ''} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-label={title}>
            {open && (
                <div className="dialog">
                    <header><h2>{title}</h2><button type="button" className="icon" onClick={onClose} aria-label={l('Закрити', 'Закрыть', 'Close')}>✕</button></header>
                    {children}
                </div>
            )}
        </dialog>
    );
}

const tongues = ['Українська', 'Русский', 'English'];

/** Один текст трьома мовами. Порожні беруть українську. */
export function Tri({ label, value, onChange, rows, max, required }) {
    const { l } = useAdmin();
    const [tab, setTab] = useState(0);
    const Tagname = rows ? 'textarea' : 'input';
    return (
        <div className="tri">
            <div className="tri-head">
                <span>{label}</span>
                <div role="group" aria-label={l('Мова тексту', 'Язык текста', 'Text language')}>
                    {tongues.map((name, i) => (
                        <button type="button" key={name} aria-pressed={tab === i} onClick={() => setTab(i)} title={name}>
                            {name.slice(0, 3)}<i className={value[i] ? 'on' : ''} />
                        </button>
                    ))}
                </div>
            </div>
            <Tagname
                aria-label={label + ', ' + tongues[tab]}
                value={value[tab] || ''}
                rows={rows}
                maxLength={max}
                required={required && tab === 0}
                placeholder={tab && value[0] ? l('Поки порожньо — покажемо українською', 'Пока пусто — покажем на украинском', 'Empty: Ukrainian text is shown') : ''}
                onChange={(e) => onChange(value.map((x, i) => (i === tab ? e.target.value : x)))}
            />
        </div>
    );
}
