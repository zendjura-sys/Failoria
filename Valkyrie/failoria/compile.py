"""Compile Failoria text into data for Valkyrie. No Ren'Py, eval or exec at runtime."""
import ast
import json
import re
import shutil
from pathlib import Path
from collections import Counter

here = Path(__file__).resolve().parent
novel = here.parents[1] / 'novel'
game = novel / 'game'
out = here.parent / 'build-failoria'
out.mkdir(exist_ok=True)
sources = [p for p in sorted((novel / 'story').glob('[01]*.txt')) if p.name[:2] not in ('00','02')]
people, tags, labels, script = {}, {}, {}, []
# What Lua plays by itself; the story adds its own.
sounds, music = {'blade','swing','chime','wood','chisel','name_glow','splash','fire','growl'}, set()
data = {}
places = set()
warnings = set()


RENAMED = [ # label, who speaks, old Ukrainian line, the beginning of the new one
    ('day_tailor', 'toru', 'Я просто піду в плащі. І не дихатиму.', 'Зашийте якось'),
    ('start', 'elia', 'Ображаєш! Лише ранги EX і SSS! Найрідкісніші, зламані, до абсурду сильні! Обереш цілих шість!', 'Не смійся! Є там'),
    ('start', 'soul', 'Шість навичок найвищого рангу. І в чому каверза?', 'Шість навичок, і серед них'),
    ('start', 'elia', 'Маленький технічний нюанс… Через кривий призов сховище трохи збоїть. Навичок вісімнадцять, а покаже воно лише дванадцять. Випадкових.', 'Маленький технічний нюанс… Навичок сорок дві'),
    ('start', 'elia', 'Не зовсім! Система пам’ятає все. Утнеш щось божевільне в потрібну мить — і навичка пробудиться сама! А Системний Огляд буде з тобою завжди.', 'Не зовсім! Система пам’ятає все. Утнеш щось божевільне в потрібну мить — і навичка може'),
]


def literal(node):
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == '_':
        return literal(node.args[0])
    if isinstance(node, (ast.List, ast.Tuple)):
        return [literal(x) for x in node.elts]
    if isinstance(node, ast.Dict):
        return {literal(k):literal(v) for k,v in zip(node.keys,node.values)}
    return ast.literal_eval(node)


def definitions(path, keys=None):
    for name, value in re.findall(r'^define (\w+) = (.*(?:\n(?: +.*|[}\]]))*)',path.read_text(encoding='utf8'),re.M):
        if keys is None or name in keys:
            data[name]=literal(ast.parse(value.strip(),mode='eval').body)


definitions(novel/'story/02-skills.txt')
definitions(game/'system.rpy',{'STAND_IN'})
definitions(game/'look.rpy',{'FACES_AT','CALM','PLACES','HERO_AT','NEWCOMERS'})
definitions(novel/'story/08-romance.txt',{'ROMANCE'})
data['SKILLS'] |= data.pop('EXTRA_SKILLS')
data['CHANCES'] = {rank: [card, stay] for rank, card, stay in data['RANK_ODDS']}
definitions(sources[0],{'FANGS','TORU_ROWS','TORU_TALENTS'})


def emit(*args):
    script.append(list(args))
    return script[-1]


def string_args(s):
    return [ast.literal_eval(x) for x in re.findall(r'"(?:[^"\\]|\\.)*"',s)]


def instruction(s):
    key, _, rest = s.partition(' ')
    quotes = string_args(s)
    if key == '$':
        if 'renpy.input' in rest:
            emit('name',rest.split()[0],quotes[0])
        elif rest.startswith('party = _("'):
            emit('party',quotes[0])
        else:
            emit('set',rest)
    elif key=='scene':
        bg=re.split(r' at | with ',rest)[0].removeprefix('bg ')
        places.add(bg)
        emit('scene',bg)
    elif key=='show':
        core=rest.split(' with ')[0]
        words=core.split()
        tag=words[0]
        mood=words[1] if len(words)>1 and words[1] not in ('as','at','behind') else ''
        def arg(k):
            return words[words.index(k)+1].rstrip(',') if k in words else ''
        at=core.partition(' at ')[2].partition(' behind ')[0]
        coords=[float(x) for x in re.findall(r'-?\d+(?:\.\d+)?',at)]
        emit('show',tag,mood,arg('as') or tag,arg('behind'),at.split('(')[0],coords)
    elif key=='hide':
        emit('hide',rest.split()[0])
    elif key in ('play','stop'):
        channel=rest.split()[0]
        clip=rest.split()[1] if key=='play' else ''
        if clip:
            (sounds if channel=='sound' else music).add(clip)
        emit(channel,clip)
    elif key=='call':
        name=rest.removeprefix('screen ').split('(')[0]
        if name in ('quest_open','quest_close'):
            emit(name,int(re.search(r'\d+',rest)[0]))
        elif name=='battle':
            emit('battle',quotes[0],quotes[1:-1],quotes[-1])
        elif name=='battle_hounds':
            emit('battle','Fight',[],'battle_rewind')
        elif name=='grab':
            emit(name,*quotes[-3:],rest[5:rest.index('"images')])
        elif name in ('chapter','chapter_card','alien_note','awaken','inspect','conflict','skill_select','sys_menu','chase_goblin','search'):
            emit(name,*quotes)
        else:
            emit('call',name)
    elif key in ('jump','return'):
        emit(key,rest)
    elif key=='label':
        label=rest.rstrip(':')
        if label in labels:
            raise ValueError('Duplicate '+label)
        labels[label]=len(script)+1
    elif key in ('pause','window','with','pass'):
        if key=='pause':
            emit('pause',float(rest))
    elif quotes and '¦' in s:
        pre=s[:s.index('"')].strip().split()
        if len(pre)>2 or len(quotes)!=1:
            raise ValueError(s)
        emit('say',*(pre+['',''])[:2],quotes[0])
    else:
        raise ValueError(s)


def block(lines):
    i=0
    while i<len(lines):
        indent, line=lines[i]
        start=i+1
        i=start
        while i<len(lines) and lines[i][0]>indent:
            i+=1
        children=lines[start:i]
        if line=='menu:':
            if children and not children[0][1].endswith(':'): instruction(children.pop(0)[1])
            options=[]
            emit('menu',options)
            ends=[]
            j=0
            while j<len(children):
                depth,choice=children[j]
                j+=1
                k=j
                while j<len(children) and children[j][0]>depth:
                    j+=1
                if not choice.endswith(':'):
                    raise ValueError(choice)
                options.append([string_args(choice)[0],len(script)+1,choice.partition('" if ')[2].rstrip(':')])
                block(children[k:j])
                ends.append(emit('goto',0))
            for e in ends:e[1]=len(script)+1
        elif line.startswith('if '):
            ends=[]
            while True:
                guard=emit('when',line.split(' ',1)[1][:-1],0) if line!='else:' else None
                block(children)
                ends.append(emit('goto',0))
                if guard:guard[2]=len(script)+1
                if i>=len(lines) or not lines[i][1].startswith(('elif ','else:')):break
                line=lines[i][1]
                i+=1
                start=i
                while i<len(lines) and lines[i][0]>indent:i+=1
                children=lines[start:i]
            for e in ends:e[1]=len(script)+1
        else:
            instruction(line)
            if children:
                if not line.startswith('label '):raise ValueError(line)
                block(children)


for src in sources:
    lines=[]
    active=False
    for raw in src.read_text(encoding='utf8').splitlines():
        line=raw.strip()
        if not line or line.startswith('#'):continue
        if raw.startswith('define ') and 'Character(' in raw:
            k=raw.split()[1]
            people[k]=string_args(raw)[0]
            m=re.search(r'image="(\w+)"',raw)
            if m:tags[k]=m[1]
        if raw==line:active=line.startswith('label ')
        if active:lines.append((len(raw)-len(raw.lstrip()),line))
    block(lines)
# Stage the two evening prompts independently of subsequent branch directions.
for label, speaker in [('evening_guests','marianna'),('capital_evening','toru')]:
    pos = next(i for i in range(labels[label]-1,len(script)) if script[i][0]=='menu')
    prompt = script[pos-1]
    assert prompt[0]=='say'
    prompt[1] = speaker
    prompt.append(label)

updates=(game/'title.rpy').read_text(encoding='utf8').split('define title_updates = ')[1].split('\n)')[0]+')'
data['updates']=literal(ast.parse(updates,mode='eval').body)
translations=[]
for locale in ('russian','english'):
    src=(game/'tl'/locale/'title.rpy').read_text(encoding='utf8')
    translations.append(dict(re.findall(r'old "(.+)"\s+new "(.+)"',src)))
def localized(t):
    return '¦'.join([t]+[m.get(t,t) for m in translations])
for entry in data['updates']:
    entry[1]=localized(entry[1])
    entry[2]=list(map(localized,entry[2]))
sounds.update(foe['voice'] for foe in data['FOES'].values())
# Shown in the game: «Про гру» → «Автори звуків і музики». Files and links: docs/licenses.md.
data['CREDITS']=[
 ["Музика¦Музыка¦Music",
  "«Devonshire Waltz Moderato», «Reawakening», «Clash Defiant», «March of the Spoons» — Kevin MacLeod (incompetech.com)",
  "Licensed under Creative Commons: By Attribution 4.0 License, https://creativecommons.org/licenses/by/4.0/",
  "Зміни: мелодії скорочено й зациклено.¦Изменения: мелодии сокращены и зациклены.¦Changes: the tunes were shortened and looped.",
  "Суспільне надбання (CC0): Juhani Junkala, RandomMind, Joth, Emma_MA, cynicmusic.¦Общественное достояние (CC0): Juhani Junkala, RandomMind, Joth, Emma_MA, cynicmusic.¦Public domain (CC0): Juhani Junkala, RandomMind, Joth, Emma_MA, cynicmusic."],
 ["Звуки¦Звуки¦Sounds",
  "Усі записи — суспільне надбання (CC0). Дякуємо авторам Freesound:¦Все записи — общественное достояние (CC0). Спасибо авторам Freesound:¦All recordings are in the public domain (CC0). Thanks to the authors on Freesound:",
  "14FPanskaZummer_Jakub, 29chaza, Adam_N, Anthousai, CkSned, corkob, Denys, elliotlp, Fasolt, FractalStudios, FxKid2, giddster, guitarguy1985, HoBoTrails, jochen1988, kijjaz, krnash, kyles, ldezem, maadmacs, macdaddyno1, michaeljblake, NaturesTemper, qubodup, ragamuffin, Reitanna, SamuelGremaud, Samulis, Selector, spookymodem, syrvive, TylerAM, VKProduktion, wormer2, Zabuhailo.",
  "OpenGameArt: Bobjt, TinyWorlds, rubberduck, Kenney.",
  "Записи зібрано в наборі FSD50K, E. Fonseca, X. Favory, J. Pons, F. Font, X. Serra. CC BY 4.0.¦Записи собраны в наборе FSD50K, E. Fonseca, X. Favory, J. Pons, F. Font, X. Serra. CC BY 4.0.¦The recordings come from the dataset FSD50K, E. Fonseca, X. Favory, J. Pons, F. Font, X. Serra. CC BY 4.0."]]
# What came with this engine only; the older game does not have it.
data['updates'].insert(0,['0.30',"Легкий застосунок¦Лёгкое приложение¦A light application",[
  "Застосунок став маленьким: гра завантажується один раз, під час першого запуску.¦Приложение стало маленьким: игра скачивается один раз, при первом запуске.¦The application is small now: the game comes once, at the first start.",
  "Зв’язок зник? Завантаження продовжиться з того самого місця.¦Пропала связь? Загрузка продолжится с того же места.¦Lost the network? The download goes on from the same place.",
  "Нові глави й картинки приходять швидше, і тільки те, чого ще немає.¦Новые главы и картинки приходят быстрее, и только то, чего ещё нет.¦New chapters and pictures arrive faster, and only what you don't have yet."]])
data['updates'].insert(1,['0.29',"Кінець другої дії¦Конец второго акта¦The end of Act Two",[
  "Глави 13–15: Королева Григіта, некромант Роїс, власний дім, озеро й найзатишніша камера.¦Главы 13–15: Королева Григита, некромант Роис, собственный дом, озеро и самая уютная камера.¦Chapters 13–15: the Queen of Grigit, the necromancer Rois, a house of your own, a lake and the cosiest cell.",
  "Ви нарешті дізнаєтеся, хто підписав наказ про вантажівку.¦Вы наконец узнаете, кто подписал приказ о грузовике.¦You finally learn who signed the order for the truck.",
  "Нова кохана: Лінн, найманка з котячими вухами. Вечір на заході сонця можна провести з нею або з друзями.¦Новая любовная линия: Линн, наёмница с кошачьими ушами. Вечер на закате можно провести с ней или с друзьями.¦A new romance: Linn, a mercenary with cat ears. Spend the sunset with her or with your friends."]])
data['updates'].insert(2,['0.28',"Дія друга: сім нових глав¦Второй акт: семь новых глав¦Act Two: seven new chapters",[
  "Глави 6–12: аукціон, фея за мільярд, храм із мечем, сховане село, Нортстар, ельфи та Буль-буль.¦Главы 6–12: аукцион, фея за миллиард, храм с мечом, скрытая деревня, Нортстар, эльфы и Буль-буль.¦Chapters 6–12: the auction, a fairy for a billion, the sword temple, a hidden village, Northstar, the elves and Glub-Glub.",
  "У міні-іграх іде час. Не встиг — програв, і далі історія йде інакше.¦В мини-играх идёт время. Не успел — проиграл, и дальше история идёт иначе.¦The small games run against the clock. Too late means you lose, and the story goes another way.",
  "Вороги замахуються й б’ють на очах. У кожного вікна Системи свій вигляд.¦Враги замахиваются и бьют на глазах. У каждого окна Системы свой вид.¦Foes wind up and strike before your eyes. Every System window has a look of its own."]])
data['updates'].insert(3,['0.27',"Бал Героїв у картинах¦Бал Героев в картинах¦The Heroes' Ball, painted",[
  "Одинадцять великих картин: п’ять танців, п’ять освідчень і спільний танець загону.¦Одиннадцать больших картин: пять танцев, пять признаний и общий танец отряда.¦Eleven full paintings: five dances, five confessions and one dance for the whole party.",
  "Герой, Тору й Каеде приходять на бал у святковому вбранні.¦Герой, Тору и Каэдэ приходят на бал в праздничной одежде.¦The hero, Toru and Kaede come to the ball in festive clothes.",
  "П’ять нових місць: зброярня, пекарня, кондитерська, кафе гільдії та крамниця спорядження.¦Пять новых мест: оружейная, пекарня, кондитерская, кафе гильдии и лавка снаряжения.¦Five new places: an armoury, a bakery, a sweet shop, the guild café and a travel shop."]])
data['updates'].insert(4,['0.26',"Побачення намальовані¦Свидания нарисованы¦The dates are painted",[
  "Десять великих картин: по дві з Мією, Маріанною, Урарою, Фламірою та Елією.¦Десять больших картин: по две с Мией, Марианной, Урарой, Фламирой и Элией.¦Ten full paintings: two each with Mia, Marianna, Urara, Flamira and Elia.",
  "На картинах відповіді стоять нижче й не закривають облич.¦На картинах ответы стоят ниже и не закрывают лица.¦Over the paintings the answers stand lower and leave the faces in view."]])
data['updates'].insert(5,['0.25',"Гра заговорила звуками¦Игра заговорила звуками¦The game finds its voice",[
  "Понад тридцять живих звуків: вантажівка й удар, вовки, гобліни, дракон, ярмарок, багаття, нічні цвіркуни.¦Больше тридцати живых звуков: грузовик и удар, волки, гоблины, дракон, ярмарка, костёр, ночные сверчки.¦Over thirty real sounds: the truck and the crash, wolves, goblins, the dragon, the market, campfires and night crickets.",
  "Чотири нові мелодії: вальс для балу, тема побачень, бій із Королевою та весела погоня.¦Четыре новые мелодии: вальс для бала, тема свиданий, бой с Королевой и весёлая погоня.¦Four new tunes: a waltz for the ball, a theme for dates, the battle with the Queen and a merry chase.",
  "У боях вороги подають голос. Автори записів — у вікні «Про гру».¦В боях враги подают голос. Авторы записей — в окне «Об игре».¦Foes have voices in battle. The authors are listed under About."]])
data['updates'].insert(6,['0.24',"Романтика й ранги навичок¦Романтика и ранги навыков¦Romance and skill ranks",[
  "Вільні дні, десять побачень і Бал Героїв: освідчення, танець і книга «Близькі» з ваших спогадів.¦Свободные дни, десять свиданий и Бал Героев: признание, танец и книга «Близкие» с вашими воспоминаниями.¦Free days, ten dates and the Heroes' Ball: a confession, a dance and a book of your memories.",
  "Навички мають десять рангів: від F до EX. Прості трапляються часто, найсильніші — рідко.¦У навыков десять рангов: от F до EX. Простые попадаются часто, сильнейшие — редко.¦Skills have ten ranks, from F to EX. Simple ones are common, the strongest are rare.",
  "Двадцять чотири нові навички, і кожна справді допомагає: у бою, у гаманці чи в дружбі.¦Двадцать четыре новых навыка, и каждый правда помогает: в бою, в кошельке или в дружбе.¦Twenty-four new skills, and each one truly helps: in battle, with money or with friends."]])
data['updates'].insert(7,['0.23',"Гра в новому вигляді¦Игра в новом виде¦A new look for the game",[
  "Усі екрани стали світлими й скляними: меню, розмови, бій, сумка, збереження. Літери й кнопки більші.¦Все экраны стали светлыми и стеклянными: меню, разговоры, бой, сумка, сохранения. Буквы и кнопки крупнее.¦Every screen is bright glass now: menu, talks, battle, bag and saves. Letters and buttons are larger.",
  "Окрема гучність для музики, природи й ефектів, швидкість і розмір тексту.¦Отдельная громкость для музыки, природы и эффектов, скорость и размер текста.¦Separate volume for music, ambience and effects, and text speed and size.",
  "Збереження показують місце, розділ і час. З’явилися нагороди.¦Сохранения показывают место, главу и время. Появились награды.¦Saves show the place, chapter and time. Awards are here.",
  "Вхід просто в грі: страж біля воріт перевірить перепустку.¦Вход прямо в игре: страж у ворот проверит пропуск.¦Sign in inside the game: the guard at the gate checks your pass."]])
data['updates'].insert(0,['0.31',"Друга дія намальована¦Второй акт нарисован¦Act Two, painted",[
  "Шістнадцять нових місць: село фей, ельфи на деревах, Біла вежа, лісове озеро, вогняна Лавана.¦Шестнадцать новых мест: деревня фей, эльфы на деревьях, Белая башня, лесное озеро, огненная Лавана.¦Sixteen new places: the fairy village, the elves in the trees, the White Tower, the forest lake, fiery Lavan.",
  "У героїв другої дії свої обличчя й одяг: королева, Лінн, Алуша, Роїс, маски для аукціону, сукні для балу.¦У героев второго акта свои лица и одежда: королева, Линн, Алуша, Роис, маски для аукциона, платья для бала.¦Everyone in Act Two has a face and clothes of their own: the Queen, Linn, Alusha, Rois, masks for the auction, gowns for the ball.",
  "Усі вороги замахуються перед ударом. Новий бій: горгулья, яку триста років забували змінити на посту.¦Все враги замахиваются перед ударом. Новый бой: горгулья, которую триста лет забывали сменить на посту.¦Every foe winds up before the strike. A new battle: a gargoyle nobody has relieved for three hundred years.",
  "Вичитано текст, меню й вікна стали простішими.¦Текст вычитан, меню и окна стали проще.¦The text is proofread, the menu and windows are simpler."]])
for op,*args in script:
    if op in ('call','jump') and args[0] not in labels:
        raise ValueError(args)
    if op=='say' and args[0] and args[0] not in people:
        raise ValueError(args[0])
print(Counter(row[0] for row in script))
# All paths are relative to the package. Reuse the original material unchanged.
def lua(value):
    if isinstance(value,dict):
        return '{'+','.join('['+lua(k)+']='+lua(v) for k,v in value.items())+'}'
    if isinstance(value,(list,tuple)):
        return '{'+','.join(map(lua,value))+'}'
    if isinstance(value,str):
        return json.dumps(value,ensure_ascii=False)
    if value is None:return 'nil'
    return json.dumps(value)


images={p.relative_to(game/'images').as_posix():True for p in sorted((game/'images').rglob('*')) if p.is_file()}
for folder in ('images','audio','gui','fonts'):
    shutil.copytree(game/folder,out/folder,dirs_exist_ok=True)
shutil.copytree(here/'fonts',out/'fonts',dirs_exist_ok=True)
shutil.copytree(here/'icons',out/'gui/icon',dirs_exist_ok=True) # Drawn for the glass interface, SVG.
# Items, skills and moves have their own drawings here; the novel keeps the painted ones.
for kind in ('item','skill'):
    shutil.rmtree(out/'images'/kind,ignore_errors=True)
    shutil.copytree(here/'art'/kind,out/'images'/kind)
    old={name for name in images if name.startswith(kind+'/')}
    new={f'{kind}/{p.name}' for p in (here/'art'/kind).glob('*.webp')}
    if missing:={Path(n).stem for n in old}-{Path(n).stem for n in new}:
        raise ValueError(f'No drawing in art/{kind}: {sorted(missing)}')
    images={**{name:True for name in images if name not in old},**{name:True for name in sorted(new)}}
for icon in (here/'title').glob('*.png'):
    shutil.copyfile(icon,out/'gui/title'/icon.name)
# Compile the bundled, versioned mod only. Never execute code supplied by archives.
import sys
sys.dont_write_bytecode = True
from anchors import positions, token
sys.path.insert(0, str(game))
from modkit import Mod

mod = Mod(str(novel/'mods/lantern.zip'))
story = mod.check(lambda key: key.startswith('face:') or (game/key).is_file())
data['lantern'] = mod.name
people['lumi'] = story.heroes['lumi'][0]
tags['lumi'] = 'lumi'
for key, target in {'pier.jpg':'bg pier.jpg','pier_bright.jpg':'bg pier_bright.jpg',
                    'lumi.webp':'lumi.webp','lumi_joy.webp':'pose/lumi/joy.webp',
                    'lumi_sad.webp':'pose/lumi/sad.webp'}.items():
    dest = out/'images'/target
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_bytes(mod.read('images/'+key))
    images[target] = True
mod.zip.close()
def lantern_text(line):
    return line.replace('{hero}', '[hero]').replace('{oil}', '[oil]')
links=[]
for label, commands in story.labels.items():
    labels['lantern_'+label] = len(script)+1
    for _,_,cmd,*args in commands:
        if cmd=='title':
            emit('chapter',args[0],args[1],Path(args[2]).stem,args[3])
        elif cmd=='scene':
            emit('scene',Path(args[0]).stem)
        elif cmd in ('music','ambience','sound'):
            clip=Path(args[0]).stem
            if cmd=='sound': sounds.add(clip)
            emit(cmd,clip)
        elif cmd=='say':
            emit('say',args[0] or '',args[1] or '',lantern_text(args[2]))
        elif cmd=='show':
            emit('show',args[0],Path(args[1]).stem.partition('_')[2],args[0],'',args[2],[])
        elif cmd=='choice':
            emit('say','','',args[0])
            choices=[list(row) for row in args[1]]
            links.extend(choices)
            emit('menu',choices)
        elif cmd=='ask':
            emit('name',*args)
        elif cmd=='jump':
            emit('jump','lantern_'+args[0])
        elif cmd=='if':
            emit('branch',args[0],'lantern_'+args[1])
        elif cmd in ('set','add'):
            emit('counter',args[0],args[1],cmd=='add')
        elif cmd=='end':
            emit('return')
        elif cmd in ('hide','shake'):
            emit(cmd,*args)
        else:
            raise ValueError(cmd)
for link in links:
    link[1]=labels['lantern_'+link[1]]

# Validate all branches, including commands the six automated playthroughs do not reach.
def validate_story():
    backgrounds = set()
    for pc, row in enumerate(script, 1):
        op = row[0]

        def require(condition, detail):
            if not condition:
                raise ValueError(f"Story command {pc} ({op}): {detail}")

        def translated(value):
            parts = value.split('¦')
            require(len(parts) == 3 and all(part.strip() for part in parts), 'expected UK/RU/EN')

        if op == 'say':
            translated(row[3])
        elif op == 'menu':
            require(row[1], 'empty menu')
            for option in row[1]:
                translated(option[0])
                require(1 <= option[1] <= len(script), f'invalid option target {option[1]}')
        elif op in ('when', 'goto'):
            require(1 <= row[-1] <= len(script), f'invalid target {row[-1]}')
        elif op in ('battle', 'branch', 'jump', 'call'):
            require(row[-1] in labels, f'unknown label {row[-1]}')
        elif op == 'show' and row[1] != 'sparks':
            body = data['NEWCOMERS'].get(row[1], data['STAND_FOE'].get(row[1], ['']))[0]
            require(row[1]+'.webp' in images or body+'.webp' in images, f'missing character {row[1]}')
        elif op == 'scene' and row[1] not in ('black', 'white'):
            name = row[1]
            if f'bg {name}.jpg' not in images:
                backgrounds.add(name)
                name = data['PLACES'].get(name, [name])[0]
            require(f'bg {name}.jpg' in images, f'missing background {name}')
        elif op in ('music', 'ambience', 'sound') and row[1]:
            require((game/'audio'/(row[1]+'.ogg')).is_file(), f'missing audio {row[1]}')
    for item in data['ITEMS']:
        if f'item/{item}.webp' not in images and data['STAND_IN'].get(item, '')+'.webp' not in images:
            raise ValueError(f'Missing item image: {item}')
    for skill, spec in data['SKILLS'].items():
        if f'skill/{skill}.webp' not in images or spec[0] not in data['CHANCES']:
            raise ValueError(f'Skill without a drawing or a rank: {skill}')
    for skill in data['SKILL_EFFECTS']:
        if skill not in data['SKILLS']:
            raise ValueError(f'Effect of an unknown skill: {skill}')
    print('Shared backgrounds:', ', '.join(sorted(backgrounds)))


validate_story()
(out/'valkyrie.png').unlink(missing_ok=True) # The splash uses the small mark of the opening.
config={'format':'Valkyrie Engine Game','name':'Failoria','splash':'gui/title/valkyrie.png','version':1,'canvas':'failoria','menuFont':'fonts/ElMessiri-Bold.ttf','font':'fonts/ShoreText.ttf','titleFont':'fonts/ShoreTitle.ttf','boldFont':'fonts/ShoreTextMedium.ttf',
        'scene':'scene.json','script':'game.lua','sounds':{s:'audio/'+s+'.ogg' for s in sorted(sounds)}}
(out/'portal.json').write_text(json.dumps({'origin':'https://failoria.sbs'}))
(out/'game.veg').write_text(json.dumps(config,indent=2),encoding='utf8')
(out/'scene.json').write_text('{"entities":[]}')
bundle={'D':data,'P':script,'labels':labels,'names':people,'tags':tags,'images':images,'skillOrder':list(data['SKILLS']),'friends':list(data['FRIENDS'])}
# v1 is the frozen program layout of 567fbfb. Do not regenerate on edits.
bundle['legacy'] = {int(pc): key for pc, key in
                    (row.split() for row in (here/'positions-v1.tsv').read_text().splitlines())}
bundle['anchors'] = positions(script, labels)
# Lines that got new words: a save that stood on the old ones opens on the new ones.
bundle['renamed'] = {}
for label, who, old, new in RENAMED:
    pc = next(pc for pc, op in enumerate(script, 1) if op[0]=='say' and op[1]==who and op[3].startswith(new))
    bundle['renamed'][token([label, 'say', [who, old]])] = bundle['anchors'][pc]
# Act two used to end the story with «To be continued»: whoever stopped there goes on from the same title.
act_two = next(pc for pc, op in enumerate(script, 1) if op[0]=='chapter' and op[1].startswith('Дія друга'))
bundle['renamed'][token(['throne_room', 'chapter', ['Дія друга', 'Богиня з доставкою', 'bg capital_gate', 'portal', 'Далі буде']])] = bundle['anchors'][act_two]
# The same for chapter 12, the last page of 0.28.
went_on = next(pc for pc, op in enumerate(script, 1) if op[0]=='chapter' and op[1].startswith('Розділ 13'))
bundle['renamed'][token(['palace_carriage', 'chapter', ['Розділ 13', 'Королева плаче першою', 'bg grigit_palace', 'page', 'Далі буде']])] = bundle['anchors'][went_on]
# Lines polished after 0.30: old identity, new identity (a later edit of the same line adds a row).
known = set(bundle['anchors'].values())
rows = [row.split() for row in (here/'reworded.tsv').read_text().splitlines()]
latest = dict(rows)
for old, new in rows:
    while new not in known:
        new = latest[new]
    bundle['renamed'][old] = new
with (out/'game.lua').open('w',encoding='utf8') as f:
    for k,v in bundle.items():
        f.write('local '+k+'='+lua(v)+'\n')
    for part in ['state','battle','saves','screens','gate','play']:
        f.write((here/(part+'.lua')).read_text(encoding='utf8')+'\n')
print(len(labels),'labels,',len(script),'commands,',len(images),'assets')
