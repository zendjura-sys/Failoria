import { useEffect, useState } from 'react';
import { Newspaper, Pin, Plus, Save, Trash2 } from 'lucide-react';

const pick = (lang) => (uk, ru, en) => [uk, ru, en][lang];

const emptyForm = {
    id: null,
    tag: 'Failoria v0.22',
    cover: 'cover',
    title_uk: '',
    title_ru: '',
    title_en: '',
    body_uk: '',
    body_ru: '',
    body_en: '',
    published: true,
    pinned: false,
};

export function AdminNewsPanel({ user, lang, t }) {
    const l = pick(lang);
    const [items, setItems] = useState([]);
    const [covers, setCovers] = useState(['cover', 'luntatta', 'guild', 'tavern', 'hall', 'mountains', 'lantern']);
    const [form, setForm] = useState(emptyForm);
    const [saving, setSaving] = useState(false);
    const [msg, setMsg] = useState('');
    const [err, setErr] = useState('');

    async function load() {
        try {
            const token = await user.getIdToken();
            const res = await fetch('/news', {
                headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
                cache: 'no-store',
            });
            if (res.ok) {
                const data = await res.json();
                setItems(data.items || []);
                if (data.covers?.length) setCovers(data.covers);
            }
        } catch {
            /* ignore */
        }
    }

    useEffect(() => {
        if (user) load();
    }, [user]);

    async function handleSubmit(e) {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        setMsg('');
        setErr('');
        try {
            const token = await user.getIdToken();
            const url = form.id ? `/news/${form.id}` : '/news';
            const method = form.id ? 'PUT' : 'POST';
            const res = await fetch(url, {
                method,
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')?.content || '',
                },
                body: JSON.stringify(form),
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) throw new Error(data?.message || String(res.status));
            setMsg(
                form.id
                    ? l('Новину оновлено.', 'Новость обновлена.', 'News updated.')
                    : l('Новину опубліковано на головній сторінці.', 'Новость опубликована на главной странице.', 'News published to homepage.'),
            );
            setForm(emptyForm);
            await load();
        } catch (ex) {
            setErr(ex?.message || t.error);
        } finally {
            setSaving(false);
        }
    }

    async function removeItem(id) {
        if (saving) return;
        setSaving(true);
        setMsg('');
        setErr('');
        try {
            const token = await user.getIdToken();
            const res = await fetch(`/news/${id}`, {
                method: 'DELETE',
                headers: {
                    Accept: 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')?.content || '',
                },
            });
            if (res.ok) {
                if (form.id === id) setForm(emptyForm);
                setMsg(l('Новину видалено.', 'Новость удалена.', 'News deleted.'));
                await load();
            }
        } catch {
            setErr(t.error);
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="adm-stack">
            {msg && (
                <div className="status-msg" role="status">
                    {msg}
                </div>
            )}
            {err && (
                <div className="status-msg error" role="alert">
                    {err}
                </div>
            )}

            <div className="adm-split adm-split-even">
                {/* Create / Edit News Form */}
                <form className="adm-panel adm-form" onSubmit={handleSubmit}>
                    <div className="adm-panel-head">
                        <div className="adm-head-title">
                            <Newspaper size={18} className="gold-ico" />
                            <h3>
                                {form.id
                                    ? l(`Редагувати новину #${form.id}`, `Редактировать новость #${form.id}`, `Edit news #${form.id}`)
                                    : l('Опублікувати новину / патч-ноут', 'Опубликовать новость / патч-ноут', 'Publish news / patch note')}
                            </h3>
                        </div>
                        {form.id && (
                            <button type="button" className="btn outline xs" onClick={() => setForm(emptyForm)}>
                                <Plus size={13} /> {l('Нова', 'Новая', 'New')}
                            </button>
                        )}
                    </div>

                    <div className="adm-field-pair">
                        <label>
                            {l('Тег / Версія', 'Тег / Версия', 'Tag / Version')}
                            <input
                                value={form.tag}
                                onChange={(e) => setForm({ ...form, tag: e.target.value })}
                                placeholder="Failoria v0.22 · Valkyrie v1.0"
                            />
                        </label>
                        <label>
                            {l('Ілюстрація', 'Иллюстрация', 'Cover artwork')}
                            <select value={form.cover} onChange={(e) => setForm({ ...form, cover: e.target.value })}>
                                {covers.map((c) => (
                                    <option key={c} value={c}>
                                        {c}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>

                    <label>
                        {l('Заголовок (UA — обов’язково)', 'Заголовок (UA — обязательно)', 'Title (UK — required)')}
                        <input
                            required
                            minLength={3}
                            maxLength={160}
                            value={form.title_uk}
                            onChange={(e) => setForm({ ...form, title_uk: e.target.value })}
                            placeholder={l('Оновлення Бібліотеки модів і хмарні збереження', 'Обновление Библиотеки модов и облачные сохранения', 'Mod Library update & Cloud Saves')}
                        />
                    </label>
                    <label>
                        {l('Текст (UA — обов’язково)', 'Текст (UA — обязательно)', 'Body (UK — required)')}
                        <textarea
                            required
                            rows={3}
                            minLength={5}
                            value={form.body_uk}
                            onChange={(e) => setForm({ ...form, body_uk: e.target.value })}
                        />
                    </label>

                    <div className="adm-field-pair">
                        <label>
                            {l('Заголовок (RU — опціонально)', 'Заголовок (RU — опционально)', 'Title (RU — optional)')}
                            <input
                                value={form.title_ru}
                                onChange={(e) => setForm({ ...form, title_ru: e.target.value })}
                            />
                        </label>
                        <label>
                            {l('Заголовок (EN — опціонально)', 'Заголовок (EN — опционально)', 'Title (EN — optional)')}
                            <input
                                value={form.title_en}
                                onChange={(e) => setForm({ ...form, title_en: e.target.value })}
                            />
                        </label>
                    </div>

                    <div className="adm-field-pair">
                        <label>
                            {l('Текст (RU)', 'Текст (RU)', 'Body (RU)')}
                            <textarea
                                rows={2}
                                value={form.body_ru}
                                onChange={(e) => setForm({ ...form, body_ru: e.target.value })}
                            />
                        </label>
                        <label>
                            {l('Текст (EN)', 'Текст (EN)', 'Body (EN)')}
                            <textarea
                                rows={2}
                                value={form.body_en}
                                onChange={(e) => setForm({ ...form, body_en: e.target.value })}
                            />
                        </label>
                    </div>

                    <div className="adm-toggle-grid">
                        <label className="adm-toggle-card">
                            <div>
                                <strong>{l('Опубліковано', 'Опубликовано', 'Published')}</strong>
                                <span>{l('Показувати на головній', 'Показывать на главной', 'Show on homepage')}</span>
                            </div>
                            <input
                                type="checkbox"
                                className="switch-input cyan"
                                checked={form.published}
                                onChange={(e) => setForm({ ...form, published: e.target.checked })}
                            />
                        </label>
                        <label className="adm-toggle-card">
                            <div>
                                <strong>{l('Закріпити вгорі', 'Закрепить сверху', 'Pin to top')}</strong>
                                <span>{l('Пріоритетна новина', 'Приоритетная новость', 'Featured item')}</span>
                            </div>
                            <input
                                type="checkbox"
                                className="switch-input cyan"
                                checked={form.pinned}
                                onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
                            />
                        </label>
                    </div>

                    <div className="adm-form-foot">
                        <span className="muted-copy small">
                            {l('Якщо RU/EN порожні — автоматично показується UA.', 'Если RU/EN пусты — автоматически показывается UA.', 'Falls back to UK if RU/EN are blank.')}
                        </span>
                        <button type="submit" className="btn gold sm" disabled={saving}>
                            <Save size={15} />
                            {form.id ? l('Зберегти зміни', 'Сохранить изменения', 'Save changes') : l('Опублікувати', 'Опубликовать', 'Publish')}
                        </button>
                    </div>
                </form>

                {/* News List */}
                <section className="adm-panel">
                    <div className="adm-panel-head">
                        <h3>{l('Список новин порталу', 'Список новостей портала', 'Portal news list')}</h3>
                        <span className="adm-badge cyan">{items.length}</span>
                    </div>
                    {items.length === 0 ? (
                        <p className="muted-copy small">
                            {l(
                                'Користувацьких новин ще немає — на головній показуються стандартні анонси студії. Додайте першу новину ліворуч!',
                                'Пользовательских новостей пока нет — на главной отображаются стандартные анонсы студии. Добавьте первую новость слева!',
                                'No custom news yet — homepage shows default studio announcements. Publish your first post on the left!',
                            )}
                        </p>
                    ) : (
                        <div className="adm-stack">
                            {items.map((item) => (
                                <div className="adm-toggle-card" key={item.id} style={{ cursor: 'default' }}>
                                    <div>
                                        <div className="adm-deploy-badges">
                                            <span className="adm-badge gold">{item.tag}</span>
                                            {item.pinned && (
                                                <span className="adm-badge cyan">
                                                    <Pin size={11} /> Pin
                                                </span>
                                            )}
                                            {!item.published && (
                                                <span className="adm-badge muted">{l('Чернетка', 'Черновик', 'Draft')}</span>
                                            )}
                                        </div>
                                        <strong style={{ marginTop: 6 }}>{item.title_uk}</strong>
                                        <span>{item.body_uk.slice(0, 120)}</span>
                                    </div>
                                    <div className="adm-deploy-badges">
                                        <button
                                            type="button"
                                            className="btn outline xs"
                                            onClick={() =>
                                                setForm({
                                                    id: item.id,
                                                    tag: item.tag,
                                                    cover: item.cover,
                                                    title_uk: item.title_uk,
                                                    title_ru: item.title_ru,
                                                    title_en: item.title_en,
                                                    body_uk: item.body_uk,
                                                    body_ru: item.body_ru,
                                                    body_en: item.body_en,
                                                    published: item.published,
                                                    pinned: item.pinned,
                                                })
                                            }
                                        >
                                            {l('Ред.', 'Ред.', 'Edit')}
                                        </button>
                                        <button
                                            type="button"
                                            className="btn danger-outline xs"
                                            onClick={() => removeItem(item.id)}
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
