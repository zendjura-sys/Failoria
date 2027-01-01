# Файл зроблено з story/18-chapter15.txt. Правки — лише там.

# Розділ 15 за сценарієм власника, припасований до нашої історії. Кінець другої дії.
# Соара — хлопець, жрець. Сейн лишив його в заставу за борги: викуповуємо контракт, а не людину.
# Відповідь про вантажівку: її ніхто не посилав. Доля знала, що вона буде, і склала наказ упіймати героя; Елія підписала не читаючи.
# Нитки до третьої дії: Ліза, око Сейна від Шостого Генерала, дівчина з каблучкою, три ключі.

define wagoner = Character(_("Збирач боргів"), image="wagoner", color="#c8b090")
define demon_captain = Character(_("Командир демонів"), image="demon_captain", color="#c79aff")
define newcomer = Character(_("Дівчина з каблучкою"), image="stranger", color="#a8e0e8")
define dolya = Character(_("Доля"), image="fate", color="#e6b8ff")
default jail = ""          # ніч у в'язниці: feast, mop


label chapter_fifteen:
    $ hud_on = False
    window hide
    play music road_theme fadein 1.5
    call chapter(_("Розділ 15"), _("Жрець, який кидається подушками"), "bg greyfield_gate", "flame", _("двадцять мільйонів, одна подушка й найзатишніша камера в країні"))
    $ hud_on = True
    $ quick_menu = True
    $ health = MAX_HEALTH
    play ambience street fadein 1.0
    play sound carriage
    scene bg greyfield_gate with turn("page")
    call quest_open(43)
    show wagoner smug at left
    show toru angry at right
    with dissolve
    "Кордон Грейфілда. Назустріч суне чорний віз без вікон. На козлах пан із товстою книгою. З воза долинає молитва. Дуже тиха й дуже ввічлива."
    toru shock "Це голос Соари. Він так молився, коли я мив його туфлі."
    wagoner smug "Застава за борги пана Сейна. Двадцять мільйонів. Пан герой сказав: «Забирайте, він усе одно повільний»."
    show toru rage
    play sound snap
    "Тору стискає дишло. Дишло стає тирсою. Коні відступають на крок і дивляться на пана з книгою: мовляв, ми не з ним."
    menu:
        "Збирач боргів раптом згадує, що він дуже миролюбний."
        "«Двадцять мільйонів. Ось. Борг закрито. А книгу лишіть нам»":
            play sound coins
            $ pay(20000000)
            show wagoner shock
            "У книзі ще одинадцять імен. Тору читає кожне вголос і викреслює. Королева потім надішле їм карети."
            $ bond("toru", 15)
        "Мовчки простягнути монети. І запрошення з печаткою Королеви":
            play sound coins
            $ pay(20000000)
            show wagoner scared
            wagoner scared "Особистий друг Її Величності… Я, мабуть, змінюю професію. Просто зараз. Любите капусту? Вирощуватиму капусту."
            $ bond("frau", 10)
    hide wagoner
    play sound door
    show soara sad at left with dissolve
    soara sad "Сейн… прийшов по мене? Ні? …Звісно. Я повільний. Вибачте за клопіт."
    jump soara_wakes


label soara_wakes:
    stop ambience fadeout 1.0
    play music stone_theme fadein 1.0
    scene bg greyfield_inn with turn("clock")
    show soara gloomy at left
    show toru sorrow at right
    show kaede sorrow at center behind toru
    with dissolve
    "Готель. Соара сидить рівно, склавши руки. Навколо очей рожева павутина. Він дякує стільцю за те, що на ньому сидить."
    toru thoughtful "Неї я нагадав про мед. А з Соарою… ми ніколи не розмовляли. Він тільки раз кинув у мене щіткою."
    me smile "То віддай щітку."
    show toru confused
    "Тору риється в сумці. Він, звісно, її зберіг. Шість років. Почищену."
    toru calm "Ось. Ти тоді кричав: «Чому ти ніколи не злишся?!» Я не знав відповіді. Досі не знаю."
    play sound glass
    with Fade(0.1, 0.3, 0.9, color="#ffd0e8")
    show soara shock
    "Павутина тріскає. Тиша. Соара повільно підводить голову. Дуже повільно. Каеде про всяк випадок відсуває вазу."
    play music prank_theme fadein 0.3
    show soara rage
    with vpunch
    soara rage "Я ЙОМУ ТУФЛІ НАЧИСТИВ! Я ЗА НЬОГО МОЛИВСЯ! ВГОЛОС! А ВІН МЕНЕ — ЗА СУП ІЗ ЛОБСТЕРОМ?!"
    play sound glass
    with hpunch
    "Чашка летить у вікно. За нею чайник. За чайником подушка. Тихий жрець виявляється ураганом у білій рясі."
    me shock "Тору! Ти певен, що він жрець, а не берсерк?!"
    toru scared "Я сам уперше бачу!"
    window hide
    $ tries = 0
    label .pillow:
        call screen grab(1.4 + 0.3 * tries, 0.1 + 0.05 * tries, "images/panta.webp", _("Подушка летить! Лови в золотому полі!"), _("Ловлю!"))
        if not _return and tries < 2 and not late:
            $ tries += 1
            play sound hit
            with hpunch
            "Повз. Пір’я сідає тобі на ніс. Соара бере наступну."
            jump .pillow
    if _return:
        play sound snap
        "Ловиш. Останню. І, за всіма правилами, кидаєш назад. Соара завмирає з пір’ям у волоссі. І раптом сміється. Тихо, здивовано, наче вперше."
        $ bond("toru", 5)
    else:
        play sound hit
        with vpunch
        if near("toru", 71):
            "Запізно. Тору стрибає вперед і ловить подушку обличчям. «Ого, — каже він крізь пір’я. — Оце ти злишся. Навчиш?» Соара опускає руки. І раптом сміється."
        else:
            "Запізно. Подушка вибиває вікно разом із рамою. Господар готелю виставляє рахунок і дивиться чомусь на тебе. Соара сідає на підлогу й нарешті видихає."
            $ pay(5000)
    jump soara_road


label soara_road:
    play music friends_theme fadein 2.0
    scene bg greyfield_inn with Dissolve(1.0)
    show soara sorrow at left
    show toru calm at right
    with dissolve
    "Пір’я опускається, як сніг. Соара збирає його по одній пір’їнці в наволочку."
    soara sorrow "Я злився на тебе, бо ти був добрим, а я ні. Простіше сміятися з доброго, ніж ним бути. Вибач. Це не молитва. Це я."
    show toru sorrow
    toru calm "Добре, що ти кричав. Тепер я знаю, який ти."
    if nei_word == "name":
        toru smile "Неї лагодить дахи. З ним дев’ятеро дітей і шапка. Йому бракує того, хто кричатиме на криві балки."
    else:
        toru smile "Неї лагодить дахи. Криво. Йому бракує того, хто кричатиме на криві балки."
    show soara thoughtful
    soara thoughtful "Спершу Бальсей. Я знаю, що Сейн підписував у короля. І де. Люди Джонатана мене проведуть. …А той ваш наказ, «живи щодня». Мені теж можна?"
    play sound name_glow
    with Fade(0.1, 0.3, 0.8, color="#fff4d0")
    "Тору кладе йому руку на плече. Обладунок світиться вдруге. «Живи. Щодня. І кричи, коли треба», — каже він. Соара киває. Дуже серйозно."
    soara angry "Сейн говорить із печаткою. Ночами. Рожевою. І вона йому відповідає. А Ліза останні тижні тримається за шию і плаче уві сні. Наздоженіть їх."
    toru angry "Наздоженемо."
    if not owns("luck"):
        call awaken("luck")
    else:
        call awaken("charm")
    call quest_close(43)
    jump truck_order


label truck_order:
    stop music fadeout 1.5
    play music menu_theme fadein 2.0
    scene bg greyfield_inn with turn("clock")
    "Тієї ж ночі годинник у коридорі зупиняється. На порозі стоїть вона. Цього разу не листівкою."
    show fate thoughtful at left
    show elia_mini scared at floating(0.66, 0.34)
    with dissolve
    destiny thoughtful "Другий згадав. Я обіцяла. Доля — це я. І «Д.» — теж я. Вибач, що мовчала."
    play sound page
    "Вона кладе на стіл аркуш. Печатка, дата. Підпис квапливий. І пляма у формі печива."
    show elia_mini cry
    mini cry "Це мій. Це мій підпис. Я… я не читала! Я завжди підписую після обіду! [hero], це я тебе… це я послала вантажівку?!"
    dolya sorrow "Ні. Вантажівку не посилав ніхто. Водій заснув. Я бачила це за рік і не могла розбудити. Такі правила."
    dolya thoughtful "Читай, про що наказ. Уголос."
    window hide
    play sound name_glow
    call screen alien_note(_("НАКАЗ № 1 «ПРО ВАНТАЖІВКУ»"), [_("Не відпускати. Упіймати. Дати другий дім."), _("Відповідальна: богиня, яка спізнюється, але прибігає."), _("Підписано. Затверджено. Печиво враховано.")], "own")
    me thoughtful "…То це наказ не збити. Це наказ упіймати."
    play music love_theme fadein 1.0
    show elia_mini cry
    "Міні-Елія ридає тобі в комір. Голосно, на весь свій зріст. Але це вже інші сльози."
    menu:
        "Вона боялася цього підпису з першого дня. Тепер дивиться на тебе мокрими очима."
        "«Отже, ти мене врятувала. Не читаючи. Це дуже на тебе схоже»":
            show elia_mini shock
            mini joy "Я… ВРЯТУВАЛА?! Я герой?! Я герой після обіду!"
            $ bond("elia", 15)
        "Мовчки витягти з кишені обіцяне печиво. Два пакети":
            show elia_mini sweet
            "Вона їсть і плаче одночасно. Потім відламує половинку й простягає Долі. Та дивиться на неї так, наче їй ніколи нічого не давали."
            $ bond("elia", 15)
    me thoughtful "А чому я? І до чого тут ключі?"
    dolya smile "Бо твоя хвиля мани збігається з його. До сотої частки. У світі, де він просив лише одного: щоб хтось лишився."
    hide elia_mini
    "Міні-Елія вже спить у твоєму комірі. Вона, Розуке й [panta_name!t] за стіною сопуть у такт. Три голоси. Як три зубці одного ключа."
    dolya thoughtful "Ключі відчиняють двері. За дверима той, хто дав Сейнові око. Про нього — після третьої. Вона тримає парасольку."
    hide fate with dissolve
    play sound chime
    "Годинник іде далі. На столі лишається чашка чаю. Вперше недопита. І крихти: половинку печива вона взяла з собою."
    jump cosy_cell


label cosy_cell:
    play ambience street fadein 1.0
    play music prank_theme fadein 1.5
    scene bg lavan with turn("page")
    call quest_open(44)
    show toru gloomy at right
    show kaede tired at center behind toru
    with dissolve
    "Три дні дороги без сну. Міська площа. Тору дивиться на голуба. Голуб дивиться на Тору. Ви обоє починаєте сміятися й не можете зупинитися."
    show panta joy at floating(0.5, 0.26) with dissolve
    play sound hit
    with hpunch
    "Ляп. [panta_name!t] б’є тебе вухом по щоці. Ляп — Тору. Її погляд каже: СПАТИ. Негайно. Посеред вулиці це виглядає так, що подушка б’є двох реготунів."
    hide panta
    show guard angry at left with moveinleft
    guard angry "Так. Сміються. Б’ються з подушкою. Ночуєте в нас. За підозрілу бадьорість."
    toru smile "Там є ліжко? …Ми дуже підозрілі."
    stop ambience fadeout 1.0
    play sound door
    scene bg prison with turn("clock")
    show guard thoughtful at left
    show toru joy at right
    with dissolve
    "Камера. Тору торкається ґрат, і вони чемно згинаються. Він вибачається й розгинає назад. Ніхто не бачив. Крім усіх."
    me smile "Пане варто! А де тут замовити вечерю? На всіх. І на вас. І на сусідню зміну."
    play sound coins
    $ pay(300)
    "Через пів години сторожка гуде. Двадцять стражників, сорок курок. Кухар кидає тобі одну через увесь коридор: «Лови, арештанте!»"
    window hide
    $ tries = 0
    label .chicken:
        call screen grab(1.4 + 0.3 * tries, 0.1 + 0.05 * tries, "images/item/meat.png", _("Курка летить крізь ґрати! Лови в золотому полі!"), _("Моя!"))
        if not _return and tries < 2 and not late:
            $ tries += 1
            play sound swing
            "Курка рикошетить від ґрат. Двадцять стражників кричать «О-О-О!» і дають ще спробу."
            jump .chicken
    play music feast_theme fadein 0.8
    if _return:
        $ jail = "feast"
        play sound applause
        show guard laugh
        guard laugh "ОДНІЄЮ РУКОЮ! Відчиняйте камеру, там гість! Тобто ні, не відчиняйте, там найкраще місце!"
        "До півночі вся варта сидить у камері. На лаві, на підлозі, на ґратах. Вільним лишається тільки коридор."
        $ bond("toru", 8)
    else:
        $ jail = "mop"
        play sound crash
        "Запізно. Курка влучає в шолом начальника варти й лишається на ньому, як гребінь. Повільно стікає соус. Тиша."
        if near("toru", 71):
            show toru laugh
            toru laugh "Вам… личить. Ви тепер півень. Бойовий."
            "Начальник варти думає. Потім кукурікає. Сторожка лягає від сміху. Від тієї ночі в них такий герб."
            $ bond("toru", 5)
        else:
            show guard gloomy
            guard gloomy "Відро там. Ганчірка там. Коридор довгий."
            "Ти миєш коридор до світанку. Тору миє його поруч, хоча його ніхто не просив. На п’ятдесятому метрі стає навіть весело."
    if jail == "feast":
        "Уранці двадцять стражників проводжають вас до брами й кланяються. Один плаче: «Такого арешту більше не буде»."
    else:
        "Уранці начальник варти тисне вам руки: «Чисто. Ніколи не було так чисто. Приходьте ще. Можна без арешту»."
    if not owns("charm"):
        call awaken("charm")
    else:
        call awaken("double")
    call quest_close(44)
    jump lavan_fortress


label lavan_fortress:
    $ hud_on = False
    play ambience wind fadein 1.0
    play music villain_theme fadein 1.5
    scene bg lavan with turn("flame")
    show sein smug at center
    show lisa gloomy at left
    show stranger calm at right
    with dissolve
    "Тим часом. Лавана, фортеця на краю світу. Сейн знайшов собі нову соратницю. Вона ще про це не знає."
    sein smug "Бачиш сяйво? Це я. Подивись мені в очі. Уважно."
    window hide
    play sound snap
    call screen alien_note(_("ОКО ЗВАБЛЕННЯ: ВІДМОВА"), [_("Каблучка на її пальці каже «ні»."), _("Вона сама теж каже «ні».")], "eye")
    newcomer thoughtful "У тебе щось рожеве в оці. Промий. І відійди від світла, ти заступив карту."
    hide stranger
    play music boss_theme fadein 0.5
    play sound explosion
    with vpunch
    show demon_captain laugh at right with moveinright
    demon_captain laugh "Де герой? Мені сказали, тут герой!"
    show sein scared
    sein scared "Він… вийшов! Щойно! Туди!"
    hide sein
    play sound steps
    with hpunch
    "Сяйво біжить. Командир демонів регоче так, що осипається мур. Ліза не біжить. Вона стоїть і тримається за шию, де нічого немає."
    play ambience night
    play sound bell
    "Починається дощ. «Парасолька…» — каже вона нікому. І теж іде за сяйвом. Повільно. Озираючись."
    hide lisa
    hide demon_captain
    with dissolve
    play music friends_theme fadein 2.0
    scene bg greyfield_gate with turn("portal")
    show toru thoughtful at right
    show kaede smile at center behind toru
    show frau determined at floating(0.22, 0.34)
    with dissolve
    "А на пагорбі навпроти фортеці спиняється карета. Дах у неї тримають троє: подушка, дим і дуже спокійна риба."
    "Тору дістає з кишені медальйон. Двоє дітей. Одна парасолька. Дощ."
    toru thoughtful "Вона тоді стояла під зливою і тримала її наді мною. Сама мокла. Я тільки зараз помітив на малюнку."
    me smile "Тоді ходімо. Віддамо."
    hide frau
    show elia_mini joy at floating(0.24, 0.3) with dissolve
    mini joy "Наступна зупинка — Лавана! Прошу пристебнути хвости, подушки й рибу! Богиня везе. Сама. За власним підписом!"
    window hide
    stop ambience fadeout 2.0
    stop music fadeout 3.0
    $ quick_menu = False
    call screen chapter_card(_("Кінець другої дії"))
    call chapter(_("Дія третя"), _("Парасолька на двох"), "bg lavan", "portal", _("Далі буде"))
    pause 1.5
    $ quick_menu = True
    return
