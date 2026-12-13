import {random,digest,verifyPassword} from '../lib/password.js';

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
  return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>后台登录 · 留白</title><style>*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;background:#eef2f6;color:#24334a;font:16px system-ui}main{width:min(92vw,360px);background:white;border-radius:20px;padding:30px;box-shadow:0 8px 36px #23344f15}h1{font-size:24px}input,button{display:block;width:100%;padding:12px;border-radius:10px;font:inherit}input{margin:12px 0;border:1px solid #aab6ca;text-align:center;letter-spacing:.6em;font-size:24px}button{background:#253e64;color:white;border:0}small{color:#a03734}</style><main><h1>后台登录</h1><form method="post"><label for="pin">请输入6位密码</label><input name="pin" id="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" minlength="6" autocomplete="current-password" required autofocus><p><small role="status">${msg}</small></p><button>进入后台</button></form><footer style="margin-top:20px;text-align:center;font-size:14px">
    <div style="display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px 16px;margin-top:6px">
      <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">辽ICP备2026030857号-1</a>
      <a href="https://beian.mps.gov.cn/#/query/webSearch?code=21029602001428" rel="noopener noreferrer" target="_blank" style="display:inline-flex;align-items:center;gap:5px">
        <img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACQAAAAoCAYAAACWwljjAAAFQklEQVRYw+3Wa1BUdRjH8SOpMeg4WhZGpDIxiaaTeUFgWrxE4AVRQJGlRRAVIV1JkbgMgQLi5AVBQSVLSp0xlEAUKBEEFZCrCstll8UV2AV2YbmoGCrYv31+R95UL5pmmtamZ+bz6rz5nvOc/5zDcX9jGLs/iTxuyvIlWYkRFeTHA2HVRFtzfhthTG5KuH96/vUgNlC4mMgyw1NJit/aAXLKazYje9xtIMZ/OZz50gW+9hcNkvoLEemEPbnrSP47QYwxQ5Ifv54RqzcXwFFvSyjaOhfavN8F7Y5ZcC/HH9JOB4LNa9Zw5YA76OZV8vIGMdZtSp7cDrtOnOavYiQhTAiPwi1AMtIQaqyngsxpBtw2GAGDKfaQmpUAa6xc4Vfp4UtEdzAMycsT9JQ1Tyctl/2eEkuTlYysF/rCUNxMqDEzgTqzSXBnpgnIHCzgjvEEuD52DLBr3rA1MAaWmNtB582wdtIljZ9G9D+IPU6aTxIPBjHCcXvg3CEh9K2fDLWvjIH6D6fwTIyheuwEqLUyhzLOALq8pkN+bgRw3HY4FBsMzxojZxP9DequLjAlQwVrbpIjhyIY4UYGQ/buhdBqPxlk3Gion2IMDQIz3kJe/ZS34I7uHkmD7VSQVgYDNyIAwsNCgfXGXoOBPjP9DKrOCAogA2etGTmTHAMcFwFZye7wS5QlVHGjoEw4A2qPCUBZ6AzNcQ5Q/YYRdO+YB1U3dsDwypLio4FJ3ECryIzWz6Cm3NgTRHN8HiPF6eHAGSbAdh8feFZkB7krzaHE9h2o85sDsiAbkIsXQMN+e2CtGyF0kzdwXCgU5++D/ouLQFV4OEU/g2Q/iNuIPNaKkQflAWBqexxGjhLDVUcL6IwSQN3SGVChe6FJg9dckCx6D1QBliDZLIAxo7eA8eyv4KE0BJqTrHkZvnL9DJKn+Twmt0NsGGHZy2Dn3kQYfsQ53Hh4/r4RNGz8AIpdzKEuaAF0RC2E57MmQgE3ATjuM/CPiANW7AqSfQJQ5vk362eQKmd3JrmXsoSRocpNIMnbB9zbceDIWUPmuHFQNMkISqa9DpUvNK6YDpW2s8DfwBK48WFQnhMCgzUBoLy0BrRVe5P0NWjPLdKUsJiR1tR1wGp8IeZwMgx/SrgRvjxuAziNcwLvyathLOcJHLflhRDYGRYFrNET2rJ5yvPLoas0tOj/oL8UpC4JHyTSU+6MNCS4gvKoAB5WiKG+MAQSg0WwLXQ/ZJ3xhao0FxB5hYCbUwAEfhEF3Td8QP2dAOQnPwFlxgrolUVq9TPoaX+ZB2nLc2Gk6awj1MU78HZZwJMid2Byb550JQwVO0NfxlJgdz14vWKeRAiK6DlQF28PLZdcoLNcBIO92bb6GTQ8Q/13RURT6tlH2gvXMlITLYD6uI+gp2ozdF0VQXumM6ivCqGvahM8kPiDItkeGo8tB025GFQ3xFrSr06zI3/4yde7oN7m0sWk5eKWDqK5JWJQvAHac9ygq3Adr9gTNNc3QG85rzPfHe5/7wDtPwuhp/Zz6CjyhaZzwi6ivfetHdH/oP77+3PJQOsuRnqkQdCa4wWqyx6gyecpL64GTaEX7ycXUJz4GJp1B4O0X/Hg0Xp1tFV+8Ei1k6c5coHofxBrrzQinbKYo0SVJ+wn6iurGHlY5gY911aDJnMFaHXXiDp9GQyvtKfUA9QFTtBZ7gPdit0tpFd9OpwwFmlA9D/o9yNLDpxIKmI8PMnNSNtviCLVpYTITzrXEGWaq4qos0WgOPdpCenIF+eRrurjB4k0PXopYZG6gMg/D/gNBUxhAbSAmKMAAAAASUVORK5CYII=" width="18" height="20" alt="">
        辽公网安备21029602001428号
      </a>
    </div>
  </footer></main></html>`,{status,headers:{...noStore,'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"default-src 'none'; img-src data:; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
}
export async function onRequest(ctx){
  const {request,env}=ctx,url=new URL(request.url),method=request.method;
  let path;try{path=decodeURIComponent(url.pathname).replace(/\/{2,}/g,'/').toLowerCase()}catch{return json({},400)}
  const page=/^\/admin(?:\/|$)|^\/websites\/login-site\/admin(?:\.html)?\/?$/.test(path);
  const read=['GET','HEAD','OPTIONS'].includes(method);
  const api=/^\/api\/admin(?:\/|$)/.test(path)||(!read&&/^\/api\/(photos|site-config)(?:\/|$)/.test(path));
  if(!page&&!api)return ctx.next();
  try{
    const db=env.PHOTO_DB;if(!db)return json({error:'后台未连接数据库'},503);
    if (!read) {
      const origin = request.headers.get('Origin');
      const fromPublicSite = url.origin === 'https://04-5sj.pages.dev' &&
        origin === 'https://warma.net.cn';
      if (origin !== url.origin && !fromPublicSite) return json({error:'请求来源无效'},403);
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
