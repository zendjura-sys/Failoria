<?php

return [
    [
        ['Які дані обробляє сайт', 'Какие данные обрабатывает сайт', 'Data the website processes'],
        [
            'Ця політика стосується failoria.sbs та admin.failoria.sbs. Під час запиту сервер отримує IP-адресу, час, запитаний шлях і відомості про браузер. Вони потрібні для показу сторінок, виявлення помилок і захисту від зловживань.',
            'Политика распространяется на failoria.sbs и admin.failoria.sbs. При запросе сервер получает IP-адрес, время, запрошенный путь и сведения о браузере. Они нужны для показа страниц, диагностики ошибок и защиты от злоупотреблений.',
            'This policy covers failoria.sbs and admin.failoria.sbs. When you request a page, the server receives your IP address, the time, requested path and browser details. We use these to deliver pages, diagnose errors and prevent abuse.',
        ],
    ],
    [
        ['Сеанс, файли cookie та аналітика', 'Сеанс, файлы cookie и аналитика', 'Session, cookies and analytics'],
        [
            'Сайт використовує необхідні технічні cookie для сеансу, захисту CSRF і збереження вибору згоди (failoria_consent). Вибрана мова зберігається в localStorage до зміни або очищення даних сайту. Додаткова аналітика (Firebase Analytics) активується лише після вашої явної згоди в банері cookie; ви можете будь-коли змінити свій вибір через кнопку «Cookies» у підвалі сайту. Посилання на набір навичок містить їхні коди після знака # — їх побачить кожен, хто отримає посилання.',
            'Сайт использует необходимые технические cookie для сессии, защиты CSRF и хранения вашего выбора согласия (failoria_consent). Выбранный язык хранится в localStorage до смены языка или очистки данных сайта. Дополнительная аналитика (Firebase Analytics) активируется только после вашего явного согласия в баннере cookie; вы можете в любой момент изменить выбор через кнопку «Cookies» в подвале сайта. Ссылка на набор навыков содержит их коды после знака # — их увидит каждый, кто получит ссылку.',
            'The site uses essential cookies for sessions, CSRF protection, and storing your consent choice (failoria_consent). Your language stays in localStorage until you change it or clear site data. Optional analytics (Firebase Analytics) is activated only after your explicit consent in the cookie banner, and you can update your choice anytime via the "Cookies" button in the footer. Skill links include skill IDs after the # sign; anyone with the link can see them.',
        ],
    ],
    [
        ['Вхід і моди', 'Вход и моды', 'Sign-in and mods'],
        [
            'Для входу ми зберігаємо логін, хеш пароля й пошту, якщо ви її вказали, або ідентифікатор та ім’я з Discord чи Google. Вхід через Google працює через Firebase Authentication: Google передає нам ідентифікатор, ім’я та пошту. У самій грі логін і пароль ідуть на наш сервер захищеним з’єднанням, на пристрої пароль не зберігається. Після входу гра отримує власний ключ до вашої бібліотеки й хмарних збережень. Якщо ви входите через браузер, сервер до 15 хвилин зберігає знеособлену позначку мережі, щоб упізнати вашу гру. На пошту надходить лист для нового пароля, коли ви його просите, та новини, якщо ви погодилися. Публікації видимі всім. Зняття з публікації зберігає копії в бібліотеках гравців.',
            'Для входа мы храним логин, хеш пароля и почту, если вы её указали, либо идентификатор и имя из Discord или Google. Вход через Google работает через Firebase Authentication: Google передаёт нам идентификатор, имя и почту. В самой игре логин и пароль идут на наш сервер по защищённому соединению, на устройстве пароль не сохраняется. После входа игра получает собственный ключ к вашей библиотеке и облачным сохранениям. Если вы входите через браузер, сервер до 15 минут хранит обезличенную отметку сети, чтобы узнать вашу игру. На почту приходит письмо для нового пароля, когда вы его просите, и новости, если вы согласились. Публикации видны всем. Снятие с публикации сохраняет копии в библиотеках игроков.',
            'We store a username, a password hash and an email if you give one, or an identifier and display name from Discord or Google. Google sign-in uses Firebase Authentication: Google sends us an identifier, name and email. Inside the game your username and password go to our server over an encrypted connection, and the password is not kept on the device. After you sign in, the game gets its own key to your library and cloud saves. If you sign in through the browser, the server keeps a hashed mark of your network for up to 15 minutes to recognise your game. We email you a new-password link when you ask for one, and news if you agreed to it. Published mods are public. Unpublishing preserves copies in existing player libraries.',
        ],
    ],
    [
        ['Підстави та отримувачі', 'Основания и получатели', 'Legal grounds and recipients'],
        [
            'Ми обробляємо дані для надання запитаних функцій, захисту сайту в межах законного інтересу та виконання вимог закону. Де потрібна згода, її можна відкликати. Хостинг обробляє запити, а Discord і Google (Firebase) надають засоби входу та, за вашою згодою, статистику сайту. Обробка може відбуватися за межами вашої країни з передбаченими законом гарантіями. Дані можуть надаватися органам влади на законну вимогу.',
            'Мы обрабатываем данные для предоставления запрошенных функций, защиты сайта в рамках законного интереса и выполнения требований закона. Где требуется согласие, его можно отозвать. Хостинг обрабатывает запросы, а Discord и Google (Firebase) предоставляют средства входа и, с вашего согласия, статистику сайта. Обработка может происходить за пределами вашей страны с предусмотренными законом гарантиями. Данные могут передаваться органам власти по законному требованию.',
            'We process data to provide requested features, pursue our legitimate interest in site security and comply with the law. Where consent is required, you may withdraw it. Our hosting provider processes requests and Discord and Google (Firebase) provide sign-in services and, with your consent, website statistics. Processing may take place outside your country subject to legally required safeguards. We may disclose data to authorities when legally required.',
        ],
    ],
    [
        ['Строки зберігання', 'Сроки хранения', 'Retention'],
        [
            'Токен сайту діє до доби, підключення гри до 30 днів. Вихід завершує вебсеанс. У профілі можна відкликати доступ пристроїв. Перевірка потребує мережі. Локальні копії можуть залишатися на відключених пристроях.',
            'Токен сайта действует до суток, подключение игры до 30 дней. Выход завершает веб-сеанс. В профиле можно отозвать доступ устройств. Проверка требует сети. Локальные копии могут оставаться на отключённых устройствах.',
            'Website access lasts up to one day and device access up to 30 days. Signing out ends the web session. You can revoke device access in your account. Checks require a connection. Offline devices may retain cached copies.',
        ],
    ],
    [
        ['Ваші права та видалення даних', 'Ваши права и удаление данных', 'Your rights and deletion requests'],
        [
            'Щоб отримати копію даних, виправити чи видалити їх, обмежити обробку або заперечити проти неї, напишіть на адресу нижче. Зазначте Failoria та опишіть запит. Може знадобитися підтвердження особи. Не надсилайте паролі чи коди входу. Ви можете звернутися до Уповноваженого Верховної Ради України з прав людини, компетентного органу у вашій країні або до суду.',
            'Чтобы получить копию данных, исправить или удалить их, ограничить обработку или возразить против неё, напишите по адресу ниже. Укажите Failoria и опишите запрос. Может потребоваться подтверждение личности. Не отправляйте пароли и коды входа. Вы можете обратиться к Уполномоченному Верховной Рады Украины по правам человека, в компетентный орган вашей страны или в суд.',
            'To request a copy, correction, deletion, restriction or objection to processing, email the contact below. Mention Failoria and describe your request. We may need to verify your identity. Never send passwords or sign-in codes. You may complain to the Ukrainian Parliament Commissioner for Human Rights, your local supervisory authority or a court.',
        ],
    ],
];
