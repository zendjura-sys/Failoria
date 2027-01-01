import { useState } from 'react';
import { request } from '../../shared/api';
import { Dialog, Empty, Field, Loading, Tabs, Tag, useAct, useAdmin, useData, when } from '../kit';
import { SettingsForm } from './settings';

const groups = { subscribed: ['Хто підписався', 'Кто подписался', 'Subscribers'], all_email: ['Усі з поштою', 'Все с почтой', 'Everyone with email'], staff: ['Команда', 'Команда', 'The team'] };

export default function Mail() {
    const { l, lang } = useAdmin();
    const [data, , retry] = useData('/mail');
    const [act, busy] = useAct();
    const [tab, setTab] = useState('write');
    const [v, set] = useState({ subject: '', body: '', audience: 'subscribed' });
    const [to, setTo] = useState('');
    const [sure, ask] = useState(false);
    if (!data) return <Loading data={data} retry={retry} />;
    const count = data.counts[v.audience];
    const off = !data.settings?.diagnostics?.mail_configured;
    const send = async () => {
        ask(false);
        const r = await act(() => request('/mail/broadcast', 'POST', v), l('Розсилку надіслано', 'Рассылка отправлена', 'Mailing sent'));
        if (r) { set({ ...v, subject: '', body: '' }); retry(); setTab('history'); }
    };
    return (
        <>
            <header className="title"><h1>{l('Розсилки', 'Рассылки', 'Mailing')}</h1></header>
            <div className="filters"><Tabs label={l('Розділ', 'Раздел', 'Section')} value={tab} onChange={setTab} items={[['write', l('Написати', 'Написать', 'Write')], ['history', l('Надіслані', 'Отправленные', 'Sent')], ['server', l('Поштовий сервер', 'Почтовый сервер', 'Mail server')]]} /></div>
            {off && tab === 'write' && <p className="warning">{l('Пошту ще не налаштовано: листи лише записуються в журнал. Заповніть «Поштовий сервер».', 'Почта ещё не настроена: письма только записываются в журнал. Заполните «Почтовый сервер».', 'Mail is not set up: letters are only logged. Fill in “Mail server”.')}</p>}
            {tab === 'write' && (
                <form className="card form" onSubmit={(e) => { e.preventDefault(); ask(true); }}>
                    <Field label={l('Кому', 'Кому', 'To')}><select value={v.audience} onChange={(e) => set({ ...v, audience: e.target.value })}>{Object.keys(groups).map((g) => <option key={g} value={g}>{l(groups[g])}: {data.counts[g]}</option>)}</select></Field>
                    <Field label={l('Тема', 'Тема', 'Subject')}><input required minLength={3} maxLength={200} value={v.subject} onChange={(e) => set({ ...v, subject: e.target.value })} /></Field>
                    <Field label={l('Лист', 'Письмо', 'Letter')}><textarea required minLength={5} maxLength={10000} rows={12} value={v.body} onChange={(e) => set({ ...v, body: e.target.value })} /></Field>
                    <button className="btn main" disabled={busy || !count}>{l(`Надіслати: ${count}`, `Отправить: ${count}`, `Send to ${count}`)}</button>
                </form>
            )}
            {tab === 'history' && (!data.history.length ? <Empty>{l('Розсилок ще не було.', 'Рассылок ещё не было.', 'Nothing sent yet.')}</Empty> : (
                <div className="table"><table><thead><tr><th>{l('Тема', 'Тема', 'Subject')}</th><th>{l('Кому', 'Кому', 'To')}</th><th className="num">{l('Надіслано', 'Отправлено', 'Sent')}</th><th className="num">{l('Не дійшло', 'Не дошло', 'Failed')}</th><th>{l('Коли', 'Когда', 'When')}</th></tr></thead>
                    <tbody>{data.history.map((b) => <tr key={b.id}><td><strong>{b.subject}</strong>{b.error_summary && <small>{b.error_summary}</small>}</td><td>{l(groups[b.audience] || groups.all_email)}</td><td className="num">{b.sent_count}</td><td className="num">{b.failed_count ? <Tag tone="red">{b.failed_count}</Tag> : '—'}</td><td>{when(b.sent_at, lang)}</td></tr>)}</tbody></table></div>
            ))}
            {tab === 'server' && (
                <>
                    <SettingsForm group="mail" />
                    <form className="card form" onSubmit={(e) => { e.preventDefault(); act(() => request('/mail/test', 'POST', { to }), l('Пробний лист надіслано', 'Пробное письмо отправлено', 'Test email sent')); }}>
                        <h2>{l('Перевірити пошту', 'Проверить почту', 'Test it')}</h2>
                        <Field label={l('Надіслати пробний лист на', 'Отправить пробное письмо на', 'Send a test email to')}><input type="email" required value={to} onChange={(e) => setTo(e.target.value)} /></Field>
                        <button className="btn" disabled={busy}>{l('Надіслати пробний', 'Отправить пробное', 'Send test')}</button>
                    </form>
                </>
            )}
            <Dialog open={sure} onClose={() => ask(false)} title={l('Надіслати розсилку?', 'Отправить рассылку?', 'Send this mailing?')}>
                <p>«{v.subject}». {l(`Отримають: ${count}. Скасувати після надсилання не можна.`, `Получат: ${count}. Отменить после отправки нельзя.`, `Recipients: ${count}. This cannot be undone.`)}</p>
                <div className="row"><button type="button" className="btn main" disabled={busy} onClick={send}>{l('Надіслати', 'Отправить', 'Send')}</button><button type="button" className="btn" onClick={() => ask(false)}>{l('Ще подумаю', 'Ещё подумаю', 'Not yet')}</button></div>
            </Dialog>
        </>
    );
}
