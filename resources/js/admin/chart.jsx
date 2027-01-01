import { useEffect, useId, useRef, useState } from 'react';
import { useAdmin } from './kit';

const nice = (max) => {
    const step = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
    return [1, 2, 4, 5, 10].map((k) => k * step).find((v) => v >= max) || 4;
};

/** Один ряд по днях: лінія, заливка, перехрестя. Стрілки рухають день. */
export function DayChart({ days, series, name }) {
    const { lang, l } = useAdmin();
    const box = useRef(null);
    const fill = useId();
    const [width, setWidth] = useState(700);
    const [at, setAt] = useState(null);
    useEffect(() => {
        const watch = new ResizeObserver(([e]) => setWidth(Math.max(260, e.contentRect.width)));
        watch.observe(box.current);
        return () => watch.disconnect();
    }, []);
    const height = 240, left = 44, right = 12, top = 12, bottom = 28;
    const max = Math.max(4, nice(Math.max(...series)));
    const x = (i) => left + ((width - left - right) * i) / Math.max(1, days.length - 1);
    const y = (v) => top + (height - top - bottom) * (1 - v / max);
    const day = (d, long) => new Date(d + 'T12:00:00').toLocaleDateString(['uk', 'ru', 'en-GB'][lang], { day: 'numeric', month: long ? 'long' : 'short' });
    const line = series.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const every = Math.ceil(days.length / Math.max(2, Math.floor(width / 110)));
    const move = (e) => {
        const r = box.current.getBoundingClientRect();
        setAt(Math.max(0, Math.min(days.length - 1, Math.round(((e.clientX - r.left - left) / (width - left - right)) * (days.length - 1)))));
    };
    const key = (e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        setAt((i) => Math.max(0, Math.min(days.length - 1, (i ?? days.length - 1) + step)));
    };
    return (
        <div className="chart" ref={box} onPointerMove={move} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)} tabIndex={0}
            role="img" aria-label={l(`${name} по днях. Найбільше: ${Math.max(...series)}`, `${name} по дням. Максимум: ${Math.max(...series)}`, `${name} by day. Peak: ${Math.max(...series)}`)}>
            <svg width={width} height={height} aria-hidden="true">
                <linearGradient id={fill} x2="0" y2="1"><stop stopColor="var(--chart)" stopOpacity=".18" /><stop offset="1" stopColor="var(--chart)" stopOpacity="0" /></linearGradient>
                {[0, 0.5, 1].map((k) => (
                    <g key={k}><line x1={left} x2={width - right} y1={y(max * k)} y2={y(max * k)} className="grid" /><text x={left - 8} y={y(max * k) + 4} textAnchor="end">{max * k}</text></g>
                ))}
                {days.map((d, i) => i % every === 0 && i < days.length - every / 2 && <text key={d} x={x(i)} y={height - 6} textAnchor={i ? 'middle' : 'start'}>{day(d)}</text>)}
                <path d={`${line}L${x(series.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={`url(#${CSS.escape(fill)})`} />
                <path d={line} className="line" />
                {at !== null && <><line x1={x(at)} x2={x(at)} y1={top} y2={y(0)} className="cross" /><circle cx={x(at)} cy={y(series[at])} r="5" className="dot" /></>}
            </svg>
            {at !== null && <div className="tip" style={{ left: Math.min(Math.max(x(at), 70), width - 70) }}><b>{series[at]}</b> {day(days[at], true)}</div>}
        </div>
    );
}

export function Bars({ items, label }) {
    const max = Math.max(1, ...items.map((i) => i.total));
    const sum = items.reduce((n, i) => n + i.total, 0) || 1;
    return (
        <ul className="bars">
            {items.map((i) => (
                <li key={i.name} title={Math.round((i.total / sum) * 100) + '%'}>
                    <span>{label(i.name)}</span><b>{i.total}</b><i><u style={{ width: (i.total / max) * 100 + '%' }} /></i>
                </li>
            ))}
        </ul>
    );
}
