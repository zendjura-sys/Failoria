import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import { Banner, Dialog, Tabs, bg, cast, moods, person, pose, useL } from '../core';
import { night, places } from '../data/places';

const load = (src) => new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = src;
});
const sizes = { phone: [1080, 2340], desktop: [2560, 1440] };

/** Майстер шпалер: фон + герой + розмір, усе малює браузер. */
function Maker() {
    const l = useL();
    const canvas = useRef(null);
    const [place, setPlace] = useState('capital_gate_night');
    const [who, setWho] = useState('kaede_travel');
    const [mood, setMood] = useState('joy');
    const [size, setSize] = useState('phone');
    useEffect(() => {
        let live = true;
        Promise.all([load(bg(place)), who && load(pose(who, mood)), load('/art/logo.webp')]).then(([back, hero, logo]) => {
            if (!live || !canvas.current) return;
            const [w, h] = sizes[size];
            const c = canvas.current;
            c.width = w;
            c.height = h;
            const g = c.getContext('2d');
            const k = Math.max(w / back.width, h / back.height);
            g.drawImage(back, (w - back.width * k) / 2, (h - back.height * k) / 2, back.width * k, back.height * k);
            if (hero) {
                const s = Math.min((h * (size === 'phone' ? 0.56 : 0.9)) / hero.height, (w * 1.06) / hero.width);
                g.drawImage(hero, size === 'phone' ? (w - hero.width * s) / 2 : w * 0.72 - (hero.width * s) / 2, h - hero.height * s, hero.width * s, hero.height * s);
            }
            const lw = size === 'phone' ? w * 0.34 : w * 0.16;
            g.drawImage(logo, size === 'phone' ? (w - lw) / 2 : w * 0.05, size === 'phone' ? h * 0.3 : h * 0.84, lw, lw / 3);
        });
        return () => {
            live = false;
        };
    }, [place, who, mood, size]);
    const save = () => canvas.current.toBlob((blob) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `failoria-${size}.jpg`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }, 'image/jpeg', 0.92);
    return (
        <section className="maker" id="maker">
            <div className={'maker-view ' + size}><canvas ref={canvas} role="img" aria-label={l('Ваші шпалери', 'Ваши обои', 'Your wallpaper')} /></div>
            <div className="maker-tools">
                <h2>{l('Збери свої шпалери', 'Собери свои обои', 'Make your own wallpaper')}</h2>
                <Tabs label={l('Розмір', 'Размер', 'Size')} value={size} onChange={setSize} items={[['phone', l('Телефон', 'Телефон', 'Phone')], ['desktop', l('Комп’ютер', 'Компьютер', 'Desktop')]]} />
                <label className="field"><span>{l('Місце', 'Место', 'Place')}</span><select value={place} onChange={(e) => setPlace(e.target.value)}>{places.map((p) => <option key={p[0]} value={p[0]}>{l(p[1])}</option>)}</select></label>
                <label className="field"><span>{l('Герой', 'Герой', 'Character')}</span>
                    <select value={who} onChange={(e) => { setWho(e.target.value); setMood('base'); }}>
                        <option value="">{l('Без героя', 'Без героя', 'No character')}</option>
                        {cast.map((c) => <option key={c.id} value={c.id}>{l(c.name)}</option>)}
                    </select>
                </label>
                {who && <label className="field"><span>{l('Настрій', 'Настроение', 'Mood')}</span><select value={mood} onChange={(e) => setMood(e.target.value)}>{['base', ...person(who).poses].map((m) => <option key={m} value={m}>{l(moods[m])}</option>)}</select></label>}
                <button type="button" className="btn main" onClick={save}><Download size={18} />{l('Зберегти картинку', 'Сохранить картинку', 'Save the picture')}</button>
            </div>
        </section>
    );
}

export default function Gallery() {
    const l = useL();
    const [filter, setFilter] = useState('all');
    const [at, setAt] = useState(-1);
    const list = places.filter((p) => filter === 'all' || night.includes(p[0]) === (filter === 'night'));
    const open = list[at];
    const go = (n) => setAt((at + n + list.length) % list.length);
    return (
        <>
            <Banner art="capital_gate_night" title={l('Галерея', 'Галерея', 'Gallery')} lead={l('Пейзажі з гри на робочий стіл і телефон. Беріть собі, друзям, бабусі.', 'Пейзажи из игры на рабочий стол и телефон. Берите себе, друзьям, бабушке.', 'Scenery from the game for your desktop and phone. Take some for yourself, your friends, your grandma.')} />
            <div className="wrap page">
                <Maker />
                <div className="head"><h2>{l('Усі пейзажі', 'Все пейзажи', 'All scenery')}</h2>
                    <Tabs label={l('Час доби', 'Время суток', 'Time of day')} value={filter} onChange={setFilter} items={[['all', l('Усі', 'Все', 'All')], ['day', l('День', 'День', 'Day')], ['night', l('Ніч', 'Ночь', 'Night')]]} />
                </div>
                <div className="shots">
                    {list.map((p, i) => <button type="button" key={p[0]} onClick={() => setAt(i)}><img src={bg(p[0], true)} alt={l(p[1])} loading="lazy" /><span>{l(p[1])}</span></button>)}
                </div>
            </div>
            <Dialog open={!!open} onClose={() => setAt(-1)} label={open ? l(open[1]) : ''} className="view">
                {open && (
                    <figure onKeyDown={(e) => (e.key === 'ArrowRight' ? go(1) : e.key === 'ArrowLeft' && go(-1))}>
                        <img src={bg(open[0])} alt={l(open[1])} />
                        <figcaption>
                            <button type="button" className="round" onClick={() => go(-1)} aria-label={l('Попередня', 'Предыдущая', 'Previous')}><ChevronLeft /></button>
                            <button type="button" className="round" onClick={() => go(1)} aria-label={l('Наступна', 'Следующая', 'Next')}><ChevronRight /></button>
                            <strong>{l(open[1])}</strong>
                            <a className="btn main sm" href={bg(open[0])} download={`failoria-${open[0]}.webp`}><Download size={17} />{l('Завантажити', 'Скачать', 'Download')}</a>
                            <button type="button" className="round" onClick={() => setAt(-1)} aria-label={l('Закрити', 'Закрыть', 'Close')}><X /></button>
                        </figcaption>
                    </figure>
                )}
            </Dialog>
        </>
    );
}
