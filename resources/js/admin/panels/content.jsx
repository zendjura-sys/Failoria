import { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { request } from '../../shared/api';
import { Dialog, Empty, Field, Loading, Switch, Tabs, Tag, Tri, useAct, useAdmin, useData } from '../kit';

const states = { doing: ['Робимо зараз', 'Делаем сейчас', 'In progress'], planned: ['Далі в черзі', 'Дальше в очереди', 'Next up'], done: ['Готово', 'Готово', 'Done'] };
const blank = () => ['', '', ''];

function Editor({ type, item, onSave, busy, onDelete }) {
    const { l } = useAdmin();
    const [v, set] = useState(item);
    const [sure, ask] = useState(false);
    const data = (part) => set({ ...v, data: { ...v.data, ...part } });
    const voted = Object.keys(v.votes || {}).length > 0;
    return (
        <form className="form" onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
            <Tri required label={type === 'roadmap' ? l('Що робимо', 'Что делаем', 'What we are doing') : l('Питання', 'Вопрос', 'Question')} value={v.data.title} max={type === 'roadmap' ? 160 : 200} onChange={(title) => data({ title })} />
            {type !== 'poll' && <Tri required rows={type === 'faq' ? 6 : 3} label={type === 'faq' ? l('Відповідь', 'Ответ', 'Answer') : l('Опис', 'Описание', 'Description')} value={v.data.body} max={type === 'faq' ? 4000 : 1000} onChange={(body) => data({ body })} />}
            {type === 'roadmap' && (
                <div className="pair">
                    <Field label={l('Стан', 'Статус', 'Status')}><select value={v.data.status} onChange={(e) => data({ status: e.target.value })}>{Object.keys(states).map((k) => <option key={k} value={k}>{l(states[k])}</option>)}</select></Field>
                    <Field label={l('Коли', 'Когда', 'When')} hint={l('Можна лишити порожнім', 'Можно оставить пустым', 'Optional')}><input maxLength={40} value={v.data.when || ''} onChange={(e) => data({ when: e.target.value })} /></Field>
                </div>
            )}
            {type === 'poll' && (
                <>
                    {v.data.options.map((option, i) => (
                        <div className="option" key={i}>
                            <Tri required label={l(`Варіант ${i + 1}`, `Вариант ${i + 1}`, `Option ${i + 1}`)} value={option} max={120} onChange={(x) => data({ options: v.data.options.map((o, n) => (n === i ? x : o)) })} />
                            {v.data.options.length > 2 && !voted && <button type="button" className="icon" aria-label={l('Прибрати варіант', 'Убрать вариант', 'Remove option')} onClick={() => data({ options: v.data.options.filter((_, n) => n !== i) })}><X size={16} /></button>}
                        </div>
                    ))}
                    {v.data.options.length < 8 && <button type="button" className="btn" onClick={() => data({ options: [...v.data.options, blank()] })}><Plus size={16} />{l('Додати варіант', 'Добавить вариант', 'Add option')}</button>}
                    <Field label={l('Голосувати до', 'Голосовать до', 'Voting ends')} hint={l('Порожньо — без кінця', 'Пусто — без конца', 'Leave empty for no end date')}><input type="date" value={v.data.ends_at || ''} onChange={(e) => data({ ends_at: e.target.value || null })} /></Field>
                </>
            )}
            <div className="pair">
                <Field label={l('Порядок', 'Порядок', 'Order')} hint={l('Менше число — вище', 'Меньше число — выше', 'Lower goes first')}><input type="number" min={0} max={999} value={v.sort} onChange={(e) => set({ ...v, sort: Number(e.target.value) })} /></Field>
                <Switch label={l('Показувати на сайті', 'Показывать на сайте', 'Show on the site')} checked={v.published} onChange={(published) => set({ ...v, published })} />
            </div>
            <footer className="row">
                <button className="btn main" disabled={busy}>{l('Зберегти', 'Сохранить', 'Save')}</button>
                {v.id && (sure
                    ? <button type="button" className="btn danger" disabled={busy} onClick={onDelete}>{voted ? l('Так, видалити разом із голосами', 'Да, удалить вместе с голосами', 'Delete with all votes') : l('Так, видалити', 'Да, удалить', 'Delete for good')}</button>
                    : <button type="button" className="btn" onClick={() => ask(true)}><Trash2 size={16} />{l('Видалити', 'Удалить', 'Delete')}</button>)}
            </footer>
        </form>
    );
}

export default function Content({ arg }) {
    const { l, go } = useAdmin();
    const type = ['faq', 'roadmap', 'poll'].includes(arg) ? arg : 'faq';
    const [list, set, retry] = useData('/content/' + type);
    const [act, busy] = useAct();
    const [item, edit] = useState(null);
    const fresh = () => edit({ published: true, sort: list.length, data: { title: blank(), body: type === 'poll' ? undefined : blank(), ...(type === 'roadmap' && { status: 'planned', when: '' }), ...(type === 'poll' && { options: [blank(), blank()], ends_at: null }) } });
    const run = async (fn, done) => {
        const next = await act(fn, done);
        if (!next) return;
        set(next);
        edit(null);
    };
    return (
        <>
            <header className="title"><h1>{l('Тексти сайту', 'Тексты сайта', 'Site texts')}</h1><button type="button" className="btn main" disabled={!list} onClick={fresh}><Plus size={16} />{l('Додати', 'Добавить', 'Add')}</button></header>
            <div className="filters"><Tabs label={l('Розділ', 'Раздел', 'Section')} value={type} onChange={(t) => go('content/' + t)} items={[['faq', l('Часті питання', 'Частые вопросы', 'FAQ')], ['roadmap', l('Плани', 'Планы', 'Roadmap')], ['poll', l('Голосування', 'Голосования', 'Polls')]]} /></div>
            {!list ? <Loading data={list} retry={retry} /> : !list.length ? (
                <Empty>{{
                    faq: l('Зараз на сайті стоять готові відповіді. Додайте свою, і сайт покаже ваші.', 'Сейчас на сайте стоят готовые ответы. Добавьте свой, и сайт покажет ваши.', 'The site shows built-in answers. Add one and yours will be used.'),
                    roadmap: l('Планів ще немає. Гравцям цікаво, над чим ви працюєте.', 'Планов ещё нет. Игрокам интересно, над чем вы работаете.', 'No plans yet. Players like to know what is coming.'),
                    poll: l('Голосувань ще немає. Запитайте гравців про щось просте.', 'Голосований ещё нет. Спросите игроков о чём-нибудь простом.', 'No polls yet. Ask players something simple.'),
                }[type]}</Empty>
            ) : (
                <ul className="feed">{list.map((x) => {
                    const sum = Object.values(x.votes).reduce((a, b) => a + b, 0);
                    return (
                        <li key={x.id} className={x.published ? '' : 'dim'}>
                            <div>
                                <p><strong>{l(x.data.title)}</strong> {x.data.status && <Tag tone={x.data.status === 'doing' ? 'blue' : ''}>{l(states[x.data.status])}</Tag>} {!x.published && <Tag>{l('приховано', 'скрыто', 'hidden')}</Tag>}</p>
                                {x.data.body && <p className="clip">{l(x.data.body)}</p>}
                                {x.data.options && <ul className="bars">{x.data.options.map((o, i) => <li key={i}><span>{l(o)}</span><b>{x.votes[i] || 0}</b><i><u style={{ width: ((x.votes[i] || 0) / (sum || 1)) * 100 + '%' }} /></i></li>)}</ul>}
                            </div>
                            <button type="button" className="btn" onClick={() => edit(x)}><Pencil size={16} />{l('Змінити', 'Изменить', 'Edit')}</button>
                        </li>
                    );
                })}</ul>
            )}
            <Dialog wide open={Boolean(item)} onClose={() => edit(null)} title={item?.id ? l('Змінити', 'Изменить', 'Edit') : l('Додати', 'Добавить', 'Add')}>
                {item && <Editor type={type} item={item} busy={busy} onSave={(v) => run(() => request(`/content/${type}${v.id ? '/' + v.id : ''}`, v.id ? 'PUT' : 'POST', { data: v.data, published: v.published, sort: v.sort }), l('Збережено', 'Сохранено', 'Saved'))}
                    onDelete={() => run(() => request(`/content/${type}/${item.id}`, 'DELETE'), l('Видалено', 'Удалено', 'Deleted'))} />}
            </Dialog>
        </>
    );
}
