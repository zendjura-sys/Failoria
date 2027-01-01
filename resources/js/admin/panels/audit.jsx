import { useEffect, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { download, request } from '../../shared/api';
import { Empty, Loading, useAct, useAdmin, useData, when } from '../kit';
import { sections, verb } from '../words';

export default function Audit() {
    const { l, lang, go, can } = useAdmin();
    const [typed, setTyped] = useState('');
    const [q, setQ] = useState('');
    const [action, setAction] = useState('');
    const url = `/audit?q=${encodeURIComponent(q)}&action=${action}`;
    const [data, set, retry] = useData(url);
    const [act, busy] = useAct();
    useEffect(() => {
        const t = setTimeout(() => setQ(typed), 300);
        return () => clearTimeout(t);
    }, [typed]);
    const more = async () => {
        const next = await act(() => request(url + '&before=' + data.logs.at(-1).id));
        if (next) set({ logs: [...data.logs, ...next.logs], end: next.logs.length < 60 });
    };
    return (
        <>
            <header className="title"><h1>{l('Журнал дій', 'Журнал действий', 'Audit log')}</h1>{can('roles') && <button type="button" className="btn" onClick={() => act(() => download('/export/audit', 'failoria-audit.csv'))}><Download size={16} />CSV</button>}</header>
            <div className="filters">
                <label className="search"><Search size={17} /><input type="search" aria-label={l('Пошук у журналі', 'Поиск в журнале', 'Search the log')} placeholder={l('Хто або що', 'Кто или что', 'Who or what')} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
                <select aria-label={l('Розділ', 'Раздел', 'Section')} value={action} onChange={(e) => setAction(e.target.value)}>{sections.map(([k, name]) => <option key={k} value={k && k + '.'}>{l(name)}</option>)}</select>
            </div>
            {!data ? <Loading data={data} retry={retry} /> : !data.logs.length ? <Empty>{l('Записів немає.', 'Записей нет.', 'Nothing here.')}</Empty> : (
                <ul className="lines audit">{data.logs.map((r) => (
                    <li key={r.id}><span><button type="button" className="link" disabled={!r.user_id || !can('users')} onClick={() => go('users/' + r.user_id)}>{r.actor_name}</button> {l(verb(r.action))}{r.target && <>: {r.target}</>}</span><small>{when(r.created_at, lang)}</small></li>
                ))}</ul>
            )}
            {data?.logs.length >= 60 && !data.end && <button type="button" className="btn" disabled={busy} onClick={more}>{l('Показати ще', 'Показать ещё', 'Show more')}</button>}
        </>
    );
}
