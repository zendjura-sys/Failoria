import {useEffect, useState} from 'react';
import {BookOpen, Check, Download, Library, Upload, UserRound} from 'lucide-react';

const tokenKey='failoria.session';
const deviceKey='failoria.device';
const endpoint='/api/failoria/';
const pick=lang=>(uk,ru,en)=>[uk,ru,en][lang];
async function api(path,method='GET',data) {
    const headers={Accept:'application/json'};
    const token=sessionStorage.getItem(tokenKey);
    if (token) headers.Authorization='Bearer '+token;
    const zip=data instanceof File;
    if (zip && data.size > 256 * 1024 * 1024) throw Error('413');
    if (data) headers['Content-Type']=zip?'application/zip':'application/json';
    const result=await fetch(endpoint+path,{method,headers,cache:'no-store',body:zip?data:JSON.stringify(data)});
    if (!result.ok) throw Error(String(result.status));
    return result.json();
}

export function useAccount(t,lang) {
    const l=pick(lang);
    const [user,set]=useState(null),[busy,wait]=useState(true),[message,note]=useState('');
    const [device,show]=useState('');
    const [signup,register]=useState(false);
    const admin=location.hostname.startsWith('admin.');
    async function identify() {
        const me=await api('me');
        set({...me,displayName:me.name,getIdToken:()=>sessionStorage.getItem(tokenKey)});
    }
    async function run(fn) {
        wait(true);note('');
        try {await fn()} catch(e) {
            note(e.message==='409'?l('Уже зайнято або підключено','Уже занято или подключено','Already used or connected'):
                e.message==='401'?l('Перевірте логін і пароль','Проверьте логин и пароль','Check login and password'):t.error);
        } finally {wait(false)}
    }
    useEffect(()=>{
        run(async()=>{
            const key=new URLSearchParams(location.hash.slice(1)).get('device');
            if (/^[0-9a-f]{64}$/.test(key||'')) {
                sessionStorage.setItem(deviceKey,key);
                history.replaceState(null,'',location.pathname);
            }
            show(sessionStorage.getItem(deviceKey)||'');
            const query=new URLSearchParams(location.search);
            if (query.has('code')) {
                const state=sessionStorage.getItem('discord.state');
                sessionStorage.removeItem('discord.state');
                history.replaceState(null,'',location.pathname);
                if (!state || state!==query.get('state')) throw Error('state');
                const result=await api('auth/callback','POST',{state,code:query.get('code')});
                if (result.token) sessionStorage.setItem(tokenKey,result.token);
            }
            if (sessionStorage.getItem(tokenKey)) {
                try {await identify()} catch(e) {
                    if (e.message==='401') sessionStorage.removeItem(tokenKey);
                    else throw e;
                }
            }
        });
    },[]);
    function login(e) {
        e.preventDefault();
        const values=Object.fromEntries(new FormData(e.currentTarget));
        run(async()=>{
            const {token}=await api(signup?'auth/register':'auth/login','POST',values);
            sessionStorage.setItem(tokenKey,token);
            await identify();
        });
    }
    const discord=()=>run(async()=>{
        const {state,url}=await api('auth/discord','POST',{});
        sessionStorage.setItem('discord.state',state);
        location.assign(url);
    });
    function dismiss() {sessionStorage.removeItem(deviceKey);show('')}
    return {user,control:<div className="account player">
        <UserRound/><h3>{user?.name||(signup?l('Реєстрація','Регистрация','Register'):t.login)}</h3>
        {!user && <form onSubmit={login}>
            <label>{l('Логін','Логин','Username')}
                <input required name="login" autoComplete="username" pattern="[A-Za-z0-9_\-]{3,32}" placeholder="Player_01"/></label>
            <label>{l('Пароль','Пароль','Password')}
                <input required name="password" type="password" minLength={10} maxLength={72}
                    placeholder={l('Від 10 символів','От 10 символов','10 or more characters')}
                    autoComplete={signup?'new-password':'current-password'}/></label>
            <button className="btn gold" disabled={busy}>{signup?l('Створити акаунт','Создать аккаунт','Create account'):t.login}</button>
            {!admin && <button type="button" className="btn" onClick={()=>register(!signup)}>
                {signup?t.login:l('Реєстрація','Регистрация','Register')}</button>}
        </form>}
        {user && device && <section className="pair">
            <strong>{l('Звірте код у грі','Сверьте код в игре','Match the code in your game')} · {device.slice(0,8)}</strong>
            <p>{l('Підключайте лише свій пристрій.','Подключайте только своё устройство.','Only connect your own device.')}</p>
            <button className="btn gold" disabled={busy} onClick={()=>run(async()=>{
                await api('approve','POST',{key:device});dismiss();
                note(l('Поверніться в гру','Вернитесь в игру','Return to the game'));
            })}>{l('Підключити гру','Подключить игру','Connect game')}</button>
            <button className="btn" onClick={dismiss}>{l('Скасувати','Отмена','Cancel')}</button>
        </section>}
        {!admin && !user?.discord && <button className="btn" disabled={busy} onClick={discord}>
            {user?l('Прив’язати Discord','Привязать Discord','Link Discord'):t.login+' · Discord'}</button>}
        {user && <>
            <a className="btn" href="/mods">{t.mods}</a>
            <button className="btn" disabled={busy} onClick={()=>run(async()=>{
                await api('devices','DELETE');note(l('Пристрої відключено','Устройства отключены','Devices disconnected'));
            })}>{l('Відключити всі пристрої','Отключить все устройства','Disconnect all devices')}</button>
            <button className="btn" disabled={busy} onClick={()=>run(async()=>{
                try {await api('auth/logout','POST',{})} finally {sessionStorage.removeItem(tokenKey);dismiss();set(null)}
            })}>{t.logout}</button></>}
        <div role="status">{message}</div>
        {['privacy','terms'].map(id=><a key={id} href={(admin?'https://failoria.sbs':'')+'/'+id}>{t[id]}</a>)}
    </div>};
}

export function Catalog({user,lang,t}) {
    const l=pick(lang);
    const [items,set]=useState([]),[mine,filter]=useState(false),[status,note]=useState(''),[busy,wait]=useState(false);
    const [query,search]=useState('');
    const load=()=>api('catalog').then(set);
    useEffect(()=>{let current=true;api('catalog').then(data=>{if(current)set(data)}).catch(()=>note(t.error));return()=>{current=false}},[user]);
    async function change(path,method,file) {
        wait(true);
        try {
            await api(path,method,file);await load();
            note(method==='PUT'?l('У черзі лаунчера','В очереди лаунчера','Queued for launcher'):l('Оновлено','Обновлено','Updated'));
        }catch(e){
            note(e.message==='413'?l('До 256 МіБ у ZIP, 300 МіБ після розпакування та 40 МіБ на файл.','До 256 МиБ в ZIP, 300 МиБ после распаковки и 40 МиБ на файл.','Up to 256 MiB per ZIP, 300 MiB extracted and 40 MiB per file.'):
                e.message==='409'?l('Перевірте версію, залежності та конфлікти','Проверьте версию, зависимости и конфликты','Check version, requirements and conflicts'):
                e.message==='422'?l('Архів не пройшов перевірку','Архив не прошёл проверку','Archive validation failed'):t.error);
        }finally{wait(false)}
    }
    const shown=items.filter(m=>(mine?m.installed:m.listed)&&[m.id,m.name,m.plot,m.about].join(' ').toLowerCase().includes(query.toLowerCase()));
    return <section className="workshop">
        <div className="switch">
            <button className={'btn '+(!mine?'gold':'')} onClick={()=>filter(false)}><BookOpen/>{l('Каталог','Каталог','Browse')}</button>
            {user && <button className={'btn '+(mine?'gold':'')} onClick={()=>filter(true)}><Library/>{l('Мої моди','Мои моды','My mods')}</button>}
            <input type="search" aria-label={t.mods} placeholder={l('Назва або сюжет','Название или сюжет','Name or plot')} value={query} onChange={e=>search(e.target.value)}/>
        </div>
        <div role="status">{status}</div>
        {!shown.length && <p>{l('Поки немає модів','Пока нет модов','No mods found')}</p>}
        {shown.map(m=><article key={m.id}>
            <small>{m.id} · v{m.version} {!m.listed && l(' · У бібліотеці',' · В библиотеке',' · Library only')}</small>
            <h3>{m.name}</h3><p>{m.about}</p>
            <details><summary>{l('Сюжет і сумісність','Сюжет и совместимость','Story and compatibility')}</summary>
            <dl>{[['plot',l('Сюжет','Сюжет','Plot')],['scenarios',l('Сценарії','Сценарии','Scenarios')],['addons',l('Доповнення','Дополнения','Additions')],
                ['requires',l('Потрібні моди','Требуются','Requires')],['compatible',l('Сумісні','Совместимые','Compatible')],['conflicts',l('Конфлікти','Конфликты','Conflicts')]].map(([k,label])=>
                <div key={k}><dt>{label}</dt><dd>{(Array.isArray(m[k])?m[k].join(', '):m[k])||'—'}</dd></div>)}</dl></details>
            {!user?<a className="btn gold" href="/account">{t.login}</a>:m.installed?
                <button disabled={busy} className="btn" onClick={()=>change('library/'+m.id,'DELETE')}><Check/>{l('Прибрати з бібліотеки','Убрать из библиотеки','Remove from library')}</button>:
                <button disabled={busy} className="btn gold" onClick={()=>change('library/'+m.id,'PUT')}><Download/>{l('Встановити','Установить','Install')}</button>}
            {m.canHide && m.listed && <button className="btn" disabled={busy} onClick={()=>{if(confirm(l('Зняти з публікації?','Снять с публикации?','Unpublish?')))change('catalog/'+m.id,'DELETE')}}>{l('Зняти з публікації','Снять с публикации','Unpublish')}</button>}
        </article>)}
        {user && <form onSubmit={e=>{e.preventDefault();change('catalog','POST',e.currentTarget.elements.archive.files[0])}}>
            <label>{l('Мод · ZIP до 256 МіБ','Мод · ZIP до 256 МиБ','Mod · ZIP up to 256 MiB')} <input name="archive" type="file" required accept=".zip"/></label>
            <button className="btn" disabled={busy}><Upload/>{l('Опублікувати ZIP','Опубликовать ZIP','Publish ZIP')}</button>
        </form>}
        <a href="/developers">{t.create}</a>
    </section>
}
