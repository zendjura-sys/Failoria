# Файл зроблено з story/11-chapter8.txt. Правки — лише там.

# Розділ 8 за сценарієм власника, припасований до нашої історії.
# Медовий напій фей — без хмелю: Каеде 16, і на святі вона танцює з усіма, як молодша сестричка.
# Нитки сюжету: годинник без стрілок і третій напис; Сейн витягає меч разом із п’єдесталом, бо допоміг Неї.

define papau = Character(_("Папау"), image="papau", color="#a9c8ff")
define fairy_elder = Character(_("Староста фей"), image="fairy_elder", color="#f0d0a0")
define balsea_king = Character(_("Король Бальсея"), image="balsea_king", color="#d9a0a8")


label chapter_eight:
    $ hud_on = False
    window hide
    play music shore_theme fadein 1.5
    call chapter(_("Розділ 8"), _("Село, якого немає на мапі"), "bg grigit_forest", "page", _("мед, танці й прибиральник заввишки чотири метри"))
    $ hud_on = True
    $ quick_menu = True
    $ health = MAX_HEALTH
    play ambience forest fadein 1.5
    scene bg grigit_forest with turn("page")
    call quest_open(29)
    show toru calm at right
    show kaede joy at center behind toru
    show frau proud at floating(0.22, 0.34)
    with dissolve
    frau proud "Далі мій ліс, мої правила! Перше: слухатися мене. Друге: печиво мені. Третє… потім вигадаю!"
    toru smile "Фрау, далі краще разом. Ти маленька."
    show frau rage
    play sound glass
    "Слово «маленька» висить у повітрі. Каеде заплющує очі. Тору ще не зрозумів."
    frau rage "МАЛЕНЬКА?! Дивись, як працює МАЛЕНЬКА!"
    play sound wings
    hide frau with moveinright
    "Зелена блискавка зникає між дерев. За мить звідти чути: «Ага!», «Ой!» і вовче виття."
    play sound howl
    play music chase_theme fadein 0.5
    show wolfrider rage at beast(0.24, 0.6) with moveinleft
    "Гобліни верхи на вовках. Двох Фрау вже збила шишками. Решта десять образилися за тих двох."
    me determined "Вона зробила свою частину. Тепер наша!"
    label .riders:
        scene bg grigit_forest
        play music battle_theme fadein 0.5
        call battle("riders", ["toru angry", "kaede angry"], "again_riders")
    play music road_theme fadein 1.5
    scene bg grigit_forest
    show toru sorrow at right
    show kaede sad at center behind toru
    show frau sad at floating(0.22, 0.4)
    with dissolve
    "Фрау сидить на грибі. Одне крило зім’яте. Вона дивиться вбік і дуже старається не плакати."
    frau sad "Вдома я найкраща розвідниця. А мене спіймали сачком. САЧКОМ. Хай хоч тут було б… не дарма."
    menu:
        "Крило розправиться до вечора. Із рештою складніше."
        "«Ти збила двох і попередила нас. Це і є розвідка»":
            show frau shy
            frau shy "…Двох із половиною. Третій сам упав, але від страху."
            $ bond("frau", 15)
        "«Мене вантажівкою збило. Сачок — це ще з повагою»":
            show frau laugh
            frau laugh "ВАНТАЖІВКОЮ?! Ха! Ти програв сильніше!"
            $ bond("frau", 12)
    kaede thoughtful "А ще ми сердимося. Бо злякалися. Наступного разу лети попереду. Але щоб ми тебе бачили. Добре?"
    show frau shock
    "Фрау дивиться на дівчинку, яка у вісім разів більша за неї й на сто років молодша. І раптом киває."
    $ bond("kaede", 10)
    if not owns("dash"):
        call awaken("dash")
    else:
        call awaken("flurry")
    call quest_close(29)
    jump fairy_village


label again_riders:
    scene bg hall with turn("flame")
    show elia cry with dissolve
    elia cry "Тебе стоптав ВОВК! Навіть не вантажівка!"
    elia proud "Хто замахується — від того вбік! Хто підкрадається — тому першим у лоба! Перемотую!"
    scene bg grigit_forest with turn("portal")
    return


label fairy_village:
    play music friends_theme fadein 2.0
    scene bg fairy_village with turn("portal")
    call quest_open(30)
    show papau indifferent at floating(0.3, 0.32)
    show frau joy at floating(0.66, 0.34)
    with dissolve
    "За третім дубом, якщо двічі чхнути, починається Сховане село. Вікна завбільшки з монету. Ліхтарі зі світлячків. Світлячки на зарплаті."
    papau calm "Фрау Найшвидша. Вас не було сорок один день. Я вів облік. Я не хвилювався. Ось графік того, як я не хвилювався."
    "Графік займає три сувої. Останній мокрий."
    show frau shy
    frau shy "Папау… я теж сумувала. По печиву. І трохи по вас."
    hide frau
    show fairy_elder smile at floating(0.66, 0.36) with dissolve
    play sound chime
    fairy_elder smile "Вклоніться, діти. У цього хлопця очі дракона. А в того на плечі…"
    show elia_mini joy at floating(0.48, 0.22) with dissolve
    "Двісті фей завмирають. Міні-Елія розправляє плечі. Німб сяє. Нарешті її помітили всі."
    fairy_elder laugh "…Крихти. Богине, у вас крихти на щоці."
    show elia_mini shy
    play sound rubble
    with vpunch
    play music danger fadein 0.6
    hide elia_mini
    show papau scared
    papau scared "Руїни за селом! Воно прокинулося! Знову! За графіком мало спати ще двісті років!"
    jump golem_fight


label golem_fight:
    scene bg golem_ruins with turn("flame")
    show bio_golem rage at beast(0.5, 0.95) with dissolve
    play sound roar
    with vpunch
    "Чотири метри білого каменю на живих синіх лозах. Одне кругле око. У руці — колода. Ні. Це мітла."
    if owns("language"):
        "«РЕЖИМ: ГЕНЕРАЛЬНЕ ПРИБИРАННЯ. ОБ’ЄКТ: СЕЛО. ПОЧАТОК ЧЕРЕЗ ТРИ… ДВА…»"
    else:
        "Воно гуде, рахує вголос і дивиться на село так, як кухар дивиться на брудну сковороду."
    me angry "Воно хоче ПРИБРАТИ село. Тору, нас четверо, а воно одне!"
    toru angry "Там вікна завбільшки з монету. Назад — ні кроку."
    label .bio:
        scene bg golem_ruins
        play music boss_theme fadein 0.5
        call battle("bio_golem", ["toru angry", "kaede angry"], "again_bio")
    stop music fadeout 1.0
    play sound rubble
    scene bg golem_ruins
    show toru calm at right
    show kaede thoughtful at center behind toru
    with dissolve
    "Тору розрубує мітлу. Голем дивиться на дві половинки. Сідає. Око блимає: синє, жовте, зелене."
    play sound chime
    "«ІНСТРУМЕНТ ВІДСУТНІЙ. ЗМІНУ ЗАВЕРШЕНО. ДЯКУЮ». І воно засинає, обережно склавши руки на колінах."
    toru sorrow "Три тисячі років без вихідного. Хай поспить."
    if not owns("detector"):
        call awaken("detector")
    else:
        call awaken("shield")
    $ bond("toru")
    jump fairy_feast


label again_bio:
    scene bg hall with turn("flame")
    show elia shock with dissolve
    elia shock "Тебе ПІДМЕЛИ! Буквально! Мітлою!"
    elia proud "Око стало червоним — збивай навичкою або стрибай убік! Потім бий, доки він шукає совок! Перемотую!"
    scene bg golem_ruins with turn("portal")
    return


label fairy_feast:
    play music feast_theme fadein 2.0
    play ambience night fadein 2.0
    scene bg fairy_feast with turn("clock")
    show toru laugh at right
    show kaede joy at center behind toru
    show frau joy at floating(0.22, 0.32)
    with dissolve
    "Свято триває від заходу до «ой, уже ранок». Медовий напій фей солодкий, теплий і зовсім не хмільний. Від нього просто дуже хочеться танцювати."
    $ take("mead")
    "Каеде танцює з Тору, зі старостою й із сонним світлячком. Потім хапає за руки вас обох. «Мої! Обидва! Нікому не віддам!»"
    $ bond("kaede", 10)
    menu:
        "Папау подає тобі сувій: «Список танців. Ви не внесені. Це ганьба»."
        "Танцювати з Фрау в повітрі: вона веде, ти стрибаєш":
            play sound wings
            show frau laugh
            frau laugh "Вище! Ще вище! Ні, люди справді дуже важкі!"
            "На третьому колі вас підхоплює дванадцятеро фей, і ти летиш. Недовго, зате по-справжньому."
            $ bond("frau", 15)
        "Запросити Папау: хай хоч раз утратить рахунок":
            show papau shock at floating(0.46, 0.3) with dissolve
            papau shock "Мене? Я… раз, два, три, раз… Я збився! Я ЗБИВСЯ! Фрау, занотуй: це приємно!"
            hide papau with dissolve
            $ bond("frau", 10)
        "Посидіти з Елією на найвищій гілці":
            hide frau
            show elia_mini sweet at floating(0.22, 0.32) with dissolve
            mini sweet "Згори воно все таке маленьке. А звідси — велике. Я більше не хочу дивитися згори."
            if heart_elia:
                "Вона сідає тобі на долоню. Важить як одна монета. Гріє як ціла піч."
            $ bond("elia", 15)
    stop music fadeout 1.5
    stop ambience fadeout 1.5
    jump circle_found


label circle_found:
    play music stone_theme fadein 2.0
    scene bg circle_hall with turn("portal")
    show fairy_elder thoughtful at floating(0.26, 0.34)
    show toru thoughtful at right
    with dissolve
    "Уранці староста веде вас туди, де спав голем. Двері. Сходи. Зала, посеред якої тихо світиться коло."
    fairy_elder thoughtful "Він його не охороняв. Він тримав тут чистоту. Чекав, що господарі повернуться."
    "На стіні годинник без стрілок. Під ним знайомий круглий почерк."
    "«КОЛО ВЕДЕ НЕ КУДИ ХОЧЕШ, А ДЕ НА ТЕБЕ ЧЕКАЮТЬ. ВДЯГНІТЬСЯ ТЕПЛО»."
    me confused "Може бути скарб. А може бути біда."
    show frau determined at floating(0.5, 0.3) with dissolve
    frau determined "А печиво там є? Байдуже. Куди ви — туди і я."
    play sound chime
    hide fairy_elder
    show papau sad at floating(0.26, 0.34) with dissolve
    papau sad "Лишіться. Хоч на тридцять років. Гаразд, на двадцять дев’ять."
    "Він дає Фрау чистий сувій. Угорі акуратно виведено: «День перший. Не хвилююся»."
    call quest_close(30)
    jump sein_pedestal


# Тим часом: меч нарешті виходить. Не сам.
label sein_pedestal:
    $ hud_on = False
    window hide
    play music villain_theme fadein 1.0
    scene bg balsea_temple with turn("clock")
    show balsea_king angry at right
    show sein scared at center
    show nei gloomy at left
    with dissolve
    balsea_king angry "Третя доба. Ви мешкаєте в моєму храмі. Ви сушите на священному мечі шкарпетки."
    sein scared "Ваша Величносте, це… стратегія. Він звикає!"
    balsea_king indifferent "На півночі горить Нортстар. Або ви йдете туди героєм, або йдете звідси ніким."
    hide balsea_king
    with dissolve
    "Двері зачиняються. Сейн смикає меч востаннє. Поруч мовчки стає Неї. Береться обома руками не за меч. За камінь."
    play sound rubble
    with vpunch
    show sein shock
    "Тріск. Меч піднімається. Разом із п’єдесталом, шматком підлоги й однією шкарпеткою."
    sein laugh "ВІН МЕНЕ ОБРАВ! Усі бачили?! САМ!"
    nei thoughtful "…Раніше хтось казав мені «дякую». Щоразу. Хто?"
    call screen chapter_card(_("Кінець розділу 8"))
    jump chapter_nine
