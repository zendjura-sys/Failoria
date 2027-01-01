-- The gate: a guard checks the pass. Signing in and making a new account happen here, inside the game.
local gate={fresh=false,login='',password='',email=''}
do
local navy,grey,blue,white=0x1b2140ff,0x434b74ff,0x3f62d8ff,0xffffffff
local limits={login=160,password=72,email=160}
local function round(x,y,w,h,c,radius) draw('round','',x,y,w,h,c,radius) end
local function ways() return A.ways and A.ways() or {} end
local function order() return gate.fresh and {'login','password','email'} or {'login','password'} end
local function word(field)
 if field=='password' then return gate.fresh and tr('Пароль, від 10 знаків','Пароль, от 10 знаков','Password, 10 or more characters') or tr('Пароль','Пароль','Password') end
 if field=='email' then return tr('Пошта, за бажанням','Почта, по желанию','Email, optional') end
 return gate.fresh and tr('Логін латиницею','Логин латиницей','Username, Latin letters') or tr('Логін або пошта','Логин или почта','Username or email')
end
-- What the guard answers: mood, words, and the field to correct.
local function answer(note)
 if note=='wrong' then return 'angry',tr('Такої перепустки в книзі немає. Перевір логін і пароль.','Такого пропуска в книге нет. Проверь логин и пароль.','This pass is not in my book. Check the username and password.') end
 if note=='banned' then return 'sad',tr('Тобі сюди не можна. Напиши в підтримку.','Тебе сюда нельзя. Напиши в поддержку.','You are not allowed in. Please write to support.') end
 if note=='closed' then return 'sad',tr('Нових перепусток зараз не видаємо. Зайди пізніше.','Новые пропуска сейчас не выдаём. Зайди позже.','No new passes right now. Come back later.') end
 if note=='taken' then return 'confused',tr('Такий герой або пошта вже є в книзі. Обери інше.','Такой герой или почта уже есть в книге. Выбери другое.','That username or email is already in my book. Pick another.') end
 if note=='many' then return 'angry',tr('Не поспішай! Зачекай хвилину й спробуй знову.','Не спеши! Подожди минуту и попробуй снова.','Not so fast! Wait a minute and try again.') end
 if note=='late' then return 'sad',tr('Я довго чекав, але ніхто не прийшов. Спробуймо ще раз.','Я долго ждал, но никто не пришёл. Попробуем ещё раз.','I waited, but nobody came. Let’s try again.') end
 if note=='browser' then return 'confused',tr('Браузер не відкрився. Увійди тут.','Браузер не открылся. Войди здесь.','The browser did not open. Sign in here.') end
 if note=='no login' then return 'confused',tr('А хто йде? Напиши логін.','А кто идёт? Напиши логин.','Who goes there? Enter your username.') end
 if note=='bad login' then return 'confused',tr('Логін: від 3 до 32 латинських літер, цифр або «_».','Логин: от 3 до 32 латинских букв, цифр или «_».','Username: 3 to 32 Latin letters, digits or “_”.') end
 if note=='no password' then return 'confused',tr('А таємне слово? Напиши пароль.','А тайное слово? Напиши пароль.','And the secret word? Enter your password.') end
 if note=='short' then return 'confused',tr('Закороткий пароль. Треба щонайменше 10 знаків.','Слишком короткий пароль. Нужно не меньше 10 знаков.','That password is too short. Use at least 10 characters.') end
 if note=='bad email' then return 'confused',tr('Пошта якась дивна. Перевір її або зітри.','Почта какая-то странная. Проверь её или сотри.','That email looks odd. Correct it or leave it empty.') end
 if note=='bad' then return 'confused',tr('Не можу прочитати. Перевір, що написано.','Не могу прочитать. Проверь, что написано.','I can’t read this. Check what you typed.') end
 return 'sad',tr('Зв’язку з вежею немає. Перевір інтернет або грай гостем.','Связи с башней нет. Проверь интернет или играй гостем.','No word from the tower. Check your connection or play as a guest.')
end
local function speech()
 if gate.hello then return 'joy',gate.hello..' '..tr('Проходь!','Проходи!','Come in!') end
 if phase=='signing' then return 'thoughtful',tr('Хвилинку, звіряю печатку…','Минутку, сверяю печать…','One moment, checking the seal…') end
 if phase=='browser' then return 'indifferent',tr('Чекаю. Увійди в браузері, і ворота відчиняться самі.','Жду. Войди в браузере, и ворота откроются сами.','I’ll wait. Sign in in the browser and the gate will open by itself.') end
 if gate.note then return answer(gate.note) end
 if gate.fresh then return 'joy',tr('Уперше в нас? Зараз випишу перепустку.','Впервые у нас? Сейчас выпишу пропуск.','First time here? I’ll write you a pass.') end
 return 'thoughtful',tr('Стій, мандрівнику! Покажи перепустку.','Стой, путник! Покажи пропуск.','Halt, traveller! Show me your pass.')
end
-- The end of a long line stays in sight together with the cursor.
local function shown(field,room)
 local value=gate[field]
 if field=='password' and not gate.open then value=string.rep('•',utf8.len(value) or 0) end
 local long=utf8.len(value) or 0
 if long>room then value='…'..value:sub(utf8.offset(value,long-room+2)) end
 return value
end
local function ring(id,x,y,w,h,radius) if selected==id then round(x-4,y-4,w+8,h+8,0xe0a93fff,radius+4) end end
local function field(name,x,y,w,h,size)
 local id='field:'..name
 local on=gate.field==name
 if on then round(x-3,y-3,w+6,h+6,blue,17) else ring(id,x,y,w,h,14) end
 round(x,y,w,h,white,14)
 local right=name=='password' and 118 or 0
 local value=shown(name,math.floor((w-40-right)/(size*.62)))
 if on then
  if not options.motion or ticks%60<34 then value=value..'|' end
  txt(value,x+20,y,w-30-right,h,size,navy,'textLeft')
 elseif value=='' then txt(word(name),x+20,y,w-30-right,h,size,grey,'textLeft')
 else txt(value,x+20,y,w-30-right,h,size,navy,'textLeft') end
 if name=='password' then
  ring('show',x+w-118,y+6,112,h-12,12)
  txt(gate.open and tr('Сховати','Скрыть','Hide') or tr('Показати','Показать','Show'),x+w-118,y,112,h,20,blue)
  hot('show',x+w-118,y-5,118,h+10)
 end
 hot(id,x,y-5,w-right,h+10)
end
local function press(id,text,x,y,w,h,main)
 ring(id,x,y,w,h,16)
 plate(x,y,w,h,16,main and blue or white,main and 0xffffff70 or white,8)
 txt(text,x+10,y,w-20,h,main and 25 or 21,main and white or navy)
 hot(id,x,y-4,w,h+8)
end
local function outside()
 local w=ways()
 if w.google and w.discord then return 'Google / Discord' elseif w.google then return 'Google' elseif w.discord then return 'Discord' end
 -- The site has not answered yet, or there is nothing but the site itself.
 return w.registration==nil and tr('Через сайт','Через сайт','On the website') or nil
end
-- The keyboard takes the lower half of a phone: one field at a time moves to the top.
local function narrow()
 draw('mist','',0,0,1280,720,0xb9bee6ff)
 glass(40,16,1200,196,24,'strong')
 if gate.note then
  local _,words=answer(gate.note)
  txt(words,76,26,1128,42,24,0xb3261eff,'textLeft')
 else txt(word(gate.field),76,26,780,42,24,grey,'textLeft') end
 field(gate.field,76,76,780,104,32)
 press('enter',gate.field==order()[#order()] and (gate.fresh and tr('Створити','Создать','Create') or tr('Увійти','Войти','Sign in')) or tr('Далі','Далее','Next'),884,76,320,104,true)
end
function gate.picture()
 img('images/bg gate.jpg',0,0,1280,720)
 local mood,words=speech()
 actor('guard',mood,350,790,760)
 glass(96,548,520,138,22,'strong')
 glass(124,520,wide(tr('Страж','Страж','Guard'),24,'bold')+52,48,16,'strong')
 txt(tr('Страж','Страж','Guard'),124,519,wide(tr('Страж','Страж','Guard'),24,'bold')+52,48,24,navy,'bold')
 txt(words,128,582,464,92,25,navy,'dialogueLeft')
end
function gate.card()
 if gate.hello then return end
 local x,y,w=676,140,466
 local busy=phase=='signing'
 local wait=phase=='browser'
 local height=wait and 330 or gate.fresh and 536 or 470
 glass(648,124,522,height,26,'strong')
 img('images/item/pass.webp',x,y,50,50)
 txt(tr('Перепустка','Пропуск','Your pass'),x+64,y,400,50,32,navy,'boldLeft')
 if wait then
  txt(tr('Увійди на сторінці, що відкрилась. Повертатися можна одразу: гра продовжить сама.','Войди на странице, которая открылась. Возвращаться можно сразу: игра продолжит сама.','Sign in on the page that has opened. You can come back at any time: the game goes on by itself.'),x,202,w,96,21,grey,'textLeft')
  press('login',tr('Відкрити ще раз','Открыть ещё раз','Open it again'),x,310,w,58,true)
  press('disconnect',tr('Увійти тут','Войти здесь','Sign in here'),x,382,w,54)
  return
 end
 y=202
 if ways().registration~=false then
  plate(x,y,w,50,15,0x5a62962e,0xffffffb0)
  for i,t in ipairs{{'old',tr('Вхід','Вход','Sign in')},{'fresh',tr('Я тут уперше','Я здесь впервые','I’m new here')}} do
   local left=x+(i-1)*w/2
   local on=gate.fresh==(i==2)
   ring(t[1],left+4,y+4,w/2-8,42,12)
   if on then round(left+4,y+4,w/2-8,42,white,12) end
   txt(t[2],left+6,y,w/2-12,50,21,on and navy or grey)
   hot(t[1],left,y-4,w/2,56)
  end
 end
 y=y+62
 for _,name in ipairs(order()) do field(name,x,y,w,56,24);y=y+66 end
 if busy then
  round(x,y+2,w,62,0x8a9ccaff,16)
  txt(tr('Звіряємо…','Сверяем…','Checking…'),x,y+2,w,62,25,white)
 else press('enter',gate.fresh and tr('Отримати перепустку','Получить пропуск','Get my pass') or tr('Увійти у ворота','Войти в ворота','Go through the gate'),x,y+2,w,62,true) end
 y=y+78
 local other=outside()
 if other then
  press('login',other,x,y,w/2-6,54)
  press('guest',tr('Грати гостем','Играть гостем','Play as a guest'),x+w/2+6,y,w/2-6,54)
 else press('guest',tr('Грати гостем','Играть гостем','Play as a guest'),x,y,w,54) end
 y=y+60
 local id=gate.fresh and 'terms' or 'forgot'
 ring(id,x+40,y+2,w-80,36,10)
 txt(gate.fresh and tr('Беручи перепустку, ви приймаєте умови','Получая пропуск, вы принимаете условия','By taking a pass you accept the terms') or tr('Забули пароль?','Забыли пароль?','Forgot your password?'),x,y+2,w,36,20,blue)
 hot(id,x,y,w,46)
 if gate.field and A.keyboard and A.keyboard() then controls={};narrow() end
end
local function send()
 local login,password,email=gate.login:gsub('%s',''),gate.password,gate.email:gsub('%s','')
 local function wrong(note,name) gate.note=note;gate.field=name end
 if login=='' then return wrong('no login','login') end
 if gate.fresh and (#login<3 or #login>32 or login:find('[^%w_-]')) then return wrong('bad login','login') end
 if password=='' then return wrong('no password','password') end
 if gate.fresh and utf8.len(password)<10 then return wrong('short','password') end
 if gate.fresh and email~='' and not email:find('^[^@]+@[^@]+%.[^@]+$') then return wrong('bad email','email') end
 gate.note=nil;gate.field=nil
 phase='signing'
 A.enter{new=gate.fresh,login=login,password=password,email=gate.fresh and email or ''}
 gate.password='' -- The game keeps only its own key, never the password.
 gate.open=false
end
-- Letters come together with erasing, in the order of the keyboard.
local function write(text)
 local name=gate.field
 local value=gate[name]
 for _,v in utf8.codes(text) do
  if v==8 then value=value:sub(1,(utf8.offset(value,-1) or 1)-1)
  else
   local c=utf8.char(v)
   if (name=='password' and v>=32 or v>32 and v<127) and #value+#c<=limits[name] then value=value..c end
  end
 end
 if value~=gate[name] then gate.note=nil end
 gate[name]=value
end
-- Returns 'guest' when the player walks past the gate.
function gate.input(touch,press,x,y,entry,key)
 if portalNote~='' and portalNote~=gate.heard then
  gate.note=portalNote
  selected=nil
 end
 gate.heard=portalNote
 if phase=='signing' then gate.field=nil;return end
 if phase=='browser' then gate.field=nil end
 if gate.field and entry~='' then write(entry) end
 if x~=mx or y~=my then mx,my=x,y;selected=not gate.field and underPointer(x,y) or nil end
 local id
 if key=='hidden' then gate.field=nil
 elseif key=='back' then
  if gate.field then gate.field=nil else if phase~='browser' then return 'guest' end;A.portal('logout') end
 elseif (key=='up' or key=='down') and gate.field then
  local list=order()
  gate.field=list[index(list,gate.field)+(key=='up' and -1 or 1)]
 elseif key=='up' or key=='down' then
  local ids={}
  for _,b in ipairs(controls) do ids[#ids+1]=b[1] end
  local at=index(ids,selected)
  if #ids>0 then selected=ids[at and 1+(at-1+(key=='up' and -1 or 1))%#ids or 1] end
 elseif touch then
  id=underPointer(x,y)
  if not id then gate.field=nil end
 elseif press then
  if gate.field then id='enter' else id=selected or phase=='browser' and 'login' or 'enter' end
 end
 if not id then return end
 if id:find('^field:') then gate.field=id:sub(7);selected=nil
 elseif id=='show' then gate.open=not gate.open
 elseif id=='old' or id=='fresh' then gate.fresh=id=='fresh';gate.note=nil;gate.field=nil
 elseif id=='enter' then
  local list=order()
  local at=index(list,gate.field)
  if at and at<#list and (press and not touch or A.keyboard and A.keyboard()) then gate.field=list[at+1] else send() end
 elseif id=='forgot' then A.browse(ways().reset==false and 'support' or 'account#forgot')
 elseif id=='terms' then A.browse('terms')
 elseif id=='guest' then gate.password='';gate.field=nil;return 'guest'
 else gate.field=nil;gate.note=nil;A.portal(id=='login' and 'login' or 'logout') end
end
function gate.mode()
 local kind=gate.field=='password' and 'password' or gate.field=='email' and 'email' or 'name'
 A.mode('title:0',gate.field~=nil,kind)
end
end
