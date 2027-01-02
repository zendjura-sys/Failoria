# Файл зроблено з story/08-romance.txt. Правки — лише там.

# Вільні дні, побачення й Бал Героїв. Рядок = українська¦російська¦англійська.
# Побачення — лише з дорослими: Мія 23, Маріанна 20, Урара 25, Фламіра й Елія старші за королівство. Каеде 16: з нею гуляє весь загін.
# У кожної дві зустрічі й освідчення на балу. Влучна відповідь дає більше довіри, хибної немає: просто інша розмова.
# date_<хто>: "" — ще не бачилися наодинці, one, two. sweetheart — чию руку герой тримає на балу.

# Книга «Близькі»: що людина любить і які спогади вже є. Спогад відкрито, коли умова виконана; поради бере screens.lua.
define ROMANCE = {
    "linn": ("linn", _("Рибу, сильних людей і коли помічають, що вона перша."), [
        ("heart_linn", _("Тихе муркотіння"))]),
    "alusha": ("alusha", _("Чесні слова, картоплю й коли хтось вартує замість неї."), [
        ("heart_alusha", _("Друга половина танцю"))]),
    "frau": ("frau", _("Мигдальне печиво, швидкість і коли її не звуть маленькою."), [
        ("frau_way", _("Печиво миру"))]),
    "mia": ("mirel", _("Листи, чорнило й людей, які не брешуть в анкетах."), [
        ("date_mia", _("Листи, які ніхто не забрав")), ("date_mia_two", _("Звіт про траву")), ("heart_mia", _("Лист без конверта"))]),
    "marianna": ("marianna", _("Ліхтарі, мапи з порожніми місцями й сміливі слова."), [
        ("date_marianna", _("Сто тринадцять кроків")), ("date_marianna_two", _("Одинадцятий ліхтар")), ("heart_marianna", _("Світло для одного"))]),
    "urara": ("urara", _("Порядок, полуничні цукерки й коли їй довіряють спину."), [
        ("date_urara", _("Пляма на скатертині")), ("date_urara_two", _("Десять секунд усмішки")), ("heart_urara", _("Переведення схвалено"))]),
    "flamira": ("flamira", _("Яблука в карамелі, висоту й правду про свої роги."), [
        ("date_flamira", _("Скарб, який можна їсти")), ("date_flamira_two", _("Дорога додому")), ("heart_flamira", _("Луска у формі серця"))]),
    "elia": ("elia", _("Корицю, довгі речення й коли питають, як вона."), [
        ("date_elia", _("Пахло корицею")), ("date_elia_two", _("Планова перевірка душі")), ("heart_elia", _("Довга секунда"))]),
    "toru": ("toru", _("Тишу, зорі й загін, де на нього чекають."), []),
    "kaede": ("kaede", _("Какао, кулінарні досліди й бути корисною."), []),
}
default spare = ""
default date_mia = ""
default date_marianna = ""
default date_urara = ""
default date_flamira = ""
default date_elia = ""
default sweetheart = ""

# ---- Вільний день у Лунтатті (розділ 2) ----
label day_luntatta:
    $ spare = "two"
    jump free_luntatta

label free_luntatta:
    scene bg luntatta with turn("page")
    play music stone_theme fadein 1.5
    play ambience crowd fadein 2.0
    menu:
        "Нижні поверхи почекають до завтра. Сьогодні вільний день. З ким його провести?"
        "Мія: допомогти з листами, які ніхто не забрав" if date_mia == "":
            call date_mia_one
        "Фламіра: показати, навіщо людям ярмарок" if owns("oath") and date_flamira == "":
            call date_flamira_one
        "Елія: прогулянка для двох, хоча йде один" if date_elia == "":
            call date_elia_one
        "Відпочити з Тору й Каеде":
            $ spare = "none"
            call day_friends
    if spare == "two":
        $ spare = "one"
        jump free_luntatta
    stop ambience fadeout 1.0
    return

label day_friends:
    show toru smile at right
    show kaede joy at center behind toru
    with dissolve
    "Ви купуєте три пиріжки й сідаєте на краю фонтана. Каеде рахує голубів, Тору рахує решту. Обоє збиваються на дев’яти."
    kaede laugh "Дев’ятий голуб з’їв десятого! Тобто пиріжок десятого! Тобто мій!"
    $ bond("toru", 8)
    $ bond("kaede", 8)
    return

# ---- Мія ----
label date_mia_one:
    scene bg guild_cafe with turn("page")
    stop ambience fadeout 1.0
    play music evening_theme fadein 2.0
    show mirel smile with dissolve
    "Гільдія зачинена на обід. Мія висипає на стіл цілу гору листів. Деякі старші за вас обох."
    mia determined "Їх ніхто не забрав. За правилами — у піч. А я третій рік кажу начальству, що піч зламана."
    me confused "А вона зламана?"
    mia shy "Ні. Зате я чесна. Майже."
    "Ви розкладаєте листи по містах. Один конверт порвався, і з нього видно перші слова: «Якщо ти це читаєш, я нарешті наважився»."
    menu:
        "Мія тримає його двома пальцями, наче пташеня."
        "«Знайдімо адресата. Сьогодні ж»":
            mia shock "Сьогодні? У мене обід тридцять хвилин!"
            "Адресатка продає ґудзики за два квартали звідси. Їй сімдесят. Вона читає листа тричі й зачиняє крамницю, щоб поплакати без покупців."
            show mirel love
            mia love "Він писав, що чекатиме біля млина. Вона каже, що млин досі стоїть. І пішла. Просто взяла й пішла."
            $ bond("mia", 15)
        "«Не читай. Чуже серце не для нас»":
            mia thoughtful "Знаєш, скільки людей сказали б «та ну, цікаво ж»? Усі. Я перевіряла."
            "Вона заклеює конверт смужкою паперу й малює на ній маленький замок."
            $ bond("mia", 10)
    scene bg cg_date_mia_1 with Dissolve(0.8)
    show mirel shy
    mia shy "Я цілими днями передаю чужі слова. А своїх якось… не накопичила. Напишеш мені колись? Хоч список покупок."
    me smile "Напишу. З помилками, щоб було що виправляти."
    show mirel laugh
    play sound bell
    "Дзвонить дзвін. Обід скінчився сорок хвилин тому. Мія вперше за три роки цього не помітила."
    $ date_mia = "one"
    return

label date_mia_two:
    scene bg meadow with turn("page")
    play music love_theme fadein 2.0
    play ambience forest fadein 2.0
    show mirel joy with dissolve
    play sound carriage
    "Поштова карета привезла три мішки листів і Мію. Мішки вона розвантажує сама, а на запитання «ти тут у справах?» відповідає надто швидко."
    mia joy "У справах! Перевіряю… траву. Гільдія мусить знати, яка тут трава."
    me laugh "І яка?"
    mia shy "Гарна. Лягай, бо звіт буде неповний."
    scene bg cg_date_mia_2 with Dissolve(0.8)
    show mirel joy
    "Ви лежите голова до голови. Хмари пливуть повільно, наче теж у відпустці. На її щоці чорнильна пляма у вигляді коми."
    mia thoughtful "Мені двадцять три, і я знаю адреси всіх, хто звідси поїхав. Жодного разу не їхала сама. Думала: а раптом там немає мого стола?"
    menu:
        "Вона сміється, але пальці мнуть край квитка."
        "Витерти чорнильну кому з її щоки":
            show mirel shy
            "Кома розмазується й стає тире. Мія завмирає. Тире, здається, означає «далі буде»."
            mia love "Ти щойно виправив мені пунктуацію. Це… дуже особисте."
            $ bond("mia", 15)
        "«Стіл можна взяти з собою. У мене є комора»":
            mia laugh "Ти б справді його поніс? Він дубовий! На ньому вирізано «Тут нудно» трьома почерками!"
            $ bond("mia", 11)
    "Увечері карета їде назад. Квиток на неї лежить у твоїй кишені: Мія поклала його туди й удала, що загубила."
    mia smile "Ой. Доведеться їхати завтрашньою. Яка прикрість."
    $ date_mia = "two"
    return

# ---- Фламіра ----
label date_flamira_one:
    scene bg market with turn("page")
    play music feast_theme fadein 2.0
    play ambience market fadein 2.0
    show flamira confused with dissolve
    flamira skeptical "Вони віддають блискуче за тістечко. Добровільно. Це хвороба?"
    me smile "Це ярмарок. Дай монету, візьми радість."
    "Фламіра довго дивиться на свою монету, прощається з нею пошепки й купує яблуко в карамелі. Яблуко теж блищить. Вона приголомшена: її обміняли на рівне."
    show flamira joy
    flamira joy "Його можна їсти! Скарб, який МОЖНА ЇСТИ! Чому мені триста років ніхто не казав?!"
    "Біля тиру хлопчисько показує на її роги й питає, чи справжні. Мати зблідла. Фламіра теж."
    menu:
        "Вона дивиться на тебе: що роблять люди, коли їх питають про роги?"
        "«Скажи правду. Вона в тебе гарна»":
            flamira shy "…Справжні. Можеш торкнутися. Один раз. Обережно."
            "Хлопчисько торкається й каже: «Теплі! Я теж такі хочу!» Фламіра виграє йому в тирі ведмедя. Тир більше не працює."
            show flamira love
            $ bond("flamira", 15)
        "«Це капелюх. Дуже модний»":
            flamira smug "Так. Капелюх. Триста років не знімаю, такий модний."
            "До вечора двоє торговців уже продають такі самі. З картону."
            $ bond("flamira", 10)
    scene bg cg_date_flamira_1 with Dissolve(0.8)
    show flamira thoughtful
    flamira thoughtful "Я збирала золото, бо воно не йде. А сьогодні купила день, і він пройде. І мені… не шкода. Дивно."
    "Паличку від яблука вона ховає за пазуху. Для дракона це перший експонат нової колекції."
    $ date_flamira = "one"
    return

label date_flamira_two:
    scene bg mountains with turn("flame")
    play music love_theme fadein 2.0
    play ambience wind fadein 2.0
    show flamira invite with dissolve
    "Дві години польоту, і ви на скелі, де колись було її лігво. Тепер тут тихо. Вітер перебирає порожнє каміння."
    flamira gloomy "Отут я лежала. Отут — золото. А отут я чекала, що хтось прийде й не тицьне мечем. Двісті вісімдесят років у цьому кутку."
    me shy "Я, взагалі-то, теж прийшов із мечем."
    flamira laugh "Ти тримав його задом наперед!"
    menu:
        "Сонце сідає. На скелі стає холодно, і Фламіра підсуває хвіст ближче до твоїх ніг."
        "Подарувати їй солом’яний капелюх із дірками для рогів":
            show flamira shock
            "Вона міряє його мовчки. Виймає дзеркальце. Ховає дзеркальце. Знову виймає."
            flamira love "Мені дарували дівчат, овець і погрози. Капелюх — уперше. Хтось думав про мої роги й не злякався."
            $ bond("flamira", 15)
        "«Хочеш, складемо тут багаття? Одне на двох»":
            flamira determined "Відійди, аматоре."
            play ambience campfire fadein 1.0
            "Багаття виходить заввишки з дзвіницю. Зігрілися ви, скеля й сусідня гора."
            $ bond("flamira", 11)
    show flamira thoughtful
    scene bg cg_date_flamira_2 with Dissolve(0.8)
    show flamira thoughtful
    flamira thoughtful "Я більше не хочу сюди вертатися. Лігво — це де чекають. А мене тепер чекають унизу. Ходімо… додому?"
    "Слово «додому» вона пробує обережно, наче гаряче молоко."
    $ date_flamira = "two"
    return

# ---- Елія ----
label date_elia_one:
    scene bg luntatta with Dissolve(0.8)
    play music menu_theme fadein 2.0
    mind confused "Прогулянка? Зі мною? Але я ж… голос. У тебе в голові. Люди подумають, що ти говориш сам із собою!"
    me smile "Хай думають. Праворуч від мене зараз пекарня. Розповісти, як пахне?"
    mind shy "…Так. Повільно. Я записую."
    "Ти описуєш корицю, теплі ґрати, кота на підвіконні й двох бабусь, які сперечаються про погоду. Богиня доль слухає, затамувавши подих."
    scene bg cg_date_elia_1 with Dissolve(0.8)
    mind thoughtful "Знаєш, я бачу всі життя одразу. Тисячі рядків. А запаху в рядках немає. Жодного разу ніхто не дописав: «пахло корицею»."
    menu:
        "Її голос стає зовсім тихим."
        "«Дописуй. Сьогоднішній день — наш спільний рядок»":
            play sound name_glow
            mind love "Записала. Золотим. «Пахло корицею. Поруч був [hero]». Ой. Це вже не протокол. Це щоденник."
            $ bond("elia", 15)
        "«А ти сама колись куштувала булочку?»":
            mind sad "Підносили. Кам’яну. Із мармуру. Дуже почесно. Зуб досі ниє."
            me laugh "Чекай на справжню. Я знайду спосіб."
            $ bond("elia", 12)
    scene bg bakery_cafe with turn("page")
    "Пекар дивиться, як ти киваєш порожньому місцю, і мовчки дає другу булочку. «Для неї», — каже він. Мабуть, бачив і не таке."
    $ date_elia = "one"
    return

label date_elia_two:
    scene bg hall with turn("clock")
    play music love_theme fadein 2.0
    play ambience clock fadein 2.0
    show elia shy with dissolve
    "Ти засинаєш і опиняєшся в білій залі. Годинники йдуть навшпиньки. Посеред мармуру розстелено картату ковдру."
    elia shy "Це не порушення! Це… планова перевірка душі. З бутербродами. Я тренувалася різати хліб. Не дивися на третій."
    me smile "Третій мій улюблений. Він схожий на мапу Бальсея."
    elia laugh "Ти жахливо брешеш! Кажи ще!"
    "Вона сміється, і стеля розчиняється. Над вами справжнє небо, яке вона позичила до ранку."
    scene bg cg_date_elia_2 with Dissolve(0.8)
    show elia sad
    elia sad "Знаєш, чого я боюся? Не архіву. Того, що одного дня ти проживеш свій рядок до крапки. А я лишуся перегортати."
    menu:
        "Її рука лежить на ковдрі зовсім поруч."
        "Узяти її за руку":
            show elia love
            "Вона тепла. Не як мармур і не як світло. Як рука. Усі годинники в залі зупиняються на вдиху."
            elia love "Не відпускай. Ще хвилину. Я тут головна, я можу зробити хвилину довгою."
            $ bond("elia", 15)
        "«Тоді писатиму дуже довгими реченнями»":
            elia joy "З дієприслівниковими зворотами? Обіцяєш?"
            me proud "І без жодної крапки,"
            $ bond("elia", 12)
    "Ти прокидаєшся. На подушці лежить троянда, яку вдень бачили лише згори. Роса на ній зоряна."
    $ date_elia = "two"
    return

# ---- Вільний день в Ейнарку (розділ 4) ----
label day_einark:
    $ spare = "two"
    jump free_einark

label free_einark:
    scene bg einark with turn("page")
    play music einark_theme fadein 1.5
    play ambience crowd fadein 2.0
    menu:
        "Руїни замкнено до завтра: механізми теж хочуть вихідний. З ким провести день?"
        "Маріанна: піти далі, ніж фонтан" if date_marianna == "":
            call date_marianna_one
        "Урара: пережити її вихідний" if date_urara == "":
            call date_urara_one
        "Мія: зустріти поштову карету" if date_mia == "one":
            call date_mia_two
        "Фламіра: злітати туди, де було лігво" if owns("oath") and date_flamira == "one":
            call date_flamira_two
        "Елія: лягти спати раніше. Вона щось готує" if date_elia == "one":
            call date_elia_two
        "Нічого не робити разом із загоном":
            $ spare = "none"
            call day_idle
    if spare == "two":
        $ spare = "one"
        jump free_einark
    stop ambience fadeout 1.0
    return

label day_idle:
    show toru calm at right
    show kaede joy at center behind toru
    with dissolve
    "Ви лежите на теплих сходах ратуші. Тору вчиться нічого не робити й дуже старається. Каеде малює крейдою подушку з вухами."
    toru confused "Я вже відпочив? Як це зрозуміти?"
    $ bond("toru", 8)
    $ bond("kaede", 8)
    return

# ---- Маріанна ----
label date_marianna_one:
    scene bg meadow with turn("page")
    play music evening_theme fadein 2.0
    play ambience forest fadein 2.0
    show marianna determined with dissolve
    marianna determined "Сто дванадцять кроків за фонтаном. Сто тринадцять! Я ще ніколи не була так далеко від самої себе!"
    "У неї кошик завбільшки з бочку й власноруч намальована мапа. За міським муром на мапі написано: «Тут, мабуть, щось є»."
    me smile "То заповнюймо. Що бачиш?"
    marianna joy "Пагорб. Дерево, схоже на тата, коли він сердиться. Струмок. І… корову! Справжню! Вона дивиться на мене без поваги!"
    "Маріанна старанно виводить на мапі: «Корова. Неввічлива»."
    menu:
        "На мапі лишається порожнє місце біля струмка. Вона простягає тобі олівець."
        "Написати: «Тут Маріанна вперше була вільна»":
            show marianna love
            "Вона читає. Ще раз. Згортає мапу так, щоб цей куток був зверху."
            marianna grateful "Тато показував мені, куди ходити не можна. А ти — куди можна. Я й не знала, що це різні мапи."
            $ bond("marianna", 15)
        "Намалювати вас двох і дуже злу корову":
            marianna laugh "Чому в корови моя зачіска?!"
            "Корова підходить, дивиться й з’їдає куток мапи. Ви вирішуєте, що то рецензія."
            $ bond("marianna", 11)
    scene bg cg_date_marianna_1 with Dissolve(0.8)
    show marianna shy
    marianna shy "Дорогою назад можна йти повільно? Дуже повільно. Я хочу, щоб сто тринадцять кроків тривали довше."
    $ date_marianna = "one"
    return

label date_marianna_two:
    scene bg capital_gate_night with turn("clock")
    play music love_theme fadein 2.0
    play ambience night fadein 2.0
    show marianna joy with dissolve
    "Маріанна приїхала на свято з однією валізою й одинадцятьма ліхтарями. «Валіза для мене, — пояснює вона. — Ліхтарі для дороги»."
    marianna relieved "Я ставила по одному на кожному темному повороті. Тепер від Ейнарка до столиці видно. Прадід би сказав «молодець». Він так казав двічі за життя."
    me thoughtful "Ти ж їхала сама. Уночі. Не страшно було?"
    marianna shy "Страшно. Але я подумала: а раптом ти теж колись їхатимеш тут уночі? І якось стало ніколи боятися."
    menu:
        "Одинадцятий ліхтар вона тримає в руках. Він лишився, бо темних поворотів було десять."
        "«Поставмо його на наше вікно»":
            marianna shock "На н-наше?"
            show marianna love
            "Ліхтар стає на підвіконня. Вона відходить на три кроки, перевіряє, чи видно, і повертається на чотири."
            $ bond("marianna", 15)
        "«Тримай його. Освітиш мені танець»":
            "Музика долинає з площі. Маріанна танцює з ліхтарем у руці, і ваші тіні кружляють по всіх дахах одразу."
            marianna laugh "Я наступила на твою тінь! Вибач! І на ногу теж!"
            $ bond("marianna", 13)
    scene bg cg_date_marianna_2 with Dissolve(0.8)
    show marianna thoughtful
    marianna thoughtful "Знаєш, герої йдуть уперед. А я хочу, щоб їм було куди повернутися. Це ж теж… робота?"
    me smile "Найважча."
    $ date_marianna = "two"
    return

# ---- Урара ----
label date_urara_one:
    scene bg guest_room with turn("page")
    play music einark_theme fadein 2.0
    stop ambience fadeout 1.0
    show urara tired with dissolve
    "О шостій ранку Урара вже натерла підлогу, почистила чужі чоботи й наздогнала молочника. О шостій нуль п’ять вона згадала, що сьогодні вихідний."
    urara thoughtful "Що роблять у вихідний? Я питаю з професійної цікавості."
    me laugh "Сидять. П’ють чай. Не рахують виходи з кімнати."
    urara shock "Їх чотири. П’ять, якщо швидко."
    "Ви домовляєтеся: сьогодні чай заварюєш ти. Урара тримає руки на колінах. Руки дуже страждають."
    play sound pour
    menu:
        "Ти перелив окріп. Краплина повзе до скатертини. Урара дивиться на неї, як на вбивцю."
        "Накрити її долоню своєю: «Хай капає»":
            show urara shy
            "Крапля падає. Світ не розвалюється. Урара чекає ще п’ять секунд, щоб переконатися. Долоню не забирає."
            urara love "Пляма. І ніхто не помер. Мені треба час, щоб це обдумати. Не прибирайте руку, вона… заважає мені думати про пляму."
            $ bond("urara", 15)
        "Кинути серветку через усю кімнату":
            "Серветка влучає в чайник, чайник у вазу, вазу ловить Урара. Ногою. Не встаючи."
            urara laugh "Гарний кидок. Жахлива ціль. Ще раз!"
            $ bond("urara", 11)
    scene bg cg_date_urara_1 with Dissolve(0.8)
    show urara thoughtful
    urara thoughtful "Мене вчили помічати все, чого можна боятися. Сьогодні я помітила, що чай солодкий. У звіті такої графи немає."
    "Три голки зі свого рукава вона перев’язує стрічкою й кладе перед тобою. «На сьогодні я беззбройна. Це довіра. Розписки не треба»."
    $ date_urara = "one"
    return

label date_urara_two:
    scene bg market with turn("page")
    play music love_theme fadein 2.0
    play ambience market fadein 2.0
    show urara indifferent with dissolve
    "Свято в столиці. Урара приїхала «супроводжувати панну Маріанну». Панна Маріанна помахала вам обом і втекла танцювати. Навмисно."
    urara shy "Мене покинули на посту. Які будуть накази?"
    me joy "Кондитерська. Негайно. Це розвідка."
    scene bg einark_sweets with turn("page")
    show urara shy with dissolve
    "Вона обирає смугасту цукерку сім хвилин. За цей час ти встиг би здолати невеликого боса."
    urara sad "Колись я з’їла одну на завданні. Ту секунду, коли я усміхнулася, напарник закрив мене собою. Відтоді солодке й усмішка в мене на одній полиці. На верхній."
    menu:
        "Цукерка лежить у неї на долоні. Вона її не їсть."
        "«Їж. Сьогодні вартую я»":
            show urara shock
            "Ти стаєш спиною до неї й пильнуєш натовп: жонглера, бабусю, підозрілого голуба. За спиною тихо хрустить."
            urara love "Полуниця. Вона була полунична. Я шість років думала, що вишнева… Обернися. Я усміхаюся, а свідків немає."
            $ bond("urara", 15)
        "Розкусити навпіл: «Тоді ризикуємо разом»":
            "Ви їсте по половинці з обличчями людей, які знешкоджують бомбу. Бомба виявляється полуничною."
            urara laugh "Без втрат! Операцію завершено!"
            $ bond("urara", 13)
    scene bg cg_date_urara_2 with Dissolve(0.8)
    show urara smile
    urara smile "Сьогодні десять секунд. Я рахувала. Це рекорд, і він… не службовий."
    $ date_urara = "two"
    return

# ---- Свято й Бал Героїв (кінець розділу 5) ----
label hero_feast:
    $ spare = "two"
    "Королівство святкує три дні. Дороги відкрито, і поштові карети їдуть одна за одною: в столиці збираються всі, хто тебе знає."
    jump free_capital

label free_capital:
    scene bg capital_gate with turn("page")
    play music feast_theme fadein 1.5
    play ambience crowd fadein 2.0
    menu:
        "До Балу Героїв ще є час. З ким провести день?"
        "Маріанна: одинадцять ліхтарів" if date_marianna == "one":
            call date_marianna_two
        "Урара: розвідка в кондитерській" if date_urara == "one":
            call date_urara_two
        "Мія: перевірити траву за містом" if date_mia == "one":
            call date_mia_two
        "Фламіра: злітати до старої скелі" if owns("oath") and date_flamira == "one":
            call date_flamira_two
        "Елія: заснути просто неба" if date_elia == "one":
            call date_elia_two
        "Примірити парадні костюми з Тору й Каеде":
            $ spare = "none"
            call day_tailor
    if spare == "two":
        $ spare = "one"
        jump free_capital
    jump hero_ball

label day_tailor:
    scene bg atelier with turn("page")
    stop ambience fadeout 1.0
    play music prank_theme fadein 1.0
    show toru shock at right
    show kaede laugh at center behind toru
    with dissolve
    "Парадний камзол тримається на Тору рівно один вдих. Ґудзики летять, як стріли. Кравчиня ховається під стіл не вперше."
    toru sorrow "Зашийте якось. Я просто не дихатиму до ранку."
    $ bond("toru", 8)
    $ bond("kaede", 8)
    return

label hero_ball:
    scene bg ballroom with turn("clock")
    play music ball_theme fadein 2.0
    stop ambience fadeout 1.0
    show hero shy at center
    with dissolve
    "У дзеркалі біля дверей хтось у мундирі й з медаллю. Ти чекаєш, поки він дасть пройти. Він теж чекає. А, це ж ти."
    hide hero
    show toru confused at right
    show kaede joy at left
    with dissolve
    "Бал Героїв. Тисяча свічок, скрипки, гора тістечок. Каеде веде гору в наступ. Тору стоїть біля колони й сам схожий на колону."
    toru smile "Іди вже. Ти дивишся на двері сьомий раз."
    hide toru
    hide kaede
    with dissolve
    $ spare = "first"
    jump last_dance

# Без Магніту Гарему — один останній танець. З ним кличуть і решту: серце велике, ноги болять.
label last_dance:
    scene bg ballroom with Dissolve(0.8)
    stop ambience fadeout 1.0
    play music ball_theme fadein 2.0
    menu:
        "Оголошують останній танець. Кому простягнеш руку?"
        "Мії, яка рахує свічки, щоб не хвилюватися" if near("mia", 46) and date_mia and not heart_mia:
            call love_mia
        "Маріанні на балконі, де горить ліхтар" if near("marianna", 46) and date_marianna and not heart_marianna:
            call love_marianna
        "Урарі, яка стоїть біля стіни «на посту»" if near("urara", 46) and date_urara and not heart_urara:
            call love_urara
        "Фламірі, яка вдає, що танці — дурниця" if near("flamira", 46) and date_flamira and not heart_flamira:
            call love_flamira
        "Порожньому місцю поруч: «Еліє, ти тут?»" if near("elia", 46) and date_elia and not heart_elia:
            call love_elia
        "Загону: один танець на всіх":
            $ spare = "none"
            call dance_party
    if spare == "first" and owns("magnet"):
        "Магніт Гарему тихо дзенькає, і музики грають ще раз. Сьогодні всі танцюють, доки тримають ноги."
        $ spare = "second"
        jump last_dance
    if spare == "second":
        $ spare = "none"
        jump last_dance
    return

default heart_mia = False
default heart_marianna = False
default heart_urara = False
default heart_flamira = False
default heart_elia = False

label dance_party:
    show toru laugh at right
    show kaede laugh at left
    with dissolve
    scene bg cg_dance_party with Dissolve(0.8)
    show toru laugh at right
    show kaede laugh at left
    play sound applause
    "Тору рахує вголос, Каеде кружляє під його рукою, як дзиґа, а ти ведеш обох. Підлога тримається. Король плескає."
    toru love "Знаєш… Я колись думав, що загін — це де ти корисний. А це де тебе чекають до танцю."
    $ bond("toru", 12)
    $ bond("kaede", 12)
    return

label love_mia:
    scene bg cg_dance_mia with turn("page")
    show mirel joy with dissolve
    "Мія танцює, як сортує пошту: швидко, точно й трохи пошепки. «Раз — ліворуч. Два — до запитання. Три…» На третьому кроці вона збивається, бо глянула на тебе."
    scene bg capital_gate_night with turn("page")
    play music love_theme fadein 2.0
    play ambience night fadein 2.0
    show mirel shy with dissolve
    "Сходи палацу. Музика лишилася за дверима. Мія тримає теку, у якій немає жодного папера."
    mia shy "Я написала промову. Чотири сторінки. З виносками. І забула вдома. Тож… своїми словами. Ти просив без помилок? Ні? Добре."
    mia love "Усе життя я передаю чуже «люблю» з рук у руки. Ставлю штамп. Сортую за містами. А сьогодні в мене одне своє. Без конверта. Забереш?"
    menu:
        "На її щоці знову кома."
        "«Одержувач тут. Де розписатися?»":
            scene bg cg_kiss_mia with Dissolve(0.8)
            show mirel love
            "Вона показує на свою щоку. Потім передумує й сама ставить підпис: швидко, у губи, і одразу ховається за теку."
            mia laugh "Вручено! Ні, стій. Треба два примірники."
            $ heart_mia = True
            $ sweetheart = "mia"
            $ bond("mia", 35)
        "«Ти мій найдорожчий друг, Міє»":
            mia smile "Адресат вибув… Нічого. Я вмію зберігати листи. Ходімо, там тістечка без нагляду."
    return

label love_marianna:
    scene bg cg_dance_marianna with turn("page")
    show marianna love with dissolve
    "Маріанна не рахує кроків. Уперше в житті. Її сукня розлітається колом, і свічки нахиляються слідом, наче теж хочуть танцювати."
    scene bg capital_gate_night with turn("page")
    play music love_theme fadein 2.0
    play ambience night fadein 2.0
    show marianna shy with dissolve
    "Балкон. На перилах горить одинадцятий ліхтар. Далеко внизу дорога додому, і на ній десять вогників."
    marianna determined "Я вирішила сказати це сама, вголос і за межами фонтана."
    marianna love "Прадід світив усім, хто загубився. А я більше не хочу світити всім. Я хочу — одному. І щоб він приходив на світло не тому, що темно."
    menu:
        "Полум’я здригається, хоча вітру немає."
        "«Я йшов на нього від самого фонтана»":
            scene bg cg_kiss_marianna with Dissolve(0.8)
            show marianna love
            "Вона робить останній крок. Сто чотирнадцятий. Поцілунок пахне воском і трояндами, а внизу на дорозі хтось махає вам шапкою."
            marianna joy "Тато все бачив. Він стоїть за шторою. Тату, виходь!"
            $ heart_marianna = True
            $ sweetheart = "marianna"
            $ bond("marianna", 35)
        "«Світи як друг. Я завжди прийду»":
            marianna thoughtful "Тоді залишу його на вікні. Друзям теж темно буває."
    return

label love_urara:
    scene bg cg_dance_urara with turn("page")
    show urara shy with dissolve
    "Урара в сукні. Темно-синій, без жодної кишені для голок. Вона тримається так, наче її щойно роззброїли."
    urara shy "Панна Маріанна сховала мою форму. Я програла їй у карти. Двічі. Можливо, навмисно."
    "Танцює вона бездоганно. Лише один раз збивається з кроку: коли ти кажеш, що синє їй личить."
    urara love "Доповідаю. Об’єкт «[hero]». Спостереження тривало три місяці. Висновок: коли його немає, у кімнаті зайвий вихід. Прошу… перевести мене ближче. Назавжди."
    menu:
        "Вона дивиться просто в очі. Це сміливіше за будь-який бій."
        "«Переведення схвалено»":
            scene bg cg_kiss_urara with Dissolve(0.8)
            play music love_theme fadein 2.0
            show urara love
            "Вона видихає. Потім дуже серйозно, як роблять усе важливе, бере твоє обличчя в долоні й цілує."
            urara joy "Одинадцять… дванадцять… Я збилася з рахунку. Уперше."
            $ heart_urara = True
            $ sweetheart = "urara"
            $ bond("urara", 35)
        "«Залишся моїм найкращим напарником»":
            urara smile "Напарник. Це слово я теж шість років не вимовляла. Приймаю."
    return

label love_flamira:
    scene bg cg_dance_flamira with turn("flame")
    show flamira shy with dissolve
    "Фламіра веде. Потім ведеш ти. Потім веде її хвіст, і зала обачно відступає до стін. Від її сміху полум’я свічок стає рожевим."
    scene bg capital_gate_night with turn("flame")
    play music love_theme fadein 2.0
    play ambience night fadein 2.0
    show flamira shy with dissolve
    "Дах палацу. Фламіра спершу показувала, де тут найкраще лежати, потім замовкла. Хвіст тричі обмотав димар."
    flamira shy "У драконів немає слова «кохаю». Є «моє». Але ти не золото, тебе не можна покласти в куток. Я думала три ночі, як сказати по-вашому."
    flamira love "Ось. Я вся — твоє. Бери або не бери. Тільки швидко, бо мені страшно, а драконам не можна."
    menu:
        "Вона простягає маленьку червону луску на шнурку. Тепла. У формі серця."
        "Надіти луску: «Тоді і я — твоє»":
            play sound name_glow
            scene bg cg_kiss_flamira with Dissolve(0.8)
            show flamira love
            "Поцілунок смакує карамеллю й димом. Над столицею самі собою запалюються всі ліхтарі. І кілька капелюхів."
            flamira laugh "Це я! Вибачте! Це від щастя!"
            $ heart_flamira = True
            $ sweetheart = "flamira"
            $ bond("flamira", 35)
        "«Залишмося друзями, які літають»":
            flamira thoughtful "Друг — це теж «моє». Тільки з крилами. Гаразд. Але луску носи."
    return

label love_elia:
    scene bg hall with turn("clock")
    play music love_theme fadein 2.0
    play ambience clock fadein 1.0
    show sparks with dissolve
    show elia shock with dissolve
    "Свічки завмирають, скрипки тягнуть одну ноту. Бал зупинився між двома секундами, і в цій щілині стоїть вона. На повний зріст."
    elia shy "У мене один танець. Потім мене помітять. Я вивчила кроки за книжкою, але книжка була догори дриґом."
    scene bg cg_dance_elia with Dissolve(0.8)
    show elia joy
    "Ви танцюєте задом наперед, і це найкращий танець на балу. Годинники на стелі вперше показують час: «зараз»."
    elia love "Я переплутала адресу, хворобу й вантажівку. Але щоразу, як перечитую твій рядок, думаю: це єдина помилка, якої я не хочу виправляти."
    menu:
        "Німб сповз на одне вухо. Вона не поправляє."
        "Поправити їй німб: «Я теж не хочу»":
            play sound name_glow
            scene bg cg_kiss_elia with Dissolve(0.8)
            show elia love
            "Вона стає навшпиньки. Поцілунок триває одну зупинену секунду, і довшої секунди ще не було."
            elia joy "Я скоро спущуся. По-справжньому. Тримай для мене місце за столом!"
            $ heart_elia = True
            $ sweetheart = "elia"
            $ bond("elia", 35)
        "«Ти мій найкращий друг на всі світи»":
            elia joy "На всі? Їх сорок тисяч. Це… дуже багато дружби. Я згодна!"
    return
