import { Check, CircleDashed, Hammer } from 'lucide-react';
import { Banner, Wait, useL, useLoad, useSite } from '../core';
import { Poll } from '../poll';

export default function Roadmap() {
    const l = useL();
    const { account } = useSite();
    const [site, setSite, retry] = useLoad('site', [account.user?.id]);
    const parts = [
        ['doing', l('Робимо зараз', 'Делаем сейчас', 'In the works'), Hammer],
        ['planned', l('Далі в черзі', 'Дальше в очереди', 'Up next'), CircleDashed],
        ['done', l('Готово', 'Готово', 'Done'), Check],
    ];
    return (
        <>
            <Banner art="capital_gate" who="jonathan/smug" title={l('Куди йдемо далі', 'Куда идём дальше', 'Where we’re heading')} lead={l('Що вже є, що робимо зараз і за що можна проголосувати.', 'Что уже есть, что делаем сейчас и за что можно проголосовать.', 'What’s done, what we’re building now and what you can vote on.')} />
            <div className="wrap page">
                <Wait data={site} retry={retry}>
                    {site && (
                        <div className="road">
                            <div>
                                {!site.roadmap.length && <p className="blank">{l('План скоро з’явиться.', 'План скоро появится.', 'The roadmap will be here soon.')}</p>}
                                {parts.map(([id, title, Icon]) => {
                                    const items = site.roadmap.filter((x) => x.status === id);
                                    return items.length > 0 && (
                                        <section className="road-part" data-state={id} key={id}>
                                            <h2><Icon size={22} />{title}</h2>
                                            <ul>{items.map((x) => <li key={x.id}><strong>{l(x.title)}</strong>{x.when && <small>{x.when}</small>}<p>{l(x.body)}</p></li>)}</ul>
                                        </section>
                                    );
                                })}
                            </div>
                            {site.polls.length > 0 && <aside>{site.polls.map((p) => <Poll key={p.id} poll={p} onChange={(next) => setSite({ ...site, polls: site.polls.map((x) => (x.id === next.id ? next : x)) })} />)}</aside>}
                        </div>
                    )}
                </Wait>
            </div>
        </>
    );
}
