import { useEffect, useRef, useState } from 'react';
import { Check, Copy, RefreshCw, RotateCcw, Rocket } from 'lucide-react';
import { request } from '../../shared/api';
import { Dialog, Field, Loading, Tag, useAct, useAdmin, useData, when } from '../kit';

const steps = [['Копія бази', 'Копия базы', 'Backup'], ['Збірка', 'Сборка', 'Build'], ['Заміна файлів', 'Замена файлов', 'Swap'], ['Перевірка', 'Проверка', 'Check']];

export default function Update() {
    const { l, lang, say, user } = useAdmin();
    const [info, set, retry] = useData('/update');
    const [act, busy] = useAct();
    const [ask, setAsk] = useState('');
    const [password, setPassword] = useState('');
    const log = useRef(null);
    const running = Boolean(info?.busy);
    useEffect(() => {
        if (!running) return;
        // Під час заміни файлів сервер на мить замовкає — просто питаємо далі.
        const timer = setInterval(async () => {
            const next = await request('/update/status').catch(() => null);
            if (!next) return;
            set((old) => ({ ...old, ...next }));
            if (!next.busy) retry();
        }, 2500);
        return () => clearInterval(timer);
    }, [running]);
    useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [info?.log]);
    if (!info) return <Loading data={info} retry={retry} />;
    const command = `sudo bash /var/www/failoria/deploy/update/install.sh ${user.id} ${info.branch}`;
    const start = async (e) => {
        e.preventDefault();
        const next = await act(() => request('/update', 'POST', { action: ask, password }), l('Почали. Хід видно нижче', 'Начали. Ход виден ниже', 'Started. Follow it below'));
        setPassword('');
        if (next) { set({ ...info, ...next }); setAsk(''); }
    };
    return (
        <>
            <header className="title"><h1>{l('Оновлення сайту', 'Обновление сайта', 'Site update')}</h1>
                <button type="button" className="btn" disabled={busy} onClick={async () => { const next = await act(() => request('/update?fresh=1')); if (next) set(next); }}><RefreshCw size={16} />{l('Перевірити нове', 'Проверить новое', 'Check for changes')}</button></header>
            <section className="card">
                <dl className="facts">
                    <dt>{l('Зараз стоїть', 'Сейчас стоит', 'Running now')}</dt><dd>{info.current || l('ще невідомо', 'ещё неизвестно', 'unknown yet')}</dd>
                    <dt>{l('Звідки беремо', 'Откуда берём', 'Source')}</dt><dd>{info.repo}, {info.branch}</dd>
                    <dt>{l('Останній запуск', 'Последний запуск', 'Last run')}</dt><dd>{info.last ? <Tag tone={info.last.state === 'failed' ? 'red' : ''}>{info.last.state === 'failed' ? l('не вийшло', 'не вышло', 'failed') : info.last.state === 'done' ? l('готово', 'готово', 'done') : l('триває', 'идёт', 'running')}</Tag> : '—'}</dd>
                </dl>
                {!info.ready ? (
                    <div className="setup">
                        <p>{l('Кнопка запрацює після одного налаштування на сервері. Виконайте там цю команду:', 'Кнопка заработает после одной настройки на сервере. Выполните там эту команду:', 'One-time setup is needed. Run this on the server:')}</p>
                        <code>{command}</code>
                        <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(command).then(() => say(l('Скопійовано', 'Скопировано', 'Copied')))}><Copy size={16} />{l('Копіювати', 'Копировать', 'Copy')}</button>
                    </div>
                ) : !info.owner ? <p className="note">{l('Оновлює сайт лише власник сервера.', 'Обновляет сайт только владелец сервера.', 'Only the server owner can update the site.')}</p> : (
                    <div className="row">
                        <button type="button" className="btn main" disabled={running} onClick={() => setAsk('update')}><Rocket size={16} />{l('Оновити сайт', 'Обновить сайт', 'Update the site')}</button>
                        <button type="button" className="btn" disabled={running} onClick={() => setAsk('rollback')}><RotateCcw size={16} />{l('Повернути минулу версію', 'Вернуть прошлую версию', 'Roll back')}</button>
                    </div>
                )}
                {(running || info.last) && <ol className="steps">{steps.map((name, i) => <li key={name[1]} className={info.step > i ? 'done' : running && info.step === i ? 'now' : ''}>{info.step > i ? <Check size={16} /> : <b>{i + 1}</b>}{l(name)}</li>)}</ol>}
                {info.log && <pre className="log" ref={log} tabIndex={0}>{info.log}</pre>}
            </section>
            {info.news?.length > 0 && <section className="card"><h2>{l(`Нове, ще не на сайті: ${info.news.length}`, `Новое, ещё не на сайте: ${info.news.length}`, `Not on the site yet: ${info.news.length}`)}</h2><ul className="lines">{info.news.map((c) => <li key={c.sha}><span>{c.message}</span><small>{c.sha} · {when(c.date, lang)}</small></li>)}</ul></section>}
            {info.news?.length === 0 && <p className="note">{l('На сайті найновіша версія.', 'На сайте самая новая версия.', 'The site is up to date.')}</p>}
            {info.history.length > 0 && <section className="card"><h2>{l('Історія', 'История', 'History')}</h2><ul className="lines">{info.history.slice(0, 15).map((h, i) => <li key={i}><span>{h.action === 'rollback' ? l('Повернення', 'Возврат', 'Rollback') : l('Оновлення', 'Обновление', 'Update')} {h.to || ''}</span><small>{h.state === 'failed' ? l('не вийшло', 'не вышло', 'failed') : l('готово', 'готово', 'done')}{h.finished_at && ' · ' + when(h.finished_at, lang)}</small></li>)}</ul></section>}
            <Dialog open={Boolean(ask)} onClose={() => setAsk('')} title={ask === 'rollback' ? l('Повернути минулу версію?', 'Вернуть прошлую версию?', 'Roll back?') : l('Оновити сайт?', 'Обновить сайт?', 'Update the site?')}>
                <form className="form" onSubmit={start}>
                    <p>{l('Сайт закриється на кілька секунд. Спершу зробимо копію бази.', 'Сайт закроется на несколько секунд. Сначала сделаем копию базы.', 'The site closes for a few seconds. The database is backed up first.')}</p>
                    <Field label={l('Ваш пароль', 'Ваш пароль', 'Your password')}><input type="password" required autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
                    <button className={'btn ' + (ask === 'rollback' ? 'danger' : 'main')} disabled={busy}>{ask === 'rollback' ? l('Повернути', 'Вернуть', 'Roll back') : l('Оновити', 'Обновить', 'Update')}</button>
                </form>
            </Dialog>
        </>
    );
}
