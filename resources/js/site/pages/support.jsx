import { useState } from 'react';
import { api } from '../../shared/api';
import { Banner, Field, Wait, date, explain, useL, useLoad, useSite } from '../core';
import { Prose } from './news';

/** Поки адміністратор не додав свої питання, показуємо ці. */
const basics = [
    [['Як поставити гру на Android?', 'Как поставить игру на Android?', 'How do I install the game on Android?'], ['Відкрийте сторінку «Завантажити», збережіть файл APK і натисніть на нього. Телефон один раз попросить дозволити встановлення з браузера.', 'Откройте страницу «Скачать», сохраните файл APK и нажмите на него. Телефон один раз попросит разрешить установку из браузера.', 'Open the Download page, save the APK and tap it. Your phone will ask once to allow installs from the browser.']],
    [['Чи можна грати без акаунта?', 'Можно ли играть без аккаунта?', 'Can I play without an account?'], ['Так. Акаунт потрібен для модів і збережень у хмарі.', 'Да. Аккаунт нужен для модов и сохранений в облаке.', 'Yes. You need an account for mods and cloud saves.']],
    [['Як перенести прогрес на інший телефон?', 'Как перенести прогресс на другой телефон?', 'How do I move my progress to another phone?'], ['Увійдіть в один акаунт на обох телефонах. Збереження підтягнуться з хмари.', 'Войдите в один аккаунт на обоих телефонах. Сохранения подтянутся из облака.', 'Sign in with the same account on both. Your saves come down from the cloud.']],
    [['Мод не з’явився в грі', 'Мод не появился в игре', 'A mod hasn’t shown up in the game'], ['Перевірте, що в грі той самий акаунт, що й на сайті, і є інтернет. Потім перезапустіть гру.', 'Проверьте, что в игре тот же аккаунт, что и на сайте, и есть интернет. Потом перезапустите игру.', 'Check that the game uses the same account as the site and is online, then restart it.']],
    [['Якими мовами є гра?', 'На каких языках есть игра?', 'Which languages is the game in?'], ['Українська, російська й англійська. Мову можна змінити в налаштуваннях.', 'Украинский, русский и английский. Язык можно сменить в настройках.', 'Ukrainian, Russian and English. You can change it in the settings.']],
];

const topics = (l) => [
    ['game', l('Гра', 'Игра', 'The game')],
    ['account', l('Акаунт', 'Аккаунт', 'My account')],
    ['mods', l('Моди', 'Моды', 'Mods')],
    ['idea', l('Ідея', 'Идея', 'An idea')],
    ['other', l('Інше', 'Другое', 'Something else')],
];

export function Tickets() {
    const l = useL();
    const { lang } = useSite();
    const [list, setList, retry] = useLoad('tickets');
    const [text, setText] = useState({});
    const [note, setNote] = useState('');
    const states = { open: l('Чекає відповіді', 'Ждёт ответа', 'Waiting for a reply'), answered: l('Є відповідь', 'Есть ответ', 'Answered'), closed: l('Закрито', 'Закрыто', 'Closed') };
    const reply = async (e, t) => {
        e.preventDefault();
        try {
            const next = await api('tickets/' + t.id, 'POST', { body: text[t.id] });
            setList(list.map((x) => (x.id === t.id ? next : x)));
            setText({ ...text, [t.id]: '' });
        } catch (x) {
            setNote(l(explain(x)));
        }
    };
    return (
        <section>
            <div className="head"><h2>{l('Мої звернення', 'Мои обращения', 'My messages')}</h2><a className="more" href="/support#write">{l('Написати нове', 'Написать новое', 'Write a new one')}</a></div>
            {note && <p className="note bad" role="alert">{note}</p>}
            <Wait data={list} retry={retry} empty={<p>{l('Ви ще не писали нам.', 'Вы ещё не писали нам.', 'You haven’t written to us yet.')}</p>}>
                {(list || []).map((t, i) => (
                    <details className="ticket" key={t.id} open={i === 0}>
                        <summary><strong>{t.title}</strong><span className={'pill' + (t.status === 'answered' ? ' gold' : '')}>{states[t.status] || t.status}</span></summary>
                        {t.messages.map((m, n) => <div className="msg" data-staff={m.staff || undefined} key={n}><small>{m.staff ? 'Failoria' : m.author} · {date(m.date, lang)}</small><Prose text={m.body} /></div>)}
                        <form onSubmit={(e) => reply(e, t)}><textarea required maxLength={4000} aria-label={l('Ваша відповідь', 'Ваш ответ', 'Your reply')} value={text[t.id] || ''} onChange={(e) => setText({ ...text, [t.id]: e.target.value })} /><button className="btn line sm">{l('Відповісти', 'Ответить', 'Reply')}</button></form>
                    </details>
                ))}
            </Wait>
        </section>
    );
}

export default function Support() {
    const l = useL();
    const { account } = useSite();
    const { user } = account;
    const [site] = useLoad('site');
    const [v, setV] = useState({ topic: 'game', title: '', body: '', email: '', website: '' });
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);
    const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
    const faq = site?.faq?.length ? site.faq.map((f) => [f.title, f.body]) : basics;
    const send = async (e) => {
        e.preventDefault();
        setBusy(true);
        setNote('');
        try {
            await api('tickets', 'POST', { ...v, email: v.email || null });
            setSent(true);
        } catch (x) {
            setNote(l(explain(x)));
        }
        setBusy(false);
    };
    return (
        <>
            <Banner art="roan_house" who="sebas/smile" title={l('Підтримка', 'Поддержка', 'Support')} lead={l('Спершу подивіться питання нижче. Не допомогло — напишіть, відповість людина.', 'Сначала посмотрите вопросы ниже. Не помогло — напишите, ответит человек.', 'Have a look at the questions below first. If that doesn’t help, write to us and a person will answer.')} />
            <div className="wrap page support">
                <section>
                    <h2>{l('Часті питання', 'Частые вопросы', 'Common questions')}</h2>
                    <div className="faq">{faq.map(([q, a]) => <details key={q[0]} name="faq"><summary>{l(q)}</summary><Prose text={l(a)} /></details>)}</div>
                </section>
                <section id="write">
                    <h2>{l('Написати нам', 'Написать нам', 'Write to us')}</h2>
                    {sent ? <div className="blank"><p>{l('Лист у нас. Відповідь прийде на пошту', 'Письмо у нас. Ответ придёт на почту', 'We’ve got it. The reply will come by email')}{user ? l(' й у ваш акаунт.', ' и в ваш аккаунт.', ' and to your account.') : '.'}</p>{user && <a className="btn line" href="/account#tickets">{l('Мої звернення', 'Мои обращения', 'My messages')}</a>}</div> : (
                        <form onSubmit={send}>
                            <Field label={l('Про що', 'О чём', 'About')}><select value={v.topic} onChange={set('topic')}>{topics(l).map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select></Field>
                            <Field label={l('Коротко', 'Коротко', 'In short')}><input required minLength={3} maxLength={140} value={v.title} onChange={set('title')} /></Field>
                            <Field label={l('Що сталося', 'Что случилось', 'What happened')} hint={l('Якщо це помилка: що робили, який телефон, яка версія гри.', 'Если это ошибка: что делали, какой телефон, какая версия игры.', 'If it’s a bug: what you were doing, which phone, which game version.')}><textarea required minLength={10} maxLength={4000} rows={6} value={v.body} onChange={set('body')} /></Field>
                            {!user?.email && <Field label={l('Пошта для відповіді', 'Почта для ответа', 'Email for the reply')}><input type="email" required maxLength={160} autoComplete="email" value={v.email} onChange={set('email')} /></Field>}
                            <input className="trap" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={v.website} onChange={set('website')} />
                            {note && <p className="note bad" role="alert">{note}</p>}
                            <button className="btn main" disabled={busy}>{l('Надіслати', 'Отправить', 'Send')}</button>
                        </form>
                    )}
                </section>
            </div>
        </>
    );
}
