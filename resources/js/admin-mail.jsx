import { useEffect, useState } from 'react';
import {
    Check,
    History,
    Mail,
    Save,
    Send,
    Server,
    Trash2,
    Users,
} from 'lucide-react';

const pick = (lang) => (uk, ru, en) => [uk, ru, en][lang];

export function AdminMailPanel({ user, settingsDraft, updateDraft, saveSettings, savingSettings, lang, t }) {
    const l = pick(lang);
    const [mailInfo, setMailInfo] = useState(null);
    const [testTo, setTestTo] = useState(user?.email || '');
    const [testing, setTesting] = useState(false);

    const [audience, setAudience] = useState('subscribed');
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('');
    const [sending, setSending] = useState(false);

    const [msg, setMsg] = useState('');
    const [err, setErr] = useState('');

    async function loadMail() {
        try {
            const token = await user.getIdToken();
            const res = await fetch('/mail', {
                headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
                cache: 'no-store',
            });
            if (res.ok) {
                const data = await res.json();
                setMailInfo(data);
            }
        } catch {
            /* ignore */
        }
    }

    useEffect(() => {
        if (user) loadMail();
    }, [user]);

    async function sendTest(e) {
        e.preventDefault();
        if (!testTo || testing) return;
        setTesting(true);
        setMsg('');
        setErr('');
        try {
            const token = await user.getIdToken();
            const res = await fetch('/mail/test', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')?.content || '',
                },
                body: JSON.stringify({ to: testTo }),
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) throw new Error(data?.message || String(res.status));
            setMsg(
                l(
                    `Тестовий лист надіслано на ${data.to} (драйвер: ${data.mailer}).`,
                    `Тестовое письмо отправлено на ${data.to} (драйвер: ${data.mailer}).`,
                    `Test email sent to ${data.to} (driver: ${data.mailer}).`,
                ),
            );
        } catch (ex) {
            setErr(ex?.message || t.error);
        } finally {
            setTesting(false);
        }
    }

    async function sendBroadcast(e) {
        e.preventDefault();
        if (!subject.trim() || !body.trim() || sending) return;
        const count = mailInfo?.counts?.[audience] ?? 0;
        const confirmText = l(
            `Надіслати розсилку "${subject}"? Отримувачів: ${count}.`,
            `Отправить рассылку "${subject}"? Получателей: ${count}.`,
            `Send broadcast "${subject}" to ${count} recipients?`,
        );
        if (!window.confirm(confirmText)) return;

        setSending(true);
        setMsg('');
        setErr('');
        try {
            const token = await user.getIdToken();
            const res = await fetch('/mail/broadcast', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')?.content || '',
                },
                body: JSON.stringify({ subject, body, audience }),
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) throw new Error(data?.message || String(res.status));
            setMsg(
                l(
                    `Розсилку завершено: надіслано ${data.sent_count} із ${data.recipients_total}` +
                        (data.failed_count > 0 ? ` (помилок: ${data.failed_count})` : ''),
                    `Рассылка завершена: отправлено ${data.sent_count} из ${data.recipients_total}` +
                        (data.failed_count > 0 ? ` (ошибок: ${data.failed_count})` : ''),
                    `Broadcast finished: sent ${data.sent_count} of ${data.recipients_total}` +
                        (data.failed_count > 0 ? ` (failed: ${data.failed_count})` : ''),
                ),
            );
            setSubject('');
            setBody('');
            await loadMail();
        } catch (ex) {
            setErr(ex?.message || t.error);
        } finally {
            setSending(false);
        }
    }

    const counts = mailInfo?.counts || { subscribed: 0, all_email: 0, staff: 0 };
    const history = mailInfo?.history || [];
    const diag = settingsDraft?.diagnostics || {};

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
                {/* Left: SMTP Settings (zero .env) + Test Email */}
                <div className="adm-stack">
                    {settingsDraft && (
                        <form
                            className="adm-panel adm-form"
                            onSubmit={(e) => {
                                e.preventDefault();
                                saveSettings({
                                    mail_mailer: settingsDraft.mail_mailer,
                                    mail_host: settingsDraft.mail_host,
                                    mail_port: Number(settingsDraft.mail_port || 587),
                                    mail_encryption: settingsDraft.mail_encryption || 'tls',
                                    mail_username: settingsDraft.mail_username,
                                    mail_password: settingsDraft.mail_password,
                                    mail_from_address: settingsDraft.mail_from_address,
                                    mail_from_name: settingsDraft.mail_from_name,
                                }).then(() => loadMail());
                            }}
                        >
                            <div className="adm-panel-head">
                                <div className="adm-head-title">
                                    <Server size={18} className="gold-ico" />
                                    <h3>{l('Налаштування пошти (SMTP без .env)', 'Настройки почты (SMTP без .env)', 'SMTP Mail configuration')}</h3>
                                </div>
                                <span className={'adm-badge ' + (diag.mail_configured ? 'cyan' : 'gold')}>
                                    {settingsDraft.mail_mailer || 'log'}
                                </span>
                            </div>

                            <div className="adm-field-pair">
                                <label>
                                    {l('Драйвер відправки', 'Драйвер отправки', 'Mail transport')}
                                    <select
                                        value={settingsDraft.mail_mailer || 'log'}
                                        onChange={(e) => updateDraft('mail_mailer', e.target.value)}
                                    >
                                        <option value="smtp">SMTP (бойовий)</option>
                                        <option value="sendmail">Sendmail (локальний)</option>
                                        <option value="log">Log (тест у laravel.log)</option>
                                    </select>
                                </label>
                                <label>
                                    {l('Шифрування', 'Шифрование', 'Encryption')}
                                    <select
                                        value={settingsDraft.mail_encryption || 'tls'}
                                        onChange={(e) => updateDraft('mail_encryption', e.target.value)}
                                    >
                                        <option value="tls">STARTTLS (587)</option>
                                        <option value="ssl">SSL/TLS (465)</option>
                                        <option value="none">None (25)</option>
                                    </select>
                                </label>
                            </div>

                            <div className="adm-field-pair">
                                <label>
                                    SMTP Host
                                    <input
                                        value={settingsDraft.mail_host || ''}
                                        onChange={(e) => updateDraft('mail_host', e.target.value)}
                                        placeholder="smtp.mailgun.org / smtp.gmail.com"
                                    />
                                </label>
                                <label>
                                    SMTP Port
                                    <input
                                        type="number"
                                        min={1}
                                        max={65535}
                                        value={settingsDraft.mail_port ?? 587}
                                        onChange={(e) => updateDraft('mail_port', e.target.value)}
                                    />
                                </label>
                            </div>

                            <div className="adm-field-pair">
                                <label>
                                    SMTP Username
                                    <input
                                        value={settingsDraft.mail_username || ''}
                                        onChange={(e) => updateDraft('mail_username', e.target.value)}
                                        placeholder="noreply@failoria.sbs"
                                    />
                                </label>
                                <label>
                                    <span className="label-between">
                                        <span>SMTP Password</span>
                                        {settingsDraft.has_mail_password && (
                                            <span className="adm-badge cyan">{settingsDraft.mail_password_hint}</span>
                                        )}
                                    </span>
                                    <input
                                        type="password"
                                        autoComplete="new-password"
                                        value={settingsDraft.mail_password || ''}
                                        onChange={(e) => updateDraft('mail_password', e.target.value)}
                                        placeholder={
                                            settingsDraft.has_mail_password
                                                ? l('Збережено (залиште порожнім)', 'Сохранён (оставьте пустым)', 'Saved (leave blank)')
                                                : '••••••••'
                                        }
                                    />
                                </label>
                            </div>

                            <div className="adm-field-pair">
                                <label>
                                    {l('Адреса відправника (From)', 'Адрес отправителя (From)', 'From address')}
                                    <input
                                        type="email"
                                        value={settingsDraft.mail_from_address || ''}
                                        onChange={(e) => updateDraft('mail_from_address', e.target.value)}
                                        placeholder="noreply@failoria.sbs"
                                    />
                                </label>
                                <label>
                                    {l('Ім’я відправника', 'Имя отправителя', 'From name')}
                                    <input
                                        value={settingsDraft.mail_from_name || ''}
                                        onChange={(e) => updateDraft('mail_from_name', e.target.value)}
                                        placeholder="Failoria"
                                    />
                                </label>
                            </div>

                            <div className="adm-form-foot">
                                {settingsDraft.has_mail_password ? (
                                    <button
                                        type="button"
                                        className="btn danger-outline xs"
                                        disabled={savingSettings}
                                        onClick={() => saveSettings({ clear_mail_password: true })}
                                    >
                                        <Trash2 size={13} />
                                        {l('Очистити пароль', 'Очистить пароль', 'Clear password')}
                                    </button>
                                ) : (
                                    <span className="muted-copy small">
                                        {l('Пароль шифрується у БД (AES-256).', 'Пароль шифруется в БД (AES-256).', 'Password is encrypted in DB (AES-256).')}
                                    </span>
                                )}
                                <button type="submit" className="btn gold sm" disabled={savingSettings}>
                                    <Save size={15} />
                                    {l('Зберегти пошту', 'Сохранить почту', 'Save mail settings')}
                                </button>
                            </div>
                        </form>
                    )}

                    {/* Test Email Box */}
                    <form className="adm-panel adm-form" onSubmit={sendTest}>
                        <div className="adm-panel-head">
                            <div className="adm-head-title">
                                <Mail size={17} className="cyan-ico" />
                                <h3>{l('Перевірка відправки (Тестовий лист)', 'Проверка отправки (Тестовое письмо)', 'Send test email')}</h3>
                            </div>
                        </div>
                        <div className="adm-deploy-actions">
                            <input
                                type="email"
                                required
                                style={{ flex: 1, minWidth: 200 }}
                                value={testTo}
                                onChange={(e) => setTestTo(e.target.value)}
                                placeholder="admin@failoria.sbs"
                            />
                            <button type="submit" className="btn cyan-outline sm" disabled={testing || !testTo}>
                                <Send size={14} />
                                {testing ? '…' : l('Надіслати тест', 'Отправить тест', 'Send test')}
                            </button>
                        </div>
                    </form>
                </div>

                {/* Right: Broadcast Composer */}
                <form className="adm-panel adm-form" onSubmit={sendBroadcast}>
                    <div className="adm-panel-head">
                        <div className="adm-head-title">
                            <Send size={18} className="cyan-ico" />
                            <h3>{l('Створити e-mail розсилку', 'Создать e-mail рассылку', 'Compose email broadcast')}</h3>
                        </div>
                        <span className="adm-badge gold">
                            <Users size={12} /> {counts[audience] ?? 0}
                        </span>
                    </div>

                    <p className="muted-copy small">
                        {l(
                            'Лист автоматично оформлюється у фірмовому стилі Failoria та містить безпечне посилання для відписки в один клік.',
                            'Письмо автоматически оформляется в фирменном стиле Failoria и содержит безопасную ссылку отписки в один клик.',
                            'Emails are automatically styled with the Failoria template and include a one-click unsubscribe link.',
                        )}
                    </p>

                    <label>
                        {l('Аудиторія отримувачів', 'Аудитория получателей', 'Recipient audience')}
                        <select value={audience} onChange={(e) => setAudience(e.target.value)}>
                            <option value="subscribed">
                                {l('Підписані гравці', 'Подписанные игроки', 'Subscribed players')} ({counts.subscribed})
                            </option>
                            <option value="all_email">
                                {l('Усі акаунти з e-mail (важливі сповіщення)', 'Все аккаунты с e-mail (важные уведомления)', 'All accounts with email (important notices)')} ({counts.all_email})
                            </option>
                            <option value="staff">
                                {l('Лише команда та адміністрація', 'Только команда и администрация', 'Staff & administrators only')} ({counts.staff})
                            </option>
                        </select>
                    </label>

                    <label>
                        {l('Тема листа', 'Тема письма', 'Email subject')}
                        <input
                            required
                            minLength={3}
                            maxLength={200}
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder={l('Failoria v0.22 — Нова глава та Бібліотека модів!', 'Failoria v0.22 — Новая глава и Библиотека модов!', 'Failoria v0.22 — New chapter & Mod Library!')}
                        />
                    </label>

                    <label>
                        {l('Текст розсилки', 'Текст рассылки', 'Message body')}
                        <textarea
                            required
                            rows={8}
                            minLength={5}
                            maxLength={10000}
                            value={body}
                            onChange={(e) => setBody(e.target.value)}
                            placeholder={l('Привіт, мандрівнику! Ми оновили Failoria…', 'Привет, путник! Мы обновили Failoria…', 'Hello traveler! We have just updated Failoria…')}
                        />
                    </label>

                    <div className="adm-form-foot">
                        <span className="muted-copy small">
                            {l(`Обрано отримувачів: ${counts[audience] ?? 0}`, `Выбрано получателей: ${counts[audience] ?? 0}`, `Selected recipients: ${counts[audience] ?? 0}`)}
                        </span>
                        <button
                            type="submit"
                            className="btn gold sm"
                            disabled={sending || !subject.trim() || !body.trim() || (counts[audience] ?? 0) === 0}
                        >
                            <Send size={15} />
                            {sending
                                ? l('Надсилання…', 'Отправка…', 'Sending…')
                                : l('Надіслати розсилку', 'Отправить рассылку', 'Send broadcast')}
                        </button>
                    </div>
                </form>
            </div>

            {/* Broadcast History */}
            <section className="adm-panel">
                <div className="adm-panel-head">
                    <div className="adm-head-title">
                        <History size={17} className="gold-ico" />
                        <h3>{l('Історія розсилок', 'История рассылок', 'Broadcast history')}</h3>
                    </div>
                </div>
                {history.length === 0 ? (
                    <p className="muted-copy small">
                        {l('Розсилок ще не проводилося.', 'Рассылок ещё не проводилось.', 'No broadcasts sent yet.')}
                    </p>
                ) : (
                    <div className="adm-table-wrap">
                        <table className="adm-table">
                            <thead>
                                <tr>
                                    <th>{l('Тема', 'Тема', 'Subject')}</th>
                                    <th>{l('Аудиторія', 'Аудитория', 'Audience')}</th>
                                    <th>{l('Статус', 'Статус', 'Status')}</th>
                                    <th>{l('Надіслано / Помилок', 'Отправлено / Ошибок', 'Sent / Failed')}</th>
                                    <th>{l('Дата', 'Дата', 'Date')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {history.map((b) => (
                                    <tr key={b.id}>
                                        <td>
                                            <strong>{b.subject}</strong>
                                        </td>
                                        <td>
                                            <code>{b.audience}</code>
                                        </td>
                                        <td>
                                            <span
                                                className={
                                                    'adm-badge ' +
                                                    (b.status === 'sent'
                                                        ? 'cyan'
                                                        : b.status === 'partial'
                                                          ? 'gold'
                                                          : 'danger')
                                                }
                                            >
                                                {b.status}
                                            </span>
                                        </td>
                                        <td>
                                            <Check size={12} className="cyan-ico inline-ico" /> {b.sent_count} / {b.recipients_total}
                                            {b.failed_count > 0 && <span className="danger-txt"> (✗ {b.failed_count})</span>}
                                        </td>
                                        <td>{(b.sent_at || '').slice(0, 19)}</td>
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
