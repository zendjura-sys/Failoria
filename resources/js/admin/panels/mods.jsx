import { useState } from 'react';
import { ExternalLink, Eye, EyeOff, Search, Star } from 'lucide-react';
import { request } from '../../shared/api';
import { Stars } from '../../site/core';
import { Empty, Loading, Switch, Tabs, Tag, siteUrl, size, useAct, useAdmin, useData, when } from '../kit';
import { reasons } from '../words';

const link = (slug) => siteUrl('/mods/' + slug);

export default function Mods() {
    const { l, lang, overview, reload } = useAdmin();
    const [act, busy] = useAct();
    const [q, setQ] = useState('');
    const [show, setShow] = useState('all');
    const mods = (overview?.mods || []).filter((m) => (show === 'all' || (show === 'hidden' ? !m.listed : m.featured)) && (m.name + m.author + m.slug).toLowerCase().includes(q.toLowerCase()));
    const change = async (path, method, data, done) => (await act(() => request(path, method, data), done)) && reload();
    return (
        <>
            <header className="title"><h1>{l('Моди', 'Моды', 'Mods')}</h1></header>
            <div className="filters">
                <label className="search"><Search size={17} /><input type="search" aria-label={l('Пошук модів', 'Поиск модов', 'Search mods')} placeholder={l('Назва або автор', 'Название или автор', 'Name or author')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
                <Tabs label={l('Показати', 'Показать', 'Show')} value={show} onChange={setShow} items={[['all', l('Усі', 'Все', 'All')], ['featured', l('Вибір редакції', 'Выбор редакции', 'Featured')], ['hidden', l('Приховані', 'Скрытые', 'Hidden')]]} />
            </div>
            {!overview ? <Loading /> : !mods.length ? <Empty>{l('Модів тут немає.', 'Модов здесь нет.', 'No mods here.')}</Empty> : (
                <div className="table"><table>
                    <thead><tr><th>{l('Мод', 'Мод', 'Mod')}</th><th>{l('Автор', 'Автор', 'Author')}</th><th className="num">{l('Гравців', 'Игроков', 'Players')}</th><th className="num">{l('Розмір', 'Размер', 'Size')}</th><th>{l('Оновлено', 'Обновлён', 'Updated')}</th><th>{l('Дії', 'Действия', 'Actions')}</th></tr></thead>
                    <tbody>{mods.map((m) => (
                        <tr key={m.slug} className={m.listed ? '' : 'dim'}>
                            <td><a href={link(m.slug)} target="_blank" rel="noreferrer"><strong>{m.name}</strong> <ExternalLink size={13} /></a><small>{m.slug} · v{m.version}</small></td>
                            <td>{m.author}</td><td className="num">{m.installs}</td><td className="num">{size(m.bytes)}</td><td>{when(m.updated_at, lang, false)}</td>
                            <td><div className="row tight">
                                <button type="button" className={'icon' + (m.featured ? ' on' : '')} aria-pressed={m.featured} disabled={busy} title={l('Вибір редакції', 'Выбор редакции', 'Featured')} aria-label={l('Вибір редакції: ', 'Выбор редакции: ', 'Featured: ') + m.name}
                                    onClick={() => change(`/mods/${m.slug}/feature`, 'PUT', { featured: !m.featured }, m.featured ? l('Прибрано з вибору редакції', 'Убрано из выбора редакции', 'Removed from featured') : l('Додано у вибір редакції', 'Добавлено в выбор редакции', 'Featured'))}><Star size={17} /></button>
                                <button type="button" className="icon" disabled={busy} title={m.listed ? l('Приховати', 'Скрыть', 'Hide') : l('Показати', 'Показать', 'Show')} aria-label={(m.listed ? l('Приховати ', 'Скрыть ', 'Hide ') : l('Показати ', 'Показать ', 'Show ')) + m.name}
                                    onClick={() => change(`/mods/${m.slug}/toggle`, 'POST', null, m.listed ? l('Мод приховано', 'Мод скрыт', 'Mod hidden') : l('Мод знову в каталозі', 'Мод снова в каталоге', 'Mod is back in the catalogue'))}>{m.listed ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                            </div></td>
                        </tr>
                    ))}</tbody>
                </table></div>
            )}
        </>
    );
}

export function Moderation() {
    const { l, lang, go, can, reload } = useAdmin();
    const [data, set, retry] = useData('/moderation');
    const [act, busy] = useAct();
    const [tab, setTab] = useState('reports');
    const [all, setAll] = useState(false);
    if (!data) return <Loading data={data} retry={retry} />;
    const put = async (path, body, done) => {
        const next = await act(() => request(path, 'PUT', body), done);
        if (next) {
            set(next);
            reload();
        }
    };
    const open = data.reports.filter((r) => r.status === 'open');
    const reports = all ? data.reports : open;
    const hide = (v, hidden) => put('/reviews/' + v.id, { hidden }, hidden ? l('Відгук приховано', 'Отзыв скрыт', 'Review hidden') : l('Відгук повернуто', 'Отзыв возвращён', 'Review restored'));
    return (
        <>
            <header className="title"><h1>{l('Скарги й відгуки', 'Жалобы и отзывы', 'Reports and reviews')}</h1></header>
            <div className="filters">
                <Tabs label={l('Розділ', 'Раздел', 'Section')} value={tab} onChange={setTab} items={[['reports', l('Скарги', 'Жалобы', 'Reports'), open.length], ['reviews', l('Відгуки', 'Отзывы', 'Reviews')]]} />
                {tab === 'reports' && <Switch label={l('Показати закриті', 'Показать закрытые', 'Show closed')} checked={all} onChange={setAll} />}
            </div>
            {tab === 'reports' ? (!reports.length ? <Empty>{l('Скарг немає. Усе тихо.', 'Жалоб нет. Всё спокойно.', 'No reports. All quiet.')}</Empty> : (
                <ul className="feed">{reports.map((r) => (
                    <li key={r.id}>
                        <div>
                            <p><Tag tone="gold">{l(reasons[r.reason] || reasons.other)}</Tag> <a href={link(r.kind === 'review' ? r.review?.slug || '' : r.target)} target="_blank" rel="noreferrer">{r.kind === 'review' ? l('відгук до мода ', 'отзыв к моду ', 'review of ') + (r.review?.slug || '') : l('мод ', 'мод ', 'mod ') + r.target}</a></p>
                            {r.review && <blockquote>{r.review.body}</blockquote>}
                            {r.body && <p>{r.body}</p>}
                            <small>{r.author || l('гість', 'гость', 'guest')} · {when(r.date, lang)}{r.status !== 'open' && ' · ' + (r.status === 'done' ? l('вирішено', 'решено', 'resolved') : l('відхилено', 'отклонено', 'rejected'))}</small>
                        </div>
                        {r.status === 'open' ? (
                            <div className="row">
                                {r.review && <button type="button" className="btn danger" disabled={busy} onClick={() => hide(r.review, true)}>{l('Сховати відгук', 'Скрыть отзыв', 'Hide the review')}</button>}
                                <button type="button" className="btn" disabled={busy} onClick={() => put('/reports/' + r.id, { status: 'done' }, l('Скаргу закрито', 'Жалоба закрыта', 'Report resolved'))}>{l('Вирішено', 'Решено', 'Resolve')}</button>
                                <button type="button" className="btn" disabled={busy} onClick={() => put('/reports/' + r.id, { status: 'rejected' }, l('Скаргу відхилено', 'Жалоба отклонена', 'Report rejected'))}>{l('Відхилити', 'Отклонить', 'Reject')}</button>
                            </div>
                        ) : <button type="button" className="btn" disabled={busy} onClick={() => put('/reports/' + r.id, { status: 'open' })}>{l('Повернути', 'Вернуть', 'Reopen')}</button>}
                    </li>
                ))}</ul>
            )) : !data.reviews.length ? <Empty>{l('Відгуків ще немає.', 'Отзывов ещё нет.', 'No reviews yet.')}</Empty> : (
                <ul className="feed">{data.reviews.map((v) => (
                    <li key={v.id} className={v.hidden ? 'dim' : ''}>
                        <div>
                            <p><Stars value={v.stars} /> <a href={link(v.slug)} target="_blank" rel="noreferrer">{v.slug}</a></p>
                            {v.body && <p>{v.body}</p>}
                            <small><button type="button" className="link" disabled={!can('users')} onClick={() => go('users/' + v.user_id)}>{v.author}</button> · {when(v.date, lang)}</small>
                        </div>
                        <button type="button" className="btn" disabled={busy} onClick={() => hide(v, !v.hidden)}>{v.hidden ? l('Повернути', 'Вернуть', 'Restore') : l('Сховати', 'Скрыть', 'Hide')}</button>
                    </li>
                ))}</ul>
            )}
        </>
    );
}
