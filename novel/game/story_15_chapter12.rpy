# Файл зроблено з story/15-chapter12.txt. Правки — лише там.

# Розділ 12 за сценарієм власника, припасований до нашої історії.
# Анна — доросла донька барона, одужує після отрути. Орлос — капітан варти королеви.
# Нитки сюжету: протиотрута з Ейнарка «казали ж тобі»; наказ про вантажівку підписано не Долею; палац чекає.

define scotchell = Character(_("Барон Скотчелл"), image="scotchell", color="#e0a8a0")
define orlos = Character(_("Капітан Орлос"), image="orlos", color="#a8d0a0")
define anna = Character(_("Анна"), image="anna", color="#f4e2c0")
define archivist = Character(_("Архіваріус"), image="archivist", color="#d5d8e0")
default drops = ""         # як дали протиотруту: clean, spilled
default shark_name = _("Буль")


label chapter_twelve:
    $ hud_on = False
    window hide
    play music stone_theme fadein 1.5
    call chapter(_("Розділ 12"), _("Буль-буль"), "bg old_corridor", "portal", _("барон на подушці, три краплі й найспокійніша риба у світі"))
    $ hud_on = True
    $ quick_menu = True
    $ health = MAX_HEALTH
    play ambience forest fadein 1.0
    scene bg circle_hall with turn("page")
    show alusha sad at left
    show toru calm at right
    show kaede sorrow at center behind toru
    with dissolve
    "Вежа, четвертий поверх. Коло світиться. Алуша тримає в руках щось, загорнуте в листя, і вже третю хвилину не може це віддати."
    alusha sad "Варта не може піти. Ліс… самі розумієте. Ось. Мочі на дорогу. Не кидайся ними."
    if heart_alusha:
        show alusha love
        "Між листям лежить золота нитка, сплетена в колечко для зап’ястя. Вона каже, що це від комарів. Вуха кажуть інше."
        me smile "Повернуся. Мені ще другу половину танцю показувати."
        $ bond("alusha", 8)
    else:
        show alusha smile
        alusha smile "Наступного разу стрілятиму на півметра вище. Це дружня відстань."
        $ bond("alusha", 5)
    play sound name_glow
    with Fade(0.2, 0.3, 0.8, color="#cfe0ff")
    jump baron_meeting


label baron_meeting:
    play ambience cave fadein 1.0
    play music danger fadein 1.0
    scene bg old_corridor with turn("portal")
    call quest_open(37)
    play sound rubble
    with vpunch
    show scotchell shock at left
    show orlos angry at center behind scotchell
    show toru scared at right
    with dissolve
    "Ви виходите просто крізь стіну. Перед вами десяток гвардійців, капітан із мечем і літній пан, який щойно перехрестив вас ліхтарем."
    orlos angry "СТОЯТИ! Хто пройшов крізь стіну?!"
    toru scared "Ми… перепрошуємо стіну."
    show scotchell sorrow
    scotchell sorrow "Облиште, капітане! Нехай хоч привиди! Добрі привиди, чи не бачили ви тут ліків? Моя донька… Її подряпала кам’яна горгулья. Лікарі дають їй день."
    orlos thoughtful "Третю добу шукаємо в цих руїнах. Він не спав. Я теж, але мені за це платять."
    me thoughtful "Тору. Пляшечка з Ейнарка. Із перекресленим грибом."
    window hide
    call screen alien_note(_("СИСТЕМНИЙ ОГЛЯД: ПРОТИОТРУТА"), [_("Від грибів, горгулій і поганих рішень."), _("Дозволено: три краплі. Не дві. Не чотири.")], "own")
    menu:
        "Таку протиотруту продають раз на сто років. Барон уже знімає з пальця перстень."
        "«Перстень лишіть. Де донька?»":
            show scotchell shock
            "Старий опускається на коліна. Тору лякається, опускається теж і намагається його підняти. Так вони й стоять."
            $ bond("toru", 10)
        "«Ви нам — дорогу назовні, ми вам — ліки. Чесний обмін»":
            show orlos shock
            orlos shock "І все?! Я б на вашому місці попросив замок. Я завжди прошу замок. Ніколи не дають."
            $ bond("frau", 8)
    jump stone_guard


label stone_guard:
    stop music fadeout 0.5
    play sound rubble
    with vpunch
    "Статуя біля арки повертає голову. У руїнах багато статуй. Ця — єдина, хто дихає."
    hide orlos
    show gargoyle rage at beast(0.5, 0.95) with dissolve
    play sound roar
    "Кіготь у неї досі в чомусь червоному. Барон упізнає його першим і стає перед усіма. У капцях. Із ліхтарем."
    scotchell shock "Це вона! Не підходьте, дітки! Я… я її ліхтарем!"
    toru angry "Дідусю, за нас. Каеде, потримай барона. Він зараз піде в атаку."
    label .stone:
        scene bg old_corridor
        play music boss_theme fadein 0.5
        call battle("gargoyle", ["toru angry", "kaede angry"], "again_gargoyle")
    stop music fadeout 1.0
    play sound rubble
    scene bg old_corridor
    show gargoyle scared at beast(0.24, 0.9)
    show toru calm at right
    show orlos shock at center behind toru
    with dissolve
    if owns("language"):
        "«НЕ БИЙТЕ. Я НА ПОСТУ. МЕНІ СКАЗАЛИ: СТІЙ, ДОКИ НЕ ЗМІНЯТЬ. НЕ ЗМІНИЛИ»."
    else:
        "Горгулья закривається лапами, а тоді тицяє кігтем у стерту табличку: «ПОСТ №1». Нижче — триста рисочок. По одній на рік."
    show orlos thoughtful
    "Капітан Орлос довго дивиться на рисочки. Потім робить те, чого ніхто не чекав: стає струнко."
    orlos proud "Вартовий! Пост прийняв. Вільно."
    show gargoyle calm
    play sound name_glow
    "Тріщини гаснуть одна по одній. Горгулья віддає честь крилом, сідає на своє місце й засинає. Здається, усміхнена."
    toru sorrow "Триста років чекала одного слова."
    hide gargoyle with dissolve
    show scotchell sad at left
    scotchell sad "А моя Анна чекає на краплі. Благаю, швидше!"
    show panta carry at floating(0.5, 0.34) with dissolve
    play sound wings
    play music chase_theme fadein 0.6
    "Карета їхала б три години. [panta_name!t] роздувається до розмірів дивана. Барон сідає. Барон зникає за обрієм. Чути: «Ю-ХУ-У! Тобто… ЖАХ!»"
    jump anna_cure


label anna_cure:
    stop ambience fadeout 1.0
    play music evening_theme fadein 2.0
    scene bg scotchell_house with turn("clock")
    show anna tired at left
    show scotchell sad at center behind anna
    show toru calm at right
    with dissolve
    "Тиха кімната, штори, забута чашка. Анна сидить у кріслі під трьома пледами. Губи білі. Вона все одно намагається привітатися."
    anna tired "Перепрошую… я б устала. Але крісло проти."
    window hide
    $ tries = 0
    label .drops:
        call screen grab(1.3 + 0.3 * tries, 0.1 + 0.05 * tries, "images/item/antidote.png", _("Рівно три краплі. Нахили пляшечку в золотому полі!"), _("Крапай!"))
        if not _return and tries < 2 and not late:
            $ tries += 1
            play sound chime
            "Рука здригається. Каеде мовчки підставляє свою під твій лікоть."
            jump .drops
    $ drop("antidote")
    if _return:
        $ drops = "clean"
        play sound name_glow
        with Fade(0.1, 0.2, 0.6, color="#d8ffd8")
        "Раз. Два. Три. Чай у чашці золотіє. Анна п’є, і на щоках проступає колір, ніби хтось запалив лампу."
        show anna shock
        anna shock "Ой. Я… хочу їсти. Тату, я дуже хочу їсти!"
    else:
        $ drops = "spilled"
        play sound glass
        "Пляшечка вислизає. Більша частина — на килимі. Килим умить стає дуже здоровим і пускає паросток."
        show scotchell shock
        if near("toru", 71):
            toru calm "Спокійно. На дні лишилося. Дихай. Я потримаю чашку, ти — пляшку. Разом."
            "Одна. Друга. Третя висить дуже довго… і падає. Тору видихає першим."
            $ bond("toru", 5)
        else:
            show orlos angry at right
            hide toru
            orlos angry "Дайте сюди. Руки за спину. Відійдіть до вікна."
            "Капітан вичавлює рештки по краплі. Три. Він не каже тобі нічого. Паросток на килимі теж дивиться з докором."
        show anna tired
        anna smile "Уже… легше. Тільки ще трохи посплю. Дякую, що не здалися."
    show scotchell sorrow
    "Барон відвертається до вікна. Плечі в нього трясуться. Усі раптом дуже уважно розглядають стелю."
    if not owns("tea"):
        call awaken("tea")
    else:
        call awaken("luck")
    call quest_close(37)
    jump blue_egg


label blue_egg:
    play music shore_theme fadein 2.0
    scene bg scotchell_house with Dissolve(1.0)
    call quest_open(38)
    show scotchell joy at left
    show kaede shock at center
    show toru shock at right
    with dissolve
    scotchell joy "Родинна реліквія. Чотири покоління клали її в комод і боялися чхнути. Прошу. У вас вона хоча б не нудьгуватиме!"
    $ take("egg_blue")
    "Блідо-блакитне яйце лягає Тору в долоні. Воно прохолодне, і всередині плескає. Тору, звісно, його гладить."
    me scared "Тору. Ти пам’ятаєш, що тепер буває, коли ти когось гладиш?"
    play sound snap
    with hpunch
    play sound splash
    hide scotchell
    $ drop("egg_blue")
    show sharkling joy at floating(0.24, 0.32) with dissolve
    "Крак. Із яйця випливає кругле, блакитне, із плавцем і поглядом, у якому немає жодної думки. Жодної. Повний штиль."
    "«Буль-буль», — повідомляє воно. І всім раптом стає добре."
    frau shock "Воно… пусте всередині! Я заглянула! Там море!"
    menu:
        "Акуленя дивиться на вас. Або крізь вас. Або на обід."
        "Назвати його Буль: він сам представився":
            $ shark_name = _("Буль")
            "«Буль», — погоджується Буль. Найкоротша церемонія в історії."
            $ bond("toru", 8)
        "Нехай назве Каеде":
            show kaede thoughtful
            kaede grateful "Мрія! Бо коли дивишся на нього, нічого більше не хочеться!"
            $ shark_name = _("Мрія")
            $ bond("kaede", 12)
    show panta joy at floating(0.5, 0.22) with dissolve
    play sound purr
    "[panta_name!t] обнюхує новенького. Розуке розплющує одне око на руці Тору. Акуленя каже «буль», і за хвилину сплять усі: пухнасте, димчасте, мокре, барон і капітан Орлос стоячи."
    hide panta
    hide sharkling
    if drops == "clean":
        show anna joy at left with dissolve
        anna joy "Не будіть їх! Ходімо снідати! Я не сиділа за столом із весни! Ви мені все розкажете. І про стіну теж!"
        "За столом Анна сміється так, що кухар виходить із кухні послухати. Він каже, у цьому домі давно не було такого шуму."
    else:
        "Анна ще спить, і ви снідаєте пошепки. Каеде лишає біля її дверей тарілку. За пів години тарілка порожня, а на ній записка: «ЩЕ, БУДЬ ЛАСКА»."
    if not owns("language"):
        call awaken("language")
    else:
        call awaken("charm")
    jump palace_carriage


label palace_carriage:
    play sound carriage
    play music capital_theme fadein 1.5
    scene bg scotchell_house with turn("page")
    show scotchell laugh at left
    show orlos determined at center behind scotchell
    show toru scared at right
    with dissolve
    "Під вікном стає карета. Золота. Із шістьма білими кіньми й одним дуже серйозним килимом."
    orlos determined "Її Величність Королева Григіта запрошує вас до палацу. Сьогодні. Я мав сказати ще вчора, але ваша риба мене приспала."
    toru scared "Можна ми пішки? І не туди?"
    scotchell laugh "Не можна, любий мій! Я їй уже все розповів. Двічі. З вашою подушкою в головній ролі!"
    call quest_close(38)
    $ hud_on = False
    window hide
    stop ambience fadeout 1.0
    play music menu_theme fadein 2.0
    scene bg hall with turn("portal")
    show elia thoughtful at center with dissolve
    "Тієї ночі, нагорі. Елія шукає в архіві наказ про вантажівку. Вона перерила вже сорок тисяч папок. У кишені печиво."
    show archivist thoughtful at right with dissolve
    archivist thoughtful "Ви не там шукаєте, пані. Це не в «Помилках». Це в «Затверджено»."
    show elia shock
    play sound page
    "Тонка папка. Один аркуш. Наказ, печатка, дата. Унизу підпис, і він не круглий. Він квапливий, із кляксою у формі печива."
    elia scared "Але це ж… Ні. Ні-ні-ні. Я б запам’ятала!"
    "Папка зачиняється сама. На обкладинці з’являється круглий завиток: «ЩЕ НЕ ЧАС. СПЕРШУ ДРУГИЙ. — Д.»"
    window hide
    stop music fadeout 3.0
    call screen chapter_card(_("Кінець розділу 12"))
    jump chapter_thirteen


label again_gargoyle:
    scene bg hall with turn("flame")
    show elia shock with dissolve
    elia shock "Тебе перемогла прикраса для даху!"
    elia proud "Присіла — збивай навичкою або вбік. Точить кіготь — бий! І не кажи їй «пароль», вона ображається. Перемотую!"
    scene bg old_corridor with turn("portal")
    return
