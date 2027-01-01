import { Check, Copy, Download as Down, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { portal, release } from '../../shared/api';
import { trackEvent } from '../../shared/firebase';
import { Banner, useL } from '../core';

const names = {
    google_play: 'Google Play', app_store: 'App Store', galaxy_store: 'Galaxy Store', app_gallery: 'AppGallery', xiaomi: 'GetApps', amazon: 'Amazon Appstore', apk: 'Android (APK)',
    microsoft_store: 'Microsoft Store', windows: 'Windows', macos: 'macOS', linux: 'Linux', steam: 'Steam', itch: 'itch.io',
};
const mobile = ['google_play', 'apk', 'app_store', 'galaxy_store', 'app_gallery', 'xiaomi', 'amazon'];

function mine() {
    const ua = navigator.userAgent;
    if (/Android/i.test(ua)) return mobile.filter((x) => x !== 'app_store');
    if (/iPad|iPhone|iPod/i.test(ua)) return ['app_store'];
    if (/Windows/.test(ua)) return ['microsoft_store', 'windows', 'steam', 'itch'];
    if (/Macintosh/.test(ua)) return ['macos', 'app_store', 'steam', 'itch'];
    return ['linux', 'steam', 'itch'];
}

export default function Download() {
    const l = useL();
    const [copied, setCopied] = useState(false);
    const files = release.files || {};
    const links = { ...release.links };
    if (portal.play_store_enabled && portal.play_store_url) links.google_play ||= portal.play_store_url;
    if (portal.steam_url) links.steam = portal.steam_url;
    if (portal.itch_url) links.itch = portal.itch_url;
    const all = Object.keys(names).filter((k) => files[k] || links[k]);
    const best = mine().find((k) => all.includes(k)) || all[0];
    const url = (k) => (files[k] ? `/app/files/${k}/${files[k].sha256}` : links[k]);
    const info = (k) => (files[k] ? `${(files[k].size / 1048576).toFixed(0)} MB` : '');
    const attrs = (k) => ({ href: url(k), onClick: () => trackEvent('download', { platform: k }), ...(!files[k] && { target: '_blank', rel: 'noopener' }) });
    return (
        <>
            <Banner art="cover" tall title={l('Завантажити Failoria', 'Скачать Failoria', 'Download Failoria')}
                lead={l('Пролог і п’ять розділів, сім великих боїв, три мови.', 'Пролог и пять глав, семь больших боёв, три языка.', 'A prologue and five chapters, seven big battles, three languages.')}>
                {best ? <a className="btn main big" {...attrs(best)}>{files[best] ? <Down size={22} /> : <ExternalLink size={22} />}<span>{names[best]}<small>{[release.version && l('версія', 'версия', 'version') + ' ' + release.version, info(best), best === 'apk' && 'Android 8+'].filter(Boolean).join(' · ')}</small></span></a>
                    : <p className="note">{l('Збірка ще готується. Щойно буде готова — кнопка з’явиться тут.', 'Сборка ещё готовится. Как только будет готова — кнопка появится здесь.', 'The build is still on its way. The button will appear here as soon as it’s ready.')}</p>}
            </Banner>
            <div className="wrap page getting">
                {all.length > 1 && <section><h2>{l('Інші місця', 'Другие места', 'Other places')}</h2><ul className="rows">{all.filter((k) => k !== best).map((k) => <li key={k}><span><strong>{names[k]}</strong><small>{info(k)}</small></span><a className="btn line sm" {...attrs(k)}>{files[k] ? l('Завантажити', 'Скачать', 'Download') : l('Відкрити', 'Открыть', 'Open')}</a></li>)}</ul></section>}
                {files.apk && (
                    <section>
                        <h2>{l('Як встановити APK', 'Как установить APK', 'Installing the APK')}</h2>
                        <ol className="steps">
                            <li>{l('Завантажте файл на телефон.', 'Скачайте файл на телефон.', 'Download the file to your phone.')}</li>
                            <li>{l('Відкрийте його. Якщо Android питає, дозвольте встановлення з браузера.', 'Откройте его. Если Android спросит, разрешите установку из браузера.', 'Open it. If Android asks, allow installs from your browser.')}</li>
                            <li>{l('Натисніть «Встановити» й запускайте. Старі збереження лишаться.', 'Нажмите «Установить» и запускайте. Старые сохранения останутся.', 'Tap Install and start the game. Your saves stay where they are.')}</li>
                        </ol>
                        <details><summary>{l('Перевірити файл', 'Проверить файл', 'Check the file')}</summary><p>{l('Код SHA-256 має збігатися:', 'Код SHA-256 должен совпадать:', 'The SHA-256 should match:')}</p><code className="hash">{files.apk.sha256}</code><button type="button" className="btn text sm" onClick={() => navigator.clipboard?.writeText(files.apk.sha256).then(() => setCopied(true))}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? l('Скопійовано', 'Скопировано', 'Copied') : l('Скопіювати', 'Скопировать', 'Copy')}</button></details>
                    </section>
                )}
                <section>
                    <h2>{l('Який вигляд має гра', 'Как выглядит игра', 'What it looks like')}</h2>
                    <div className="screens">{[['media', l('Сцена за містом', 'Сцена за городом', 'A scene outside town')], ['launch', l('Запуск', 'Запуск', 'Start-up')], ['first', l('Перший вхід', 'Первый вход', 'First sign-in')]].map(([f, t]) => <figure key={f}><img src={`/art/w/shots/${f}.webp`} alt={t} loading="lazy" width="1280" height="720" /><figcaption>{t}</figcaption></figure>)}</div>
                </section>
            </div>
        </>
    );
}
