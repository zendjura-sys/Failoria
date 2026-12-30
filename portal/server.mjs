import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const games = new Map([['failoria', 'Failoria']]);
const pages = new Map([['/', ['index.html','text/html']], ['/app.js',['app.js','text/javascript']], ['/style.css',['style.css','text/css']], ['/cover.jpg',['../../novel/game/images/cover.jpg','image/jpeg']], ['/brand.png',['../../novel/game/gui/title/failoria.png','image/png']]]);
const features = ['login','cloud','chat','fan','mods','dlc'];
const digest = value => createHash('sha256').update(value).digest('hex');
const reject = (status, error) => { throw Object.assign(new Error(error), { status, publicError: error }); };

async function body(req) {
    if (!req.headers['content-type']?.startsWith('application/json')) reject(415,'json');
    let raw = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 32768) reject(413,'size');
    }
    try {
        const data = JSON.parse(raw);
        if (data && typeof data === 'object' && !Array.isArray(data)) return data;
    } catch {}
    reject(400,'json');
}

export function portal({ file, verify, firebase, admins, now = Date.now }) {
    const db = new DatabaseSync(file);
    db.exec(`
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS settings(game TEXT PRIMARY KEY, flags TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS saves(game TEXT, uid TEXT, rev INTEGER, data TEXT, changed INTEGER, PRIMARY KEY(game,uid));
        CREATE TABLE IF NOT EXISTS access(hash TEXT PRIMARY KEY, game TEXT, uid TEXT, kind TEXT, expires INTEGER);
        CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY AUTOINCREMENT, game TEXT, channel TEXT, uid TEXT, author TEXT, body TEXT, link TEXT, created INTEGER);
        CREATE INDEX IF NOT EXISTS channel_posts ON posts(game,channel,id);
    `);
    function flags(game) {
        const saved = db.prepare('SELECT flags FROM settings WHERE game=?').get(game);
        return Object.fromEntries(features.map(k => [k, saved ? JSON.parse(saved.flags)[k] === true : false]));
    }
    function account(game, uid) {
        const row = db.prepare('SELECT rev, data, changed FROM saves WHERE game=? AND uid=?').get(game,uid);
        return row ? {rev:row.rev, data:JSON.parse(row.data), changed:row.changed} : {rev:0, data:null};
    }
    function issue(game, uid, kind) {
        const code = randomBytes(kind === 'pin' ? 6 : 32).toString('hex');
        db.prepare('DELETE FROM access WHERE expires<=?').run(now());
        if (kind === 'pin') db.prepare("DELETE FROM access WHERE kind='pin' AND game=? AND uid=?").run(game,uid);
        db.prepare('INSERT INTO access VALUES(?,?,?,?,?)').run(digest(code),game,uid,kind,now()+(kind==='pin'?180000:3600000));
        return code;
    }
    const server = createServer(async (req,res) => {
        const send = (value, status=200) => {
            res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
            res.end(JSON.stringify(value));
        };
        try {
            res.setHeader('Cache-Control','no-store');
            res.setHeader('X-Content-Type-Options','nosniff');
            res.setHeader('X-Frame-Options','DENY');
            res.setHeader('Referrer-Policy','no-referrer');
            const path = req.url.split('?')[0];
            const method = req.method;
            if (method === 'GET' && pages.has(path)) {
                const [name, type] = pages.get(path);
                const bytes = readFileSync(new URL('public/'+name,import.meta.url));
                res.writeHead(200,{'Content-Type':type});
                return res.end(bytes);
            }
            const [,prefix,game,op,sub] = path.split('/');
            if (prefix!=='api' || !games.has(game)) reject(404,'game');
            const flagsNow = flags(game);
            if (op==='info' && method==='GET') return send({firebase,games:Object.fromEntries(games),flags:flagsNow});
            if (op==='posts' && method==='GET' && flagsNow[sub] && ['mods','dlc','fan','chat'].includes(sub)) {
                const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
                const reader = token && await verify(token).catch(()=>null);
                const rows = db.prepare('SELECT id,uid,author,body,link,created FROM posts WHERE game=? AND channel=? ORDER BY id DESC LIMIT 60').all(game,sub);
                return send(rows.map(({uid,...post})=>({...post,mine:uid===reader?.uid})));
            }
            if (op==='pair' && method==='POST') {
                if (!flagsNow.login || !flagsNow.cloud) reject(403,'disabled');
                const {code} = await body(req);
                if (typeof code!=='string' || !/^[a-f0-9]{12}$/.test(code)) reject(400,'code');
                const pin = db.prepare("DELETE FROM access WHERE hash=? AND kind='pin' AND game=? AND expires>? RETURNING uid").get(digest(code),game,now());
                if (!pin) reject(401,'expired');
                return send({token:issue(game,pin.uid,'session'),...account(game,pin.uid)});
            }
            const bearer = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
            if (!bearer) reject(401,'authentication');
            if (op==='save' || op==='disconnect') {
                const row = db.prepare("SELECT uid FROM access WHERE hash=? AND game=? AND kind='session' AND expires>?").get(digest(bearer),game,now());
                if (!row) reject(401,'expired');
                if (op==='disconnect' && method==='POST') {
                    db.prepare('DELETE FROM access WHERE hash=?').run(digest(bearer));
                    return send({ok:true});
                }
                if (!flagsNow.login || !flagsNow.cloud) reject(403,'disabled');
                if (op==='save' && method==='GET') return send(account(game,row.uid));
                if (op!=='save' || method!=='POST') reject(405,'method');
                const {rev,data} = await body(req);
                if (!Number.isSafeInteger(rev) || rev<0 || data?.format!==1 || !Number.isInteger(data.quest) || data.quest<1 || data.quest>24 ||
                    !data.state || typeof data.state!=='object' || Array.isArray(data.state)) reject(422,'checkpoint');
                const changed = rev===0
                    ? db.prepare('INSERT OR IGNORE INTO saves VALUES(?,?,1,?,?)').run(game,row.uid,JSON.stringify(data),now())
                    : db.prepare('UPDATE saves SET data=?,rev=rev+1,changed=? WHERE game=? AND uid=? AND rev=?').run(JSON.stringify(data),now(),game,row.uid,rev);
                return send({conflict:!changed.changes,...account(game,row.uid)});
            }
            const user = await verify(bearer).catch(()=>null);
            if (!user?.uid || user.firebase?.sign_in_provider!=='google.com' || !user.email_verified) reject(401,'google');
            const admin = admins.has(user.uid);
            if (op==='me' && method==='GET') return send({admin});
            if (op==='settings' && admin && method==='PUT') {
                const next = await body(req);
                if (features.some(k=>typeof next[k]!=='boolean') || next.cloud && !next.login) reject(422,'flags');
                const selected = Object.fromEntries(features.map(k=>[k,next[k]]));
                db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run(game,JSON.stringify(selected));
                if (!next.cloud) db.prepare('DELETE FROM access WHERE game=?').run(game);
                return send(selected);
            }
            if (op==='erase' && method==='DELETE') {
                db.prepare('DELETE FROM access WHERE game=? AND uid=?').run(game,user.uid);
                db.prepare('DELETE FROM saves WHERE game=? AND uid=?').run(game,user.uid);
                return send({ok:true});
            }
            if (op==='code' && method==='POST' && flagsNow.login && flagsNow.cloud) return send({code:issue(game,user.uid,'pin')});
            if (op==='posts' && method==='DELETE' && /^\d+$/.test(sub)) {
                db.prepare('DELETE FROM posts WHERE game=? AND id=? AND (uid=? OR ?=1)').run(game,Number(sub),user.uid,Number(admin));
                return send({ok:true});
            }
            if (op==='posts' && method==='POST' && flagsNow[sub] && ['chat','fan','mods','dlc'].includes(sub)) {
                const catalog = sub==='mods'||sub==='dlc';
                if (!admin && (catalog || !flagsNow.login)) reject(403,'disabled');
                const {text,link} = await body(req);
                if (typeof text !== 'string' || !text.trim() || text.length>(sub==='chat'?500:2000)) reject(422,'text');
                if (catalog && (typeof link!=='string' || link.length>1024 || !URL.canParse(link) || new URL(link).protocol!=='https:')) reject(422,'url');
                if (db.prepare('SELECT 1 FROM posts WHERE uid=? AND created>? LIMIT 1').get(user.uid,now()-3000)) reject(429,'slow');
                const author = admin ? 'GCDEV Studio' : 'Гравець '+digest(game+user.uid).slice(0,6);
                db.prepare('INSERT INTO posts(game,channel,uid,author,body,link,created) VALUES(?,?,?,?,?,?,?)').run(game,sub,user.uid,author,text.trim(),catalog?link:null,now());
                return send({ok:true});
            }
            reject(403,'disabled');
        } catch(e) {
            send({error:e.publicError||'internal'},e.publicError?e.status:500);
        }
    });
    server.on('close',()=>db.close());
    return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const {initializeApp} = await import('firebase-admin/app');
    const {getAuth} = await import('firebase-admin/auth');
    const firebase = JSON.parse(process.env.FIREBASE_WEB_CONFIG);
    const {projectId,apiKey,authDomain,appId} = firebase;
    if (![projectId,apiKey,authDomain,appId].every(Boolean)) throw Error('Missing Firebase web configuration');
    const auth = getAuth(initializeApp({projectId}));
    const admins = new Set((process.env.ADMIN_UIDS||'').split(',').map(uid=>uid.trim()).filter(Boolean));
    portal({file:process.env.DB_FILE||'portal.sqlite',verify:t=>auth.verifyIdToken(t),firebase:{projectId,apiKey,authDomain,appId},admins})
        .listen(Number(process.env.PORT||8080),'127.0.0.1');
}
