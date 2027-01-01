import { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, Newspaper, Pin, Plus, Save, Trash2, Upload } from 'lucide-react';

const pick = (lang) => (uk, ru, en) => [uk, ru, en][lang];

const presetCoverUrls = {
    cover: '/art/cover.webp',
    luntatta: '/art/luntatta.webp',
    guild: '/art/guild.webp',
    tavern: '/art/tavern.webp',
    hall: '/art/hall.webp',
    mountains: '/art/mountains.webp',
    lantern: '/art/lantern.jpg',
};

const resolveCoverUrl = (cover) => {
    if (!cover) return presetCoverUrls.cover;
    if (presetCoverUrls[cover]) return presetCoverUrls[cover];
    if (/^u-[a-f0-9]{16}\.(jpg|png|webp|gif)$/.test(cover)) {
        return '/api/failoria/news/cover/' + cover;
    }
    return presetCoverUrls.cover;
};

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
    const [customCovers, setCustomCovers] = useState([]);
    const [form, setForm] = useState(emptyForm);
    const [saving, setSaving] = useState(false);
    const [uploadingCover, setUploadingCover] = useState(false);
    const [msg, setMsg] = useState('');
    const [err, setErr] = useState('');
    const fileInputRef = useRef(null);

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
                if (Array.isArray(data.custom_covers)) setCustomCovers(data.custom_covers);
            }
        } catch {
            /* ignore */
        }
    }

    useEffect(() => {
        if (user) load();
    }, [user]);

    async function handleCoverUpload(e) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file || uploadingCover) return;
        if (file.size > 5 * 1024 * 1024) {
            setErr(l('Файл завеликий. Максимум — 5 МБ.', 'Файл слишком большой. Максимум — 5 МБ.', 'File is too large. Max 5 MB.'));
            return;
        }
        setUploadingCover(true);
        setMsg('');
        setErr('');
        try {
            const token = await user.getIdToken();
            const body = new FormData();
            body.append('image', file);
            const res = await fetch('/news/cover', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')?.content || '',
                },
                body,
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) throw new Error(data?.message || String(res.status));
            setCustomCovers((prev) => [
                { id: data.cover, url: data.cover_url },
                ...prev.filter((c) => c.id !== data.cover),
            ]);
            setForm((prev) => ({ ...prev, cover: data.cover }));
            setMsg(l('Власну обкладинку завантажено й обрано.', 'Собственная обложка загружена и выбрана.', 'Custom cover uploaded and selected.'));
        } catch (ex) {
            setErr(ex?.message || t.error);
        } finally {
            setUploadingCover(false);
        }
    }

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

    const activeCoverUrl = resolveCoverUrl(form.cover);
    const isCustomSelected = !presetCoverUrls[form.cover];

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

                    <label>
                        {l('Тег / Версія', 'Тег / Версия', 'Tag / Version')}
                        <input
                            value={form.tag}
                            onChange={(e) => setForm({ ...form, tag: e.target.value })}
                            placeholder="Failoria v0.22"
                        />
                    </label>

                    {/* Cover Artwork Picker + Custom Image Upload */}
                    <div className="adm-cover-picker">
                        <div className="adm-cover-picker-head">
                            <span>{l('Обкладинка / Ілюстрація', 'Обложка / Иллюстрация', 'Cover artwork')}</span>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/gif"
                                onChange={handleCoverUpload}
                                hidden
                            />
                            <button
                                type="button"
                                className="btn outline xs"
                                disabled={uploadingCover}
                                onClick={() => fileInputRef.current?.click()}
                            >
                                <Upload size={13} />
                                {uploadingCover
                                    ? l('Завантаження…', 'Загрузка…', 'Uploading…')
                                    : l('Завантажити свою обкладинку', 'Загрузить свою обложку', 'Upload custom cover')}
                            </button>
                        </div>

                        <div className="adm-cover-preview">
                            <img src={activeCoverUrl} alt="" />
                            <div className="adm-cover-preview-meta">
                                <span className={'adm-badge ' + (isCustomSelected ? 'cyan' : 'gold')}>
                                    {isCustomSelected
                                        ? l('Власна обкладинка', 'Своя обложка', 'Custom cover')
                                        : form.cover}
                                </span>
                                <small>{l('JPG, PNG, WebP або GIF · до 5 МБ', 'JPG, PNG, WebP или GIF · до 5 МБ', 'JPG, PNG, WebP or GIF · max 5 MB')}</small>
                            </div>
                        </div>

                        <div className="adm-cover-grid" role="radiogroup" aria-label={l('Вибір обкладинки', 'Выбор обложки', 'Choose cover')}>
                            {customCovers.map((c) => {
                                const selected = form.cover === c.id;
                                return (
                                    <button
                                        type="button"
                                        key={c.id}
                                        role="radio"
                                        aria-checked={selected}
                                        className={'adm-cover-tile ' + (selected ? 'active' : '')}
                                        onClick={() => setForm({ ...form, cover: c.id })}
                                        title={c.id}
                                    >
                                        <img src={c.url} alt="" loading="lazy" />
                                        <span className="adm-cover-tile-tag">{l('Своя', 'Своя', 'Custom')}</span>
                                        {selected && (
                                            <span className="adm-cover-tile-check" aria-hidden="true">
                                                <Check size={12} />
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                            {covers.map((c) => {
                                const selected = form.cover === c;
                                return (
                                    <button
                                        type="button"
                                        key={c}
                                        role="radio"
                                        aria-checked={selected}
                                        className={'adm-cover-tile ' + (selected ? 'active' : '')}
                                        onClick={() => setForm({ ...form, cover: c })}
                                        title={c}
                                    >
                                        <img src={resolveCoverUrl(c)} alt={c} loading="lazy" />
                                        <span className="adm-cover-tile-tag">{c}</span>
                                        {selected && (
                                            <span className="adm-cover-tile-check" aria-hidden="true">
                                                <Check size={12} />
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                            <button
                                type="button"
                                className="adm-cover-tile adm-cover-upload-tile"
                                disabled={uploadingCover}
                                onClick={() => fileInputRef.current?.click()}
                            >
                                <ImagePlus size={18} />
                                <span>{l('Своє фото', 'Своё фото', 'Upload')}</span>
                            </button>
                        </div>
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
                        <button type="submit" className="btn gold sm" disabled={saving || uploadingCover}>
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
                                <div className="adm-toggle-card adm-news-list-row" key={item.id}>
                                    <img
                                        className="adm-news-row-thumb"
                                        src={item.cover_url || resolveCoverUrl(item.cover)}
                                        alt=""
                                        loading="lazy"
                                    />
                                    <div className="adm-news-row-body">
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
