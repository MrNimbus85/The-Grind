/* Keeps the data locked on this device and in the person's own OneDrive, in the folder Apps/The Grind.
   The page's web address only ever serves these program files. */
(()=>{
const V=Vault,FILE='the-grind.json',HOME=location.origin+location.pathname.replace(/[^/]*$/,''),LOGIN='https://login.microsoftonline.com/consumers/oauth2/v2.0/',GRAPH='https://graph.microsoft.com/v1.0/me/drive/special/approot',SCOPE='Files.ReadWrite.AppFolder offline_access';
/* ---- small store in this browser ---- */
let idb;const store=()=>idb||=new Promise((ok,no)=>{const q=indexedDB.open('the-grind',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const tx=async(mode,f)=>{const d=await store();return new Promise((ok,no)=>{const t=d.transaction('kv',mode),q=f(t.objectStore('kv'));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)})};
const get=k=>tx('readonly',s=>s.get(k)),put=(k,v)=>tx('readwrite',s=>v===undefined?s.delete(k):s.put(v,k));
/* ---- state ---- */
let key=null,lock=null,rec={},dirty=new Set(),data={},tag='',client='',token=null,opened,isOpen=new Promise(r=>opened=r);const subs=[];
const snap=c=>{const docs=Object.entries(data[c]||{}).sort((a,b)=>a[0]<b[0]?-1:1).map(([id,v])=>({id,exists:true,data:()=>v,metadata:{fromCache:false}}));return{docs,size:docs.length,empty:!docs.length,metadata:{fromCache:false,hasPendingWrites:false}}};
const tell=c=>{for(const s of subs)if(!c||s.col===c)s.next(snap(s.col))};
let saving=Promise.resolve();const keep=()=>saving=saving.catch(()=>{}).then(async()=>put('vault',await V.seal(key,lock,{records:rec,dirty:[...dirty]})));
async function op(kind,col,id,doc){
  if(kind==='set'&&col==='journal'){ // the page may have changed on another device while it was being typed here
    try{const p=JSON.parse(localStorage.getItem('grind-unsaved')||'{}')[id],now=data.journal?.[id]?.text;if(p&&now&&now!==p.base&&p.text===doc.text)doc={...doc,text:V.joinText(doc.text,now)}}catch{}}
  const before=rec,add=V.change(rec,kind,col,id,doc,Date.now());rec={...rec,...add};data=V.toData(rec);const was=new Set(dirty);for(const k in add)dirty.add(k);
  try{await keep()}catch(e){rec=before;dirty=was;data=V.toData(rec);throw e}
  tell(col);soon(col==='workouts'&&!doc?.done&&kind==='set'?15000:2500);
}
const newId=()=>[...crypto.getRandomValues(new Uint8Array(10))].map(x=>x.toString(16).padStart(2,'0')).join('');
const collection=path=>{const col=path.split('/').pop(),doc=(id=newId())=>({id,set:d=>op('set',col,id,d),update:d=>op('update',col,id,d),delete:()=>op('delete',col,id)});
  return{doc,add:async d=>{const r=doc();await r.set(d);return r},onSnapshot(next){const s={col,next};subs.push(s);isOpen.then(()=>next(snap(col)));return()=>subs.splice(subs.indexOf(s),1)}}};
window.claude={use:async k=>({db:{collection},user:{id:async()=>{await isOpen;return'me'}},sample:{},downloads:{async save({filename,data}){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'text/markdown'}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}}})[k]??null};
/* What happened during sign-in, kept across the trip to Microsoft. Never holds codes, tokens or names. */
const note=t=>{try{const l=JSON.parse(localStorage.getItem('grind-signin')||'[]');l.push(new Date().toTimeString().slice(0,8)+' '+t);localStorage.setItem('grind-signin',JSON.stringify(l.slice(-14)))}catch{}},notes=()=>{try{return JSON.parse(localStorage.getItem('grind-signin')||'[]')}catch{return[]}};
/* ---- signing in: Microsoft's own page, with a one-time code (PKCE). No password passes through here. ---- */
const url64=b=>V.b64(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),rnd=()=>url64(crypto.getRandomValues(new Uint8Array(32)));
async function signIn(silent){const verifier=rnd(),state=rnd();const l={verifier,state,silent:!!silent};await put('login',l);try{sessionStorage.setItem('grind-login',JSON.stringify(l))}catch{}note('Sent to Microsoft');
  const q=new URLSearchParams({client_id:client,response_type:'code',redirect_uri:HOME,scope:SCOPE,state,code_challenge_method:'S256',code_challenge:url64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))),...(silent?{prompt:'none'}:{})});location.assign(LOGIN+'authorize?'+q)}
async function tokens(p){let r;
  for(let n=0;;n++)try{r=await fetch(LOGIN+'token',{method:'POST',body:new URLSearchParams({client_id:client,scope:SCOPE,...p})});break}catch(e){if(n===2)throw Object.assign(new Error('network'),{network:true});await new Promise(w=>setTimeout(w,1200*(n+1)))}
  const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error||'sign-in'),{signin:r.status<500,status:r.status,why:String(j.error_description||'').split(/Trace ID|\r?\n/)[0].trim().slice(0,300)});
  note(`Signed in, allowed: ${j.scope||'not stated'}${j.refresh_token?'':', no refresh'}`);
  token={access:j.access_token,until:Date.now()+(j.expires_in-120)*1000,refresh:j.refresh_token||token?.refresh};await put('token',token)}
async function fromLogin(){ // back from Microsoft's page
  const q=new URLSearchParams(location.search);if(!q.get('state'))return'';let l=await get('login');await put('login');history.replaceState(null,'',HOME);
  if(l?.state!==q.get('state'))try{const m=JSON.parse(sessionStorage.getItem('grind-login'));if(m?.state===q.get('state'))l=m}catch{}try{sessionStorage.removeItem('grind-login')}catch{}
  note('Back from Microsoft '+(q.get('error')?'with '+q.get('error'):q.get('code')?'with a code':'with nothing'));
  if(l?.state!==q.get('state')){note(l?'Sign-in record belongs to another attempt':'Sign-in record missing');return"The sign-in came back, but this browser had lost track of it. Close any other Grind tabs and windows, then sign in once more."}if(q.get('error'))return l.silent?'silent':q.get('error')==='access_denied'?'':"Microsoft didn't complete the sign-in. "+(q.get('error_description')||q.get('error')).split(/Trace ID|\r?\n/)[0];
  try{await tokens({grant_type:'authorization_code',code:q.get('code'),redirect_uri:HOME,code_verifier:l.verifier});return''}catch(e){console.warn(e);note(`Finishing failed: ${e.message} ${e.status||''} ${e.why||''}`);if(e.network)return"This browser couldn't reach Microsoft to finish signing in. An ad or tracker blocker, a VPN or a company network can cause that. Allow login.microsoftonline.com, or use another browser.";
    return"Microsoft's sign-in couldn't be finished. "+(/AADSTS9002326|AADSTS9002325/.test(e.why)?'In the app registration, the address must be listed under "Single-page application". ':'')+`Microsoft's reason: ${e.why||'none given'} (${e.message}, ${e.status})`}
}
async function graph(path,o={},again=true){if(!token)throw Object.assign(new Error('no token'),{signin:true});if(Date.now()>token.until)await tokens({grant_type:'refresh_token',refresh_token:token.refresh});
  const r=await fetch(GRAPH+path,{...o,headers:{...o.headers,Authorization:'Bearer '+token.access}});if(r.status===401&&again){token.until=0;return graph(path,o,false)}if(r.status===401||r.status===403){const j=await r.json().catch(()=>({})),why=`${j.error?.code||r.status}: ${j.error?.message||'no reason given'}`.slice(0,240);note(`OneDrive said ${r.status} ${why}`);if(r.status===401)throw Object.assign(new Error('signed out'),{signin:true,why});throw new Error('OneDrive '+why)}return r}
/* ---- OneDrive ---- */
async function remote(known){const r=await graph(`:/${FILE}`);if(r.status===404)return null;if(!r.ok)throw new Error('OneDrive '+r.status);const m=await r.json();if(known&&m.eTag===known)return{tag:m.eTag,same:true};
  const d=await fetch(m['@microsoft.graph.downloadUrl'],{cache:'no-store'});if(!d.ok)throw new Error('download '+d.status);const f=await d.json().catch(()=>null);if(!V.valid(f))throw Object.assign(new Error('bad file'),{bad:true});return{tag:m.eTag,file:f}}
async function upload(name,f,o={}){const r=await graph(`:/${name}:/content${o.fresh?'?@microsoft.graph.conflictBehavior=fail':''}`,{method:'PUT',headers:{'Content-Type':'application/json',...(o.match?{'If-Match':o.match}:{})},body:JSON.stringify(f)});if(r.status===412||r.status===409)return null;if(!r.ok)throw new Error('OneDrive '+r.status);return(await r.json()).eTag}
let timer,running=false,wait=0,last=0,state='';
const soon=ms=>{clearTimeout(timer);timer=setTimeout(sync,ms)};
function say(t,act){state=t;const b=document.getElementById('sync');if(b){b.textContent=t;b.hidden=false;b.onclick=act||(()=>soon(0))}}
async function sync(){
  if(!key||running)return;if(!navigator.onLine){say('Offline, will sync later');return}
  running=true;say('Syncing');let next=30000;
  try{
    for(let n=0;n<6;n++){
      const r=await remote(dirty.size?'':tag);if(r?.same)break;
      const sent=new Set(dirty);let there={};if(r)there=await V.open(key,r.file).then(x=>x.records,()=>{throw Object.assign(new Error('locked'),{password:true})});
      const m=V.merge(rec,there,dirty,Date.now());const atMerge=rec;rec=m.records;data=V.toData(rec);await keep();if(m.fromRemote)tell();
      if(!m.toRemote){tag=r.tag;for(const k of sent)if(rec[k]===m.records[k])dirty.delete(k);await keep();break}
      const pushed=rec,t=await upload(FILE,await V.seal(key,lock,{records:pushed}),r?{match:r.tag}:{fresh:true});
      if(t){tag=t;for(const k of[...dirty])if(rec[k]===pushed[k])dirty.delete(k);await keep();if(!dirty.size)break}
    }
    last=Date.now();wait=0;say('Synced '+new Date().toTimeString().slice(0,5));if(dirty.size)next=1500;backup().catch(console.warn);
  }catch(e){console.warn(e);wait=Math.min(300000,(wait||15000)*2);next=wait;
    if(e.signin){next=0;say('Sign in to sync',()=>signIn())}else if(e.password){next=0;say('Password changed, unlock again',()=>forget())}else if(e.bad){next=0;say('OneDrive file is damaged',()=>screen('damaged'))}else say(navigator.onLine?"Can't reach OneDrive, will retry":'Offline, will sync later')}
  running=false;if(next)soon(next);
}
async function backup(){const d=new Date(),day=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;if(!Object.keys(rec).length||await get('backup')===day)return;
  await upload(`backups/${day}.json`,await V.seal(key,lock,{records:rec}));await put('backup',day);
  const r=await graph(':/backups:/children?$select=name&$top=200');if(r.ok)for(const x of(await r.json()).value.map(v=>v.name).filter(n=>/^\d{4}-\d\d-\d\d\.json$/.test(n)).sort().reverse().slice(30))await graph(`:/backups/${x}`,{method:'DELETE'})}
addEventListener('online',()=>soon(0));addEventListener('offline',()=>key&&say('Offline, will sync later'));document.addEventListener('visibilitychange',()=>{if(document.hidden){if(dirty.size)sync()}else if(Date.now()-last>5000)soon(0)});
async function forget(){await put('key');location.reload()}
/* ---- first-time and unlock screens ---- */
const h=(t,p={},...c)=>{const e=document.createElement(t);for(const[k,v]of Object.entries(p))k in e?e[k]=v:e.setAttribute(k,v);e.append(...c);return e};
let box;const show=(...n)=>{if(!box){box=h('div',{id:'gate',role:'dialog',ariaModal:'true',ariaLabel:'Set up The Grind'});document.body.append(box)}for(const x of document.body.children)if(x!==box&&!/SCRIPT|STYLE/.test(x.tagName))x.inert=true;box.replaceChildren(h('div',{},h('img',{src:'icon.png',alt:'',width:64,height:64}),...n));box.querySelector('input,button')?.focus()};
const done=()=>{box?.remove();box=null;for(const x of document.body.children)x.inert=false};
const P=(t,c='')=>h('p',{textContent:t,className:c}),T=t=>h('h2',{textContent:t}),problem=()=>h('p',{className:'over',role:'alert'});
const pw=(id,l)=>{const i=h('input',{id,type:'password',autocomplete:id==='gatepw'?'current-password':'new-password',required:true});return[i,h('label',{htmlFor:id},l,i)]};
const stay=()=>{const c=h('input',{id:'stay',type:'checkbox',checked:true});return[c,h('label',{className:'row',htmlFor:'stay'},c,'Keep unlocked on this device')]};
async function begin(k,l,s){key=k;lock=l;await put('key',s?{k,salt:l.salt}:undefined);await keep();data=V.toData(rec);done();opened();soon(0)}
async function screen(which,msg=''){
  const err=problem();err.textContent=msg;
  if(which==='client'){const i=h('input',{id:'cid',autocomplete:'off',spellcheck:false,placeholder:'00000000-0000-0000-0000-000000000000'}),u=h('code',{textContent:HOME}),cp=h('button',{type:'button',textContent:'Copy address',onclick:()=>navigator.clipboard.writeText(HOME).then(()=>cp.textContent='Copied')});
    return show(T('Connect to your OneDrive'),P('Already using The Grind on another device? There, choose Device, then Set up another device, and paste that address in the box below.'),P('Setting it up for the first time? In your Microsoft app registration, use this as the single-page application address:'),u,cp,h('form',{onsubmit(e){e.preventDefault();const v=i.value.toLowerCase().match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/)?.[0];if(!v){err.textContent="That doesn't look like an app ID or a setup address.";return}client=v;put('client',v).then(()=>screen('signin'))}},h('label',{htmlFor:'cid'},'Setup address or application (client) ID',i),err,h('button',{className:'main',textContent:'Continue'})))}
  if(which==='signin')return show(T('The Grind'),P('Sign in with the personal Microsoft account that has your OneDrive. The Grind can only open its own folder there.'),err,h('button',{className:'main',textContent:'Sign in to Microsoft',onclick:()=>signIn()}),h('button',{textContent:'Change the app ID',onclick:()=>put('client').then(()=>location.replace(HOME))}),...(notes().length>1?[h('details',{open:!!msg},h('summary',{textContent:'What happened'}),h('code',{style:'display:block;white-space:pre-wrap;font-size:13px',textContent:[...notes(),'App ID ends in '+client.slice(-4),'Version dc6805202b'].join('\n')}))]:[]));
  if(which==='damaged')return show(T('The OneDrive file is damaged'),P('Nothing on this device was changed. In OneDrive, open Apps, then The Grind. Restore an earlier version of the-grind.json, or replace it with one from the backups folder.'),h('button',{className:'main',textContent:'Try again',onclick:()=>location.reload()}));
  if(which==='find'){show(T('Looking in your OneDrive'));try{const r=await remote('');return r?screen('unlock',''):screen('create')}catch(e){console.warn(e);return e.signin?screen('signin',e.why?`You signed in, but OneDrive turned the app away. Its reason: ${e.why}`:e.message==='no token'?'':`Microsoft wouldn't renew the sign-in. ${e.why||e.message||''}`):e.bad?screen('damaged'):show(T("Can't reach OneDrive"),P('Check your connection, then try again.'),P(notes().slice(-1)[0]||'','small dim'),h('button',{className:'main',textContent:'Try again',onclick:()=>screen('find')}))}}
  if(which==='create'){const[a,la]=pw('pw1','Choose a password'),[b,lb]=pw('pw2','Type it again'),[s,ls]=stay();
    return show(T('Lock your data'),P('Everything is locked with this password before it goes to OneDrive.'),P("Nobody can reset it, and neither can Microsoft. If it's lost, so is the data. Save it in a password manager.",'warn'),h('form',{async onsubmit(e){e.preventDefault();if(a.value.length<10){err.textContent='Use at least 10 characters. A few random words work well.';return}if(a.value!==b.value){err.textContent="The two passwords don't match.";return}
      e.submitter.disabled=true;const l=V.newLock(),k=await V.makeKey(a.value,l.salt,l.iter);if(await upload(FILE,await V.seal(k,l,{records:{}}),{fresh:true}).catch(x=>{err.textContent="Couldn't save to OneDrive. Try again.";e.submitter.disabled=false;throw x})===null)return screen('find');await begin(k,l,s.checked);screen('bring')}},la,lb,ls,err,h('button',{className:'main',textContent:'Create'})))}
  if(which==='unlock'){const local=await get('vault'),[a,la]=pw('gatepw','Password'),[s,ls]=stay();
    return show(T('Unlock The Grind'),h('form',{async onsubmit(e){e.preventDefault();const b=e.submitter;b.disabled=true;err.textContent='';try{
      let f=local;if(token&&navigator.onLine){const r=await remote('').catch(()=>null);if(r)f=r.file}if(!f){err.textContent="Can't reach OneDrive. Try again when you're online.";b.disabled=false;return}
      const k=await V.makeKey(a.value,f.salt,f.iter);let got;try{got=await V.open(k,f)}catch{err.textContent="That password didn't work.";b.disabled=false;a.select();return}
      rec=got.records;dirty=new Set(got.dirty||[]);
      if(local&&f!==local){const mine=await V.open(local.salt===f.salt?k:await V.makeKey(a.value,local.salt,local.iter),local).catch(()=>null);if(mine){dirty=new Set(mine.dirty||[]);rec=V.merge(mine.records,rec,dirty,Date.now()).records}}
      await begin(k,{salt:f.salt,iter:f.iter},s.checked)}catch(x){console.error(x);err.textContent='Something went wrong. Try again.';b.disabled=false}}},la,ls,err,h('button',{className:'main',textContent:'Unlock'})))}
  if(which==='bring'){const i=h('input',{id:'bringfile',type:'file',accept:'.json,application/json',className:'sr',async onchange(){const f=i.files[0];i.value='';if(!f)return;try{const add=V.fromDesktop(JSON.parse(await f.text()),Date.now()),fresh=Object.keys(add).filter(k=>!rec[k]);rec={...rec};for(const k of fresh){rec[k]=add[k];dirty.add(k)}data=V.toData(rec);await keep();tell();soon(0);show(T('Your data is in'),P(`${fresh.length} items were brought across. From now on use this app and not The Grind.exe, because the two don't share changes.`),h('button',{className:'main',textContent:'Start',onclick:done}))}catch(e){console.warn(e);err.textContent="That isn't a data file from the desktop app."}}});
    return show(T('Bring your data across'),P('On the computer with the desktop app, close that app first. Press the button, paste this into the File name box and choose Open:'),h('code',{textContent:'%APPDATA%\\TheGrind\\data.json'}),err,h('label',{className:'pick'},i,'Choose the data file'),h('button',{textContent:'Start empty',onclick:done}))}
}
window.grindGate=screen;
async function start(){
  const m=location.hash.match(/^#app-([0-9a-f-]{36})$/i);if(m){await put('client',m[1].toLowerCase());history.replaceState(null,'',HOME)}
  client=await get('client')||'';const msg=client?await fromLogin():'';token=await get('token')||null;navigator.storage?.persist?.();
  const local=await get('vault'),k=await get('key');
  if(local&&k&&k.salt===local.salt){try{const v=await V.open(k.k,local);rec=v.records;dirty=new Set(v.dirty||[]);key=k.k;lock={salt:local.salt,iter:local.iter};data=V.toData(rec);opened();if(msg&&msg!=='silent')say('Sign in to sync',()=>signIn());soon(300);return}catch(e){console.warn(e)}}
  if(!client)return screen('client');if(local)return screen('unlock');if(!token)return screen('signin',msg==='silent'?'':msg);return screen('find');
}
window.grindMenu=()=>show(T('This device'),P(state||''),h('button',{className:'main',textContent:'Set up another device',onclick(){const u=HOME+'#app-'+client;show(T('Set up another device'),P('Open this address on your phone or tablet, sign in, and enter your password:'),h('code',{textContent:u}),h('button',{textContent:'Copy address',onclick:e=>navigator.clipboard.writeText(u).then(()=>e.target.textContent='Copied')}),h('button',{textContent:'Close',onclick:done}))}}),h('button',{textContent:'Bring data from the desktop app',onclick:()=>screen('bring')}),h('button',{textContent:'Lock now',onclick:async()=>{await saving;forget()}}),h('button',{textContent:'Close',onclick:done}));
addEventListener('DOMContentLoaded',()=>start().catch(e=>{console.error(e);show(T("The Grind couldn't start"),P("This browser may be blocking storage. Private windows won't work."))}));
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(console.warn);
})();
