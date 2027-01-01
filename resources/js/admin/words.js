export const roles = {
    creator: ['Творець', 'Создатель', 'Creator'],
    admin: ['Адміністратор', 'Администратор', 'Administrator'],
    developer: ['Розробник', 'Разработчик', 'Developer'],
    moderator: ['Модератор', 'Модератор', 'Moderator'],
    player: ['Гравець', 'Игрок', 'Player'],
};
export const permissions = {
    overview: ['Огляд', 'Обзор', 'Overview'],
    releases: ['Збірки й доповнення', 'Сборки и дополнения', 'Builds and DLC'],
    mods: ['Моди, відгуки, скарги', 'Моды, отзывы, жалобы', 'Mods, reviews, reports'],
    content: ['Новини й тексти', 'Новости и тексты', 'News and texts'],
    support: ['Звернення', 'Обращения', 'Support requests'],
    users: ['Гравці', 'Игроки', 'Players'],
    mail: ['Розсилки', 'Рассылки', 'Mailing'],
    integrations: ['Підключення', 'Подключения', 'Integrations'],
    settings: ['Налаштування', 'Настройки', 'Settings'],
    deploy: ['Оновлення сайту', 'Обновление сайта', 'Site updates'],
    roles: ['Ролі та журнал', 'Роли и журнал', 'Roles and audit log'],
};
export const reasons = {
    spam: ['Спам', 'Спам', 'Spam'], abuse: ['Образи', 'Оскорбления', 'Abuse'], adult: ['18+ без позначки', '18+ без отметки', 'Unmarked 18+'],
    stolen: ['Чужа робота', 'Чужая работа', 'Stolen work'], broken: ['Не працює', 'Не работает', 'Broken'], other: ['Інше', 'Другое', 'Other'],
};
export const topics = {
    game: ['Гра', 'Игра', 'Game'], account: ['Акаунт', 'Аккаунт', 'Account'], mods: ['Моди', 'Моды', 'Mods'], idea: ['Ідея', 'Идея', 'Idea'], other: ['Інше', 'Другое', 'Other'],
};
const verbs = {
    'user.access.updated': ['змінює роль', 'меняет роль', 'changed a role'], 'user.devices.revoked': ['відключає пристрої', 'отключает устройства', 'signed out devices'],
    'user.banned': ['блокує', 'блокирует', 'banned'], 'user.unbanned': ['розблоковує', 'разблокирует', 'unbanned'], 'user.note': ['пише нотатку', 'пишет заметку', 'wrote a note'],
    'news.created': ['додає новину', 'добавляет новость', 'added news'], 'news.updated': ['змінює новину', 'меняет новость', 'edited news'], 'news.deleted': ['видаляє новину', 'удаляет новость', 'deleted news'],
    'news.cover_uploaded': ['завантажує картинку', 'загружает картинку', 'uploaded an image'], 'media.deleted': ['видаляє картинку', 'удаляет картинку', 'deleted an image'],
    'mail.test': ['надсилає пробний лист', 'отправляет пробное письмо', 'sent a test email'], 'mail.broadcast': ['надсилає розсилку', 'отправляет рассылку', 'sent a mailing'],
    'dlc.granted': ['видає доповнення', 'выдаёт дополнение', 'granted DLC'], 'dlc.revoked': ['забирає доповнення', 'забирает дополнение', 'revoked DLC'],
    'settings.updated': ['змінює налаштування', 'меняет настройки', 'changed settings'], 'export.csv': ['вивантажує таблицю', 'выгружает таблицу', 'exported a table'],
    'mod.hidden': ['ховає мод', 'скрывает мод', 'hid a mod'], 'mod.shown': ['повертає мод', 'возвращает мод', 'restored a mod'],
    'content.published': ['викладає оновлення гри', 'выкладывает обновление игры', 'published a game update'], 'content.stopped': ['прибирає оновлення гри', 'убирает обновление игры', 'withdrew the game update'], 'content.key': ['змінює ключ оновлень', 'меняет ключ обновлений', 'changed the update key'],
    'release.published': ['викладає збірку', 'выкладывает сборку', 'published a build'], 'release.removed': ['прибирає збірку', 'убирает сборку', 'removed a build'], 'release.settings': ['змінює версії та магазини', 'меняет версии и магазины', 'changed versions and stores'],
    'mod.featured': ['ставить мод у вибір редакції', 'ставит мод в выбор редакции', 'featured a mod'], 'mod.unfeatured': ['прибирає мод із вибору', 'убирает мод из выбора', 'unfeatured a mod'],
    'review.hidden': ['ховає відгук', 'скрывает отзыв', 'hid a review'], 'review.shown': ['повертає відгук', 'возвращает отзыв', 'restored a review'],
    'report.done': ['закриває скаргу', 'закрывает жалобу', 'resolved a report'], 'report.rejected': ['відхиляє скаргу', 'отклоняет жалобу', 'rejected a report'], 'report.open': ['повертає скаргу', 'возвращает жалобу', 'reopened a report'],
    'ticket.answered': ['відповідає на звернення', 'отвечает на обращение', 'answered a request'], 'ticket.status': ['змінює стан звернення', 'меняет статус обращения', 'changed a request'],
    'site.update': ['оновлює сайт', 'обновляет сайт', 'updated the site'], 'site.rollback': ['повертає минулу версію', 'возвращает прошлую версию', 'rolled back the site'],
    'system.cache_cleared': ['чистить кеш', 'чистит кэш', 'cleared the cache'], 'system.log_cleared': ['чистить журнал помилок', 'чистит журнал ошибок', 'cleared the error log'],
    'system.queue_retried': ['повторює завдання', 'повторяет задачи', 'retried failed jobs'], 'system.queue_flushed': ['прибирає завдання', 'убирает задачи', 'removed failed jobs'],
    'integrations.tested': ['перевіряє підключення', 'проверяет подключения', 'tested integrations'],
};
const content = { faq: ['питання', 'вопрос', 'a question'], roadmap: ['план', 'план', 'a plan'], poll: ['голосування', 'голосование', 'a poll'] };
export const verb = (action) => {
    const [, type, done] = action.match(/^content\.(\w+)\.(\w+)$/) || [];
    return type ? (done === 'deleted' ? ['видаляє', 'удаляет', 'deleted'] : ['зберігає', 'сохраняет', 'saved']).map((w, i) => w + ' ' + (content[type]?.[i] || type)) : verbs[action] || [action, action, action];
};
/** Розділи журналу для фільтра. */
export const sections = [['', ['Усе', 'Всё', 'All']], ['user', ['Гравці', 'Игроки', 'Players']], ['mod', ['Моди', 'Моды', 'Mods']], ['news', ['Новини', 'Новости', 'News']], ['content', ['Тексти', 'Тексты', 'Texts']],
    ['ticket', ['Звернення', 'Обращения', 'Requests']], ['mail', ['Пошта', 'Почта', 'Mail']], ['settings', ['Налаштування', 'Настройки', 'Settings']], ['site', ['Оновлення', 'Обновления', 'Updates']]];
