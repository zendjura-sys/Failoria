import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { request } from '../../shared/api';
import { Empty, Field, Loading, Tabs, Tag, useAct, useAdmin, useData, when } from '../kit';
import { topics } from '../words';

const states = { open: ['Чекає відповіді', 'Ждёт ответа', 'Waiting'], answered: ['Відповіли', 'Ответили', 'Answered'], closed: ['Закрито', 'Закрыто', 'Closed'] };

export default function Support({ arg }) {
    const { l, lang, go, can, reload } = useAdmin();
    const [list, set, retry] = useData('/tickets');
    const [act, busy] = useAct();
    const [status, setStatus] = useState('');
    const [body, setBody] = useState('');
    if (!list) return <Loading data={list} retry={retry} />;
    const shown = list.filter((t) => !status || t.status === status);
    const ticket = list.find((t) => String(t.id) === arg);
    const send = async (data, done) => {
        const result = await act(() => request('/tickets/' + ticket.id, 'PUT', data), done);
        if (!result) return;
        set(result.tickets);
        setBody('');
        reload();
    };
    return (
        <>
            <header className="title"><h1>{l('Звернення', 'Обращения', 'Support requests')}</h1></header>
            <div className={'inbox' + (ticket ? ' reading' : '')}>
                <div className="inbox-list">
                    <Tabs label={l('Стан', 'Статус', 'Status')} value={status} onChange={setStatus} items={[['', l('Усі', 'Все', 'All')], ['open', l('Чекають', 'Ждут', 'Waiting'), list.filter((t) => t.status === 'open').length], ['closed', l('Закриті', 'Закрытые', 'Closed')]]} />
                    {!shown.length ? <Empty>{l('Порожньо. Нові листи з’являться тут.', 'Пусто. Новые письма появятся здесь.', 'Nothing here. New requests will show up.')}</Empty> : (
                        <ul>{shown.map((t) => (
                            <li key={t.id}><button type="button" aria-current={ticket?.id === t.id || undefined} onClick={() => { setBody(''); go('support/' + t.id); }}>
                                <strong>{t.title}</strong><small>{t.author || t.email || l('гість', 'гость', 'guest')} · {l(topics[t.topic] || topics.other)} · {when(t.updated_at, lang)}</small>
                                {t.status === 'open' && <i aria-label={l(states.open)} />}
                            </button></li>
                        ))}</ul>
                    )}
                </div>
                {ticket ? (
                    <article className="inbox-read card">
                        <button type="button" className="link back" onClick={() => go('support')}><ArrowLeft size={16} />{l('До списку', 'К списку', 'Back to list')}</button>
                        <header>
                            <h2>{ticket.title}</h2>
                            <p><Tag tone={ticket.status === 'open' ? 'gold' : ''}>{l(states[ticket.status])}</Tag> {ticket.user_id && can('users') ? <button type="button" className="link" onClick={() => go('users/' + ticket.user_id)}>{ticket.author}</button> : ticket.author} {ticket.email && <small>{ticket.email}</small>}</p>
                        </header>
                        <ol className="talk">{ticket.messages.map((m, i) => <li key={i} className={m.staff ? 'ours' : ''}><small>{m.author || l('Гість', 'Гость', 'Guest')} · {when(m.date, lang)}</small><p>{m.body}</p></li>)}</ol>
                        <form onSubmit={(e) => { e.preventDefault(); send({ body }, ticket.email ? l('Відповідь надіслано', 'Ответ отправлен', 'Reply sent') : l('Відповідь додано в акаунт гравця', 'Ответ добавлен в аккаунт игрока', 'Reply added to the player’s account')); }}>
                            <Field label={l('Відповідь', 'Ответ', 'Reply')}><textarea rows={5} required maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
                            <div className="row">
                                <button className="btn main" disabled={busy || !body.trim()}>{l('Надіслати', 'Отправить', 'Send')}</button>
                                {ticket.status === 'closed'
                                    ? <button type="button" className="btn" disabled={busy} onClick={() => send({ status: 'open' }, l('Відкрито знову', 'Открыто снова', 'Reopened'))}>{l('Відкрити знову', 'Открыть снова', 'Reopen')}</button>
                                    : <button type="button" className="btn" disabled={busy} onClick={() => send({ status: 'closed' }, l('Закрито', 'Закрыто', 'Closed'))}>{l('Закрити звернення', 'Закрыть обращение', 'Close the request')}</button>}
                            </div>
                        </form>
                    </article>
                ) : <p className="inbox-read empty">{l('Оберіть звернення зі списку.', 'Выберите обращение из списка.', 'Pick a request from the list.')}</p>}
            </div>
        </>
    );
}
