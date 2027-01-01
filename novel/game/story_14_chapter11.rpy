# Файл зроблено з story/14-chapter11.txt. Правки — лише там.

# Розділ 11 за сценарієм власника, припасований до нашої історії.
# Вечір з Алушею — розмова й танець, усі дорослі й усі одягнені. Каеде просто соромиться свого хвоста.
# Нитки сюжету: Ліза бачить свій медальйон у чужих руках; Сейн уперше каже про Соару «зайвий».

default mochi_way = ""     # як вийшли мочі: good, smoky
default heart_alusha = False


label chapter_eleven:
    $ hud_on = False
    window hide
    play music villain_theme fadein 1.5
    call chapter(_("Розділ 11"), _("Картопля з характером"), "bg crystal_cave", "flame", _("сто луків, дев’ять мочі й один дуже розчарований алігатор"))
    scene bg balsea_temple with turn("clock")
    show balsea_king angry at right
    show sein scared at center
    show lisa gloomy at left
    with dissolve
    "Тим часом. Бальсей. Король читає вголос донесення з Нортстара. З виразом. Другий раз."
    balsea_king angry "«Герой Сейн вийшов на площу, сказав промову й залишив місто о пів на третю. Воїна свого теж залишив». Це правда?"
    sein scared "О пів на ТРЕТЮ? Наклеп! Була чверть!"
    lisa thoughtful "Неї лишився… А ми пішли. Чому ми пішли?"
    show sein smug
    "Око блимає. Ліза замовкає. Але рука сама тягнеться до шиї, де колись щось висіло."
    sein smug "Ельфи щойно відчинили свою Вежу. Там скарби. Я позичу один. Назавжди. І знову стану героєм!"
    stop music fadeout 1.0
    play ambience night fadein 1.0
    play music prank_theme fadein 1.0
    scene bg white_tower with turn("clock")
    show sein smug at center
    show soara sad at left
    show lisa gloomy at right
    with dissolve
    "Ніч. Сейн крадеться до Вежі навшпиньки. У білому плащі. Під повним місяцем. Він сяє, бо забув вимкнути сяйво."
    play sound chime
    if tower_way == "stuck":
        "Двері приперто стільцем. На стільці сидить нічна варта. За нею друга. За другою — ще дев’яносто вісім: зламані двері бережуть старанніше за цілі."
    else:
        "Двері зачинено. Сейн дістає відмичку й чує, як за спиною хтось ввічливо кашляє. Сто разів. Із сотні боків."
    hide sein
    show alusha angry at center with dissolve
    hide sein
    alusha angry "Сто стріл. Одне сяйво. Дуже зручно цілитися, дякую."
    window hide
    play sound snap
    call screen alien_note(_("ОКО ЗВАБЛЕННЯ: ПЕРЕВАНТАЖЕНО"), [_("Цілей: 100. Очей: 1."), _("Порада: бігти.")], "eye")
    play sound steps
    hide alusha
    show sein rage at center with dissolve
    hide alusha
    "Він біжить. Лісом летить сяйво, за сяйвом стріли, за стрілами сміх. Жодна не влучає: ельфи дуже старанно мажуть."
    show soara sorrow
    soara sorrow "Сейне, зачекай! У мене туфлі… я не встигаю!"
    sein rage "Ти весь час не встигаєш! Зайвий тягар!"
    "Ліза повільно повертає голову. Слово «зайвий» вона вже десь чула. Того дня був дощ. І хтось ніс мішок."
    jump elf_feast


label elf_feast:
    $ hud_on = True
    $ quick_menu = True
    $ health = MAX_HEALTH
    play ambience campfire fadein 1.5
    play music feast_theme fadein 2.0
    scene bg elf_feast with turn("clock")
    call quest_open(35)
    show toru smile at right
    show kaede joy at center behind toru
    show frau joy at floating(0.22, 0.32)
    with dissolve
    "Тим самим вечором, трохи раніше. Ліхтарі на гілках, довгі столи, сто ельфів. Усі дивляться на вас і чемно вдають, що не дивляться."
    hide frau
    show alusha proud at left with dissolve
    alusha proud "Картопляні мочі в листі сріблянки. Їх готує варта. Чужим не довіряємо. …Але ти можеш перевернути. Одну."
    if kitchen == "ban":
        toru calm "Він уже… майже вміє. Відра з водою я поставив під столом."
    elif kitchen == "taught":
        kaede joy "Він уміє! Його Тору навчив! У нього на дверях «МОЖНА»!"
    window hide
    $ tries = 0
    label .mochi:
        call screen grab(1.3 + 0.3 * tries, 0.1 + 0.05 * tries, "images/item/mochi.png", _("Мочі сичить. Перевертай, коли вона буде в золотому полі!"), _("Перевертай!"))
        if not _return and tries < 2 and not late:
            $ tries += 1
            play sound splash
            "Мочі підстрибує й сідає назад. Тим самим боком. Вона вперта, як варта."
            jump .mochi
    $ take("mochi")
    if _return:
        $ mochi_way = "good"
        play sound chime
        show alusha shock
        alusha shock "Рівна. Золота. Я вчилася цього вісім років!"
        "Староста куштує й мовчки пересувається на лаві. Тепер поруч із ним є місце. Кажуть, останній раз він так робив до війни."
        $ bond("alusha", 10)
    else:
        $ mochi_way = "smoky"
        play sound fire
        with vpunch
        "Спалах. Мочі злітає, як маленька комета, і гасить найвищий ліхтар. Сто ельфів проводжають її поглядом."
        if near("alusha", 46):
            show alusha laugh
            alusha laugh "Ліхтар! Із землі! Я стріляю сорок років і так не вмію!"
            "За вартою починає сміятися весь стіл. До кінця вечора в ельфів нова гра: «Загаси ліхтар картоплею»."
            $ bond("alusha", 5)
        else:
            show alusha gloomy
            alusha angry "Цей ліхтар горів двісті років. Сядь он там. Ні, далі. Ще далі."
            "Тобі дають сире яблуко. Його неможливо спалити. Хоча хтось про всяк випадок відсуває свічку."
    jump alusha_evening


label alusha_evening:
    play music evening_theme fadein 2.0
    scene bg elf_feast with Dissolve(1.0)
    show alusha thoughtful at center with dissolve
    "Пізно. Староста співає колискову бочці. Алуша сидить на низькій гілці, розчісує косу й дивиться, як Каеде вчить молодших ельфів танцювати."
    alusha thoughtful "Я завжди хмурюся. Варта мусить. Якщо всміхнутися, раптом вирішать, що можна не слухатися."
    menu:
        "Без лука вона не знає, куди подіти руки."
        "«Ти сорок ночей чекала подругу на дубі. Це й є сміливість. А усмішка тобі дуже личить»":
            show alusha love
            "Вуха червоніють раніше за щоки. Аж до кінчиків. Вона намагається прикрити їх косою, і коса не рятує."
            alusha shy "Це… заборонений прийом. У статуті є. Я завтра допишу."
            $ bond("alusha", 20)
        "Сісти поруч і просто слухати ліс: «Відпочинь. Я пильную»":
            show alusha smile
            "Вона не вірить. Потім вірить. За хвилину варта лісу вперше за сорок ночей спить сидячи, спершись на стовбур."
            $ bond("alusha", 15)
    if near("alusha", 46):
        play music love_theme fadein 2.0
        show alusha shy
        alusha shy "У нас танцюють так: один веде, другий довіряє. Я вмію тільки перше. Покажеш мені друге?"
        "Ви танцюєте під одним згаслим ліхтарем. Вона тричі наступає тобі на ногу й щоразу каже: «Стій, хто йде»."
        $ heart_alusha = True
        $ bond("alusha", 5)
        if not owns("magnet"):
            call awaken("magnet")
    else:
        alusha smile "Ти дивний. Завтра візьму вас до печери. Там гарно. І небезпечно. Але гарно."
    call quest_close(35)
    jump crystal_cave


label crystal_cave:
    play ambience cave fadein 1.5
    play music stone_theme fadein 2.0
    scene bg crystal_cave with turn("page")
    call quest_open(36)
    show alusha proud at left
    show toru calm at right
    show kaede joy at center behind toru
    with dissolve
    "Гірське озеро, за ним печера. Стіни світяться блакитним. Фрау вже приміряє кристал як корону, дзеркало й обід."
    alusha proud "Тихо. Тут живе Білий. Йому чотириста років, і він ненавидить гостей."
    play sound splash
    with vpunch
    play music danger fadein 0.4
    hide kaede
    hide alusha
    hide kaede
    show white_alligator rage at beast(0.33, 0.95) with moveinbottom
    play sound roar
    "Із води виривається щось біле й довге, як вулиця. Паща. Дуже багато зубів. Вони змикаються на руці Тору."
    alusha shock "ТОРУ!!!"
    "Тиша. Крап. Крап. Білий стискає сильніше. Щось хрусь. Це зуб."
    if armored:
        toru calm "Обладунок каже, лоскотно. …Добрий день. Ви, мабуть, господар?"
    else:
        toru calm "…Добрий день. Ви, мабуть, господар?"
    "Каеде нахиляється до стіни: «Хазяїне, дивіться, цей кристал схожий на кролика!» Фрау сперечається: на хмару."
    alusha rage "Ч-ЧОМУ ВИ ТАКІ СПОКІЙНІ?! ЙОГО Ж ЇДЯТЬ!"
    me smile "Його намагаються. У нас просто трохи зламані цифри. Стань за мною, зараз він образиться."
    label .jaws:
        scene bg crystal_cave
        play music boss_theme fadein 0.5
        call battle("alligator", ["toru calm", "kaede angry"], "again_jaws")
    stop music fadeout 1.0
    play sound splash
    scene bg crystal_cave
    show white_alligator shock at beast(0.28, 0.8)
    show toru calm at right
    with dissolve
    "Білий сідає на мілині й тримається лапою за щелепу. У нього вираз того, хто чотириста років був страшним, і раптом ні."
    if mochi_way == "good":
        "Ти даєш йому останню золоту мочі. Він їсть її беззубим боком. Потім лапою підсуває вам найбільший кристал. І ще один. Здається, давно не було гостей із їжею."
        $ coins += 50000
    elif mochi_way == "smoky":
        "Ти пропонуєш йому свою мочі. Білий нюхає. Дивиться на тебе з новою повагою. І пірнає. Глибоко."
    $ take("crystal")
    if not owns("dragon"):
        call awaken("dragon")
    else:
        call awaken("shield")
    jump kaede_scroll


label again_jaws:
    scene bg hall with turn("flame")
    show elia shock with dissolve
    elia shock "Тебе з’їли за лічені секунди! Він навіть не посолив!"
    elia proud "Паща відчинилася — збивай навичкою або вбік! Закрилася — бий! Це просто дуже злі двері! Перемотую!"
    scene bg crystal_cave with turn("portal")
    return


label kaede_scroll:
    play music friends_theme fadein 1.5
    scene bg crystal_cave with Dissolve(0.8)
    show alusha shock at left
    show kaede scared at center
    show toru smile at right
    with dissolve
    me confused "Каеде, а що ти ховаєш за спиною?"
    kaede shock "Н-нічого! Це не сувій!"
    window hide
    call screen alien_note(_("СИСТЕМНИЙ ОГЛЯД: НЕ СУВІЙ"), [_("Сувій «Хвіст пахне ромашкою»."), _("Куплено в Паттангу за власні заощадження."), _("Порада: зроби вигляд, що не бачив.")], "own")
    menu:
        "Вуха в Каеде притиснуті. Хвіст намагається сховатися за Тору. Він не вміщується."
        "«Системний огляд каже: там порожньо. Мабуть, зламався»":
            show kaede grateful
            kaede grateful "Так! Зламався! …Дякую."
            $ bond("kaede", 12)
        "«Твій хвіст завжди пахне димом і супом. Домом»":
            show kaede joy
            "Хвіст не витримує й збиває з ніг Алушу. Вона падає в м’яке. І якось не поспішає вставати."
            $ bond("kaede", 12)
            $ bond("alusha", 3)
    alusha thoughtful "Ви не загін. Ви… дуже гучна родина. Я вас не розумію. Можна я ще побуду поруч? Щоб зрозуміти."
    "Тору дістає із сумки другу ложку. Він тепер завжди носить запасні."
    show alusha confused
    alusha shock "Це що в тебе? Медальйон? Учора дівчина біля Сейна весь час торкалася шиї. Отак. Наче там чогось бракує."
    show toru love
    toru sorrow "…Вона пам’ятає руками."
    call quest_close(36)
    window hide
    call screen chapter_card(_("Кінець розділу 11"))
    jump chapter_twelve
