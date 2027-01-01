import { useState } from 'react';
import { ArrowLeft, Link2 } from 'lucide-react';
import { article } from '../../shared/api';
import { Banner, Wait, date, newsCover, teaser, useL, useLoad, useSite } from '../core';

export default function News() {
    const l = useL();
    const { lang } = useSite();
    const [news, , retry] = useLoad('news');
    return (
        <>
            <Banner art="guild" who="mirel/joy" title={l('Новини', 'Новости', 'News')} lead={l('Що змінилося в грі та на сайті.', 'Что изменилось в игре и на сайте.', 'What’s changed in the game and on the site.')} />
            <div className="wrap page">
                <Wait data={news} retry={retry} empty={l('Новин ще немає. Перша буде тут.', 'Новостей пока нет. Первая будет здесь.', 'No news yet. The first one will land here.')}>
                    <div className="news-grid all">
                        {(news || []).map((n) => (
                            <a className="news-card" key={n.id} href={'/news/' + n.slug}>
                                <img src={newsCover(n)} alt="" loading="lazy" />
                                <time dateTime={n.published_at}>{date(n.published_at, lang)}</time>
                                <strong>{n.title[lang]}</strong>
                                <p>{teaser(n.body[lang], 150)}</p>
                            </a>
                        ))}
                    </div>
                </Wait>
            </div>
        </>
    );
}

/** Звичайний текст: порожній рядок — абзац, «- » — список, адреси стають посиланнями. */
export function Prose({ text }) {
    const links = (s) => s.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)])/g).map((x, i) => (i % 2 ? <a key={i} href={x} rel="noopener">{x.replace(/^https?:\/\//, '')}</a> : x));
    return text.trim().split(/\n\s*\n/).map((p, i) => {
        const rows = p.split('\n');
        if (rows.every((r) => /^\s*[-•]\s/.test(r))) return <ul key={i}>{rows.map((r, n) => <li key={n}>{links(r.replace(/^\s*[-•]\s/, ''))}</li>)}</ul>;
        if (/^#+\s/.test(p) && rows.length === 1) return <h2 key={i}>{p.replace(/^#+\s/, '')}</h2>;
        return <p key={i}>{rows.map((r, n) => <span key={n}>{n > 0 && <br />}{links(r)}</span>)}</p>;
    });
}

export function Article() {
    const l = useL();
    const { lang } = useSite();
    const [news] = useLoad('news');
    const [copied, setCopied] = useState(false);
    const more = (news || []).filter((n) => n.slug !== article.slug).slice(0, 3);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(location.href);
            setCopied(true);
        } catch {
            /* адресу видно в рядку браузера */
        }
    };
    return (
        <article className="wrap read">
            <a className="more" href="/news"><ArrowLeft size={17} />{l('Усі новини', 'Все новости', 'All news')}</a>
            <h1>{article.title[lang]}</h1>
            <div className="row read-meta">
                <time dateTime={article.published_at}>{date(article.published_at, lang)}</time>
                <button type="button" className="btn text sm" onClick={copy}><Link2 size={17} />{copied ? l('Скопійовано', 'Скопировано', 'Copied') : l('Скопіювати посилання', 'Скопировать ссылку', 'Copy link')}</button>
            </div>
            <img className="read-cover" src={newsCover(article)} alt="" />
            <div className="prose"><Prose text={article.body[lang]} /></div>
            {more.length > 0 && (
                <aside>
                    <h2>{l('Ще новини', 'Ещё новости', 'More news')}</h2>
                    <div className="news-grid">{more.map((n) => <a className="news-card" key={n.id} href={'/news/' + n.slug}><img src={newsCover(n)} alt="" loading="lazy" /><time>{date(n.published_at, lang)}</time><strong>{n.title[lang]}</strong></a>)}</div>
                </aside>
            )}
        </article>
    );
}
