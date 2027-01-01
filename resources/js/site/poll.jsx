import { useState } from 'react';
import { api } from '../shared/api';
import { explain, useL, useSite } from './core';

export function Poll({ poll, onChange }) {
    const l = useL();
    const { account } = useSite();
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState('');
    const total = poll.results.reduce((a, b) => a + b, 0);
    const voted = poll.mine !== null;
    const vote = async (option) => {
        if (!account.user) return location.assign('/account');
        setBusy(true);
        setNote('');
        try {
            onChange(await api('vote/poll/' + poll.id, 'PUT', { option }));
        } catch (e) {
            setNote(l(explain(e)));
        }
        setBusy(false);
        return undefined;
    };
    return (
        <div className="poll">
            <h3>{l(poll.title)}</h3>
            {poll.options.map((o, i) => (
                <button type="button" key={i} disabled={busy} aria-pressed={poll.mine === i} onClick={() => vote(i)} style={{ '--p': voted && total ? poll.results[i] / total : 0 }}>
                    <span>{l(o)}</span>
                    {voted && <em>{Math.round((poll.results[i] / Math.max(1, total)) * 100)}%</em>}
                </button>
            ))}
            <small role="status">{note || (voted ? l(`Голосів: ${total}. Вибір можна змінити.`, `Голосов: ${total}. Выбор можно изменить.`, `${total} votes. You can change yours.`) : account.user ? l('Підсумок побачите після голосу.', 'Итог увидите после голоса.', 'You’ll see the result after voting.') : l('Щоб проголосувати, увійдіть.', 'Чтобы проголосовать, войдите.', 'Sign in to vote.'))}</small>
        </div>
    );
}
