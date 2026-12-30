import { test } from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {portal} from './server.mjs';

async function setup(t) {
    let clock=1000000;
    const server=portal({file:':memory:',firebase:{},admins:new Set(['owner']),now:()=>clock,
        verify:async uid=>({uid,email_verified:true,firebase:{sign_in_provider:uid==='other'?'github.com':'google.com'}})});
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    t.after(()=>server.close());
    async function req(path,token,body,method=body?'POST':'GET',expected=200){
        const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/failoria/'+path,
            {method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
        assert.equal(response.status,expected,path);
        return response.json();
    }
    const flags={login:true,cloud:true,chat:true,fan:true,mods:true,dlc:true};
    const auth=async user=>req('pair',null,await req('code',user,{}));
    return {req,flags,auth,tick:ms=>clock+=ms};
}
test('Default off, only Google and administrator can enable',async t=>{
    const {req,flags}=await setup(t);
    await req('code','reader',{},'POST',403);
    await req('settings','other',flags,'PUT',401);
    await req('settings','reader',flags,'PUT',403);
    await req('settings','owner',{...flags,login:false},'PUT',422);
    await req('settings','owner',flags,'PUT');
    assert.deepEqual((await req('info')).flags,flags);
});
test('Single-use pairing, expiry and revocation',async t=>{
    const {req,flags,tick,auth}=await setup(t);
    await req('settings','owner',flags,'PUT');
    const first=await req('code','one',{});
    tick(181000);
    await req('pair',null,first,'POST',401);
    const pin=await req('code','one',{});
    const {token}=await req('pair',null,pin);
    await req('pair',null,pin,'POST',401);
    await req('disconnect',token,{});
    await req('save',token,undefined,'GET',401);
    const fresh=await auth('one');
    await req('settings','owner',{...flags,cloud:false},'PUT');
    await req('save',fresh.token,undefined,'GET',401);
});
test('Separate accounts and compare-and-swap on conflict including first save',async t=>{
    const {req,flags,auth}=await setup(t);
    await req('settings','owner',flags,'PUT');
    const a=await auth('one'),b=await auth('one'),c=await auth('two');
    const data={format:1,quest:3,state:{hero:'Соня'}};
    const put=(user,rev,quest)=>req('save',user.token,{rev,data:{...data,quest}});
    assert.equal((await put(a,0,3)).rev,1);
    const failed=await put(b,0,4);
    assert.equal(failed.conflict,true);
    assert.equal(failed.data.quest,3);
    const writes=await Promise.all([put(a,1,5),put(b,1,6)]);
    assert.equal(writes.filter(x=>x.conflict).length,1);
    assert.equal((await req('save',c.token)).data,null);
    await req('erase','one',undefined,'DELETE');
    assert.equal((await auth('one')).rev,0);
    await req('save',a.token,undefined,'GET',401);
});
test('Community posts, catalog permissions, moderation',async t=>{
    const {req,flags}=await setup(t);
    await req('settings','owner',flags,'PUT');
    await req('posts/chat','one',{text:'Привіт'});
    const [post]=await req('posts/chat','two');
    assert.equal(post.mine,false);
    assert.equal(post.uid,undefined);
    await req('posts/'+post.id,'two',undefined,'DELETE');
    assert.equal((await req('posts/chat','one')).length,1);
    await req('posts/'+post.id,'owner',undefined,'DELETE');
    assert.equal((await req('posts/chat','one')).length,0);
    await req('posts/dlc','two',{text:'test',link:'https://example.org'},'POST',403);
    await req('posts/mods','owner',{text:'test',link:'file:///tmp'},'POST',422);
    await req('posts/mods','owner',{text:'test',link:'https://example.org'});
});
