import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,GoogleAuthProvider,onAuthStateChanged,signInWithPopup,signOut} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';

const $ = id => document.getElementById(id);
const names = {chat:'Чат',fan:'Фандом',mods:'Моди',dlc:'DLC'};
const settings = {login:'Вхід через Google',cloud:'Хмарні збереження',...names};
let auth, flags, admin=false, active, timer, refresh, generation=0;
const root = $('content');
const status = message => $('status').textContent = message;
const el = (tag,text='') => Object.assign(document.createElement(tag),{textContent:text});
const action = (text,fn) => Object.assign(el('button',text),{onclick:fn});
async function api(path,method='GET',body,game='failoria') {
    const headers={'Content-Type':'application/json'};
    if (auth?.currentUser) headers.Authorization='Bearer '+await auth.currentUser.getIdToken();
    const response=await fetch('/api/'+game+'/'+path,{method,headers,body:JSON.stringify(body)});
    if (!response.ok) throw Error(String(response.status));
    return response.json();
}
function report(e) {
    status(e.message==='429'?'Зачекайте кілька секунд.':'Дію не виконано. Перевірте з’єднання та права доступу.');
}
async function loadPosts(tab,seq) {
    const data=await api('posts/'+tab);
    if (seq!==generation) return;
    const list=$('posts');
    list.replaceChildren();
    if (!data.length) list.append(el('p','Тут поки немає публікацій.'));
    for (const post of data) {
        const article=el('article'), head=el('header');
        head.append(el('strong',post.author),el('time',new Date(post.created).toLocaleString('uk-UA')));
        article.append(head,el('p',post.body));
        if (post.link) article.append(Object.assign(el('a','Відкрити'),{href:post.link,rel:'noopener noreferrer'}));
        if (admin || post.mine) article.append(action('Видалити',async()=>{
            if (!confirm('Видалити публікацію?')) return;
            try {await api('posts/'+post.id,'DELETE');await loadPosts(tab,seq)} catch(e){report(e)}
        }));
        list.append(article);
    }
}
function render(tab) {
    clearInterval(refresh);
    const seq=++generation;
    active=tab;
    const nav=document.querySelector('nav');
    for (const b of nav.children) b.setAttribute('aria-current',String(b.dataset.key===tab));
    root.replaceChildren();
    if (!tab) return root.append(el('p','Розділи гри готуються до відкриття.'));
    if (tab==='admin') return renderSettings();
    root.append(el('h1',names[tab]));
    const catalog=['mods','dlc'].includes(tab);
    if (admin || (!catalog && auth.currentUser && flags.login)) {
        const form=el('form');
        const text=Object.assign(el('textarea'),{required:true,placeholder:'Текст публікації',maxLength:catalog||tab==='fan'?2000:500});
        const link=Object.assign(el('input'),{type:'url',required:true,placeholder:'https://',pattern:'https://.+'});
        text.setAttribute('aria-label','Текст публікації');
        link.setAttribute('aria-label','Посилання');
        form.append(text);
        if (catalog) form.append(link);
        form.append(el('button','Опублікувати'));
        form.onsubmit=async e=>{
            e.preventDefault();
            try {
                await api('posts/'+tab,'POST',{text:text.value,link:link.value});
                form.reset();status('');await loadPosts(tab,seq);
            } catch(err){report(err)}
        };
        root.append(form);
    }
    root.append(Object.assign(el('div'),{id:'posts'}));
    loadPosts(tab,seq).catch(report);
    if (tab==='chat') refresh=setInterval(()=>{if (!document.hidden) loadPosts(tab,seq).catch(report)},6000);
}
async function renderSettings() {
    const info=await api('info');
    if (!admin||active!=='admin') return;
    root.append(el('h1','Налаштування ігор'));
    for (const [game,name] of Object.entries(info.games)) {
        const data=game==='failoria'?info:await api('info','GET',undefined,game);
        const form=el('form');
        form.append(el('h2',name));
        for (const [k,title] of Object.entries(settings)) {
            const label=el('label');
            label.append(Object.assign(el('input'),{name:k,type:'checkbox',checked:data.flags[k]}),title);
            form.append(label);
        }
        form.elements.login.onchange=()=>{
            if (!form.elements.login.checked) form.elements.cloud.checked=false;
        };
        form.elements.cloud.onchange=()=>{
            if (form.elements.cloud.checked) form.elements.login.checked=true;
        };
        form.append(el('button','Зберегти'));
        form.onsubmit=async e=>{
            e.preventDefault();
            const next=Object.fromEntries(Object.keys(settings).map(k=>[k,form.elements[k].checked]));
            try{await api('settings','PUT',next,game);await update();status('Зміни збережено.')}catch(err){report(err)}
        };
        root.append(form);
    }
}
async function update() {
    const who=auth.currentUser;
    flags=(await api('info')).flags;
    admin=who && (await api('me')).admin;
    if (who!==auth.currentUser) return;
    $('login').disabled=false;
    $('login').textContent=who?'Вийти':'Увійти через Google';
    $('account').hidden=!who;
    $('email').textContent=who?.email||'';
    $('pair').hidden=!(who && flags.cloud && flags.login);
    $('pairing').hidden=true;
    $('code').textContent='';
    const tabs=Object.keys(names).filter(k=>flags[k]);
    if (admin) tabs.push('admin');
    const nav=document.querySelector('nav');
    nav.replaceChildren();
    for (const key of tabs) {
        const b=action(names[key]||'Налаштування ігор',()=>render(key)?.catch(report));
        b.dataset.key=key;nav.append(b);
    }
    status('');
    await render(tabs.includes(active)?active:tabs[0]);
}
async function start() {
    const {firebase}=await api('info');
    auth=getAuth(initializeApp(firebase));
    onAuthStateChanged(auth,()=>update().catch(report));
    $('login').onclick=async()=>{
        try {
            if (auth.currentUser) await signOut(auth);
            else await signInWithPopup(auth,new GoogleAuthProvider());
        } catch(e){report(e)}
    };
    $('pair').onclick=async()=>{
        try {
            const {code}=await api('code','POST');
            $('code').textContent=code;
            $('pairing').hidden=false;
            clearTimeout(timer);
            timer=setTimeout(()=>{$('pairing').hidden=true;$('code').textContent=''},180000);
        } catch(e){report(e)}
    };
    $('erase').onclick=async()=>{
        if (!confirm('Видалити прогрес Failoria з хмари та від’єднати пристрої?')) return;
        try {await api('erase','DELETE');await update();status('Хмарне збереження видалено.')} catch(e){report(e)}
    };
}
start().catch(report);
