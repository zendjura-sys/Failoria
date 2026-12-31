import { useEffect, useState } from 'react';
import { Check, Cpu, PackagePlus, Radio, RefreshCw, Trash2 } from 'lucide-react';

const pick = (lang) => (uk, ru, en) => [uk, ru, en][lang];

export function AdminDlcPanel({ user, engineVer, lang, t }) {
    const l = pick(lang);
    const [info, setInfo] = useState(null);
    const [loading, setLoading] = useState(true);
    const [userId, setUserId] = useState('');
    const [slug, setSlug] = useState('');
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState('');
    const [err, setErr] = useState('');

    async function load() {
        setLoading(true);
        setErr('');
        try {
            const token = await user.getIdToken();
            const res = await fetch('/dlc', {
                headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
                cache: 'no-store',
            });
            if (res.ok) {
                const data = await res.json();
                setInfo(data);
                if (!slug && data.packages?.length > 0) {
                    setSlug(data.packages[0].slug);
                }
            }
        } catch {
            setErr(t.error);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        if (user) load();
    }, [user]);

    async function grantDlc(e) {
        e.preventDefault();
        if (!userId || !slug || busy) return;
        setBusy(true);
        setMsg('');
        setErr('');
        try {
            const token = await user.getIdToken();
            const res = await fetch('/dlc/grant', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')?.content || '',
                },
                body: JSON.stringify({ user_id: Number(userId), slug: slug.trim() }),
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) throw new Error(data?.message || String(res.status));
            setMsg(
                l(
                    `Доступ до DLC «${data.slug}» видано для UID #${data.user_id}.`,
                    `Доступ к DLC «${data.slug}» выдан для UID #${data.user_id}.`,
                    `Granted DLC "${data.slug}" to UID #${data.user_id}.`,
                ),
            );
            setUserId('');
            await load();
        } catch (ex) {
            setErr(ex?.message || t.error);
        } finally {
            setBusy(false);
        }
    }

    async function revokeGrant(uid, dlcSlug) {
        if (busy) return;
        setBusy(true);
        setMsg('');
        setErr('');
        try {
            const token = await user.getIdToken();
            const res = await fetch(`/dlc/${uid}/${dlcSlug}`, {
                method: 'DELETE',
                headers: {
                    Accept: 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')?.content || '',
                },
            });
            if (res.ok) {
                setMsg(l(`Доступ до «${dlcSlug}» відкликано у UID #${uid}.`, `Доступ к «${dlcSlug}» отозван у UID #${uid}.`, `Revoked "${dlcSlug}" from UID #${uid}.`));
                await load();
            }
        } catch {
            setErr(t.error);
        } finally {
            setBusy(false);
        }
    }

    const packages = info?.packages || [];
    const grants = info?.grants || [];

    return (
        <div className="adm-stack">
            {msg && (
                <div className="status-msg" role="status">
                    {msg}
                </div>
            )}
            {err && (
                <div className="status-msg error" role="alert">
                    {err}
                </div>
            )}

            <div className="adm-split adm-split-even">
                {/* Grant DLC Form */}
                <form className="adm-panel adm-form" onSubmit={grantDlc}>
                    <div className="adm-panel-head">
                        <div className="adm-head-title">
                            <PackagePlus size={18} className="gold-ico" />
                            <h3>{l('Видати доступ до DLC (VEP1)', 'Выдать доступ к DLC (VEP1)', 'Grant DLC access (VEP1)')}</h3>
                        </div>
                        <button type="button" className="btn outline xs" onClick={load} disabled={loading}>
                            <RefreshCw size={13} />
                        </button>
                    </div>

                    <p className="muted-copy small">
                        {l(
                            'Покладіть перевірені файли <slug>.vea і <slug>.vep у storage/app/private/dlc — після цього можна видавати доступ будь-якому гравцеві без SSH.',
                            'Положите проверенные файлы <slug>.vea и <slug>.vep в storage/app/private/dlc — после этого можно выдавать доступ любому игроку без SSH.',
                            'Place verified <slug>.vea and <slug>.vep files in storage/app/private/dlc, then grant access directly from here without SSH.',
                        )}
                    </p>

                    <div className="adm-field-pair">
                        <label>
                            {l('UID користувача (users.id)', 'UID пользователя (users.id)', 'User ID (users.id)')}
                            <input
                                type="number"
                                min={1}
                                required
                                value={userId}
                                onChange={(e) => setUserId(e.target.value)}
                                placeholder="1"
                            />
                        </label>
                        <label>
                            {l('ID пакета DLC (slug)', 'ID пакета DLC (slug)', 'DLC slug')}
                            <input
                                required
                                list="dlc-packages-list"
                                value={slug}
                                onChange={(e) => setSlug(e.target.value)}
                                placeholder="bonus"
                            />
                            <datalist id="dlc-packages-list">
                                {packages.map((p) => (
                                    <option key={p.slug} value={p.slug}>
                                        {p.slug} ({(p.bytes / 1048576).toFixed(2)} MiB)
                                    </option>
                                ))}
                            </datalist>
                        </label>
                    </div>

                    <div className="adm-form-foot">
                        <span className="muted-copy small">
                            <Cpu size={13} className="inline-ico" /> Valkyrie v{engineVer} · SHA-256 VEP1
                        </span>
                        <button type="submit" className="btn gold sm" disabled={busy || !userId || !slug}>
                            <Check size={15} />
                            {l('Видати DLC', 'Выдать DLC', 'Grant DLC')}
                        </button>
                    </div>
                </form>

                {/* Available Packages on Disk */}
                <section className="adm-panel">
                    <div className="adm-panel-head">
                        <div className="adm-head-title">
                            <Radio size={18} className="cyan-ico" />
                            <h3>{l('Знайдені пакети у storage/app/private/dlc', 'Найденные пакеты в storage/app/private/dlc', 'Packages in storage/app/private/dlc')}</h3>
                        </div>
                        <span className="adm-badge cyan">{packages.length}</span>
                    </div>
                    {packages.length === 0 ? (
                        <p className="muted-copy small">
                            {l(
                                'У каталозі ще немає .vea/.vep пакетів. Формат маніфесту описано в WEBSITE.md.',
                                'В каталоге пока нет .vea/.vep пакетов. Формат манифеста описан в WEBSITE.md.',
                                'No .vea/.vep packages found yet. See WEBSITE.md for manifest format.',
                            )}
                        </p>
                    ) : (
                        <div className="adm-table-wrap">
                            <table className="adm-table">
                                <thead>
                                    <tr>
                                        <th>Slug</th>
                                        <th>{l('Розмір', 'Размер', 'Size')}</th>
                                        <th>VEP1</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {packages.map((p) => (
                                        <tr key={p.slug}>
                                            <td>
                                                <strong>{p.slug}</strong>
                                            </td>
                                            <td>{(p.bytes / 1048576).toFixed(2)} MiB</td>
                                            <td>
                                                <span className={'adm-badge ' + (p.valid ? 'cyan' : 'danger')}>
                                                    {p.valid ? 'OK ✓' : 'INVALID'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>

            {/* Active Grants Table */}
            <section className="adm-panel">
                <div className="adm-panel-head">
                    <h3>{l('Активні права DLC (dlc_grants)', 'Активные права DLC (dlc_grants)', 'Active DLC grants')}</h3>
                    <span className="adm-badge gold">{grants.length}</span>
                </div>
                {grants.length === 0 ? (
                    <p className="muted-copy small">
                        {l('Активних виданих DLC поки немає.', 'Активных выданных DLC пока нет.', 'No active DLC grants yet.')}
                    </p>
                ) : (
                    <div className="adm-table-wrap">
                        <table className="adm-table">
                            <thead>
                                <tr>
                                    <th>UID</th>
                                    <th>{l('Гравець', 'Игрок', 'Player')}</th>
                                    <th>DLC</th>
                                    <th>SHA-256</th>
                                    <th>{l('Розмір', 'Размер', 'Size')}</th>
                                    <th>{l('Дії', 'Действия', 'Actions')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {grants.map((g) => (
                                    <tr key={`${g.user_id}-${g.slug}`}>
                                        <td>
                                            <code>#{g.user_id}</code>
                                        </td>
                                        <td>
                                            <strong>{g.user_name}</strong>
                                            {g.user_login && <div className="adm-sub-txt">@{g.user_login}</div>}
                                        </td>
                                        <td>
                                            <span className="adm-badge gold">{g.slug}</span>
                                        </td>
                                        <td>
                                            <code>{g.digest.slice(0, 12)}…</code>
                                        </td>
                                        <td>{(g.bytes / 1048576).toFixed(2)} MiB</td>
                                        <td>
                                            <button
                                                type="button"
                                                className="btn danger-outline xs"
                                                disabled={busy}
                                                onClick={() => revokeGrant(g.user_id, g.slug)}
                                            >
                                                <Trash2 size={12} />
                                                {l('Відкликати', 'Отозвать', 'Revoke')}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
}
