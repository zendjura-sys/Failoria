export { useAccount } from './player';

const appEl = document.getElementById('app');
export const page = appEl.dataset.page;
export const modSlug = appEl.dataset.slug || '';
export const releaseInfo = (() => {
    try {
        return JSON.parse(appEl.dataset.release || 'null') || {};
    } catch {
        return {};
    }
})();

const strings = {
    admin: ['Панель керування Failoria', 'Панель управления Failoria', 'Failoria Admin'],
    denied: [
        'Цей акаунт не має прав адміністратора.',
        'У этого аккаунта нет прав администратора.',
        'This account has no administrator access.',
    ],
    ready: ['Доступно', 'Доступно', 'Available'],
    pending: ['Не опубліковано', 'Не опубликовано', 'Unpublished'],
    check: ['Перевірка доступу…', 'Проверка доступа…', 'Checking access…'],
    community: ['Симулятор призову', 'Симулятор призыва', 'Summon Simulator'],
    wiki: ['Вікі', 'Вики', 'Wiki'],
    docs: ['Документація', 'Документация', 'Documentation'],
    developers: ['Розробникам', 'Разработчикам', 'Developers'],
    rules: ['Правила спільноти', 'Правила сообщества', 'Community rules'],
    privacy: ['Політика конфіденційності', 'Политика конфиденциальности', 'Privacy Policy'],
    terms: ['Умови використання', 'Условия использования', 'Terms of Use'],
    operator: ['Оператор і володілець даних', 'Оператор и владелец данных', 'Operator and data controller'],
    app: ['Завантажити гру', 'Скачать игру', 'Download game'],
    account: ['Акаунт', 'Аккаунт', 'Account'],
    login: ['Увійти', 'Войти', 'Sign in'],
    logout: ['Вийти', 'Выйти', 'Sign out'],
    guest: ['Гостьовий режим', 'Гостевой режим', 'Guest mode'],
    error: [
        'Не вдалося під’єднатися. Спробуй ще раз.',
        'Не удалось подключиться. Попробуй ещё раз.',
        'Connection failed. Try again.',
    ],
    search: ['Знайти навичку…', 'Найти навык…', 'Find a skill…'],
    nothing: ['Нічого не знайдено', 'Ничего не найдено', 'No matches'],
    earned: ['Сюжетне пробудження', 'Сюжетное пробуждение', 'Story unlock'],
    build: ['Симулятор призову · 6 із 12', 'Симулятор призыва · 6 из 12', 'Summon Simulator · 6 of 12'],
    share: [
        'У грі Елія видає 12 випадкових навичок із 18, а ти обираєш шість. Випробуй призов тут і поділися своїм набором.',
        'В игре Элия выдаёт 12 случайных навыков из 18, а ты выбираешь шесть. Испытай призыв здесь и поделись своим набором.',
        'In Failoria, Elia deals 12 random skills out of 18 and you pick six. Try the summon here and share your set.',
    ],
    link: ['Поділитися набором', 'Поделиться набором', 'Share set'],
    copied: ['Посилання скопійовано', 'Ссылка скопирована', 'Link copied'],
    intro: ['Початок гри', 'Начало игры', 'Getting started'],
    guide: [
        'Натисни «Завантажити гру» й обери зручний спосіб установлення для свого пристрою.',
        'Нажми «Скачать игру» и выбери удобный способ установки для своего устройства.',
        'Select “Download game” and choose the easiest way to install Failoria on your device.',
    ],
    create: ['Оформлення сторінки мода', 'Оформление страницы мода', 'Create mod page'],
    conduct: [
        'Позначай спойлери та контент 18+. Поважай інших гравців і не публікуй чужі особисті дані. Поширюй лише моди, на які маєш права. Не додавай до архівів виконуваних файлів.',
        'Отмечай спойлеры и контент 18+. Уважай других игроков и не публикуй чужие личные данные. Распространяй только моды, на которые имеешь права. Не добавляй в архивы исполняемые файлы.',
        'Tag spoilers and 18+ content. Respect other players and never share private data. Only distribute mods you have rights to share. No executables.',
    ],
    'mod-create': ['Оформлення сторінки мода', 'Оформление страницы мода', 'Create mod page'],
    'mod-detail': ['Бібліотека модів', 'Библиотека модов', 'Mod Library'],
};

export const portalCopy = (lang) => Object.fromEntries(Object.entries(strings).map(([k, v]) => [k, v[lang]]));
