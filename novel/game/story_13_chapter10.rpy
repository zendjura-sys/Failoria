# Файл зроблено з story/13-chapter10.txt. Правки — лише там.

# Розділ 10 за сценарієм власника, припасований до нашої історії.
# Алуша — доросла ельфійка. Романтика з нею лише за бажанням; Каеде й Фрау — подруги загону.
# Нитки сюжету: велике яйце хропе у Вежі; круглий почерк уперше пише «вибач»; двері Вежі або зачинені, або ні.

define baker = Character(_("Пекар Паттанга"), image="cook", color="#f2c9a0")
define alusha = Character(_("Алуша"), image="alusha", color="#ffe08a")
define elf_elder = Character(_("Староста ельфів"), image="elf_elder", color="#cfe8c0")
default tower_way = ""     # як відчинили Білу Вежу: open, stuck
default alusha_word = ""   # перша відповідь Алуші: scout, hands


label chapter_ten:
    $ hud_on = False
    window hide
    play music road_theme fadein 1.5
    call chapter(_("Розділ 10"), _("Стріла перед носом"), "bg grigit_forest", "page", _("булки, дротинка й двері, що ображалися триста поколінь"))
    $ hud_on = True
    $ quick_menu = True
    $ health = MAX_HEALTH
    play ambience market fadein 1.5
    scene bg pattang with turn("page")
    call quest_open(33)
    show toru calm at right
    show kaede joy at center behind toru
    show frau joy at floating(0.22, 0.34)
    with dissolve
    "Паттанг, південь Григіта. Тут продають різьблених ведмедів, магніти з ведмедями й ведмежі булочки. Булочки мають обличчя. Обличчя щось знають."
    hide frau
    show cook joy at left behind kaede with dissolve
    baker joy "Беріть гарячу! Не дивіться їй в очі, і все буде добре!"
    kaede shock "Хазяїне… вона мені підморгнула."
    if kitchen == "ban":
        "Пекар дивиться на твої руки й мовчки ставить між тобою та піччю стілець. Чутки про тебе йдуть швидше, ніж ви."
    elif kitchen == "joke":
        "На прилавку окремо лежить чорний камінець із підписом «Рецепт Героя». Його тут уже продають як сувенір."
    elif kitchen == "taught":
        "Ти питаєш, скільки хвилин тримати тісто. Пекар розквітає: «Нарешті хтось питає! Усі тільки кричать, що воно на них дивиться»."
    hide cook
    menu:
        "На полиці лишився останній різьблений ведмідь. Він тримає табличку «ВІТАЮ» догори ногами."
        "Купити Каеде: «Він такий самий ввічливий, як ти»":
            show kaede grateful
            kaede grateful "Я назву його Тору-другий! Він теж мовчить і все тримає!"
            $ pay(30)
            $ bond("kaede", 12)
        "Купити для Неї: у Нортстарі йому потрібен хтось, хто слухає":
            show toru smile
            if nei_word == "name":
                toru smile "Дев’ятеро дітей дадуть ведмедю десять імен. Він зрадіє. Неї, не ведмідь. Хоча обидва."
            else:
                toru smile "Він такий самий: зроблений сокирою й тримається. Йому сподобається."
            $ pay(30)
            $ bond("toru", 12)
    call quest_close(33)
    jump skill_box


label skill_box:
    play ambience crowd fadein 1.5
    scene bg pattang_cafe with turn("clock")
    show toru calm at right
    show kaede joy at center behind toru
    with dissolve
    "Вечеря. Тору підносить ложку до рота. Усередині Тору щось дзвенить, наче на підлогу впала вітрина."
    play sound glass
    with hpunch
    show toru shock
    window hide
    call screen alien_note(_("СКАРБНИЧКА НАВИЧОК: РОЗБИТО"), [_("Накопичено за п’ять років носіння сумок."), _("Отримано: «Око дракона», «Гладь улюбленця — він сильнішає»."), _("Отримано: «Ключ від усього». На вигляд дротинка.")])
    $ take("key_any")
    toru confused "«Від усього». А від чого саме?"
    show panta joy at floating(0.26, 0.26) with dissolve
    "[panta_name!t] мостить голову йому під долоню. Тору гладить. Подушка збільшується вдвічі й задоволено продавлює лаву."
    me laugh "Досить гладити! Нас виселять разом із підлогою!"
    hide panta
    hide panta
    show elia_mini joy at floating(0.24, 0.3) with dissolve
    mini joy "А дротинка справжня! Таку видають раз на епоху! Минулого разу нею відчинили варення. Богам. Був скандал."
    me thoughtful "Чиє варення — не питаю. Хто відчинив — здогадуюся."
    show elia_mini shy
    if not owns("storage"):
        call awaken("storage")
    else:
        call awaken("sync")
    jump alusha_arrow


label alusha_arrow:
    stop music fadeout 1.0
    play ambience forest fadein 2.0
    scene bg grigit_forest with turn("page")
    call quest_open(34)
    show toru calm at right
    show kaede smile at center behind toru
    with dissolve
    "Над лісом стоїть Біла Вежа. Шпиль із червоним каменем ловить ранкове сонце. Ти робиш крок, щоб роздивитися краще."
    play sound swing
    with vpunch
    play music danger fadein 0.5
    "Дзвень. Між твоїм носом і носом Тору дрижить стріла. Вона пролетіла рівно посередині. Це або попередження, або дуже висока майстерність."
    $ take("arrow")
    show alusha angry at left behind kaede with dissolve
    alusha angry "Ще крок, люди, і наступна не промахнеться!"
    "З гілки зістрибує ельфійка. Золота коса до пояса, лук, пряма спина. І листок у волоссі, про який їй ніхто не скаже."
    menu:
        "Лук натягнутий знову. Вуха в неї тремтять. Здається, вона давно не говорила з чужими."
        "«Чудовий постріл. Рівно посередині. Ти навіть нікого не образила»":
            $ alusha_word = "scout"
            show alusha shock
            alusha shock "Це… я цілилася в… Так! Посередині! Саме так і було задумано!"
            $ bond("alusha", 12)
        "Повільно підняти руки й показати кошик: «Ми з булочками»":
            $ alusha_word = "hands"
            show alusha thoughtful
            alusha thoughtful "Ваша здоба… на мене дивиться. Це загроза?"
            kaede smile "Вона на всіх так дивиться. Вона добра."
            $ bond("alusha", 10)
    hide kaede
    show frau rage at floating(0.5, 0.34) with moveinright
    play sound wings
    play music friends_theme fadein 1.0
    frau rage "АЛУШО! Опусти палицю з мотузкою! Це МОЇ люди! Вони годовані й не кусаються!"
    show alusha shock
    alusha shock "Фрау?! Жива?! Я сорок ночей стояла на тому дубі! Я думала, тебе…"
    "Вона замовкає й дуже швидко дивиться вбік. Ось чому стріла. Минулого разу люди прийшли з сачком."
    frau shy "…А вони купили мене за мільярд і відпустили. Бо дурні. Найкращі."
    show alusha shy
    alusha shy "За мільярд… і відпустили? …У мене листок у волоссі, так? Чому ніхто не сказав?!"
    $ bond("frau", 8)
    jump elf_bet


label elf_bet:
    play ambience crowd fadein 1.5
    scene bg elf_village with turn("page")
    show elf_elder proud at left
    show alusha thoughtful at center behind elf_elder
    show toru calm at right
    with dissolve
    elf_elder proud "Гості хочуть оглянути Вежу? Прошу. Двері там. Вони зачинені триста поколінь. Якщо відчините — дивіться скільки завгодно."
    "Ельфи чемно хихикають. Хтось виносить стільці. Схоже, ламання дверей тут — головна розвага на свята."
    me smile "Тору?"
    toru thoughtful "Дротинка?"
    me proud "Дротинка."
    hide elf_elder
    hide alusha
    window hide
    scene bg white_tower with turn("page")
    show toru thoughtful at right
    with dissolve
    $ tries = 0
    label .lock:
        call screen grab(1.2 + 0.3 * tries, 0.1 + 0.05 * tries, "images/item/lock.png", _("Тору крутить дротинку. Скажи «Зараз!», коли замок буде в золотому полі!"), _("Зараз!"))
        if not _return and tries < 2 and not late:
            $ tries += 1
            play sound chisel
            "Замок скрипить: «Майже». Стільці присуваються ближче."
            jump .lock
    show alusha shock at left with dissolve
    if _return:
        $ tower_way = "open"
        play sound chime
        "КЛАЦ. Двері відчиняються тихо, наче щойно змащені. Триста поколінь ельфів разом роняють щелепи."
        alusha shock "Це… дротинка. Мій дід тридцять років читав їй вірші!"
        $ bond("alusha", 8)
    else:
        $ tower_way = "stuck"
        play sound crash
        with vpunch
        "Запізно. Дротинка клацає не туди. Двері ображено зітхають і… відпадають. Разом із завісами. Триста поколінь стояли, а тут ви."
        if near("toru", 71):
            show toru laugh
            toru laugh "Технічно… відчинено. Я потримаю. Я вмію тримати."
            alusha laugh "Він тримає двері вежі. Однією рукою. І ВИБАЧАЄТЬСЯ перед ними!"
        else:
            show toru sorrow
            toru sorrow "Ти сказав «зараз» запізно. Тепер тут щоночі хтось стоятиме. Через нас."
            alusha angry "Вітаю. Я щойно отримала нічну варту. Довічно."
    jump tower_inside


label tower_inside:
    stop ambience fadeout 1.5
    play music stone_theme fadein 2.0
    scene bg white_tower_inside with turn("portal")
    show great_egg calm at beast(0.5, 0.9)
    show toru shock at right
    show frau shock at floating(0.16, 0.34)
    with dissolve
    play sound purr
    "Посеред зали лежить яйце завбільшки з хату. Воно тепле. Воно хропе. У такт йому тихо хропе Розуке на руці Тору."
    show kaede smile at left with dissolve
    kaede smile "Тихо-тихо. Малюк спить."
    me shock "Якщо це малюк — я не хочу знайомитися з мамою."
    hide great_egg
    show kaede thoughtful at center behind toru
    show frau thoughtful
    "На полицях — сувої, якими ельфи колись ховали ліс від війни. Алуша торкається одного кінчиками пальців, наче той може прокинутися."
    $ take("scroll")
    hide frau
    show alusha sad at left behind kaede with dissolve
    alusha sad "Бабуся казала: «У Вежі лежить те, що нас береже». А я щороку приводила сюди молодших і брехала їм, що пам’ятаю, що саме."
    menu:
        "Вона тримає сувій догори ногами й не помічає."
        "«Ти берегла двері, не знаючи навіщо. Це важче, ніж знаючи»":
            show alusha shy
            alusha shy "Люди завжди так говорять? Просто… беруть і кажуть?"
            $ bond("alusha", 15)
        "Перевернути сувій у її руках і прочитати перший рядок разом":
            "«Якщо забули слова — не біда. Ліс пам’ятає тих, хто приходить щоранку». Алуша читає це тричі."
            show alusha smile
            $ bond("alusha", 15)
    play sound name_glow
    scene bg circle_hall with turn("portal")
    show toru calm at right
    show alusha shock at left
    with dissolve
    "Четвертий поверх. Ще одне коло, і воно теж світиться. Поруч годинник без стрілок. Під ним круглий почерк."
    "«ЯЙЦЕ НЕ БУДИТИ. ДВЕРІ НЕ ЛАМАТИ. І… ВИБАЧТЕ ЗА ВАНТАЖІВКУ. — Д.»"
    if tower_way == "stuck":
        me confused "Про двері вона дізналася раніше за нас. Могла б і підказати."
    else:
        me thoughtful "Вона вибачається. Вперше. Отже, вона не просто підписує листівки."
    if not owns("detector"):
        call awaken("detector")
    else:
        call awaken("hidden")
    show alusha proud
    alusha proud "Староста каже, сьогодні свято. Ви… прийдете? Це не запрошення. Це наказ варти."
    call quest_close(34)
    window hide
    call screen chapter_card(_("Кінець розділу 10"))
    jump chapter_eleven
