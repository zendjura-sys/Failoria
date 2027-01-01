import { useMemo, useState } from 'react';
import { Check, Dices, Search, Share2 } from 'lucide-react';
import { trackEvent } from '../../shared/firebase';
import skills from '../../skills.json';
import { Banner, Dialog, Tabs, bg, icon, pose, useL, useSite } from '../core';
import { places } from '../data/places';
import story from '../data/story.json';

const pool = skills.filter((s) => s.id !== 'oath');
function roll() {
    const a = pool.map((s) => s.id);
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a.slice(0, 12);
}

function Simulator() {
    const l = useL();
    const shared = useMemo(() => location.hash.slice(1).split(',').filter((id) => pool.some((s) => s.id === id)).slice(0, 6), []);
    const [dealt, setDealt] = useState(() => (shared.length ? [...shared, ...pool.map((s) => s.id).filter((id) => !shared.includes(id))].slice(0, 12) : roll()));
    const [picked, setPicked] = useState(shared);
    const [turn, setTurn] = useState(0);
    const [note, setNote] = useState('');
    const write = (ids) => history.replaceState(null, '', location.pathname + '#' + (ids.join(',') || 'sim'));
    const toggle = (id) => {
        const next = picked.includes(id) ? picked.filter((x) => x !== id) : picked.length < 6 ? [...picked, id] : picked;
        setPicked(next);
        setNote('');
        write(next);
    };
    const again = () => {
        setDealt(roll());
        setPicked([]);
        setTurn(turn + 1);
        setNote('');
        write([]);
        trackEvent('summon_roll', { count: 12 });
    };
    const share = async () => {
        trackEvent('summon_share', { skills: picked.join(',') });
        const text = { title: 'Failoria', url: location.href };
        try {
            if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share(text);
            else {
                await navigator.clipboard.writeText(location.href);
                setNote(l('Посилання скопійовано.', 'Ссылка скопирована.', 'Link copied.'));
            }
        } catch (e) {
            if (e.name !== 'AbortError') setNote(location.href);
        }
    };
    const full = picked.length === 6;
    const say = full
        ? l('О… непоганий набір! Ніхто ж не бачив, що я переплутала бланк?', 'О… неплохой набор! Никто же не видел, что я перепутала бланк?', 'Oh… not a bad set! Nobody saw me mix up the forms, right?')
        : l('Дванадцять навичок, твої — шість. Обирай швидше, поки я не переплутала ще щось!', 'Двенадцать навыков, твои — шесть. Выбирай быстрее, пока я не перепутала ещё что-то!', 'Twelve skills, six are yours. Choose quickly, before I mix up something else!');
    return (
        <section className="sim">
            <div className="sim-side">
                <p className="sim-say">{say}</p>
                <img src={pose('elia', full ? 'proud' : 'confused')} key={full} alt={l('Елія', 'Элия', 'Elia')} />
            </div>
            <div className="sim-main">
                <div className="sim-slots" aria-label={l('Обрані навички', 'Выбранные навыки', 'Picked skills')}>
                    {[0, 1, 2, 3, 4, 5].map((i) => {
                        const s = skills.find((x) => x.id === picked[i]);
                        return s ? <button type="button" key={i} onClick={() => toggle(s.id)} aria-label={l('Прибрати', 'Убрать', 'Remove') + ': ' + l(s.name)} title={l(s.name)}><img src={icon(s.id)} alt="" /></button> : <span key={i} />;
                    })}
                </div>
                <div className="sim-cards" key={turn}>
                    {dealt.map((id, i) => {
                        const s = skills.find((x) => x.id === id);
                        const on = picked.includes(id);
                        return (
                            <button type="button" key={id} aria-pressed={on} disabled={!on && full} onClick={() => toggle(id)} style={{ '--i': i }}>
                                <img src={icon(id)} alt="" />
                                <span><strong>{l(s.name)}</strong><small>{l(s.info)}</small></span>
                                <em>{on ? <Check size={18} /> : s.rank}</em>
                            </button>
                        );
                    })}
                </div>
                <div className="sim-bar">
                    <strong role="status">{note || l(`Обрано ${picked.length} з 6`, `Выбрано ${picked.length} из 6`, `${picked.length} of 6 picked`)}</strong>
                    <button type="button" className="btn line" onClick={again}><Dices size={19} />{l('Призвати ще раз', 'Призвать ещё раз', 'Summon again')}</button>
                    <button type="button" className="btn main" disabled={!full} onClick={share}><Share2 size={18} />{l('Поділитися', 'Поделиться', 'Share')}</button>
                </div>
            </div>
        </section>
    );
}

function Skills() {
    const l = useL();
    const { lang } = useSite();
    const [text, setText] = useState('');
    const [rank, setRank] = useState('all');
    const q = text.trim().toLowerCase();
    const list = skills.filter((s) => (rank === 'all' || s.rank === rank) && (!q || (s.name[lang] + s.info[lang]).toLowerCase().includes(q)));
    return (
        <section>
            <div className="tools">
                <label className="search"><Search size={18} /><input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={l('Назва або дія', 'Название или действие', 'Name or effect')} aria-label={l('Пошук навички', 'Поиск навыка', 'Find a skill')} /></label>
                <Tabs label={l('Ранг', 'Ранг', 'Rank')} value={rank} onChange={setRank} items={[['all', l('Усі', 'Все', 'All')], ['EX', 'EX'], ['SSS', 'SSS']]} />
            </div>
            <ul className="entries">
                {list.map((s) => (
                    <li key={s.id}>
                        <img src={icon(s.id)} alt="" loading="lazy" />
                        <div><strong>{l(s.name)}</strong> <span className={'pill' + (s.rank === 'EX' ? ' gold' : '')}>{s.rank}</span><p>{l(s.info)}</p>{s.id === 'oath' && <small>{l('Не випадає при призові: її треба заслужити.', 'Не выпадает при призыве: её нужно заслужить.', 'Never dealt at the summon: it has to be earned.')}</small>}</div>
                    </li>
                ))}
            </ul>
            {!list.length && <p className="blank">{l('Такої навички немає.', 'Такого навыка нет.', 'No such skill.')}</p>}
        </section>
    );
}

const Items = () => {
    const l = useL();
    return <ul className="entries two">{story.items.map((x) => <li key={x.id}><img src={icon(x.id)} alt="" loading="lazy" /><div><strong>{l(x.name)}</strong><p>{l(x.info)}</p></div></li>)}</ul>;
};

function Places() {
    const l = useL();
    const [open, setOpen] = useState(null);
    return (
        <>
            <div className="places">
                {places.filter((p) => p[2]).map((p) => (
                    <button type="button" key={p[0]} onClick={() => setOpen(p)}>
                        <img src={bg(p[0], true)} alt="" loading="lazy" />
                        <strong>{l(p[1])}</strong>
                        <span>{l(p[2])}</span>
                    </button>
                ))}
            </div>
            <Dialog open={!!open} onClose={() => setOpen(null)} label={open ? l(open[1]) : ''} className="view">
                {open && <figure><img src={bg(open[0])} alt={l(open[1])} /><figcaption><strong>{l(open[1])}</strong><span>{l(open[2])}</span></figcaption></figure>}
            </Dialog>
        </>
    );
}

const Play = () => {
    const l = useL();
    const steps = [
        [21, l('Товариші', 'Товарищи', 'Companions'), l('У дорозі відкриваються нові розмови.', 'В дороге открываются новые разговоры.', 'New conversations open up on the road.')],
        [46, l('Довіра', 'Доверие', 'Trust'), l('Особиста сцена й парний прийом у бою.', 'Личная сцена и парный приём в бою.', 'A personal scene and a paired move in battle.')],
        [71, l('Найближчі', 'Самые близкие', 'Closest'), l('Закоханість із дорослими героїнями або міцна дружба. З Каеде — тільки сестринська.', 'Влюблённость со взрослыми героинями или крепкая дружба. С Каэдэ — только сестринская.', 'Love with the adult heroines, or a firm friendship. With Kaede it’s always a sisterly one.')],
        [90, l('Союз сердець', 'Союз сердец', 'Union of hearts'), l('У бою ти отримуєш на 10% менше шкоди.', 'В бою ты получаешь на 10% меньше урона.', 'You take 10% less damage in battle.')],
    ];
    return (
        <div className="play">
            <section>
                <h2>{l('Довіра', 'Доверие', 'Trust')}</h2>
                <p>{l('Кожен супутник пам’ятає твої вибори. Шкала йде від 0 до 100.', 'Каждый спутник помнит твои выборы. Шкала идёт от 0 до 100.', 'Every companion remembers your choices, on a scale from 0 to 100.')}</p>
                <ol className="trust">{steps.map(([n, t, d]) => <li key={n}><b>{n}</b><div><strong>{t}</strong><p>{d}</p></div></li>)}</ol>
            </section>
            <section>
                <h2>{l('Бій', 'Бой', 'Battle')}</h2>
                <p>{l('Монстри попереджають про удар: присіли, вдихнули, опустили роги. Дивись на підказку й відповідай навичкою.', 'Монстры предупреждают об ударе: присели, вдохнули, опустили рога. Смотри на подсказку и отвечай навыком.', 'Monsters warn you before they strike: a crouch, a breath, lowered horns. Read the sign and answer with a skill.')}</p>
                <p>{l('Програв — Елія відмотає час, і можна спробувати інакше.', 'Проиграл — Элия отмотает время, и можно попробовать иначе.', 'If you lose, Elia winds time back so you can try something else.')}</p>
                <h2>{l('Завдання першої дії', 'Задания первого акта', 'Quests of act one')}</h2>
                <ol className="quests">{story.quests.map((q) => <li key={q.title[0]}><strong>{l(q.title)}</strong><small>{l(q.place)}</small></li>)}</ol>
            </section>
        </div>
    );
};

export default function Wiki() {
    const l = useL();
    const tabs = { places: Places, skills: Skills, items: Items, play: Play, sim: Simulator };
    const [tab, setTab] = useState(() => {
        const h = location.hash.slice(1);
        if (tabs[h]) return h;
        return h && h.split(',').some((id) => pool.some((s) => s.id === id)) ? 'sim' : location.pathname === '/community' ? 'sim' : 'places';
    });
    const pick = (id) => {
        setTab(id);
        history.replaceState(null, '', location.pathname + '#' + id);
    };
    const View = tabs[tab];
    return (
        <>
            <Banner art="luntatta" who="archivist/thoughtful" title={l('Світ Failoria', 'Мир Failoria', 'The world of Failoria')}
                lead={l('Місця, навички, речі й правила. Без спойлерів до розв’язок.', 'Места, навыки, вещи и правила. Без спойлеров к развязкам.', 'Places, skills, things and rules, without giving away the endings.')} />
            <div className="wrap page">
                <Tabs label={l('Розділи вікі', 'Разделы вики', 'Wiki sections')} value={tab} onChange={pick} items={[
                    ['places', l('Місця', 'Места', 'Places')],
                    ['skills', l('Навички', 'Навыки', 'Skills')],
                    ['items', l('Предмети', 'Предметы', 'Items')],
                    ['play', l('Правила гри', 'Правила игры', 'How it works')],
                    ['sim', l('Симулятор призову', 'Симулятор призыва', 'Summon simulator')],
                ]} />
                <View />
            </div>
        </>
    );
}
