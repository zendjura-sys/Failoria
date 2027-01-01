import { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Download } from 'lucide-react';
import { download } from '../../shared/api';
import { person } from '../../site/core';
import { Bars, DayChart } from '../chart';
import { Empty, Loading, Tabs, useAct, useAdmin, useData } from '../kit';
import { roles } from '../words';

const pages = {
    home: ['Головна', 'Главная', 'Home'], app: ['Завантаження', 'Скачивание', 'Download'], mods: ['Моди', 'Моды', 'Mods'],
    'mod-detail': ['Сторінка мода', 'Страница мода', 'Mod page'], 'mod-create': ['Викласти мод', 'Выложить мод', 'Publish a mod'],
    creator: ['Сторінка автора', 'Страница автора', 'Creator page'], characters: ['Герої', 'Герои', 'Characters'], character: ['Один герой', 'Один герой', 'One character'],
    wiki: ['Світ', 'Мир', 'World'], community: ['Спільнота', 'Сообщество', 'Community'], news: ['Новини', 'Новости', 'News'], 'news-item': ['Одна новина', 'Одна новость', 'News article'],
    gallery: ['Галерея', 'Галерея', 'Gallery'], roadmap: ['Плани', 'Планы', 'Roadmap'], support: ['Підтримка', 'Поддержка', 'Support'],
    developers: ['Розробникам', 'Разработчикам', 'Developers'], docs: ['Як грати', 'Как играть', 'How to play'], rules: ['Правила', 'Правила', 'Rules'],
    privacy: ['Конфіденційність', 'Конфиденциальность', 'Privacy'], terms: ['Умови', 'Условия', 'Terms'], account: ['Акаунт', 'Аккаунт', 'Account'],
    mobile: ['Телефон', 'Телефон', 'Phone'], desktop: ['Комп’ютер', 'Компьютер', 'Computer'],
};

export default function Dashboard() {
    const { l, go, can, overview, user, access } = useAdmin();
    const [days, setDays] = useState(30);
    const [metric, setMetric] = useState('visitors');
    const [data, , retry] = useData('/stats?days=' + days);
    const [act] = useAct();
    const word = (key) => (pages[key] ? l(pages[key]) : key);
    const metrics = [
        ['visitors', l('Відвідувачі', 'Посетители', 'Visitors')],
        ['views', l('Перегляди сторінок', 'Просмотры страниц', 'Page views')],
        ['downloads', l('Завантаження гри', 'Скачивания игры', 'Game downloads')],
        ['signups', l('Нові акаунти', 'Новые аккаунты', 'New accounts')],
    ];
    const s = overview?.stats || {};
    const todo = data && [
        data.todo.tickets > 0 && ['support', l(`Звернень без відповіді: ${data.todo.tickets}`, `Обращений без ответа: ${data.todo.tickets}`, `Unanswered requests: ${data.todo.tickets}`)],
        data.todo.reports > 0 && ['moderation', l(`Скарг чекають рішення: ${data.todo.reports}`, `Жалоб ждут решения: ${data.todo.reports}`, `Reports to review: ${data.todo.reports}`)],
        can('releases') && overview && !Object.keys(overview.release.files || {}).length && !Object.keys(overview.release.links || {}).length && ['releases', l('Гру ще не можна завантажити: немає збірки', 'Игру ещё нельзя скачать: нет сборки', 'No game build to download yet')],
    ].filter(Boolean);
    return (
        <>
            <header className="title">
                <div>
                    <h1>{l(`Вітаємо, ${user.name}`, `Здравствуйте, ${user.name}`, `Hello, ${user.name}`)}</h1>
                    <p>{l(roles[access.role] || roles.player)}</p>
                </div>
                <div className="row">
                    <Tabs label={l('Проміжок', 'Период', 'Period')} value={days} onChange={setDays} items={[7, 30, 90].map((n) => [n, l(`${n} днів`, `${n} дней`, `${n} days`)])} />
                    <button type="button" className="btn" onClick={() => act(() => download('/export/stats', 'failoria-stats.csv'))}><Download size={16} />CSV</button>
                </div>
            </header>
            {todo?.length > 0 && <ul className="todo">{todo.map(([to, text]) => <li key={to}><button type="button" onClick={() => go(to)}>{text}<ArrowUpRight size={16} /></button></li>)}</ul>}
            {!data ? <Loading data={data} retry={retry} /> : (
                <>
                    <section className="card trend">
                        <div className="metrics" role="group" aria-label={l('Що показати', 'Что показать', 'Metric')}>
                            {metrics.map(([key, name]) => {
                                const now = data[key].series.reduce((a, b) => a + b, 0);
                                const was = data[key].before;
                                const change = was ? Math.round(((now - was) / was) * 100) : null;
                                return (
                                    <button type="button" key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>
                                        <span>{name}</span><strong>{now.toLocaleString()}</strong>
                                        <small>{change === null ? l('раніше даних не було', 'раньше данных не было', 'no earlier data') : <>{change < 0 ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />}{Math.abs(change)}% {l('до минулого', 'к прошлому', 'vs previous')}</>}</small>
                                    </button>
                                );
                            })}
                        </div>
                        <DayChart days={data.days} series={data[metric].series} name={metrics.find((m) => m[0] === metric)[1]} />
                    </section>
                    <div className="cols">
                        <section className="card"><h2>{l('Що відкривають', 'Что открывают', 'Popular pages')}</h2>{data.pages.length ? <Bars items={data.pages.slice(0, 8)} label={word} /> : <Empty>{l('Ще ніхто не заходив.', 'Ещё никто не заходил.', 'No visits yet.')}</Empty>}</section>
                        <section className="card">
                            <h2>{l('З чого заходять', 'С чего заходят', 'Devices')}</h2>
                            {data.devices.length ? <Bars items={data.devices} label={word} /> : <Empty>{l('Даних ще немає.', 'Данных ещё нет.', 'No data yet.')}</Empty>}
                            <h2>{l('Улюблені герої', 'Любимые герои', 'Favourite characters')}</h2>
                            {data.heroes.length ? <Bars items={data.heroes} label={(id) => l(person(id)?.name || [id, id, id])} /> : <Empty>{l('Голосів ще немає.', 'Голосов ещё нет.', 'No votes yet.')}</Empty>}
                        </section>
                        <section className="card">
                            <h2>{l('Усього', 'Всего', 'All time')}</h2>
                            <dl className="facts">
                                <dt>{l('Акаунтів', 'Аккаунтов', 'Accounts')}</dt><dd>{s.users}</dd>
                                <dt>{l('З поштою', 'С почтой', 'With email')}</dt><dd>{s.users_email}</dd>
                                <dt>{l('Телефонів із грою', 'Телефонов с игрой', 'Devices with the game')}</dt><dd>{s.devices}</dd>
                                <dt>{l('Модів у каталозі', 'Модов в каталоге', 'Mods in the catalogue')}</dt><dd>{s.mods_active}</dd>
                                <dt>{l('Прихованих модів', 'Скрытых модов', 'Hidden mods')}</dt><dd>{s.mods_hidden}</dd>
                                <dt>{l('Виданих доповнень', 'Выданных дополнений', 'DLC granted')}</dt><dd>{s.dlc_grants}</dd>
                                <dt>{l('Версія гри', 'Версия игры', 'Game version')}</dt><dd>{overview?.release.version || '—'}</dd>
                            </dl>
                        </section>
                    </div>
                </>
            )}
        </>
    );
}
