# Створення гри в Asgard 1

1. Скопіюй один приклад разом з art після конфігурації. Назви файлів і
   ключі чутливі до регістру. JSON у UTF-8, шляхи від теки проєкту.
2. В asgard.json визнач name, version 1, scene та font (TTF).
   Додай story та/або script. Дивись schemas, приклади та CLI.
3. scene.json задає images (PNG/JPEG), backgrounds (ім’я → ключ зображення),
   background, clear (RRGGBB), необов’язкову підказку hint, entities у порядку
   малювання. Сутність має унікальний id, x/y верхнього лівого кута у
   просторі 1280×720. sprite має w/h, необов’язкові color або asset, visible.
   camera:true на одній сутності зміщує шар спрайтів. До 512 сутностей
   включно зі службовим $script, до 64 зображень, сумарно 32 мегапікселі.
4. story.json задає start та словник nodes. Кожна команда, крім if і choice,
   переходить на next. say без next завершує історію. say(speaker,text)
   чекає пробілу, Enter або торкання. choice(options з text,to) чекає
   кнопок 1–3 або торкання. set(flag,value) записує bool, if(flag,yes,no)
   читає його (типово false). scene(name) вибирає фон поточної сцени.
   show(id,x?,y?,emotion?) вмикає спрайт, emotion — ключ зображення.
   hide(id) ховає його. lua(call) викликає глобальну функцію. Ліміт
   256 миттєвих переходів за крок. Стан зберігається лише в пам’яті.

## Lua 5.4

Пиши у глобальній функції update(dt) для аркади. Вона отримує 1/60 секунди.
Для новели достатньо іменованих функцій, які викликає lua. Доступна math.
На верхньому рівні скрипта оголошуй функції та локальні змінні. Зміни світу
дозволено в обробниках. На F5 оновлюється VM без зміни сутностей і прапорців.
Локальні змінні Lua скидаються. Якщо перевірка кандидата не пройшла,
попередня VM залишається. Після помилки кадру гра чекає виправлення та F5.

- Asgard.ecs.exists(id), get(id) → копія {tag,x,y,w,h,visible}.
- Asgard.ecs.create(id,x,y,w,h,rgb), move(id,x,y), visible(id,bool).
- Asgard.input.pressed() — однократний стрибок/продовження. left(), right()
  читають стрілки. pointer() повертає x,y миші або основного дотику через SDL.
- Asgard.scene(name) перемикає фон. Asgard.score(n) задає очки для HUD
  з підказкою. Asgard.log(text) пише у stderr.

Довірені ігри лише локально. Ліміт інструкцій Lua не є ізоляцією пам’яті.
Не запускай неперевірені моди. --validate виконує верхній рівень скрипта.
Жодного завантаження коду з мережі у клієнті.

## Перевірка

    build/asgard --validate examples/demo_vn
    build/asgard --headless examples/demo_vn --frames 5 --replay go.json
    build/asgard --headless examples/demo_arcade --frames 180 --replay jump.json
    build/asgard --capture examples/demo_vn --frames 2 --replay tap.json

Ввід replay — масив об’єктів з унікальним frame від 0, необов’язковими
press, choice, x, y, left, right. Стан на один крок. Прогін без replay не
автоматизує вибір. --capture перезаписує asgard.bmp у поточній теці.
stdout — JSON зі станом, помилки в stderr, код виходу 1. Валідатор C++
перевіряє структуру та посилання, JSON Schema окремо запускають тести Python.
Після зміни маршруту додай replay з очікуваним вузлом у tests/check.py.
