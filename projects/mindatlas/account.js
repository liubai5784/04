function loginState(){
  return {name:localStorage.getItem('user'),token:localStorage.getItem('token')};
}
async function callApi(path,body,token=loginState().token){
  const headers={};if(token)headers.Authorization=token;
  if(body)headers['Content-Type']='application/json';
  const response=await fetch('/api/'+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,cache:'no-store'});
  const data=await response.json().catch(()=>({error:'服务暂时不可用。'}));
  if(!response.ok||data.error||data.ok===false)throw Error(data.error||data.msg||'请求失败，请重试。');
  return data;
}
function accountBar(hero){
  const bar=document.createElement('div');bar.className='account-tools';hero.after(bar);
  const {token,name}=loginState();
  el(bar,'span',token?'当前账号 · '+name:'游客模式');
  if(token){
    bar.append(button('历史记录','primary',()=>historyPage()),button('退出此浏览器账号','secondary',()=>{
      localStorage.removeItem('token');localStorage.removeItem('user');home();
    }));
  }else bar.append(button('登录 / 注册','primary',()=>loginPage(home)));
}
function loginPage(done,register=false){
  const p=panel();el(p,'h1',register?'注册作品空间账号':'登录作品空间');
  el(p,'p','使用作品空间的账号保存测评报告，并在其他设备上查看。');
  const form=el(p,'form','','account-form');
  const field=(label,type,complete)=>{
    const l=el(form,'label',label),input=el(l,'input','');input.type=type;input.autocomplete=complete;input.required=true;return input;
  };
  const name=field('用户名','text','username'), pass=field('密码','password',register?'new-password':'current-password');
  if(register){pass.minLength=12;el(form,'small','新密码至少 12 位。')}
  const notice=el(form,'p','');notice.setAttribute('role','status');const submit=el(form,'button',register?'注册并登录':'登录','primary');submit.type='submit';
  form.onsubmit=async e=>{
    e.preventDefault();submit.disabled=true;
    const credentials={user:name.value.trim(),pass:pass.value};
    try{
      if(register)await callApi('register',credentials,null);
      const d=await callApi('login',credentials,null);
      if(!d.token||!d.user)throw Error('登录服务未返回有效账号。');
      localStorage.setItem('token',d.token);localStorage.setItem('user',d.user);done();
    }catch(e){notice.textContent=e.message;submit.disabled=false}
  };
  p.append(button(register?'已有账号，去登录':'注册新账号','secondary',()=>loginPage(done,!register)),button('返回目录','secondary',home))
}
function saveFinished(p,t,report){
  const box=el(p,'div','','save-status');box.setAttribute('role','status');
  const id=crypto.randomUUID();let owner=attemptOwner;
  async function save(){
    const session=loginState();
    if(!session.token){
      box.replaceChildren('此报告仅在当前页显示。',button('登录并保存','secondary',()=>loginPage(()=>{app.replaceChildren(p);save()})));return;
    }
    if(!owner)owner=session.name;
    box.textContent='正在保存本次报告…';
    try{
      await callApi('mindatlas/attempts',{id,test:t.name,report,account:owner},session.token);
      box.replaceChildren('本次报告已保存。',button('查看此项历史','secondary',()=>historyPage(t.name)));
    }catch(e){
      box.replaceChildren(e.message,button('重试保存','secondary',save),button('重新登录','secondary',()=>loginPage(()=>{app.replaceChildren(p);save()})));
    }
  }
  save();
}
function historyPage(test=''){
  const p=panel();p.append(button('返回测评目录','secondary',home));el(p,'h1','我的测评记录');
  const l=el(p,'label','按测评筛选 '),sel=el(l,'select','');
  for(const label of ['',...new Set([...(test?[test]:[]),...tests.map(t=>t.name)])]){
    const o=el(sel,'option',label||'全部测评');o.value=label;
  }
  sel.value=test;sel.onchange=()=>historyPage(sel.value);
  const list=el(p,'div','','history-list'),status=el(p,'p','');let before=0;
  const load=async()=>{
    more.disabled=true;status.textContent='读取中…';
    try{
      const args=new URLSearchParams({test,before:String(before)});
      const d=await callApi('mindatlas/attempts?'+args);
      for(const item of d.items){
        list.append(button(item.test+'　'+new Date(item.created).toLocaleString('zh-CN'),'option',()=>detail(item.seq,test)));
        before=item.seq;
      }
      status.textContent=list.children.length?'':'暂无该范围的测评记录。';more.hidden=!d.more;
    }catch(e){status.textContent=e.message;more.hidden=false}
    more.disabled=false;
  };
  const more=button('继续读取','secondary',load);p.append(more);load();
}
async function detail(seq,filter){
  const p=panel();p.append(button('返回历史记录','secondary',()=>historyPage(filter)));
  try{
    const row=await callApi('mindatlas/attempts/'+seq),r=row.report;
    el(p,'h1',row.test);el(p,'p',new Date(row.created).toLocaleString('zh-CN'));el(p,'h2',r.title);el(p,'strong',r.score,'score');el(p,'p',r.text);
    for(const part of r.parts||[]){const block=el(p,'details','');el(block,'summary',part.name+'　'+part.score);el(block,'p',part.text);el(block,'p',part.tip)}
    el(p,'p',r.tip);
    const t=tests.find(t=>t.name===row.test);if(t)p.append(button('再测一次','primary',()=>intro(t)));
  }catch(e){el(p,'p',e.message)}
}
