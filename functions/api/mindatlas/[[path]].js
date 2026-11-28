import { getUserByToken } from '../_loginCommon.js';

const reply = (data, status=200) => Response.json(data,{status, headers:{'Cache-Control':'private, no-store'}});
const error = (message,status) => reply({error:message},status);

export async function onRequest({request,env}){
  const url=new URL(request.url), method=request.method;
  const post=method==='POST';
  if(!post && method!=='GET') return error('请求方式错误',405);
  if(post && (request.headers.get('Origin')!==url.origin || !request.headers.get('Content-Type')?.startsWith('application/json')))return error('请求来源无效',403);
  const db=env.PHOTO_DB||env.CESHI03||env.ceshi03||env.DB;
  if(!db)return error('数据库尚未连接',503);
  try{
    const token=request.headers.get('Authorization');
    const user=token && await getUserByToken(env,token);
    if(!user)return error('请登录作品空间账号。',401);
    const owner=JSON.stringify([String(user.id),user.username]);
    await db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS mindatlas_attempts (seq INTEGER PRIMARY KEY AUTOINCREMENT,owner TEXT NOT NULL,request_id TEXT NOT NULL,test TEXT NOT NULL,created TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),report TEXT NOT NULL,UNIQUE(owner,request_id))"),
      db.prepare('CREATE INDEX IF NOT EXISTS mindatlas_by_owner ON mindatlas_attempts(owner,seq DESC)'),
      db.prepare('CREATE INDEX IF NOT EXISTS mindatlas_by_test ON mindatlas_attempts(owner,test,seq DESC)')
    ]);
    const path=url.pathname.slice('/api/mindatlas/'.length);
    if(path==='attempts'&&post){
      if(Number(request.headers.get('Content-Length'))>65536)return error('报告过大',413);
      const reader=request.body?.getReader();if(!reader)return error('请求为空',400);
      let size=0;const chunks=[];
      for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>65536){await reader.cancel();return error('报告过大',413)}chunks.push(value)}
      let data;try{data=JSON.parse(await new Blob(chunks).text())}catch{return error('数据格式错误',400)}
      const {id,test,report,account}=data||{};
      if(account!==user.username)return error('当前登录账号已变更，请使用原账号重试。',409);
      if(typeof id!=='string'||!/^[-a-f0-9]{36}$/.test(id)||typeof test!=='string'||!test.length||test.length>160||!report||!['title','score','text','tip'].every(k=>typeof report[k]==='string')||(report.parts!==undefined&&(!Array.isArray(report.parts)||report.parts.length>50||!report.parts.every(p=>p&&['name','score','text','tip'].every(k=>typeof p[k]==='string')))))return error('报告数据无效',400);
      await db.prepare('INSERT INTO mindatlas_attempts(owner,request_id,test,report) VALUES(?,?,?,?) ON CONFLICT(owner,request_id) DO NOTHING').bind(owner,id,test,JSON.stringify(report)).run();
      return reply({saved:true});
    }
    if(path==='attempts'&&!post){
      const filter=url.searchParams.get('test'), before=Number(url.searchParams.get('before'))||Number.MAX_SAFE_INTEGER;
      const sql="SELECT seq,test,created FROM mindatlas_attempts WHERE owner=? AND seq<?"+(filter?' AND test=?':'')+' ORDER BY seq DESC LIMIT 31';
      const {results}=await db.prepare(sql).bind(owner,before,...(filter?[filter]:[])).all();
      return reply({items:results.slice(0,30),more:results.length>30});
    }
    if(!post && /^attempts\/\d+$/.test(path)){
      const row=await db.prepare('SELECT test,created,report FROM mindatlas_attempts WHERE owner=? AND seq=?').bind(owner,path.split('/')[1]).first();
      return row?reply({...row,report:JSON.parse(row.report)}):error('找不到记录',404);
    }
    return error('找不到页面',404);
  }catch{return error('暂时无法访问账户记录，请稍后重试。',503)}
}
