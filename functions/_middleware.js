import {random,digest,encodePassword,verifyPassword} from '../lib/password.js';
import {migratePasswordBatch} from './api/_loginCommon.js';

const proof='24b3d07b9b3247bd7cb76ee07247b90d8fb625b0b07603206f5d86a5252f9cdb';
const ttl=3600;
const noStore={'Cache-Control':'private, no-store'};
const json=(data,status=200)=>Response.json(data,{status,headers:noStore});
async function init(db){
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS room_admin_secret(id INTEGER PRIMARY KEY CHECK(id=1), verifier TEXT NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS room_admin_sessions(token TEXT PRIMARY KEY, expiry INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS room_admin_limits(bucket TEXT PRIMARY KEY,hits INTEGER NOT NULL,expiry INTEGER NOT NULL)')
  ]);
}
function form(msg='',status=200){
  return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>后台登录 · 留白</title><style>*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;background:#eef2f6;color:#24334a;font:16px system-ui}main{width:min(92vw,360px);background:white;border-radius:20px;padding:30px;box-shadow:0 8px 36px #23344f15}h1{font-size:24px}input,button{display:block;width:100%;padding:12px;border-radius:10px;font:inherit}input{margin:12px 0;border:1px solid #aab6ca;text-align:center;letter-spacing:.6em;font-size:24px}button{background:#253e64;color:white;border:0}small{color:#a03734}</style><main><h1>后台登录</h1><form method="post"><label for="pin">请输入6位密码</label><input name="pin" id="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" minlength="6" autocomplete="current-password" required autofocus><p><small role="status">${msg}</small></p><button>进入后台</button></form></main></html>`,{status,headers:{...noStore,'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
}
export async function onRequest(ctx){
  const {request,env}=ctx,url=new URL(request.url),method=request.method;
  let path;try{path=decodeURIComponent(url.pathname).replace(/\/{2,}/g,'/').toLowerCase()}catch{return json({},400)}
  const setup=path==='/api/room-admin-setup';
  const page=/^\/admin(?:\/|$)|^\/websites\/login-site\/admin(?:\.html)?\/?$/.test(path);
  const read=['GET','HEAD','OPTIONS'].includes(method);
  const api=/^\/api\/admin(?:\/|$)/.test(path)||(!read&&/^\/api\/(photos|site-config)(?:\/|$)/.test(path));
  if(!setup&&!page&&!api)return ctx.next();
  try{
    const db=env.PHOTO_DB;if(!db)return json({error:'后台未连接数据库'},503);
    if(!read&&request.headers.get('Origin')!==url.origin)return json({error:'请求来源无效'},403);
    if(setup){
      if(method!=='POST'||await digest(request.headers.get('Authorization')||'')!==proof)return json({},404);
      await init(db);
      const data=await request.json();
      if(data.migrate)return json({count:await migratePasswordBatch(env)});
      if(!/^\d{6}$/.test(data.pin))return json({},400);
      const res=await db.prepare('INSERT INTO room_admin_secret VALUES(1,?) ON CONFLICT(id) DO NOTHING').bind(await encodePassword(data.pin)).run();
      return json({initialized:!!res.meta.changes});
    }
    await init(db);
    const now=Math.floor(Date.now()/1000);
    const token=request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-roomadmin=([a-f0-9]{64})(?:;|$)/)?.[1];
    if(token&&await db.prepare('SELECT 1 FROM room_admin_sessions WHERE token=? AND expiry>?').bind(await digest(token),now).first()){
      const res=await ctx.next();const out=new Response(res.body,res);out.headers.set('Cache-Control',noStore['Cache-Control']);return out;
    }
    if(api)return json({ok:false,msg:'请先输入后台密码'},401);
    if(method==='GET'||method==='HEAD')return form();
    if(method!=='POST')return json({},405);
    const secret=await db.prepare('SELECT verifier FROM room_admin_secret WHERE id=1').first();
    const fallback=env.ROOM_ADMIN_PIN;
    if(!secret&&!/^\d{6}$/.test(fallback||''))return form('后台密码尚未配置。',503);
    const bucket=await digest((request.headers.get('CF-Connecting-IP')||'local')+':'+Math.floor(now/900));
    const [,,limit]=await db.batch([db.prepare('DELETE FROM room_admin_limits WHERE expiry<=?').bind(now),db.prepare('DELETE FROM room_admin_sessions WHERE expiry<=?').bind(now),db.prepare('INSERT INTO room_admin_limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits').bind(bucket,now+900)]);
    if(limit.results[0].hits>6)return form('尝试次数过多，请稍后再试。',429);
    const pin=(await request.formData()).get('pin');
    if(typeof pin!=='string'||!/^\d{6}$/.test(pin)||!(secret?await verifyPassword(pin,secret.verifier):pin===fallback))return form('密码有误，请重新输入。',401);
    const session=random();await db.prepare('INSERT INTO room_admin_sessions VALUES(?,?)').bind(await digest(session),now+ttl).run();
    return new Response(null,{status:303,headers:{...noStore,Location:url.pathname,'Set-Cookie':'__Host-roomadmin='+session+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+ttl}});
  }catch{return json({ok:false,msg:'后台暂时不可用'},503)}
}
