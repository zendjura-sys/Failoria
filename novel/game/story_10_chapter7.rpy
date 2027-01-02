# Файл зроблено з story/10-chapter7.txt. Правки — лише там.

# Розділ 7 за сценарієм власника, припасований до нашої історії.
# Нитки сюжету: кімната в кишені стає домом загону; обладунок пам’ятає попереднього героя; Сейн і меч, що не дається.

define secretary = Character(_("Секретар Гільдії"), image="guard", color="#e0b27a")
default room_first = ""    # що першим поставили в кімнаті: table, window


label chapter_seven:
    $ hud_on = False
    window hide
    play music guild_theme fadein 1.5
    call chapter(_("Розділ 7"), _("Кімната, що влізла в кишеню"), "bg pocket_room", "portal", _("і меч, який передумав бути мечем"))
    $ hud_on = True
    $ quick_menu = True
    $ health = MAX_HEALTH
    play ambience crowd fadein 1.5
    scene bg guild with turn("page")
    call quest_open(27)
    show toru scared at right
    show kaede shock at center behind toru
    with dissolve
    "Гільдія Столиці. Ви зайшли взяти дрібне доручення. Хтось шепоче: «Це ж вони». І стає дуже тихо."
    play sound applause
    with hpunch
    play music chase_theme fadein 0.4
    "А потім дуже гучно. Автографи! Руки! Хтось просить Тору потримати дитину. Хтось просить Тору потримати коня."
    toru scared "Я тримаю дві дитини й коня. Допоможи."
    show frau rage at floating(0.22, 0.3) with dissolve
    frau rage "Руки від крил! Крила не на пам’ять!"
    menu:
        "До дверей двадцять кроків і сорок шанувальників."
        "Крикнути: «Дивіться, там СПРАВЖНІ герої!» — і показати в інший бік":
            play sound steps
            "Натовп біжить за двірником. Двірник тікає. Двірника звати Петро, і завтра він буде легендою."
            call awaken("hidden")
        "Підписати все, що дають, і задкувати":
            "Ти підписуєш мечі, шоломи, коня й чужий рахунок за обід. Рахунок виявляється на сорок монет."
            $ pay(40)
            call awaken("dash")
    stop ambience fadeout 0.6
    scene bg capital_gate
    show toru sorrow at right
    show kaede laugh at center behind toru
    with dissolve
    toru sorrow "Я хочу туди, де нікого немає. І де є стіл."
    play sound snap
    show toru shock
    window hide
    call screen alien_note(_("ВЛАДА: ПІДЗЕМЕЛЛЯ"), [_("Запит прийнято: «туди, де нікого немає»."), _("Переміститися в «Мою кімнату»?"), _("Столу немає. Вибачте.")])
    me joy "Тиснемо «Так»! За руки! Усі! Подушку тримай!"
    jump pocket_room


label pocket_room:
    play sound name_glow
    with Fade(0.2, 0.3, 0.8, color="#cfe0ff")
    play music shore_theme fadein 2.0
    scene bg pocket_room with turn("portal")
    show toru shock at right
    show kaede joy at center behind toru
    show elia_mini joy at floating(0.2, 0.28)
    with dissolve
    "Величезна зала. Над головою зорі, хоча надворі полудень. Посередині тихо світиться старе знайоме Ядро."
    core "«Добрий день. Тут нарешті є з ким поговорити»."
    me shock "Тору. У тебе в кишені — будинок."
    toru sorrow "Я шість років ночував на сумках. Своєї кімнати в мене ще не було."
    menu:
        "Порожньо й тихо. Що тут має з’явитися найперше?"
        "Довгий стіл. Такий, щоб вистачило місця тим, кого ще немає":
            $ room_first = "table"
            "Ядро думає. Підлога підіймається й стає столом. Десять стільців. Одинадцятий — крихітний, із драбинкою."
            show elia_mini shy
            mini shy "Це… мені?"
            $ bond("toru", 10)
            $ bond("elia", 10)
        "Кухня з вікном. Каеде має бачити зорі, коли готує":
            $ room_first = "window"
            show kaede grateful
            kaede grateful "Мою власну кухню? І ніхто не кричатиме, що вона вибухнула?"
            "За дві хвилини вона вибухає. Ніхто не кричить."
            $ bond("kaede", 15)
    if beloved():
        "На полиці біля входу ти ставиш перше своє: лист, який пахне домом. [__(FRIENDS[beloved()[0]])] колись побачить цю кімнату. Ти вже вигадуєш, як її показати."
    if kitchen == "ban" or kitchen == "joke":
        call kitchen_lesson
    show frau proud at floating(0.36, 0.34) with dissolve
    frau proud "Підсумуємо: нудьга скасована, шанувальники теж. Летимо в Григіт! Там мій ліс. І останній Храм Священної Зброї."
    call quest_close(27)
    jump grigit_road


# Лише для тих, у кого згорів стейк чи википів суп: Тору вчить готувати.
label kitchen_lesson:
    play ambience cauldron fadein 1.0
    if kitchen == "ban":
        "На дверях нової кухні вже висить табличка: твій силует, перекреслений двічі. Почерк Каеде. Завитки старанні."
        show toru thoughtful
        toru thoughtful "Знімемо. Але спершу навчу. Ніхто не народжується з ополоником."
    else:
        "На почесному місці в новій кухні лежить той самий вугільний шедевр. Каеде возила його з собою. Увесь цей час."
        show toru laugh
        toru laugh "Давай зробимо ще одну спробу. Про всяк випадок я приніс два відра води."
    window hide
    call screen grab(1.6, 0.13, "images/skill/chef.png", _("Тору тримає твій лікоть. Зніми млинець у золотому полі!"), _("Знімай!"))
    if _return:
        $ kitchen = "taught"
        play sound chime
        show kaede shock
        kaede shock "Він… золотий. Він КРУГЛИЙ! Хазяїне, це млинець!"
        "Каеде йде до дверей і чіпляє нову табличку: «МОЖНА». Тору вдає, що щось потрапило в око."
        call awaken("chef")
        $ bond("toru", 15)
        $ bond("kaede", 10)
    else:
        play sound fire
        "Млинець прилипає до стелі. Зорі над ним поблажливо мерехтять."
        show toru laugh
        toru laugh "Гаразд. Ти ріжеш хліб. Хтось мусить різати хліб. Це дуже важлива посада."
        $ bond("toru", 8)
    stop ambience fadeout 1.0
    return


label grigit_road:
    play ambience forest fadein 2.0
    play music road_theme fadein 2.0
    scene bg grigit_forest with turn("page")
    call quest_open(28)
    show toru calm at right
    show kaede joy at center behind toru
    if owns("oath"):
        show flamira joy at left behind kaede
    with dissolve
    "Григіт. Дерева тут вищі за ратушу, а мох м’якший за готельну постіль. Каеде вже тричі перевірила."
    if owns("oath"):
        flamira joy "Гарний ліс. Не палитиму. Навіть трішки. Ціную себе за це."
    kaede thoughtful "Хазяїне, дерева перешіптуються. Кажуть: «Той самий, що носить»."
    toru confused "Що ношу?"
    kaede smile "Не знаю. Але вони зраділи."
    stop ambience fadeout 1.5
    play music stone_theme fadein 2.0
    scene bg sacred_temple with turn("portal")
    show toru thoughtful at right
    show kaede shock at center behind toru
    with dissolve
    "Храм заріс білим мохом. Крізь вітражі падає світло. На п’єдесталі стоїть меч і, здається, чекає на когось конкретного."
    toru sorrow "Минулого разу я витяг меч і він зник. Може, краще не чіпати?"
    me smile "Минулого разу він зник у тебе. Це називається «переїхав»."
    menu:
        "Рука Тору завмирає над руків’ям."
        "Стати поруч і мовчки покласти руку йому на плече":
            show toru smile
            "Він видихає. І бере меч так, як беруть чужу важку сумку: просто щоб комусь стало легше."
            $ bond("toru", 15)
        "«Спитай його, чого ВІН хоче»":
            toru confused "Ем. Добрий день. Чого ви хочете?"
            "Меч дзвенить. За три тисячі років його про це не питали."
            $ bond("toru", 10)
            $ bond("kaede", 5)
    window hide
    $ tries = 0
    label .pull:
        call screen grab(1.2 + 0.3 * tries, 0.1 + 0.05 * tries, "images/item/sword.png", _("Меч дихає. Скажи «Витягай!», коли світло буде в золотому полі!"), _("Витягай!"))
        if not _return and tries < 2 and not late:
            $ tries += 1
            play sound chisel
            "Меч ображено скрегоче. Він ще не вдихнув."
            jump .pull
    if not _return:
        "Меч перестає дихати. Образився. У храмі дуже тихо, лише десь капає вода."
        if near("toru", 71):
            toru smile "Він просто засинає, коли довго чекає. Як ти. Гей. Прокидайся, ми обидва тут."
        else:
            toru thoughtful "Я сам. Не підказуй. …Гей. Вибач, що довго. Три тисячі років — це довго."
    play sound blade_draw
    with Fade(0.2, 0.4, 1.0, color="#ffffff")
    $ armored = True
    $ take("armor")
    show toru shock
    "Меч виходить легко, спалахує й розсипається світлом. Світло лягає Тору на плечі. Застібається. Саме."
    me shock "Меч став обладунком?! Він передумав бути мечем?!"
    toru thoughtful "Він каже: «Ріжуть усі. А прикрити нікому»."
    show kaede grateful
    kaede grateful "Хазяїне… вам так личить. Ви тепер як з книжки. Із хорошої."
    "На внутрішньому боці наплічника видряпано: «НОСИВ СУМКИ. ПОТІМ — УСІХ ІНШИХ». І дата. Три тисячі років тому."
    show toru love
    toru love "…То нас було двоє."
    if not owns("luck"):
        call awaken("luck")
    else:
        call awaken("sync")
    call quest_close(28)
    jump sein_day


# Тим часом: доба Сейна в храмі Бальсея.
label sein_day:
    $ hud_on = False
    window hide
    play music villain_theme fadein 1.0
    stop ambience fadeout 1.0
    scene bg guild with turn("clock")
    show guard indifferent at right
    show sein smug at left
    with dissolve
    sein smug "«Біле Ікло». Ви, звісно, чекали."
    secretary indifferent "Загальна черга ліворуч. Дошка доручень праворуч. Є вигул собак."
    "За спиною Сейна вся зала говорить про мурах, Королеву й Зірку Героя. Ім’я вимовляють правильно: «Тору Ейбан»."
    show sein shock
    play sound horn
    scene bg balsea_temple with turn("clock")
    show sein rage at center
    show lisa gloomy at left
    show nei gloomy at right
    with dissolve
    "Бальсей. Королівський храм. Година перша. Сейн тягне священний меч, красиво відставивши ногу."
    "Година дев’ята. Нога вже не красива."
    "Година двадцять четверта. Меч не зрушив ані на міліметр. Зате жрець устиг пообідати двічі."
    window hide
    play sound snap
    with hpunch
    call screen alien_note(_("ОКО ЗВАБЛЕННЯ: МЕЧ НЕ КЛІПАЄ"), [_("Ціль не має очей."), _("Ціль має смак.")], "eye")
    sein rage "ЩЕ ДОБУ!"
    nei thoughtful "Сейне… а хто тримав щит, коли ми били того мінотавра?"
    show sein scared
    "Око спалахує рожевим. Неї замовкає на півслові. Але забуває вже не так швидко, як раніше."
    call screen chapter_card(_("Кінець розділу 7"))
    jump chapter_eight
