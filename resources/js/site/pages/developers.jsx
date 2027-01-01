import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { maxModMb, release } from '../../shared/api';
import { Banner, Tabs, useL } from '../core';

function Code({ files }) {
    const l = useL();
    const [at, setAt] = useState(Object.keys(files)[0]);
    const [ok, setOk] = useState(false);
    const copy = () => navigator.clipboard?.writeText(files[at]).then(() => {
        setOk(true);
        setTimeout(() => setOk(false), 1600);
    });
    return (
        <div className="code">
            <div><Tabs label={l('Файл', 'Файл', 'File')} value={at} onChange={setAt} items={Object.keys(files).map((f) => [f, f])} /><button type="button" className="round" onClick={copy} aria-label={l('Скопіювати', 'Скопировать', 'Copy')}>{ok ? <Check size={18} /> : <Copy size={18} />}</button></div>
            <pre tabIndex={0}><code>{files[at]}</code></pre>
        </div>
    );
}

export default function Developers() {
    const l = useL();
    const engine = release.engine_version || '1.0.0';
    const files = {
        'mod.json': '{\n  "id": "lantern",\n  "version": 1,\n  "game": "wrong-system",\n  "format": 1,\n  "name": "' + l('Ліхтар на причалі', 'Фонарь на причале', 'The Lantern on the Pier') + '",\n  "requires": [],\n  "conflicts": []\n}',
        'story/main.txt': 'label start\nscene valley\nsound tap\n> ' + l('Хтось кличе з берега.', 'Кто-то зовёт с берега.', 'Someone calls from the shore.') + '\nchoice "' + l('Відгукнутися', 'Откликнуться', 'Answer') + '" -> dock | "' + l('Чекати', 'Ждать', 'Wait') + '" -> watch\nend',
        'Lua': 'function update(dt)\n  if Valkyrie.hasDlc("bonus") then\n    Valkyrie.draw{"image", "dlc/bonus/images/cover.jpg", 0, 0, 1280, 720}\n  end\nend',
    };
    const endpoints = [
        ['GET', '/catalog', l('Список модів', 'Список модов', 'List of mods')],
        ['GET', '/catalog/{slug}', l('Один мод', 'Один мод', 'One mod')],
        ['POST', '/catalog', l(`Викласти ZIP до ${maxModMb} МБ`, `Выложить ZIP до ${maxModMb} МБ`, `Upload a ZIP up to ${maxModMb} MB`)],
        ['PUT', '/catalog/{slug}/page', l('Змінити сторінку мода', 'Изменить страницу мода', 'Edit the mod page')],
        ['PUT', '/library/{slug}', l('Додати мод гравцеві', 'Добавить мод игроку', 'Add a mod to the player’s library')],
        ['GET', '/news', l('Новини', 'Новости', 'News')],
        ['POST', '/device/sync', l('Синхронізація гри', 'Синхронизация игры', 'Game sync')],
    ];
    return (
        <>
            <Banner art="ruins_bridge" who="smith/laugh" title={l('Розробникам', 'Разработчикам', 'For developers')} lead={l('Зробіть свою історію для Failoria. Вистачить текстового файлу й фантазії.', 'Сделайте свою историю для Failoria. Хватит текстового файла и фантазии.', 'Make your own story for Failoria. A text file and some imagination will do.')}>
                <div className="row"><a className="btn main" href="/mods/create">{l('Викласти мод', 'Выложить мод', 'Upload a mod')}</a><a className="btn glass" download href="/example-mod.zip"><Download size={18} />{l('Приклад мода', 'Пример мода', 'Example mod')}</a></div>
            </Banner>
            <div className="wrap page dev">
                <section id="start">
                    <h2>{l('Перший мод', 'Первый мод', 'Your first mod')}</h2>
                    <ol className="steps">
                        <li>{l('Розпакуйте приклад. Усередині mod.json і тека story.', 'Распакуйте пример. Внутри mod.json и папка story.', 'Unpack the example. Inside are mod.json and a story folder.')}</li>
                        <li>{l('Змініть id та назву, напишіть історію у story/main.txt.', 'Измените id и название, напишите историю в story/main.txt.', 'Change the id and name, then write your story in story/main.txt.')}</li>
                        <li>{l('Запакуйте в ZIP і викладіть. Перевірка скаже, якщо щось не так.', 'Запакуйте в ZIP и выложите. Проверка скажет, если что-то не так.', 'Zip it and upload. The check will tell you if something is off.')}</li>
                    </ol>
                    <Code files={files} />
                </section>
                <section id="media">
                    <h2>{l('Картинки та звук', 'Картинки и звук', 'Pictures and sound')}</h2>
                    <ul className="plain">
                        <li>{l('До 256 файлів, кожен до 40 МБ.', 'До 256 файлов, каждый до 40 МБ.', 'Up to 256 files, 40 MB each.')}</li>
                        <li>{l('Фони — WebP 16:9. Звуки — Ogg, до двох секунд.', 'Фоны — WebP 16:9. Звуки — Ogg, до двух секунд.', 'Backgrounds: WebP, 16:9. Sounds: Ogg, up to two seconds.')}</li>
                        <li>{l('Готові сцени:', 'Готовые сцены:', 'Built-in scenes:')} <code>pier, hall, tavern, market, dungeon, mountains, road</code></li>
                    </ul>
                </section>
                <section id="api">
                    <h2>API</h2>
                    <p>{l('Адреси починаються з', 'Адреса начинаются с', 'Addresses start with')} <code>/api/failoria</code>. {l('Для запису потрібен ключ входу в заголовку Authorization.', 'Для записи нужен ключ входа в заголовке Authorization.', 'Writing needs your sign-in token in the Authorization header.')}</p>
                    <ul className="api">{endpoints.map(([m, p, d]) => <li key={m + p}><b data-m={m}>{m}</b><code>{p}</code><span>{d}</span></li>)}</ul>
                </section>
                <section id="engine">
                    <h2>Valkyrie {engine}</h2>
                    <p>{l('Гра працює на власному рушії: C++20, SDL3 і Lua 5.4. Формати файлів: VEG — гра, VEP — пакети медіа, VEA — доповнення.', 'Игра работает на собственном движке: C++20, SDL3 и Lua 5.4. Форматы файлов: VEG — игра, VEP — пакеты медиа, VEA — дополнения.', 'The game runs on its own engine: C++20, SDL3 and Lua 5.4. File formats: VEG for the game, VEP for media packs, VEA for add-ons.')}</p>
                </section>
            </div>
        </>
    );
}
