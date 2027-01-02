# Файл зроблено з story/17-chapter14.txt. Правки — лише там.

# Розділ 14 за сценарієм власника, припасований до нашої історії.
# Літній одяг закритий: шорти, сорочки, сарафани. Каеде й Фрау — друзі, романтика лише з дорослими (Лінн, Елія).
# Нитки сюжету: Ліза; кому служить Сейн; міні-Елія щось пам’ятає про печиво й підпис.

default fishing = ""       # хто кого впіймав: fish, hero
default sunset = ""        # з ким провели захід сонця


label chapter_fourteen:
    $ hud_on = False
    window hide
    play music shore_theme fadein 1.5
    call chapter(_("Розділ 14"), _("Риба впіймала героя"), "bg lake_day", "portal", _("одна сітка, два герої й забуте «буль»"))
    $ hud_on = True
    $ quick_menu = True
    $ health = MAX_HEALTH
    scene bg mansion_living with turn("page")
    call quest_open(42)
    show frau rage at floating(0.3, 0.34)
    show toru gloomy at right
    with dissolve
    "Перший ранок у новому домі. Тору встав о четвертій і помив двадцять вікон. Двічі. Фрау висить перед його носом, руки в боки."
    frau rage "ВІДПУСТКА! Я читала про неї в книжці! Це коли НІЧОГО! Сьогодні озеро, а хто візьме ганчірку — того вкушу!"
    toru confused "А нічого… це як робиться?"
    $ outfit = "summer"
    jump lake_net


label lake_net:
    play ambience surf fadein 1.0
    play music prank_theme fadein 1.5
    scene bg lake_day with turn("portal")
    show linn joy at left
    show kaede joy at center behind linn
    show toru calm at right
    with dissolve
    "Лісове озеро. Каеде в сарафані й капелюсі, на який ледве вмістилися вуха. Лінн у шортах і з вудкою. Капітан Орлос у повній броні: «Це моя літня броня»."
    linn joy "Я з котячого роду, ня! Риба сама здається, коли мене бачить! Тримай вудку, навчу!"
    play sound splash
    "Поплавок смикається. Під водою щось велике. Дуже велике. І, здається, воно теж рибалить."
    window hide
    $ tries = 0
    label .fish:
        call screen grab(1.2 + 0.3 * tries, 0.1 + 0.05 * tries, "images/item/net.png", _("Клює! Тягни, коли воно в золотому полі!"), _("Підсікай!"))
        if not _return and tries < 2 and not late:
            $ tries += 1
            play sound splash
            "Вудка згинається в бублик. Лінн радісно шипить на воду."
            jump .fish
    play sound splash
    with vpunch
    if _return:
        $ fishing = "fish"
        show linn shock
        "Короп. Завдовжки з Тору. Він вилітає з води, робить сальто й падає просто в казанок. Сам. Із гідністю."
        linn love "Ти впіймав дідуся озера, ня! Я на нього полюю п’ять років! …Можна мені хвіст? Риб’ячий, ня!"
        $ bond("linn", 12)
    else:
        $ fishing = "hero"
        "Запізно. Тягне ВОНО. Ти летиш над водою, пишеш п’ятами рівну лінію й зникаєш. На поверхню спливає тільки капелюх."
        if near("linn", 46):
            show linn laugh
            linn laugh "Риба впіймала героя! Ха-ха! Не бійся, ня, я тебе в неї відіб’ю! Ти мій улов!"
            "Вона пірнає просто в шортах і витягає тебе за комір. Сміються всі. Навіть короп, здається."
            $ bond("linn", 8)
        else:
            show linn gloomy
            linn angry "П’ять років я його прикормлювала, ня. П’ять. Вудку віддай. Піди… збирай шишки."
            "Ти збираєш шишки. Поруч збирає шишки капітан Орлос. Його теж колись прогнали від вудки."
    hide linn
    hide kaede
    hide toru
    show frau smug at floating(0.4, 0.34)
    show panta joy at floating(0.62, 0.28)
    with dissolve
    "Тим часом на тому боці озера. Фрау, [panta_name!t] і сітка завбільшки з вітрило. У Фрау є План. Це завжди погано."
    frau smug "Навіщо ловити по одній, якщо можна ВСЕ ОЗЕРО?! Пухнастику, злітай!"
    play sound wings
    with vpunch
    play sound splash
    hide frau
    hide panta
    show toru shock at right
    show sharkling joy at floating(0.4, 0.34)
    with dissolve
    "На берег гепається гора. У горі: сорок рибин, черевик, акуленя, Тору і ти. Ви двоє якраз пливли наввипередки."
    "«Буль», — щасливо каже акуленя. Йому сподобалося. Йому одному."
    hide sharkling
    show frau scared at floating(0.3, 0.36) with dissolve
    play sound wings
    "[panta_name!t] дивиться на ваші обличчя. Потім на Фрау. Потім на ліс. І дуже швидко стає крапкою в небі."
    frau scared "ЗРАДНИК! Вона… це вона придумала! Подушка! Підступна подушка!"
    menu:
        "Фрау стискається в грудочку. Сорок рибин дивляться на неї з докором."
        "«Покарання: рахуєш рибу. Вголос. І кожній кажеш “вибач”»":
            "До двадцятої вона бурчить. На тридцятій дає їм імена. На сороковій просить усіх відпустити. Ви відпускаєте тридцять вісім. Дві були згодні на юшку."
            $ bond("frau", 12)
        "Загорнути її в сухий рушник: «Наступного разу клич і нас»":
            show frau shy
            frau shy "…Ти дивний великий. Великі зазвичай кричать. Наступного разу буде ДВІ сітки."
            $ bond("frau", 15)
    jump lake_fire


label lake_fire:
    play ambience campfire fadein 1.0
    play music friends_theme fadein 1.5
    scene bg lake_day with Dissolve(0.8)
    show orlos smile at left
    show kaede joy at center behind orlos
    show toru smile at right
    with dissolve
    if kitchen == "ban":
        "Риба на вогні. Навколо тебе хтось викопав рівчак, щоб ти не підійшов. У рівчаку плаває акуленя й пильнує."
    elif kitchen == "joke":
        "Риба на вогні. Каеде рахує тобі вголос: «Сім хвилин, [hero], не сімдесят!» Усі рахують хором. Навіть Орлос."
    else:
        "Риба на вогні. Скоринка тріщить. Орлос уперше за двадцять років знімає шолом за столом. У нього, виявляється, кучері."
    orlos smile "Нічого не робити… Складно. Але я, здається, починаю опановувати."
    show elia_mini angry at floating(0.5, 0.26) with dissolve
    play sound name_glow
    mini angry "А мене хто покличе?! Я теж у відпустці! Ось! Капелюх! Солом’яний! Я його сама сплела із соломинок від соку!"
    me laugh "Найкращий капелюх на озері."
    show elia_mini shy
    mini shy "…І дивися тільки на нього. Десять хвилин. Ні, двадцять."
    $ bond("elia", 8)
    jump lake_sunset


label lake_sunset:
    stop ambience fadeout 1.5
    play ambience surf fadein 1.5
    play music evening_theme fadein 2.0
    scene bg lake_sunset with Dissolve(1.5)
    "Сонце сідає просто у воду. Кожен знайшов собі камінь, колоду чи гілку. Є ще година тиші. З ким її провести?"
    menu:
        "Вода рожева й зовсім гладенька."
        "Лінн на теплому камені: вона вперше мовчить":
            $ sunset = "linn"
            show linn thoughtful at center with dissolve
            linn thoughtful "Знаєш, чому я говорю «ня»? У дитинстві казали: «Поводься як людина». От я і… на зло. А потім звикла, ня."
            me smile "А мені з ним краще чути, що це ти."
            show linn love
            $ bond("linn", 15)
            if near("linn", 46):
                "Вона кладе голову тобі на плече. Обережно, наче перевіряє лід. Лід тримає. І десь у неї в грудях вмикається тихе, рівне муркотіння."
                play sound purr
                linn shy "Це… не я. Це горло. Не дивися, ня. …Ні. Дивися."
                $ heart_linn = True
                $ bond("linn", 10)
            else:
                "Ви рахуєте качок. Лінн виграє з рахунком дев’ять — вісім і вимагає реваншу завтра. І післязавтра."
        "Міні-Елія на твоєму плечі: «Двадцять хвилин ще не минули!»":
            $ sunset = "elia"
            show elia_mini sweet at floating(0.5, 0.36) with dissolve
            mini sweet "Згори захід сонця — це просто рядок у розкладі. А звідси… він пахне рибою і тобою."
            if heart_elia:
                "Вона тримається за твій палець обіруч. Найменша хватка на світі. І найміцніша."
            show elia_mini cry
            mini cry "[hero]… Якщо виявиться, що я колись зробила щось дуже погане, ти… ще купиш мені печива?"
            me thoughtful "Два пакети. А що сталося?"
            "Вона мовчить і дивиться на воду. Ти запам’ятовуєш."
            $ bond("elia", 15)
        "Каеде на містку: вона вчить хвіст не мокнути":
            $ sunset = "kaede"
            show kaede thoughtful at center with dissolve
            kaede thoughtful "[hero], раніше я щовечора думала: чи прокинуся завтра. А тепер думаю, що зварити. Це дуже гарна думка."
            me smile "І що ж?"
            show kaede joy
            kaede joy "Фіолетове! Але з кружечками! Полоа просив!"
            "Хвіст таки падає у воду. Ви вичавлюєте його вдвох, як ковдру."
            $ bond("kaede", 20)
        "Фрау на лататті: вона пише книжку":
            $ sunset = "frau"
            show frau thoughtful at floating(0.5, 0.36) with dissolve
            frau thoughtful "«День сорок перший. Великі навчилися нічого не робити. Погано, але стараються». Як пишеться «щастя»?"
            "Ти диктуєш по літерах. Вона пише й ховає сторінку. Але ти встигаєш побачити: там намальовано всіх. Навіть черевик."
            $ bond("frau", 20)
    if owns("magnet"):
        play sound steps
        "За п’ять хвилин сідають і всі інші. Просто «мимо йшли». На камені стає тісно, і нікому це не заважає."
        call awaken("chef")
    else:
        call awaken("magnet")
    jump forgotten_glub


label forgotten_glub:
    play ambience night fadein 1.0
    play music danger fadein 1.0
    scene bg lake_sunset with Dissolve(0.8)
    show orlos angry at left
    show toru angry at right
    with dissolve
    play sound steps
    "З лісу вилітає гінець. Орлос читає донесення й одягає шолом. Кучері зникають. Капітан повертається."
    orlos determined "Сейн перейшов кордон Грейфілда. З ним лише дівчина в капелюсі. Третього, кажуть, він… лишив у заставу. За борги."
    show toru rage
    toru rage "Соару?! Людину — в ЗАСТАВУ?!"
    me angry "Збираємося. Зараз."
    play sound steps
    "Намет, казанок, вудка, Орлос, черевик. Усе в Комору. Усі в карету. Фрау робить переклик. Усі є. Рушаємо."
    stop music fadeout 1.0
    "Сто метрів. Двісті. І раптом ззаду, зовсім тихо:"
    hide orlos
    hide toru
    play sound splash
    show sharkling sad at floating(0.5, 0.42) with dissolve
    "«…Буль?»"
    play music love_theme fadein 1.0
    me shock "СТІЙТЕ!"
    "Ти біжиш двісті метрів швидше, ніж від дракона. Береш мокре, кругле, сумне на руки. Воно притискається і дуже тихо пускає одну бульбашку."
    show sharkling joy
    "Розуке всю дорогу тримає його хвостом. Більше нікого тут не забувають. Це тепер правило."
    $ outfit = ""
    call quest_close(42)
    window hide
    call screen chapter_card(_("Кінець розділу 14"))
    jump chapter_fifteen
