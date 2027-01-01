import { useState } from 'react';
import { Check, Download, LogOut, RotateCcw, Trash2 } from 'lucide-react';
import { api, download, portal } from '../../shared/api';
import { Dialog, Face, Field, Tabs, Wait, bg, cast, date, explain, pose, useL, useLoad, useSite } from '../core';
import { ModCard } from './mods';
import { Tickets } from './support';

const discordOn = portal.discord_enabled === true;
const register = portal.registration_enabled !== false;

/** Гра відкрила браузер і чекає. Кодів немає: вхід тут — це вхід і там. */
function Device() {
    const l = useL();
    const { account } = useSite();
    const { device, linked, user } = account;
    if (linked) return (
        <section className="device" role="status" ref={(el) => el?.scrollIntoView({ block: 'center' })}>
            <div>
                <h2>{l('Ворота відчинено', 'Ворота открыты', 'The gates are open')}</h2>
                <p>{l('Гра вже впізнала вас. Повертайтеся до неї.', 'Игра уже узнала вас. Возвращайтесь в неё.', 'The game knows you now. Go back to it.')}</p>
            </div>
            {/Android/.test(navigator.userAgent) && <a className="btn main" href="failoria://open">{l('Повернутися в гру', 'Вернуться в игру', 'Back to the game')}</a>}
        </section>
    );
    if (!device) return null;
    return (
        <section className="device">
            <div>
                <h2>{l('Гра чекає на вас', 'Игра ждёт вас', 'The game is waiting')}</h2>
                <p>{user ? l('Натисніть, якщо ви щойно самі відкрили вхід у грі.', 'Нажмите, если вы только что сами открыли вход в игре.', 'Press the button only if you have just opened sign-in from the game yourself.')
                    : l('Увійдіть тут, і вона продовжить сама.', 'Войдите здесь, и она продолжит сама.', 'Sign in here and it will carry on by itself.')}</p>
            </div>
            {user && <div className="row"><button type="button" className="btn main" disabled={account.busy} onClick={account.approve}><Check size={19} />{l('Увійти в гру як', 'Войти в игру как', 'Enter the game as')} {user.name}</button><button type="button" className="btn line" onClick={account.dismiss}>{l('Це не я', 'Это не я', 'That’s not me')}</button></div>}
        </section>
    );
}

/** Забутий пароль: спершу пошта, далі посилання з листа приводить сюди з #reset=… */
function Forgot({ secret, back }) {
    const l = useL();
    const { account } = useSite();
    const [v, setV] = useState('');
    const [sent, setSent] = useState(false);
    const submit = async (e) => {
        e.preventDefault();
        if (secret) {
            if (await account.reset(secret, v)) history.replaceState(null, '', '/account');
        } else if (await account.forgot(v.trim())) setSent(true);
    };
    return (
        <>
            <h1>{secret ? l('Новий пароль', 'Новый пароль', 'A new password') : l('Загубили перепустку?', 'Потеряли пропуск?', 'Lost your pass?')}</h1>
            {sent ? <p role="status">{l('Якщо акаунт із такою поштою є, лист уже в дорозі. Загляньте й у спам. Посилання діє годину.', 'Если аккаунт с такой почтой есть, письмо уже в пути. Загляните и в спам. Ссылка действует час.', 'If an account uses that email, a letter is on its way. Check spam too. The link works for an hour.')}</p> : (
                <form onSubmit={submit}>
                    {secret ? <Field key="p" label={l('Пароль', 'Пароль', 'Password')} hint={l('Від 10 знаків. На інших пристроях доведеться увійти знову.', 'От 10 знаков. На других устройствах придётся войти снова.', 'At least 10 characters. Other devices will need to sign in again.')}><input type="password" required minLength={10} maxLength={72} autoComplete="new-password" value={v} onChange={(e) => setV(e.target.value)} /></Field>
                        : <Field key="e" label={l('Пошта вашого акаунта', 'Почта вашего аккаунта', 'Your account email')} hint={l('Акаунт без пошти? Напишіть у підтримку.', 'Аккаунт без почты? Напишите в поддержку.', 'No email on the account? Write to support.')}><input type="email" required maxLength={160} autoComplete="email" value={v} onChange={(e) => setV(e.target.value)} /></Field>}
                    {account.note && <p className="note bad" role="alert">{secret && account.note === '401' ? l('Посилання вже не діє. Запросіть новий лист.', 'Ссылка уже не действует. Запросите новое письмо.', 'This link no longer works. Ask for a new letter.')
                        : !secret && account.note === 'error' ? l('Лист не пішов. Напишіть у підтримку, ми допоможемо.', 'Письмо не ушло. Напишите в поддержку, мы поможем.', 'The letter was not sent. Write to support and we will help.') : l(explain(account.note))}</p>}
                    <button className="btn main" disabled={account.busy}>{secret ? l('Зберегти й увійти', 'Сохранить и войти', 'Save and sign in') : l('Надіслати лист', 'Отправить письмо', 'Send the letter')}</button>
                </form>
            )}
            <div className="row"><button type="button" className="btn text" onClick={back}>{l('Повернутися до входу', 'Вернуться ко входу', 'Back to sign-in')}</button><a className="btn text" href="/support">{l('Підтримка', 'Поддержка', 'Support')}</a></div>
        </>
    );
}

function Enter() {
    const l = useL();
    const { account } = useSite();
    const hash = location.hash.slice(1);
    const [signup, setSignup] = useState(hash === 'new' && register);
    const [lost, setLost] = useState(hash === 'forgot' ? true : new URLSearchParams(hash).get('reset'));
    const [v, setV] = useState({ login: '', password: '', name: '', email: '', marketing_opt_in: false, accept: false });
    const set = (k) => (e) => setV({ ...v, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
    const submit = (e) => {
        e.preventDefault();
        account.sign(signup ? { ...v, email: v.email || null } : { login: v.login, password: v.password }, signup);
    };
    return (
        <div className="enter">
            <div className="enter-art" aria-hidden="true">
                <img src={bg(signup ? 'meadow' : 'gate')} alt="" />
                <img className="enter-who" key={String(signup)} src={signup ? pose('elia', 'joy') : pose('guard', 'thoughtful')} alt="" />
            </div>
            <div className="enter-form">
                <Device />
                {lost ? <Forgot secret={lost === true ? '' : lost} back={() => { setLost(null); history.replaceState(null, '', '/account'); }} /> : <>
                <h1>{signup ? l('Новий герой', 'Новый герой', 'A new hero') : l('Ваша перепустка?', 'Ваш пропуск?', 'Your pass, please')}</h1>
                <p>{signup ? l('Один акаунт для сайту й гри: моди, збереження, улюблені герої.', 'Один аккаунт для сайта и игры: моды, сохранения, любимые герои.', 'One account for the site and the game: mods, saves, favourite heroes.') : l('Увійдіть, щоб моди й збереження були з вами.', 'Войдите, чтобы моды и сохранения были с вами.', 'Sign in to keep your mods and saves with you.')}</p>
                <form onSubmit={submit}>
                    {signup && <Field label={l('Ім’я, яке бачать усі', 'Имя, которое видят все', 'The name everyone sees')}><input required minLength={2} maxLength={32} autoComplete="nickname" value={v.name} onChange={set('name')} /></Field>}
                    <Field label={signup ? l('Логін', 'Логин', 'Username') : l('Логін або пошта', 'Логин или почта', 'Username or email')} hint={signup ? l('Латинські літери, цифри, «_»', 'Латинские буквы, цифры, «_»', 'Latin letters, digits and “_”') : undefined}><input required autoComplete="username" autoCapitalize="none" spellCheck={false} value={v.login} onChange={set('login')} /></Field>
                    <Field label={l('Пароль', 'Пароль', 'Password')} hint={signup ? l('Від 10 знаків', 'От 10 знаков', 'At least 10 characters') : undefined}><input type="password" required minLength={signup ? 10 : 1} maxLength={72} autoComplete={signup ? 'new-password' : 'current-password'} value={v.password} onChange={set('password')} /></Field>
                    {signup && <>
                        <Field label={l('Пошта, за бажанням', 'Почта, по желанию', 'Email, optional')}><input type="email" maxLength={160} autoComplete="email" value={v.email} onChange={set('email')} /></Field>
                        {v.email && <label className="check"><input type="checkbox" className="switch" checked={v.marketing_opt_in} onChange={set('marketing_opt_in')} />{l('Надсилати новини гри', 'Присылать новости игры', 'Send me game news')}</label>}
                        <label className="check"><input type="checkbox" required checked={v.accept} onChange={set('accept')} /><span>{l('Приймаю', 'Принимаю', 'I accept the')} <a href="/terms">{l('умови', 'условия', 'terms')}</a> {l('та', 'и', 'and')} <a href="/privacy">{l('політику конфіденційності', 'политику конфиденциальности', 'privacy policy')}</a></span></label>
                    </>}
                    {account.note && <p className="note bad" role="alert">{account.note === '409' && signup ? l('Такий логін або пошта вже є.', 'Такой логин или почта уже есть.', 'That username or email is taken.') : l(explain(account.note))}</p>}
                    <button className="btn main" disabled={account.busy}>{signup ? l('Створити акаунт', 'Создать аккаунт', 'Create account') : l('Увійти', 'Войти', 'Sign in')}</button>
                </form>
                {(account.google || discordOn) && <div className="row">
                    {account.google && <button type="button" className="btn line" disabled={account.busy} onClick={account.googleSign}>Google</button>}
                    {discordOn && <button type="button" className="btn line" disabled={account.busy} onClick={account.discord}>Discord</button>}
                </div>}
                {register && <button type="button" className="btn text" onClick={() => setSignup(!signup)}>{signup ? l('У мене вже є акаунт', 'У меня уже есть аккаунт', 'I already have an account') : l('Створити новий акаунт', 'Создать новый аккаунт', 'Create a new account')}</button>}
                {!signup && <button type="button" className="btn text" onClick={() => setLost(true)}>{l('Забули пароль?', 'Забыли пароль?', 'Forgot your password?')}</button>}
                </>}
            </div>
        </div>
    );
}

function Game() {
    const l = useL();
    const { lang } = useSite();
    const [mods, setMods, retryMods] = useLoad('catalog');
    const [saves, setSaves, retrySaves] = useLoad('saves');
    const [note, setNote] = useState('');
    const restore = async (b) => {
        if (!confirm(l('Замінити поточне збереження цією копією?', 'Заменить текущее сохранение этой копией?', 'Replace the current save with this copy?'))) return;
        try {
            await api(`saves/backups/${b.id}/restore`, 'POST', {});
            setSaves(await api('saves'));
            setNote(l('Копію повернуто.', 'Копия возвращена.', 'The copy is back in place.'));
        } catch (e) {
            setNote(l(explain(e)));
        }
    };
    const row = (s) => (
        <><span><strong>{s.chapter || l('Початок', 'Начало', 'Start')}</strong><small>{l('Профіль', 'Профиль', 'Profile')} {s.profile} · {s.progress_pct}% · {date(s.updated_at || s.created_at, lang)}</small></span></>
    );
    const mine = (mods || []).filter?.((m) => m.installed) || [];
    return (
        <>
            {note && <p className="note" role="status">{note}</p>}
            <section>
                <h2>{l('Збереження', 'Сохранения', 'Saves')}</h2>
                <Wait data={saves} retry={retrySaves}>
                    {saves && (saves.slots.length ? <ul className="rows">{saves.slots.map((s) => <li key={s.profile + s.slot}>{row(s)}</li>)}</ul> : <p>{l('У хмарі ще порожньо. Увійдіть в акаунт у грі — і прогрес з’явиться тут.', 'В облаке пока пусто. Войдите в аккаунт в игре — и прогресс появится здесь.', 'Nothing in the cloud yet. Sign in inside the game and your progress will show up here.')}</p>)}
                    {saves?.backups?.length > 0 && <details><summary>{l('Старі копії', 'Старые копии', 'Older copies')} ({saves.backups.length})</summary><ul className="rows">{saves.backups.map((b) => <li key={b.id}>{row(b)}<button type="button" className="btn line sm" onClick={() => restore(b)}><RotateCcw size={16} />{l('Повернути', 'Вернуть', 'Restore')}</button></li>)}</ul></details>}
                </Wait>
            </section>
            <section>
                <div className="head"><h2>{l('Моя бібліотека модів', 'Моя библиотека модов', 'My mod library')}</h2><a className="more" href="/mods">{l('До каталогу', 'В каталог', 'Browse mods')}</a></div>
                <Wait data={mods} retry={retryMods}>{mine.length ? <div className="mod-grid">{mine.map((m) => <ModCard key={m.id} mod={m} />)}</div> : <p>{l('Поки що жодного мода.', 'Пока ни одного мода.', 'No mods yet.')}</p>}</Wait>
            </section>
        </>
    );
}

function Profile() {
    const l = useL();
    const { account } = useSite();
    const { user } = account;
    const [v, setV] = useState({ name: user.name, email: user.email || '', marketing_opt_in: user.marketing_opt_in });
    const [who, setWho] = useState((user.avatar || 'elia/joy').split('/')[0]);
    const [note, setNote] = useState('');
    const save = async (data) => {
        try {
            await api('profile', 'PUT', data);
            await account.refresh();
            setNote(l('Збережено.', 'Сохранено.', 'Saved.'));
        } catch (e) {
            setNote(e.status === 409 ? l('Ця пошта вже в іншому акаунті.', 'Эта почта уже в другом аккаунте.', 'Another account uses that email.') : l(explain(e)));
        }
    };
    const poses = ['base', ...cast.find((c) => c.id === who).poses];
    return (
        <>
            {note && <p className="note" role="status">{note}</p>}
            <form className="narrow" onSubmit={(e) => { e.preventDefault(); save({ ...(v.name.trim() !== user.name && { name: v.name.trim() }), email: v.email.trim() || null, marketing_opt_in: v.marketing_opt_in }); }}>
                <h2>{l('Про вас', 'О вас', 'About you')}</h2>
                <Field label={l('Ім’я', 'Имя', 'Name')}><input required minLength={2} maxLength={32} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
                <Field label={l('Пошта', 'Почта', 'Email')}><input type="email" maxLength={160} value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></Field>
                <label className="check"><input type="checkbox" className="switch" checked={v.marketing_opt_in} onChange={(e) => setV({ ...v, marketing_opt_in: e.target.checked })} />{l('Надсилати новини гри на пошту', 'Присылать новости игры на почту', 'Email me game news')}</label>
                <button className="btn main">{l('Зберегти', 'Сохранить', 'Save')}</button>
            </form>
            <section>
                <div className="head"><h2>{l('Портрет', 'Портрет', 'Portrait')}</h2>
                    <label className="field inline"><span>{l('Герой', 'Герой', 'Character')}</span><select value={who} onChange={(e) => setWho(e.target.value)}>{cast.map((c) => <option key={c.id} value={c.id}>{l(c.name)}</option>)}</select></label>
                </div>
                <div className="avatars">{poses.map((p) => <button type="button" key={p} aria-pressed={user.avatar === who + '/' + p} aria-label={p} onClick={() => save({ avatar: who + '/' + p })}><img src={pose(who, p)} alt="" loading="lazy" /></button>)}</div>
                {user.avatar && <button type="button" className="btn text" onClick={() => save({ avatar: null })}>{l('Без портрета', 'Без портрета', 'No portrait')}</button>}
            </section>
        </>
    );
}

function Safety() {
    const l = useL();
    const { lang, account } = useSite();
    const { user } = account;
    const [devices, setDevices, retry] = useLoad('devices');
    const [pass, setPass] = useState({ current: '', password: '' });
    const [bye, setBye] = useState(false);
    const [gone, setGone] = useState({ name: '', password: '' });
    const [note, setNote] = useState('');
    const act = async (fn, ok) => {
        setNote('');
        try {
            await fn();
            setNote(ok);
        } catch (e) {
            setNote(e.status === 403 ? l('Поточний пароль не підходить.', 'Текущий пароль не подходит.', 'The current password isn’t right.') : l(explain(e)));
        }
    };
    return (
        <>
            {note && <p className="note" role="status">{note}</p>}
            <section>
                <h2>{l('Пристрої з грою', 'Устройства с игрой', 'Devices with the game')}</h2>
                <Wait data={devices} retry={retry} empty={<p>{l('Гра ще не підключена до акаунта.', 'Игра ещё не подключена к аккаунту.', 'The game isn’t connected to your account yet.')}</p>}>
                    <ul className="rows">{(devices || []).map((d) => <li key={d.code}><span><strong>{d.code}</strong><small>{l('Вхід діє до', 'Вход действует до', 'Signed in until')} {date(d.expires_at, lang)}</small></span><button type="button" className="btn line sm" onClick={() => act(async () => { await api('devices/' + d.code, 'DELETE'); setDevices(devices.filter((x) => x.code !== d.code)); }, l('Пристрій відключено.', 'Устройство отключено.', 'Device disconnected.'))}>{l('Відключити', 'Отключить', 'Disconnect')}</button></li>)}</ul>
                </Wait>
            </section>
            {user.login && <form className="narrow" onSubmit={(e) => { e.preventDefault(); act(async () => { await api('account/password', 'PUT', pass); setPass({ current: '', password: '' }); }, l('Пароль змінено. На інших пристроях доведеться увійти знову.', 'Пароль изменён. На других устройствах придётся войти снова.', 'Password changed. Other devices will need to sign in again.')); }}>
                <h2>{l('Пароль', 'Пароль', 'Password')}</h2>
                <input type="text" hidden readOnly autoComplete="username" value={user.login} />
                {user.has_password && <Field label={l('Поточний', 'Текущий', 'Current')}><input type="password" required autoComplete="current-password" value={pass.current} onChange={(e) => setPass({ ...pass, current: e.target.value })} /></Field>}
                <Field label={l('Новий', 'Новый', 'New')} hint={l('Від 10 знаків', 'От 10 знаков', 'At least 10 characters')}><input type="password" required minLength={10} maxLength={72} autoComplete="new-password" value={pass.password} onChange={(e) => setPass({ ...pass, password: e.target.value })} /></Field>
                <button className="btn main">{l('Змінити пароль', 'Изменить пароль', 'Change password')}</button>
            </form>}
            {(account.google && !user.firebase) || (discordOn && !user.discord) ? <section><h2>{l('Підключити вхід', 'Подключить вход', 'Connect another sign-in')}</h2><div className="row">{account.google && !user.firebase && <button type="button" className="btn line" onClick={account.googleSign}>Google</button>}{discordOn && !user.discord && <button type="button" className="btn line" onClick={account.discord}>Discord</button>}</div></section> : null}
            <section>
                <h2>{l('Ваші дані', 'Ваши данные', 'Your data')}</h2>
                <div className="row">
                    <button type="button" className="btn line" onClick={() => act(() => download('/api/failoria/account/export', 'failoria-data.json'), l('Файл збережено.', 'Файл сохранён.', 'File saved.'))}><Download size={18} />{l('Завантажити мої дані', 'Скачать мои данные', 'Download my data')}</button>
                    <button type="button" className="btn danger" onClick={() => setBye(true)}><Trash2 size={18} />{l('Видалити акаунт', 'Удалить аккаунт', 'Delete account')}</button>
                </div>
            </section>
            <Dialog open={bye} onClose={() => setBye(false)} label={l('Видалити акаунт', 'Удалить аккаунт', 'Delete account')} className="form-dialog">
                <form onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                        await api('account', 'DELETE', gone);
                        account.forget();
                        location.assign('/');
                    } catch (x) {
                        setNote(x.status === 422 ? l('Ім’я не збігається.', 'Имя не совпадает.', 'The name doesn’t match.') : l(explain(x)));
                    }
                }}>
                    <h2>{l('Видалити назавжди?', 'Удалить навсегда?', 'Delete for good?')}</h2>
                    <p>{l('Зникнуть збереження, бібліотека, відгуки й звернення. Повернути їх не вийде. Ваші опубліковані моди лишаться без імені автора.', 'Исчезнут сохранения, библиотека, отзывы и обращения. Вернуть их не получится. Ваши опубликованные моды останутся без имени автора.', 'Your saves, library, reviews and support messages will go and can’t be brought back. Mods you published will stay, without your name.')}</p>
                    <Field label={l(`Введіть своє ім’я: ${user.name}`, `Введите своё имя: ${user.name}`, `Type your name: ${user.name}`)}><input required value={gone.name} onChange={(e) => setGone({ ...gone, name: e.target.value })} /></Field>
                    {user.has_password && <Field label={l('Пароль', 'Пароль', 'Password')}><input type="password" required autoComplete="current-password" value={gone.password} onChange={(e) => setGone({ ...gone, password: e.target.value })} /></Field>}
                    {note && <p className="note bad" role="alert">{note}</p>}
                    <div className="row"><button className="btn danger" disabled={gone.name !== user.name}>{l('Видалити акаунт', 'Удалить аккаунт', 'Delete account')}</button><button type="button" className="btn text" onClick={() => setBye(false)}>{l('Передумати', 'Передумать', 'Never mind')}</button></div>
                </form>
            </Dialog>
        </>
    );
}

export default function Account() {
    const l = useL();
    const { lang, account } = useSite();
    const { user, busy } = account;
    const [tab, setTab] = useState(() => (['game', 'profile', 'safety', 'tickets'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'game'));
    if (!user) return busy && sessionStorage.getItem('failoria.session') ? <Wait data={null} /> : <Enter />;
    const View = { game: Game, profile: Profile, safety: Safety, tickets: Tickets }[tab];
    return (
        <div className="wrap page account">
            <header className="creator">
                <Face avatar={user.avatar} name={user.name} />
                <div><h1>{user.name}</h1><p>{l('У Failoria від', 'В Failoria с', 'In Failoria since')} {date(user.created_at, lang)} · № {user.id}</p></div>
                <div className="row">
                    {user.can_admin && <a className="btn line sm" href={location.protocol + '//admin.' + location.host}>{l('Керування сайтом', 'Управление сайтом', 'Manage the site')}</a>}
                    <button type="button" className="btn text sm" disabled={busy} onClick={account.logout}><LogOut size={17} />{l('Вийти', 'Выйти', 'Sign out')}</button>
                </div>
            </header>
            <Device />
            {account.note && <p className="note bad" role="alert">{l(explain(account.note))}</p>}
            <Tabs label={l('Розділи акаунта', 'Разделы аккаунта', 'Account sections')} value={tab} onChange={(id) => { setTab(id); history.replaceState(null, '', '/account#' + id); }} items={[
                ['game', l('Моя гра', 'Моя игра', 'My game')], ['profile', l('Профіль', 'Профиль', 'Profile')], ['safety', l('Безпека', 'Безопасность', 'Security')], ['tickets', l('Звернення', 'Обращения', 'Messages')],
            ]} />
            <View />
        </div>
    );
}
