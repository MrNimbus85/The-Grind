/* The data model shared by every device: a flat list of records, each with the time it last changed.
   Two copies merge the same way whichever order they meet in, so nothing is lost if devices save at once. */
(root=>{
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
/* rec: {t: time, v: value} or {t, x:1} when deleted. Keys: "tasks/id", and "spend/2026-12/id" for single transactions. */
function newer(a,b){if(!a)return b;if(!b)return a;if(a.t!==b.t)return a.t>b.t?a:b;return JSON.stringify(a)>=JSON.stringify(b)?a:b}
function joinText(mine,theirs){if(mine===theirs||mine.includes(theirs))return mine;if(theirs.includes(mine))return theirs;return mine+'\n\n'+theirs}
/* dirty: keys changed here since the last sync. A journal page changed on both sides keeps both texts. */
function merge(local,remote,dirty,now){
  const out={};let fromRemote=false,toRemote=false;
  for(const k of new Set([...Object.keys(local),...Object.keys(remote)])){
    const a=local[k],b=remote[k];let r=newer(a,b);
    if(a&&b&&a.v&&b.v&&k.startsWith('journal/')&&dirty.has(k)&&!same(a.v,b.v)){const text=joinText(String(a.v.text??''),String(b.v.text??''));if(text!==r.v.text)r={t:Math.max(a.t,b.t,now)+1,v:{...r.v,text}}}
    out[k]=r;if(!same(r,a))fromRemote=true;if(!same(r,b))toRemote=true}
  return{records:out,fromRemote,toRemote};
}
function toData(rec){const d={};for(const[k,r]of Object.entries(rec)){if(r.x)continue;const[c,id,sub]=k.split('/');if(sub){((d[c]||={})[id]||={items:{}}).items[sub]=r.v}else(d[c]||={})[id]=r.v}return d}
function deep(a,b){const o={...a};for(const k in b)o[k]=b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])?deep(o[k]&&typeof o[k]==='object'?o[k]:{},b[k]):b[k];return o}
/* Turn one save from the app into record changes. */
function change(rec,op,col,id,doc,time){
  const put={},tick=k=>Math.max(time,(rec[k]?.t||0)+1);
  if(col==='spend'){const cur=k=>rec[k]&&!rec[k].x?rec[k].v:null,pre=`spend/${id}/`;
    if(op!=='update')for(const k in rec)if(k.startsWith(pre)&&!rec[k].x&&!(doc?.items&&doc.items[k.slice(pre.length)]))put[k]={t:tick(k),x:1};
    for(const[i,v]of Object.entries(doc?.items||{})){const k=pre+i;put[k]=v===null?{t:tick(k),x:1}:{t:tick(k),v:op==='update'?deep(cur(k)||{},v):v}}
    return put}
  const k=col+'/'+id,old=rec[k];if(op==='delete'){if(old&&!old.x)put[k]={t:tick(k),x:1}}
  else if(op==='update'){if(!old||old.x)throw new Error('That item no longer exists');put[k]={t:tick(k),v:deep(old.v,doc)}}else put[k]={t:tick(k),v:doc};
  return put;
}
function fromDesktop(file,time){if(!file||typeof file.data!=='object'||!file.data)throw new Error('not a Grind data file');const rec={};for(const[c,docs]of Object.entries(file.data))for(const[id,d]of Object.entries(docs)){if(c==='spend'){for(const[i,v]of Object.entries(d.items||{}))if(v)rec[`spend/${id}/${i}`]={t:time,v}}else rec[c+'/'+id]={t:time,v:d}}return rec}
/* ---- locking ---- */
const b64=u=>{let s='';const a=new Uint8Array(u);for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode(...a.subarray(i,i+32768));return btoa(s)},un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function makeKey(password,salt,iter){const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(password.normalize('NFKC')),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:un64(salt),iterations:iter},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
const newLock=()=>({salt:b64(crypto.getRandomValues(new Uint8Array(16))),iter:600000});
async function seal(key,lock,obj){const iv=crypto.getRandomValues(new Uint8Array(12)),c=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(obj)));return{app:'the-grind',v:1,...lock,iv:b64(iv),data:b64(c)}}
async function open(key,f){return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(f.iv)},key,un64(f.data))))}
const valid=f=>f&&f.app==='the-grind'&&f.v===1&&typeof f.salt==='string'&&f.iter>=100000&&f.iter<=5e6&&typeof f.data==='string';
root.Vault={merge,toData,change,fromDesktop,makeKey,newLock,seal,open,valid,joinText,b64};if(typeof module!=='undefined')module.exports=root.Vault;
})(globalThis);
