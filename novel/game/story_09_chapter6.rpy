# Файл зроблено з story/09-chapter6.txt. Правки — лише там.

# Розділ 6 за сценарієм власника, припасований до нашої історії. Початок другої дії.
# Фрау — крихітна фея, лише подруга. Каеде й далі молодша сестричка загону.
# Нитки сюжету: третій ключ «спуститься сам» і любить солодощі; круглий почерк; Сейн губить своїх одного за одним.

define frau = Character(_("Фрау"), image="frau", color="#c9f0a0")
define auctioneer = Character(_("Ведучий аукціону"), image="auctioneer", color="#e6c0ff")
define noble_lady = Character(_("Пихата дама"), image="noble_lady", color="#d9b0e8")
define orc = Character(_("Орк"), image="orc", color="#b8cf9a")
default outfit = ""        # вбрання на один вихід: auction, summer
default armored = False    # Тору носить священні обладунки
default frau_way = ""      # як познайомилися з Фрау: door, cookie


label chapter_six:
    $ hud_on = False
    window hide
    $ travel = True
    $ trousers = False
    stop ambience fadeout 1.0
    play music villain_theme fadein 1.5
    call chapter(_("Розділ 6"), _("Мільярд за крила"), "bg auction", "flame", _("маски, печиво й дуже мала богиня"))
    play ambience cave fadein 1.0
    scene bg forest_dungeon with turn("flame")
    show sein smug at center
    show lisa gloomy at left
    show nei gloomy at right
    with dissolve
    "Тим часом. Ліс за столицею. Сейн знайшов підземелля, про яке ніхто не знав. Табличку «Не заходь» він теж знайшов."
    sein smug "Іншим дають медалі за мурах. Мурах! Я принесу королю дещо краще. План простий: я йду попереду й сяю."
    nei skeptical "А якщо їх багато?"
    sein smug "Тоді сяятиму сильніше."
    play sound roar
    with vpunch
    hide lisa
    show orc rage at beast(0.24, 0.72) with moveinleft
    orc rage "Гості! Без бахіл!"
    "З кожного коридору виходить по троє. План закінчується на другій хвилині. Раніше тут сказали б: «Тору, прикрий лівий бік». Зараз лівий бік просто порожній."
    show sein scared
    play sound splash
    with hpunch
    "Сейн відступає з гідністю. Просто в яму. Яма повна слизу, і слиз незадоволений."
    hide orc
    show lisa thoughtful at left with dissolve
    "За годину вони сидять біля струмка. Ліза й Неї — за десять кроків від нього. За вітром. Не змовляючись."
    sein rage "Це ВСЕ через нього! Якби він не пішов, я б його не вигнав!"
    lisa thoughtful "…"
    "Ліза дивиться на воду. Вона намагається пригадати, хто раніше прав плащі. І чому їй так соромно."
    jump star_auction


label star_auction:
    $ hud_on = True
    $ quick_menu = True
    $ outfit = "auction"
    play ambience night fadein 2.0
    play music prank_theme fadein 1.5
    scene bg auction_outside with turn("clock")
    call quest_open(25)
    show toru confused at right
    show kaede joy at center behind toru
    with dissolve
    "Лист графа Роана відчиняє двері, яких немає на жодній мапі. Закритий аукціон. Опівночі. У масках."
    toru confused "Я у масці. А подушка — ні. Нас упізнають."
    show panta joy at floating(0.24, 0.24) with dissolve
    "[panta_name!t] негайно отримує власну маску. Вона надягає її на хвіст."
    kaede laugh "Тепер ніхто не здогадається, де в неї перед!"
    stop ambience fadeout 1.0
    play music capital_theme fadein 1.5
    scene bg auction with turn("portal")
    show auctioneer joy at center with dissolve
    play sound wood
    auctioneer joy "Пані й панове без імен! Лот перший: меч, яким ніхто нікого не вбив! Нова річ!"
    "Знать позіхає. Меч купує дідусь, якому треба чимось різати сир."
    auctioneer proud "А тепер те, чого не бачив ніхто з вас. Просто з лісів Григіта!"
    show frau angry at floating(0.24, 0.36) with dissolve
    play sound chime
    "Виносять скляний ліхтар. У ліхтарі — фея. Двадцять сантиметрів обурення й чотири прозорі крила."
    frau rage "Я НЕ ЛОТ! Я розвідниця! Я запам’ятала ВСІ ваші черевики!"
    hide auctioneer
    show noble_lady smug at right with dissolve
    noble_lady smug "Сто мільйонів. Поставлю її на камін. Крила, звісно, приколемо, щоб не тріпотіли."
    "Фея замовкає й обіймає себе крилами."
    me angry "Тору. Скільки в нас після мурах?"
    toru calm "Не знаю. Багато. Мені байдуже."
    play music chase_theme fadein 0.5
    toru rage "ВІСІМСОТ МІЛЬЙОНІВ!"
    play sound glass
    "Хтось упускає келих. Здається, Тору. Він ніколи раніше не казав таких слів угору."
    show noble_lady rage
    noble_lady rage "Дев’ятсот! Ви хто такий узагалі?!"
    menu:
        "Молоток завис. Зала не дихає. Час для блефу."
        "«Я колекціоную камінні полиці. Вашу теж куплю»":
            show noble_lady shock
            me proud "Мільярд сто. І запакуйте, будь ласка, камін."
            "Зала регоче. На зачісці дами хитається кораблик. Здається, він теж сміється."
            call awaken("charm")
        "Позіхнути, глянути на годинник і підняти табличку":
            me indifferent "Мільярд сто. Вибачте, у мене ще вечеря."
            show noble_lady scared
            "Дама рахує на пальцях. Потім на пальцях сусіда. Потім сідає."
            if not owns("magnet"):
                call awaken("magnet")
            else:
                call awaken("charm")
    play sound wood
    hide noble_lady
    show auctioneer love at center with dissolve
    auctioneer love "ПРОДАНО панові, який поспішає на вечерю!"
    play sound applause
    show frau shock
    frau shock "Мільярд?! Я стільки не їм! Тобто… їм, але не за один раз!"
    jump elixir_sale


label elixir_sale:
    scene bg auction
    show toru sorrow at right
    show kaede thoughtful at center behind toru
    with dissolve
    kaede thoughtful "Хазяїне… а ми тепер бідні?"
    toru sorrow "Трохи. Зате на камін нікого не поставлять."
    me smile "У мене в сумці веселка в пляшці. Берегли на чорний день. Сьогодні, здається, він."
    window hide
    call screen alien_note(_("СИСТЕМНИЙ ОГЛЯД: ЕЛІКСИР"), [_("Лікує все, крім жадібності."), _("На світі лишилося: дуже мало."), _("Порада: не кажи ціну першим.")], "own")
    play sound wood
    show auctioneer shock at left with dissolve
    auctioneer shock "Е… Еліксир?! Справжній?! Пані й панове, прошу, не бі…"
    play sound crash
    with vpunch
    "Вони біжать. Знать Армана б’ється табличками. Дідусь із сирним мечем тримає вихід. Хтось кусається."
    play sound coins
    $ coins += 2000000000
    $ drop("elixir")
    auctioneer joy "ТРИ МІЛЬЯРДИ СТО! Продано! Лікаря! І тому панові бинт!"
    kaede joy "Хазяїне! Ми знову не бідні!"
    call quest_close(25)
    jump cookie_truce


label cookie_truce:
    $ outfit = ""
    stop ambience fadeout 1.0
    play music evening_theme fadein 2.0
    scene bg inn room with turn("page")
    call quest_open(26)
    show kaede thoughtful at right
    show frau angry at floating(0.3, 0.42)
    with dissolve
    "Готель у столиці. Ліхтар стоїть на столі. Дверцята відчинено ще годину тому. Фея сидить усередині й виходити не збирається."
    frau angry "Я знаю людей. Спершу «ми тебе не скривдимо», а потім камін."
    kaede sorrow "Мене теж колись продавали. Потім прийшов хазяїн. Він не купив мене. Він спитав, чи я їла."
    show frau thoughtful
    menu:
        "Фея дивиться на відчинене вікно. Потім на тебе. Потім на коробку в твоїх руках."
        "«Вікно відчинене. Мапу до Григіта я намалював»":
            $ frau_way = "door"
            show frau shock
            frau shock "Ти… віддав мільярд, щоб я ПОЛЕТІЛА?! Ти дурний?"
            me smile "Кажуть, так. Печиво візьми в дорогу."
            "Вона долітає до вікна. Висить там. Потім повертається по печиво. Потім ще раз. За третім разом забуває, навіщо летіла."
            $ bond("frau", 20)
        "Мовчки поставити коробку з печивом і відвернутися":
            $ frau_way = "cookie"
            play sound wood
            "За спиною довго тихо. Потім — хрум. І ще раз: хрум-хрум-хрум."
            frau proud "Не думай, що підкупив мене! …Мигдальні є?"
            $ bond("frau", 15)
    show panta joy at floating(0.56, 0.28) with dissolve
    play sound chime
    "«Кюї!» — каже [panta_name!t] і обережно нюхає крило. Фея нюхає подушку. За п’ять хвилин вони ганяють кімнатою наввипередки."
    frau laugh "Фрау! Мене звати Фрау! Найшвидша розвідниця Григіта! Ай! Ця подушка жульничає!"
    if not owns("language"):
        call awaken("language")
    else:
        call awaken("storage")
    hide panta
    hide kaede
    stop music fadeout 1.0
    play sound name_glow
    with Fade(0.1, 0.2, 0.6, color="#fff0c0")
    show elia_mini joy at floating(0.62, 0.34) with dissolve
    play music menu_theme fadein 1.5
    mini joy "ТА-ДАМ! Канал тепер широкий! Я навіть пролізла! [hero], у тебе такий ГУЧНИЙ світ! А це що? Це ПЕЧИВО?!"
    "Богиня долі обіймає печиво обома руками. Воно більше за її голову. Вона відкушує й завмирає."
    show elia_mini cry
    mini cry "Воно… з корицею. Я сорок тисяч років дивилася, як їх їдять. Чому ніхто не написав, що воно ТАКЕ?"
    $ bond("elia", 15)
    frau shock "Стоп. Чому в нього на плечі БОГИНЯ? І чому вона їсть МОЄ печиво?!"
    hide frau
    show toru confused at right
    show kaede confused at left
    with dissolve
    toru confused "Яка богиня? Де?"
    kaede skeptical "Фрау, там порожньо. Тільки крихти падають угору."
    menu:
        "Феї бачать богів. Люди — ні. Усі дивляться на тебе."
        "Розповісти правду: «Це Елія. Вона мене сюди й відправила»":
            show toru thoughtful
            "Тору довго мовчить. Потім бере стілець і ставить його до столу. Ще один. Для маленької гості."
            toru calm "Якщо вона їсть — значить, сидить із нами."
            show elia_mini shy
            $ bond("toru", 10)
            $ bond("elia", 10)
        "«Це… дуже виховане привидіння»":
            show elia_mini angry
            mini angry "ПРИВИДІННЯ?! Я запишу це в особову справу!"
            show kaede joy
            kaede joy "Добрий вечір, пані привидіння! Хочете молока?"
            show elia_mini joy
            "Особову справу негайно забуто."
            $ bond("kaede", 10)
    call quest_close(26)
    hide toru
    hide kaede
    play music evening_theme fadein 2.0
    "Уночі ти знаходиш у порожній коробці листівку. Круглий почерк, завиток над «Д»."
    "«ДЯКУЮ, ЩО НАГОДУВАЛИ. ТРЕТІЙ КЛЮЧ ЛЮБИТЬ МИГДАЛЬНЕ»."
    show elia_mini sweet
    me confused "Еліє… а ти точно богиня?"
    "Вона спить на цукорниці. З кишені маленької сукні стирчить мигдаль."
    window hide
    call screen chapter_card(_("Кінець розділу 6"))
    jump chapter_seven
