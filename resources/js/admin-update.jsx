import { useEffect, useRef, useState } from 'react';
import {
    AlertTriangle,
    Check,
    Copy,
    GitBranch,
    History,
    RefreshCw,
    Rocket,
    RotateCcw,
    ShieldCheck,
    Terminal,
    X,
} from 'lucide-react';

const pick = (lang) => (uk, ru, en) => [uk, ru, en][lang];

export function SiteUpdatePanel({ user, lang, t }) {
    const l = pick(lang);
    const [info, setInfo] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [err, setErr] = useState('');
    const [msg, setMsg] = useState('');
    const [copied, setCopied] = useState(false);
    const [modalAction, setModalAction] = useState(null); // 'update' | 'rollback' | null
    const [password, setPassword] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [modalErr, setModalErr] = useState('');
    const wasBusyRef = useRef(false);
    const logRef = useRef(null);

    async function fetchUpdate(path = '/update') {
        const token = await user.getIdToken();
        const res = await fetch(path, {
            headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
            cache: 'no-store',
        });
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
    }

    async function loadFull(fresh = false) {
        setRefreshing(true);
        setErr('');
        try {
            const data = await fetchUpdate(fresh ? '/update?fresh=1' : '/update');
            setInfo(data);
        } catch (e) {
            setErr(l('Не вдалося завантажити статус оновлень.', 'Не удалось загрузить статус обновлений.', 'Failed to load deploy status.'));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }

    useEffect(() => {
        if (!user) return;
        loadFull(false);
    }, [user]);

    // Live polling every 2.5s while pending or running
    useEffect(() => {
        if (!user || !info) return;
        if (wasBusyRef.current && !info.busy) {
            wasBusyRef.current = false;
            loadFull(true);
            return;
        }
        if (!info.busy) return;
        wasBusyRef.current = true;
        const timer = setInterval(async () => {
            try {
                const st = await fetchUpdate('/update/status');
                setInfo((prev) => ({ ...(prev || {}), ...st }));
            } catch {
                /* keep polling until server comes back after brief reload */
            }
        }, 2500);
        return () => clearInterval(timer);
    }, [user, info?.busy]);

    useEffect(() => {
        if (logRef.current) {
            logRef.current.scrollTop = logRef.current.scrollHeight;
        }
    }, [info?.log]);

    async function handleConfirm(e) {
        e.preventDefault();
        if (!modalAction || !password || submitting) return;
        setSubmitting(true);
        setModalErr('');
        setMsg('');
        try {
            const token = await user.getIdToken();
            const res = await fetch('/update', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')?.content || '',
                },
                body: JSON.stringify({ action: modalAction, password }),
            });
            const payload = await res.json().catch(() => null);
            if (!res.ok) {
                throw new Error(
                    res.status === 422
                        ? l('Невірний пароль акаунту.', 'Неверный пароль аккаунта.', 'Invalid account password.')
                        : res.status === 403
                          ? l('Запускати деплой може лише власник сервера.', 'Запускать деплой может только владелец сервера.', 'Only the server owner can trigger deploys.')
                          : res.status === 409
                            ? l('Оновлення вже виконується.', 'Обновление уже выполняется.', 'A deploy is already in progress.')
                            : payload?.message || t.error,
                );
            }
            setInfo((prev) => ({ ...(prev || {}), ...payload }));
            setMsg(
                modalAction === 'rollback'
                    ? l('Запит на відкат передано службі. Це займе кілька секунд.', 'Запрос на откат передан службе. Это займёт несколько секунд.', 'Rollback requested. This will take a few seconds.')
                    : l('Запит на оновлення передано службі. Слідкуйте за журналом нижче.', 'Запрос на обновление передан службе. Следите за журналом ниже.', 'Update queued. Watch the live log below.'),
            );
            setModalAction(null);
            setPassword('');
        } catch (ex) {
            setModalErr(ex?.message || t.error);
        } finally {
            setSubmitting(false);
        }
    }

    const installCmd = `sudo bash /var/www/failoria/deploy/update/install.sh ${user?.id || 1} ${info?.branch || 'failoria-site-redesign'}`;

    const copyInstall = async () => {
        try {
            await navigator.clipboard.writeText(installCmd);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            /* ignore */
        }
    };

    const steps = [
        l('Бекап БД', 'Бекап БД', 'DB backup'),
        l('Збірка у клоні', 'Сборка в клоне', 'Clone & build'),
        l('Заміна коду', 'Замена кода', 'Swap & migrate'),
        l('Перевірка HTTP', 'Проверка HTTP', 'Health check'),
    ];

    if (loading && !info) {
        return <div className="adm-loading">{t.check}</div>;
    }

    const news = info?.news;
    const history = info?.history || [];
    const last = info?.last;
    const currentStep = info?.step ?? 0;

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

            {/* Top Control Card */}
            <section className="adm-panel">
                <div className="adm-panel-head">
                    <div className="adm-head-title">
                        <Rocket size={18} className="gold-ico" />
                        <h3>{l('Оновлення сайту з адмін-панелі (systemd)', 'Обновление сайта из админ-панели (systemd)', 'One-click Site Deploy (systemd)')}</h3>
                    </div>
                    <div className="adm-deploy-badges">
                        <span className={'adm-badge ' + (info?.busy ? 'gold' : info?.ready ? 'cyan' : 'muted')}>
                            {info?.busy
                                ? l('Виконується…', 'Выполняется…', 'Running…')
                                : info?.ready
                                  ? l('Служба активна', 'Служба активна', 'Service ready')
                                  : l('Потрібне налаштування', 'Нужна настройка', 'Setup required')}
                        </span>
                        <button
                            type="button"
                            className="btn outline xs"
                            disabled={refreshing}
                            onClick={() => loadFull(true)}
                        >
                            <RefreshCw size={13} />
                            {l('Перевірити GitHub', 'Проверить GitHub', 'Check GitHub')}
                        </button>
                    </div>
                </div>

                <div className="adm-diag-box">
                    <div>
                        <span>{l('Репозиторій і гілка', 'Репозиторий и ветка', 'Repository & branch')}</span>
                        <code>
                            {info?.repo} @ {info?.branch}
                        </code>
                    </div>
                    <div>
                        <span>{l('Поточна версія (REVISION)', 'Текущая версия (REVISION)', 'Running revision')}</span>
                        <code>{info?.current || l('Не зафіксовано (запустіть перший деплой)', 'Не зафиксировано (запустите первый деплой)', 'Not stamped yet')}</code>
                    </div>
                    <div>
                        <span>{l('Власник деплою', 'Владелец деплоя', 'Deploy owner')}</span>
                        <strong className={info?.owner ? 'cyan-txt' : ''}>
                            {info?.owner_id
                                ? `UID #${info.owner_id}${info.owner ? ' · ' + l('це ви ✓', 'это вы ✓', 'you ✓') : ''}`
                                : l('Не призначено', 'Не назначен', 'Not assigned')}
                        </strong>
                    </div>
                    <div>
                        <span>{l('Останній запуск', 'Последний запуск', 'Last run')}</span>
                        <strong className={last?.state === 'failed' ? 'danger-txt' : last?.state === 'done' ? 'cyan-txt' : ''}>
                            {last ? `${last.action} · ${last.state} (${last.by})` : '—'}
                        </strong>
                    </div>
                </div>

                {!info?.ready ? (
                    <div className="adm-setup-box spaced-top">
                        <div className="adm-setup-head">
                            <ShieldCheck size={17} className="cyan-ico" />
                            <strong>{l('Одноразове підключення на сервері (30 секунд)', 'Одноразовое подключение на сервере (30 секунд)', 'One-time server setup (30 seconds)')}</strong>
                        </div>
                        <p className="muted-copy small">
                            {l(
                                'Веб-сервер ніколи не виконує shell-команд напряму. Кнопка в адмінці лише записує слово «update» або «rollback» у файл запиту, а привілейована systemd-служба бере репозиторій і гілку з /etc/failoria/update.conf (куди www-data не має запису). Виконайте цю команду один раз по SSH:',
                                'Веб-сервер никогда не выполняет shell-команды напрямую. Кнопка в админке лишь записывает слово «update» или «rollback» в файл запроса, а привилегированная systemd-служба берёт репозиторий и ветку из /etc/failoria/update.conf (куда www-data не имеет записи). Выполните эту команду один раз по SSH:',
                                'The web server never executes shell commands directly. Admin writes a single word ("update" or "rollback") to a request file watched by systemd, while repo & branch live in root-only /etc/failoria/update.conf. Run this once over SSH:',
                            )}
                        </p>
                        <div className="adm-cmd-row">
                            <code>{installCmd}</code>
                            <button type="button" className="btn outline xs" onClick={copyInstall}>
                                {copied ? <Check size={13} /> : <Copy size={13} />}
                                {copied ? l('Скопійовано', 'Скопировано', 'Copied') : l('Копіювати', 'Копировать', 'Copy')}
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* 4-Step Progress Bar */}
                        {(info.busy || last) && (
                            <div className="adm-deploy-steps spaced-top">
                                {steps.map((label, idx) => {
                                    const done = currentStep > idx;
                                    const active = info.busy && currentStep === idx;
                                    return (
                                        <div
                                            key={label}
                                            className={
                                                'adm-step ' + (done ? 'done' : active ? 'active' : '')
                                            }
                                        >
                                            <span className="adm-step-num">{done ? '✓' : idx + 1}</span>
                                            <span>{label}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* Action Buttons */}
                        <div className="adm-deploy-actions spaced-top">
                            {info.owner ? (
                                <>
                                    <button
                                        type="button"
                                        className="btn gold sm"
                                        disabled={info.busy}
                                        onClick={() => {
                                            setModalErr('');
                                            setPassword('');
                                            setModalAction('update');
                                        }}
                                    >
                                        <Rocket size={15} />
                                        {l('Оновити сайт із GitHub', 'Обновить сайт с GitHub', 'Deploy latest from GitHub')}
                                    </button>
                                    <button
                                        type="button"
                                        className="btn danger-outline sm"
                                        disabled={info.busy}
                                        onClick={() => {
                                            setModalErr('');
                                            setPassword('');
                                            setModalAction('rollback');
                                        }}
                                    >
                                        <RotateCcw size={15} />
                                        {l('Відкотити попередню версію', 'Откатить предыдущую версию', 'Rollback previous version')}
                                    </button>
                                </>
                            ) : (
                                <p className="muted-copy small">
                                    {l(
                                        `Перегляд журналу доступний усім адміністраторам, але запускати деплой може лише призначений власник (UID #${info.owner_id}).`,
                                        `Просмотр журнала доступен всем администраторам, но запускать деплой может только назначенный владелец (UID #${info.owner_id}).`,
                                        `All admins can inspect logs, but only the server owner (UID #${info.owner_id}) can trigger deploys.`,
                                    )}
                                </p>
                            )}
                        </div>
                    </>
                )}
            </section>

            {/* Split: Incoming GitHub Commits + Live Log */}
            <div className="adm-split adm-split-even">
                <section className="adm-panel">
                    <div className="adm-panel-head">
                        <div className="adm-head-title">
                            <GitBranch size={17} className="cyan-ico" />
                            <h3>{l('Що нового у гілці GitHub', 'Что нового в ветке GitHub', 'Incoming GitHub commits')}</h3>
                        </div>
                        {Array.isArray(news) && (
                            <span className={'adm-badge ' + (news.length > 0 ? 'gold' : 'cyan')}>
                                {news.length > 0 ? `+${news.length}` : l('Актуально', 'Актуально', 'Up to date')}
                            </span>
                        )}
                    </div>
                    {news === null || news === undefined ? (
                        <p className="muted-copy small">
                            {l(
                                'Не вдалося порівняти коміти (файл REVISION ще не створено або GitHub API недоступний). Оновити сайт усе одно можна.',
                                'Не удалось сравнить коммиты (файл REVISION ещё не создан или GitHub API недоступен). Обновить сайт всё равно можно.',
                                'Unable to compare commits (REVISION not stamped yet or GitHub API unreachable). You can still deploy.',
                            )}
                        </p>
                    ) : news.length === 0 ? (
                        <p className="muted-copy small">
                            {l('На сервері вже працює найновіший коміт цієї гілки.', 'На сервере уже работает новейший коммит этой ветки.', 'The server is already running the latest commit on this branch.')}
                        </p>
                    ) : (
                        <ul className="adm-commit-list">
                            {news.map((c) => (
                                <li key={c.sha}>
                                    <code>{c.sha}</code>
                                    <span>{c.message}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <section className="adm-panel">
                    <div className="adm-panel-head">
                        <div className="adm-head-title">
                            <Terminal size={17} className="gold-ico" />
                            <h3>{l('Журнал останнього деплою', 'Журнал последнего деплоя', 'Deploy log')}</h3>
                        </div>
                        {info?.busy && <span className="adm-badge gold">LIVE</span>}
                    </div>
                    <pre className="adm-log-box" ref={logRef}>
                        {info?.log || l('Журнал порожній. Після першого запуску failoria-update тут з’явиться хід деплою у реальному часі.', 'Журнал пуст. После первого запуска failoria-update здесь появится ход деплоя в реальном времени.', 'Log is empty. Live deploy output will stream here once triggered.')}
                    </pre>
                </section>
            </div>

            {/* History Table */}
            <section className="adm-panel">
                <div className="adm-panel-head">
                    <div className="adm-head-title">
                        <History size={17} className="cyan-ico" />
                        <h3>{l('Історія оновлень (останні 20)', 'История обновлений (последние 20)', 'Deploy history (last 20)')}</h3>
                    </div>
                </div>
                {history.length === 0 ? (
                    <p className="muted-copy small">
                        {l('Записів в історії ще немає.', 'Записей в истории пока нет.', 'No deploy runs recorded yet.')}
                    </p>
                ) : (
                    <div className="adm-table-wrap">
                        <table className="adm-table">
                            <thead>
                                <tr>
                                    <th>{l('Дія', 'Действие', 'Action')}</th>
                                    <th>{l('Джерело', 'Источник', 'By')}</th>
                                    <th>{l('Статус', 'Статус', 'State')}</th>
                                    <th>{l('З → На', 'С → На', 'From → To')}</th>
                                    <th>{l('Завершено (UTC)', 'Завершено (UTC)', 'Finished (UTC)')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {history.map((run, idx) => (
                                    <tr key={(run.started_at || '') + idx}>
                                        <td>
                                            <strong>{run.action}</strong>
                                        </td>
                                        <td>
                                            <code>{run.by}</code>
                                        </td>
                                        <td>
                                            <span
                                                className={
                                                    'adm-badge ' +
                                                    (run.state === 'done'
                                                        ? 'cyan'
                                                        : run.state === 'failed'
                                                          ? 'danger'
                                                          : 'gold')
                                                }
                                            >
                                                {run.state}
                                            </span>
                                        </td>
                                        <td>
                                            <span className="adm-rev-diff">
                                                {(run.from || '—').slice(0, 28)} → {(run.to || '—').slice(0, 28)}
                                            </span>
                                        </td>
                                        <td>{(run.finished_at || run.started_at || '').replace('T', ' ').slice(0, 19)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {/* Password Re-Confirmation Modal */}
            {modalAction && (
                <div className="sheet-backdrop center" onClick={() => !submitting && setModalAction(null)}>
                    <form
                        className="adm-confirm-modal adm-panel adm-form"
                        onClick={(e) => e.stopPropagation()}
                        onSubmit={handleConfirm}
                    >
                        <div className="adm-panel-head">
                            <div className="adm-head-title">
                                {modalAction === 'rollback' ? (
                                    <AlertTriangle size={18} className="danger-ico" />
                                ) : (
                                    <Rocket size={18} className="gold-ico" />
                                )}
                                <h3>
                                    {modalAction === 'rollback'
                                        ? l('Повернути попередню версію?', 'Откатить на предыдущую версию?', 'Rollback to previous version?')
                                        : l('Оновити сайт Failoria?', 'Обновить сайт Failoria?', 'Deploy latest Failoria?')}
                                </h3>
                            </div>
                            <button
                                type="button"
                                className="adm-icon-btn"
                                disabled={submitting}
                                onClick={() => setModalAction(null)}
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <p className="muted-copy small">
                            {modalAction === 'rollback'
                                ? l(
                                      'Код і збірка повернуться до попереднього стану за кілька секунд. Дані користувачів у БД не зміняться.',
                                      'Код и сборка вернутся к предыдущему состоянию за несколько секунд. Данные пользователей в БД не изменятся.',
                                      'Code and assets will revert to the previous build in seconds. Database records remain untouched.',
                                  )
                                : l(
                                      'Збірка виконається в окремому клоні без простою (бекап БД → composer/npm → швидка заміна → перевірка HTTP). Якщо виникне помилка — спрацює авто-відкат.',
                                      'Сборка выполнится в отдельном клоне без простоя (бекап БД → composer/npm → быстрая замена → проверка HTTP). При ошибке сработает авто-откат.',
                                      'Build runs in an isolated clone with zero downtime (DB backup → composer/npm → quick swap → HTTP health check), with automatic rollback on failure.',
                                  )}
                        </p>

                        <label>
                            {l('Підтвердіть паролем вашого акаунту', 'Подтвердите паролем вашего аккаунта', 'Confirm with your account password')}
                            <input
                                type="password"
                                required
                                autoFocus
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••••"
                            />
                        </label>

                        {modalErr && (
                            <div className="status-msg error" role="alert">
                                {modalErr}
                            </div>
                        )}

                        <div className="adm-modal-actions">
                            <button
                                type="button"
                                className="btn outline sm"
                                disabled={submitting}
                                onClick={() => setModalAction(null)}
                            >
                                {l('Скасувати', 'Отмена', 'Cancel')}
                            </button>
                            <button
                                type="submit"
                                className={'btn sm ' + (modalAction === 'rollback' ? 'danger-outline' : 'gold')}
                                disabled={submitting || !password}
                            >
                                {modalAction === 'rollback' ? <RotateCcw size={15} /> : <Rocket size={15} />}
                                {modalAction === 'rollback'
                                    ? l('Підтвердити відкат', 'Подтвердить откат', 'Confirm rollback')
                                    : l('Запустити оновлення', 'Запустить обновление', 'Start deploy')}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
