import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { api, slug } from '../../shared/api';
import { Banner, Tabs, bg, cast, groups, moods, person, pose, useL, useSite } from '../core';
import story from '../data/story.json';

export const Portrait = ({ who }) => {
    const l = useL();
    return (
        <a className="portrait" href={'/characters/' + who.id}>
            <span><img className="p-bg" src={bg(who.bg, true)} alt="" loading="lazy" /><img className="p-who" src={pose(who.id, 'base-s')} alt="" loading="lazy" /></span>
            <strong>{l(who.name)}</strong>
            <small>{l(who.role)}</small>
        </a>
    );
};

export default function Characters() {
    const l = useL();
    const [group, setGroup] = useState(() => (groups.some(([id]) => id === location.hash.slice(1)) ? location.hash.slice(1) : 'all'));
    const pick = (id) => {
        setGroup(id);
        history.replaceState(null, '', location.pathname + (id === 'all' ? '' : '#' + id));
    };
    return (
        <>
            <Banner art="capital_gate" who="kaede_travel/joy" title={l('Герої та монстри', 'Герои и монстры', 'Heroes and monsters')}
                lead={l('Хто йде поруч, хто стоїть на шляху і хто просто прийшов по цукерки.', 'Кто идёт рядом, кто стоит на пути и кто просто пришёл за конфетами.', 'Who walks with you, who stands in your way and who just came for the candy.')} />
            <div className="wrap page">
                <Tabs label={l('Групи', 'Группы', 'Groups')} value={group} onChange={pick}
                    items={[['all', l('Усі', 'Все', 'All'), cast.length], ...groups.map(([id, t]) => [id, l(t), cast.filter((c) => c.group === id).length])]} />
                {groups.filter(([id]) => group === 'all' || group === id).map(([id, t]) => (
                    <section className="cast-group" key={id}>
                        <h2>{l(t)}</h2>
                        <div className="portraits">{cast.filter((c) => c.group === id).map((c) => <Portrait key={c.id} who={c} />)}</div>
                    </section>
                ))}
            </div>
        </>
    );
}

const voice = { rat: 'rats', slime: 'rats', skeleton: 'elite', minotaur: 'elite', wolfrider: 'elite', kraken: 'kraken', golem: 'golems', mushroom: 'golems', ant_queen: 'queen', demon_soldier: 'demon', dog: 'dog', dragon: 'dragon' };

export function Character() {
    const l = useL();
    const { account } = useSite();
    const who = person(slug);
    const [mood, setMood] = useState(() => {
        const wanted = location.hash.slice(1);
        return who.poses.includes(wanted) ? wanted : who.poses.includes('joy') ? 'joy' : 'base';
    });
    const [note, setNote] = useState('');
    const team = cast.filter((c) => c.group === who.group);
    const at = team.indexOf(who);
    const near = (n) => team[(at + n + team.length) % team.length];
    const growl = story.growls[voice[who.id]];
    const choose = (m) => {
        setMood(m);
        history.replaceState(null, '', location.pathname + '#' + m);
    };
    const avatar = async () => {
        if (!account.user) return location.assign('/account');
        try {
            await api('profile', 'PUT', { avatar: who.id + '/' + mood });
            await account.refresh();
            setNote(l('Готово: тепер це ваш портрет у профілі.', 'Готово: теперь это ваш портрет в профиле.', 'Done: this is now your profile picture.'));
        } catch {
            setNote(l('Не вийшло. Спробуйте ще раз.', 'Не получилось. Попробуйте ещё раз.', 'That didn’t work. Try again.'));
        }
        return undefined;
    };
    return (
        <>
            <section className="hero-page">
                <img className="hp-bg" src={bg(who.bg)} alt="" />
                <div className="wrap hp-in">
                    <div className="hp-text">
                        <a className="more" href={'/characters#' + who.group}><ArrowLeft size={17} />{l(groups.find(([id]) => id === who.group)[1])}</a>
                        <h1>{l(who.name)}</h1>
                        <p className="role">{l(who.role)}</p>
                        <p>{l(who.bio)}</p>
                        {growl && <blockquote><small>{l('Якщо знаєш Мову Всіх Рас', 'Если знаешь Язык Всех Рас', 'With the Tongue of All Races')}</small>{growl.map((g) => <span key={g[0]}>{l(g)}</span>)}</blockquote>}
                        <div className="moods">
                            {['base', ...who.poses].map((m) => <button type="button" key={m} aria-pressed={m === mood} onClick={() => choose(m)}>{l(moods[m])}</button>)}
                        </div>
                        <button type="button" className="btn gold" onClick={avatar}>{l('Поставити в профіль', 'Поставить в профиль', 'Use as my picture')}</button>
                        {note && <p role="status">{note}</p>}
                    </div>
                    <img className="hp-who" key={mood} src={pose(who.id, mood)} alt={`${l(who.name)}: ${l(moods[mood])}`} />
                </div>
            </section>
            <nav className="wrap near" aria-label={l('Сусідні герої', 'Соседние герои', 'Nearby characters')}>
                <a href={'/characters/' + near(-1).id}><ArrowLeft size={20} />{l(near(-1).name)}</a>
                <a href={'/characters/' + near(1).id}>{l(near(1).name)}<ArrowRight size={20} /></a>
            </nav>
        </>
    );
}
