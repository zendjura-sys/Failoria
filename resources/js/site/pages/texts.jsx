import { legal, page } from '../../shared/api';
import { Banner, useL, useSite } from '../core';

export function Guide() {
    const l = useL();
    const parts = [
        [l('Почати', 'Начать', 'Getting started'), l('Завантажте гру й оберіть мову. Перший вибір — шість навичок із дванадцяти. Помилитися неможливо: пройти гру можна з будь-якою шісткою.', 'Скачайте игру и выберите язык. Первый выбор — шесть навыков из двенадцати. Ошибиться нельзя: пройти игру можно с любой шестёркой.', 'Download the game and choose a language. Your first choice is six skills out of twelve. You can’t get it wrong: any six will see you through.'), '/app', l('Завантажити', 'Скачать', 'Download')],
        [l('Вибори й довіра', 'Выборы и доверие', 'Choices and trust'), l('Супутники пам’ятають, що ви сказали. Що більше довіри, то більше розмов, сцен і допомоги в бою.', 'Спутники помнят, что вы сказали. Чем больше доверия, тем больше разговоров, сцен и помощи в бою.', 'Your companions remember what you say. More trust means more conversations, more scenes and more help in battle.'), '/wiki#play', l('Про довіру', 'О доверии', 'About trust')],
        [l('Бій', 'Бой', 'Battle'), l('Ворог завжди показує, що готує. Прочитайте підказку й відповідайте навичкою. Якщо програєте, можна повернутися назад і спробувати інше.', 'Враг всегда показывает, что готовит. Прочитайте подсказку и отвечайте навыком. Если проиграете, можно вернуться назад и попробовать другое.', 'Enemies always show what they’re about to do. Read the hint and answer with a skill. If you lose, you can go back and try something else.'), '/wiki#skills', l('Усі навички', 'Все навыки', 'All skills')],
        [l('Збереження', 'Сохранения', 'Saves'), l('Гра зберігається сама. З акаунтом збереження є й у хмарі, тож новий телефон продовжить з того ж місця.', 'Игра сохраняется сама. С аккаунтом сохранения есть и в облаке, поэтому новый телефон продолжит с того же места.', 'The game saves by itself. With an account your saves are in the cloud too, so a new phone picks up where you left off.'), '/account', l('Мій акаунт', 'Мой аккаунт', 'My account')],
        [l('Моди', 'Моды', 'Mods'), l('Оберіть мод на сайті й натисніть «Додати до гри». Увійдіть у грі в той самий акаунт — мод завантажиться сам.', 'Выберите мод на сайте и нажмите «Добавить в игру». Войдите в игре в тот же аккаунт — мод загрузится сам.', 'Pick a mod on the site and press “Add to game”. Sign in to the same account in the game and it downloads by itself.'), '/mods', l('До модів', 'К модам', 'Browse mods')],
    ];
    return (
        <>
            <Banner art="camp_forest" who="toru/smile" title={l('Як грати', 'Как играть', 'How to play')} lead={l('П’ять речей, які варто знати до першого дракона.', 'Пять вещей, которые стоит знать до первого дракона.', 'Five things worth knowing before your first dragon.')} />
            <div className="wrap page prose guide">{parts.map(([t, d, href, link]) => <section key={href}><h2>{t}</h2><p>{d}</p><a className="more" href={href}>{link}</a></section>)}</div>
        </>
    );
}

export function Rules() {
    const l = useL();
    const rules = [
        [l('Поважайте інших', 'Уважайте других', 'Respect people'), l('Без образ, погроз і цькування. Ні у відгуках, ні в модах.', 'Без оскорблений, угроз и травли. Ни в отзывах, ни в модах.', 'No insults, threats or bullying, in reviews or in mods.')],
        [l('Позначайте спойлери та 18+', 'Отмечайте спойлеры и 18+', 'Mark spoilers and 18+'), l('Мод для дорослих має мати позначку 18+. Неповнолітні герої в таких модах заборонені.', 'Мод для взрослых должен иметь отметку 18+. Несовершеннолетние герои в таких модах запрещены.', 'Adult mods must carry the 18+ label. Underage characters in such mods are forbidden.')],
        [l('Викладайте своє', 'Выкладывайте своё', 'Share your own work'), l('Тексти, картинки й музика мають бути вашими або з дозволом автора.', 'Тексты, картинки и музыка должны быть вашими или с разрешения автора.', 'Writing, art and music must be yours or used with permission.')],
        [l('Бережіть чужі дані', 'Берегите чужие данные', 'Keep private things private'), l('Не публікуйте чужі імена, адреси, листування й фото.', 'Не публикуйте чужие имена, адреса, переписку и фото.', 'Don’t post other people’s names, addresses, messages or photos.')],
        [l('Без програм в архівах', 'Без программ в архивах', 'No programs in archives'), l('Мод — це історія, картинки й звук. Виконувані файли не пройдуть перевірку.', 'Мод — это история, картинки и звук. Исполняемые файлы не пройдут проверку.', 'A mod is a story, pictures and sound. Executable files won’t pass the check.')],
    ];
    return (
        <>
            <Banner art="gate" who="guard/thoughtful" title={l('Правила', 'Правила', 'Rules')} lead={l('Коротко й для всіх. За порушення мод або відгук прибирають, а за повторне — закривають акаунт.', 'Коротко и для всех. За нарушение мод или отзыв убирают, а за повторное — закрывают аккаунт.', 'Short, and for everyone. Break one and the mod or review comes down. Do it again and the account closes.')} />
            <div className="wrap page prose">{rules.map(([t, d]) => <section key={t}><h2>{t}</h2><p>{d}</p></section>)}<p><a href="/support#write">{l('Повідомити про порушення', 'Сообщить о нарушении', 'Report a problem')}</a></p></div>
        </>
    );
}

export function Legal() {
    const l = useL();
    const { lang } = useSite();
    const sections = JSON.parse(legal.sections || '[]');
    return (
        <article className="wrap page prose legal">
            <h1>{page === 'privacy' ? l('Політика конфіденційності', 'Политика конфиденциальности', 'Privacy policy') : l('Умови користування', 'Условия использования', 'Terms of use')}</h1>
            {legal.updated && <p className="muted">{l('Оновлено', 'Обновлено', 'Updated')}: {legal.updated}</p>}
            {sections.map(([h, b]) => <section key={h[0]}><h2>{h[lang]}</h2><p>{b[lang]}</p></section>)}
            <h2>{l('Хто відповідає за сайт', 'Кто отвечает за сайт', 'Who runs the site')}</h2>
            <p>{legal.operator} · <a href={'mailto:' + legal.email}>{legal.email}</a></p>
            <p className="muted">{[legal.taxId && `${l('РНОКПП', 'РНОКПП', 'Tax ID')}: ${legal.taxId}`, legal.registry, legal.taxStatus, legal.address, legal.country].filter(Boolean).join(' · ')}</p>
            <p><a href={page === 'privacy' ? '/terms' : '/privacy'}>{page === 'privacy' ? l('Умови користування', 'Условия использования', 'Terms of use') : l('Політика конфіденційності', 'Политика конфиденциальности', 'Privacy policy')}</a></p>
        </article>
    );
}
