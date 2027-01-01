# Файл зроблено з story/12-chapter9.txt. Правки — лише там.

# Розділ 9 за сценарієм власника, припасований до нашої історії.
# Неї — чоловік, колишній товариш Тору. Обітниця «жити» звучить обережно: мова про те, щоб не лишатися самому.
# Нитки сюжету: перший із трьох колишніх товаришів вільний; Око можна зняти; лист про Лізу.

define demon_general = Character(_("Генерал демонів"), image="demon_general", color="#c79aff")
default nei_word = ""      # що сказав герой Неї: name, axe


label chapter_nine:
    $ hud_on = False
    window hide
    play music danger fadein 1.5
    call chapter(_("Розділ 9"), _("Той, кого кинули"), "bg northstar_fire", "flame", _("сніг, вогонь і слово на одну людину"))
    $ hud_on = True
    $ quick_menu = True
    $ health = MAX_HEALTH
    play ambience cave fadein 1.0
    scene bg old_corridor with turn("portal")
    call quest_open(31)
    show toru thoughtful at right
    show kaede confused at center behind toru
    show frau scared at floating(0.22, 0.34)
    with dissolve
    "Коло гасне за спиною. Темно, холодно, стеля дуже близько. Згори сиплеться пил у такт чиїмось крокам. Великим."
    play sound rubble
    with vpunch
    "Прохід засипає. Той, яким прийшли. Потім той, яким хотіли піти."
    frau scared "Я не люблю маленькі темні місця. У ліхтарі було так само."
    menu:
        "Фрау вчепилася тобі в комір. Каеде слухає камінь, приклавши вухо."
        "Сховати Фрау під плащ: «Тут тепло. І є крихти»":
            frau shy "…Мигдальні. Гаразд. Але я не боюся. Я грію тебе."
            $ bond("frau", 12)
        "Попросити Фрау світити: «Ти зараз найважливіша»":
            show frau determined
            "Крила спалахують зеленим. Темрява відступає на три кроки. Страх — на чотири."
            $ bond("frau", 15)
    kaede thoughtful "Отут тонко! За каменем вітер. І… дим."
    window hide
    $ tries = 0
    label .wall:
        call screen grab(1.1 + 0.3 * tries, 0.1 + 0.05 * tries, "images/item/stun.png", _("Тору замахнувся. Гукни, коли тріщина буде в золотому полі!"), _("Бий!"))
        if not _return and tries < 2 and not late:
            $ tries += 1
            play sound chisel
            "Мимо! Зате в скелі тепер є гарний відбиток кулака."
            jump .wall
    if not _return:
        play sound rubble
        with vpunch
        "Запізно: тріщина змикається, а зі стелі сиплеться вже не пил, а каміння. Тору підставляє спину."
        $ health = 70
        if near("toru", 71):
            toru smile "Тримаю. Не поспішай. Разом: раз… два…"
        else:
            toru angry "Я сам. Відійди!"
    play sound crash
    with vpunch
    call awaken("spirit")
    call quest_close(31)
    jump northstar


label northstar:
    stop ambience fadeout 0.6
    play ambience wind fadein 1.0
    play music danger fadein 0.6
    scene bg northstar_fire with Fade(0.1, 0.2, 0.7, color="#ffb070")
    call quest_open(32)
    show toru shock at right
    show kaede shock at center behind toru
    with dissolve
    "Нортстар. Місто на півночі, де сніг не тане ніколи. Сьогодні він тане. Люди біжать повз вас до воріт."
    hide kaede
    hide toru
    show demon_general smug at beast(0.62, 1.0) with dissolve
    play sound roar
    with vpunch
    "Посеред площі стоїть Генерал демонів. Рівень сто п’ятдесят. Обома руками він спирається на меч, загорнутий у тінь."
    demon_general smug "Ваш герой дуже швидкий. Він вийшов, сказав промову, побачив мене й побив рекорд міста з бігу."
    show nei gloomy at left with dissolve
    demon_general laugh "А цей лишився. Йому веліли мене затримати. Одному. Він стоїть уже десять хвилин. Мені навіть ніяково."
    "Неї. «Білі ікла». Той, хто колись сміявся в тебе на очах, коли виганяли Тору. Він стоїть на одному коліні й тримається за сокиру."
    nei sorrow "За спиною… діти не добігли до воріт. Ще хвилину."
    "Ти дивишся на Тору. Тору міг би сказати дуже багато. Він має на це право."
    show toru rage at right with dissolve
    toru rage "Відійди від нього."
    menu:
        "Генерал підіймає меч. Тінь лягає на півплощі."
        "«Каеде, Фрау — руки йому в лід! Тору, разом!»":
            play sound name_glow
            with Fade(0.1, 0.2, 0.6, color="#cfe8ff")
            "Мороз біжить по рукаву Генерала. Він із подивом дивиться на бурульку в себе на носі."
            $ bond("kaede", 8)
            $ bond("frau", 8)
        "Стати перед Неї: «Твоя хвилина скінчилася. Далі наша»":
            show nei scared
            "Неї дивиться на твою спину. Потім на спину Тору поруч. І опускає сокиру. Вперше за десять хвилин."
            $ bond("toru", 10)
    label .general:
        scene bg northstar_fire
        play music boss_theme fadein 0.5
        call battle("general", ["toru rage", "kaede angry"], "again_general")
    stop music fadeout 1.0
    play sound explosion
    with vpunch
    scene bg northstar_fire
    show toru calm at right
    show demon_general shock at beast(0.3, 0.9)
    with dissolve
    demon_general shock "Почекайте… Ви ж були на ТОМУ балу? Я бачив листівку… Танцює… ведмідь…"
    hide demon_general with dissolve
    "Тінь розсипається, як попіл. На площі стає тихо. Потім хтось у натовпі починає плакати, а хтось — сміятися."
    if not owns("blade"):
        call awaken("blade")
    else:
        call awaken("tea")
    $ bond("toru")
    jump northstar_inn


label again_general:
    scene bg hall with turn("flame")
    show elia cry with dissolve
    elia cry "СТО П’ЯТДЕСЯТЬ! Я ж казала: не стій під тінню! Я не казала? Кажу!"
    elia proud "Тінь росте — збивай навичкою або вбік! Він спирається на меч — бий! І не геройствуй без зілля! Перемотую!"
    scene bg northstar_fire with turn("portal")
    return


label northstar_inn:
    stop ambience fadeout 1.5
    play ambience campfire fadein 1.5
    play music evening_theme fadein 2.0
    scene bg northstar_inn with turn("clock")
    show nei gloomy at left
    show toru thoughtful at right
    show kaede sorrow at center behind toru
    with dissolve
    "Північний трактир. За вікном сяйво на півнеба. Неї сидить біля вогню, забинтований, і дивиться на чашку так, наче забув, що з нею роблять."
    kaede thoughtful "У нього навколо очей щось рожеве. Як павутина."
    window hide
    play sound snap
    call screen alien_note(_("ОКО ЗВАБЛЕННЯ: ПІДКЛЮЧЕНО"), [_("Ціль: Неї. Тривалість: шість років."), _("Стерто: «дякую», «вибач», імена друзів."), _("Вимкнути може лише той, кого ціль забула.")], "eye")
    me thoughtful "Тору. Він забув тебе. Отже, це можеш зробити лише ти."
    show toru sorrow
    "Тору довго мовчить. Тоді бере чайник. Наливає в чашку Неї. Дві ложки меду. Не розмішує."
    toru calm "Ти завжди пив так. Казав: «Найсмачніше — на дні, до нього треба дожити»."
    play sound glass
    with Fade(0.1, 0.3, 0.9, color="#ffd0e8")
    show nei scared
    "Неї п’є. Павутина тріскає. І за одну мить до нього повертаються всі шість років."
    show nei sad
    nei sad "Тору. Я сміявся. Ти йшов дорогою з мішком, а я… сміявся."
    toru sorrow "Так. Було боляче."
    "Він не каже «нічого страшного». Бо було страшно. Він просто сідає поруч."
    jump nei_road


label nei_road:
    play music friends_theme fadein 2.0
    scene bg northstar_inn with Dissolve(1.0)
    show nei gloomy at left
    show toru calm at right
    with dissolve
    "Ранок. Неї стоїть біля дверей. Речей немає. Сокиру він залишив на лаві."
    nei gloomy "Піду додому. У село. Нікому там не заважатиму. Не шукайте мене, гаразд?"
    "Він каже це надто спокійно. Тору дивиться на сокиру. Потім на тебе. Ви обоє розумієте: самого його відпускати не можна."
    menu:
        "Неї вже взявся за клямку."
        "«Учора на площі діти добігли. Усі дев’ятеро. Вони питають, як тебе звати»":
            $ nei_word = "name"
            show nei sorrow
            "Рука сповзає з клямки. «Дев’ятеро?» — перепитує він. І рахує на пальцях, наче це дуже важливо. Бо це дуже важливо."
            $ bond("toru", 8)
        "Покласти сокиру йому в руки: «Ти забув. І ще дещо забув: друзів»":
            $ nei_word = "axe"
            show nei scared
            "Він тримає сокиру так, наче вона стала легша. Або він — міцніший."
            $ bond("toru", 8)
    toru thoughtful "Неї. Ти мені винен."
    nei sorrow "Знаю. Скажи, скільки."
    play sound name_glow
    with Fade(0.1, 0.3, 0.8, color="#fff4d0")
    "Тору кладе руку в білій рукавиці йому на плече. Обладунок світиться. Там, де видряпано про сумки."
    toru calm "Плати так: живи. Щодня. Їж, спи, пиши мені листи. Коли стане важко — не мовчи, клич. Це наказ."
    show nei sad
    "Неї киває. Потім ще раз. Потім просто стоїть і плаче, а Каеде мовчки тримає йому чашку."
    show nei smile
    nei smile "Шинкарка каже, їм треба полагодити дах, міст і весь ринок. Кажу: умію лише ламати. А вона: «Тоді навчишся»."
    if nei_word == "name":
        "За дверима вже стоять дев’ятеро дітей. Вони принесли йому шапку. Вона мала. Він її не знімає."
    else:
        "Того ж дня сокира вперше рубає не щити, а балки. Виходить криво. Але дах тримається."
    play sound coins
    $ take("locket")
    nei thoughtful "Ось. Це Лізин медальйон. Вона веліла його викинути, коли… коли ще була собою. Я не зміг. Віддай, як знайдеш її."
    show toru shock
    "У медальйоні — крихітний малюнок. Двоє дітей під дощем. І одна парасолька на двох."
    nei angry "Сейн іде на південь. Він уже не герой, він просто голосний. Зупиніть його. Тільки ви зможете."
    me proud "Обіцяємо. Ще побачимося. У мирний час."
    call quest_close(32)
    jump north_evening


label north_evening:
    play ambience night fadein 2.0
    play music shore_theme fadein 2.0
    scene bg pocket_room with turn("portal")
    show toru thoughtful at right
    show kaede smile at center behind toru
    show frau smile at floating(0.22, 0.34)
    with dissolve
    if room_first == "table":
        "Увечері ви вечеряєте в «Моїй кімнаті». За довгим столом ще багато порожніх стільців. Тору ставить на один із них чашку з медом."
    else:
        "Увечері ви вечеряєте в «Моїй кімнаті». У вікні кухні зорі. Каеде варить на одного більше, ніж вас є. Про всяк випадок."
    toru thoughtful "Один із трьох. Лишилися Соара й Ліза."
    frau proud "І купа печива! Я рахувала!"
    if heart_marianna:
        "Приходить лист із рожевою стрічкою: «Ложка спакована. Я в дорозі. Не світіть без мене!»"
    elif heart_mia:
        "Приходить лист із двома кляксами: «У Нортстарі працювала моя колега. Вона жива. Дякую. Повертайся голодним»."
    elif heart_urara:
        "Приходить лист без жодної плями: «Прочитала про генерала. Дванадцять голок надіслала. Тринадцята — це не голка, це я. Скоро буду»."
    elif heart_flamira:
        "Фламіра мовчки вкладає тобі в долоню теплу луску. «Щоб на півночі не мерз. І щоб я знала, де ти», — каже вона й дивиться вбік."
    elif heart_elia:
        "Міні-Елія засинає в тебе в кишені. Крізь тканину чути, як рівно б’ється серце завбільшки з намистину."
    hide frau
    hide kaede
    hide toru
    with dissolve
    play sound page
    "А на порозі «Моєї кімнати», куди не може увійти ніхто чужий, лежить листівка. Суха. Без снігу."
    "«ПЕРШИЙ ЗГАДАВ. ПІСЛЯ ДРУГОГО СКАЖУ, ХТО ПІДПИСАВ НАКАЗ ПРО ВАНТАЖІВКУ. — Д.»"
    me shock "…Підписав?!"
    window hide
    stop ambience fadeout 2.0
    stop music fadeout 3.0
    $ hud_on = False
    call screen chapter_card(_("Кінець розділу 9"))
    jump chapter_ten
