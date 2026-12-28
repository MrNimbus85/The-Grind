/* Reads South African statements, payslips and bills by rule. Everything happens in this window.
   grindRead(text, places, past) answers in the shape the review screen expects. */
(function(root){
const MON={jan:1,feb:2,mar:3,mrt:3,apr:4,may:5,mei:5,jun:6,jul:7,aug:8,sep:9,oct:10,okt:10,nov:11,dec:12,des:12},pad=n=>String(n).padStart(2,'0');
const MONTH='(jan|feb|mar|mrt|apr|may|mei|jun|jul|aug|sep|oct|okt|nov|dec|des)[a-z]*\\.?';
const FORMS=[[/^(\d{4})[-\/. ](\d{2})[-\/. ](\d{2})(?!\d)/,m=>[+m[1],+m[2],+m[3]]],[/^(\d{4})(\d{2})(\d{2})(?!\d)/,m=>[+m[1],+m[2],+m[3]]],[/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(?!\d)/,m=>[yr(m[3]),+m[2],+m[1]]],
  [new RegExp('^(\\d{1,2})[ -]?'+MONTH+"(?:[ ,'-]{0,2}(\\d{4})(?![\\d.,])|[-'](\\d{2})(?![\\d.,]))?(?![a-z])",'i'),m=>[m[3]?+m[3]:m[4]?yr(m[4]):0,MON[m[2].toLowerCase()],+m[1]]],[new RegExp('^'+MONTH+' (\\d{1,2})(?!\\d)(?:,? (\\d{4})(?!\\d))?','i'),m=>[m[3]?+m[3]:0,MON[m[1].toLowerCase()],+m[2]]],[/^(\d{1,2})\/(\d{1,2})(?![\d\/.,])/,m=>[0,+m[2],+m[1]]]];
const yr=s=>s.length===2?2000+ +s:+s;
const real=(y,m,d)=>{const x=new Date(y||2024,m-1,d);return m>=1&&m<=12&&x.getMonth()===m-1&&x.getDate()===d};
function dateAt(s){for(const[re,f]of FORMS){const m=s.match(re);if(m){const[y,mo,d]=f(m);if(real(y,mo,d)&&(!y||(y>2000&&y<2100)))return{y,m:mo,d,len:m[0].length}}}return null}
function datesIn(t){const out=[];for(const m of t.matchAll(/(?<![\d.,])(?=\d|[a-z])/gi)){if(m.index&&/[a-z0-9]/i.test(t[m.index-1]))continue;const d=dateAt(t.slice(m.index,m.index+24));if(d?.y)out.push(`${d.y}-${pad(d.m)}-${pad(d.d)}`)}return out}
const MONEY=/(?<![\d.,])([-+(]?)\s?(?:ZAR|R)?\s?([-+]?)(\d{1,3}(?:[ ,\u00a0.']\d{3})+|\d+)([.,])(\d{2})(?![\d%]|[.,]\d)(\)|\s?-(?!\s?\d)|\s?(?:Cr|Kt|Dr|Dt)\b)?/gi;
function moneys(s){return[...s.matchAll(MONEY)].map(m=>{const t=(m[6]||'').trim().toLowerCase(),neg=m[1]==='-'||m[1]==='('||m[2]==='-'||t==='-'||t===')';return{c:+m[3].replace(/\D/g,'')*100+ +m[5],neg,mark:/^[ck]/.test(t)?'cr':/^d/.test(t)?'dr':neg?'neg':m[1]==='+'||m[2]==='+'?'pos':'',at:m.index,end:m.index+m[0].length}})}
const near=(t,re,far=90)=>{for(const m of t.matchAll(re)){const v=moneys(t.slice(m.index+m[0].length,m.index+m[0].length+far).split('\n').slice(0,2).join('\n'));if(v.length)return v[0]}return null};
const signed=v=>v?(v.neg||v.mark==='dr'?-v.c:v.c):null;

const SHOPS=[['Groceries',/checkers|shoprite|pick ?n ?pay|\bpnp\b|woolworths|\bspar\b|superspar|kwikspar|boxer|food ?lover|makro|usave|sixty ?60|butcher|slaghuis/],['Eating out',/steers|\bkfc\b|mcdonald|nando|\bspur\b|wimpy|debonairs|mugg|uber ?eats|\bmr ?d\b|vida e|roman'?s? pizza|ocean basket|fishaways|chicken licken|burger|pizza|restaurant|coffee|cafe|bistro|starbucks|seattle/],['Fuel',/engen|\bshell\b|\bbp\b|sasol|caltex|astron|total ?energies|\btotal\b.*(garage|motors|service)|petrol|fuel|garage/],['Medical',/clicks|dis-?chem|pharmacy|apteek|hospital|netcare|mediclinic|\bdr\b|dentist|optom|medical|discovery health|bonitas/],['Data and airtime',/vodacom|\bmtn\b|telkom|cell ?c\b|\brain\b|airtime|afrihost|webafrica|vumatel|openserve|\bdata\b/],['Insurance',/outsurance|santam|discovery (insure|life)|old mutual|sanlam|momentum|king price|miway|hollard|auto ?& ?general|insurance|assurance|versekering|1life|dial ?direct/],['Electricity and water',/eskom|city power|electricity|prepaid elec|municipal|munisipal|ekurhuleni|city of |tshwane|joburg water|rand water/],['Subscriptions',/netflix|showmax|dstv|multichoice|spotify|apple\.com|itunes|google|microsoft|youtube|amazon prime|anthropic|claude|openai|playstation|xbox|adobe/],['Transport',/\buber\b|\bbolt\b|gautrain|e-?toll|sanral|parking|toll/],['Home and garden',/builders|leroy merlin|cashbuild|build ?it|\bbuco\b|brights|hardware|nursery|\bcrazy plastics/],['Clothing',/mr ?p(rice)?\b|\bpep\b|ackermans|truworths|foschini|edgars|\bjet\b|\bh&m\b|\bzara\b|sportsmans|totalsports|markham/],['School',/school|laerskool|hoerskool|h[oö]erskool|college|universit|unisa/],['Rent or bond',/\brent(al)?\b|\bbond\b|home loan|huislening/],['Cash withdrawals',/\batm\b|cash withdrawal|withdrawal|kontant/],['Shopping',/takealot|amazon|temu|shein|\bgame\b|incredible|hi-?fi corp|yoco|\bikhokha/]];
const FEES=/\bfees?\b|charges?\b|service fee|admin fee|interest charged|debit interest|bankkoste|\bfooi/,OWN=/(transfer|trf|oorplasing).{0,20}(savings|own|between|inter.?account|to call|money market|notice)|inter.?account|own account|savings pocket|to savings|spaar/,INWARD=/salary|salaris|deposit|credit transfer|payment received|received from|refund|reversal|cashback|interest received|credit interest|wages|payment from|\bcredit\b/;
const NOISE=/\b(pos purchase|pos|purchase|card purchase|cheque card|debit card|credit card purchase|fnb app|app payment|payment to|payment from|internet pmt to|internet payment|internet banking|online|banking app|magtape (debit|credit)|debit order|debit transfer|credit transfer|eft|ib payment|ib|immediate payment|payshap|recurring card purchase|visa|mastercard|contactless|tap|card no|ref|number|za|zaf|south africa)\b/gi;
function clean(s){
  let t=s.replace(/\[number\]/g,' ').replace(/\(card\b[^)]*\)/gi,' ').replace(/\S*\*{2,}\S*/g,' ').replace(/\b\d{1,2} ?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*( \d{2,4})?\b/gi,' ').replace(/\b[a-z]*\d[a-z\d\/-]{2,}\b/gi,' ');
  const short=t.replace(NOISE,' ').replace(/[#*:_|]+/g,' ').replace(/\s+/g,' ').replace(/^[\s,.\/-]+|[\s,.\/-]+$/g,'');t=(short.length>2?short:t.replace(/\s+/g,' ').trim())||'Entry';
  return(t===t.toUpperCase()?t.toLowerCase().replace(/(^|[\s(&\/-])([a-z])/g,(m,a,b)=>a+b.toUpperCase()):t).slice(0,80);
}
function sorter(places,past){
  const key=t=>t.toLowerCase().replace(/[^\p{L}&]+/gu,' ').trim(),learnt=new Map(),word=p=>p.label.toLowerCase();
  for(const e of past)if(e.what&&e.pot){const p=places.find(t=>t.pot===e.pot&&t.cat===e.cat);if(p&&(p.cat||p.pot!=='month'&&p.pot!=='income'))learnt.set(key(e.what),p.key)}
  return(raw,what,dir)=>{
    const t=raw.toLowerCase(),k=key(what);if(learnt.has(k)){const p=places.find(x=>x.key===learnt.get(k));if((p.pot==='income')===(dir==='in'))return p.key}
    if(OWN.test(t))return'skip';
    const debt=places.find(p=>p.pot.startsWith('d:')&&word(p).length>2&&t.includes(word(p)));if(debt&&dir==='out')return debt.key;
    const named=places.find(p=>p.cat&&p.pot===(dir==='in'?'income':'month')&&word(p).length>2&&t.includes(word(p)));if(named)return named.key;
    if(dir==='in'&&!/refund|reversal/.test(t))return places.find(p=>p.pot==='income'&&!p.cat).key;
    const cat=FEES.test(t)?'Bank fees':SHOPS.find(([,re])=>re.test(t))?.[0];
    if(!cat)return places.find(p=>p.pot===(dir==='in'?'income':'month')&&!p.cat).key;
    return places.find(p=>p.pot==='month'&&p.cat&&word(p)===cat.toLowerCase())?.key||'new:'+cat;
  };
}
/* Which signs make the amounts on a line explain the move from one balance to the next? */
function solve(prev,am,bal){let best=null;const n=am.length;for(let i=0;i<3**n;i++){let v=i,sum=0,s=[];for(let k=0;k<n;k++){const d=v%3;v=(v-d)/3;s.push(d===1?-1:d===2?1:0);sum+=s[k]*am[k].c}
  if(prev+sum===bal&&s.some(x=>x)){const used=s.filter(x=>x).length;if(!best||used<best.used)best={s,used}}}return best?.s||null}
function rowsOf(text,end){
  const rows=[];let last=null;
  for(const raw of text.split('\n')){
    const line=raw.trim();if(!line||/opening balance|closing balance|brought forward|carried forward|statement (period|date)|^page\b|^(sub)?total\b/i.test(line))continue;
    let d=dateAt(line),rest,am;
    if(d){rest=line.slice(d.len).trim();const two=dateAt(rest);if(two&&moneys(rest.slice(two.len)).length)rest=rest.slice(two.len).trim();am=moneys(rest)}
    else{ // Standard Bank style: words, amount, "12 01", balance
      const m=line.match(/^(.*?[a-z].*?)\s+(\d{1,3}(?:[ ,]\d{3})*\.\d{2}\s?-?)\s+(\d{2}) (\d{2})\s+(\d[\d ,]*\.\d{2}\s?-?)$/i);if(!m||!real(0,+m[3],+m[4]))continue;d={y:0,m:+m[3],d:+m[4]};rest=`${m[1]}  ${m[2]}  ${m[5]}`;am=moneys(rest)}
    if(!am.length||am.length>5)continue;
    let y=d.y;const yy=!y&&rest.match(/^(\d{2})\s+(?=\D)/);if(yy&&Math.abs(2000+ +yy[1]-+end.slice(0,4))<2){y=2000+ +yy[1];const cut=yy[0].length;rest=rest.slice(cut);am=moneys(rest)}if(!y){y=+end.slice(0,4);if(`${y}-${pad(d.m)}-${pad(d.d)}`>end)y--}
    const words=(rest.slice(0,am[0].at)+' '+rest.slice(am.at(-1).end)).trim();if(!/\p{L}{2}/u.test(words))continue;
    rows.push(last={date:`${y}-${pad(d.m)}-${pad(d.d)}`,words,am});
  }
  return rows;
}
/* Follow the running balance, oldest or newest first. It is the last figure on a line, or the one before a bank charge. */
function follow(rows,open,flip){
  const list=flip?[...rows].reverse():rows,out=[];let prev=open,hits=0;
  for(const r of list){let got=null;
    for(const at of[r.am.length-1,r.am.length-2]){if(at<1||got)continue;const bal=signed(r.am[at]),am=r.am.slice(0,at),s=prev==null?null:solve(prev,am,bal);if(s)got={s,bal,am}}
    if(got)hits++;else if(r.am.length>1)got={s:null,bal:signed(r.am.at(-1)),am:r.am.slice(0,-1)};
    out.push(got);if(got)prev=got.bal}
  return{hits,out:flip?out.reverse():out};
}
function read(text,places,past=[],now=new Date()){
  const today=`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`,low=text.toLowerCase(),to=sorter(places,past),got={kind:'',open:null,close:null,items:[],debt:null,tasks:[]};
  const all=datesIn(text).filter(d=>d<=today),period=text.match(/(?:period|from)[^\n]{0,80}/i),span=period?datesIn(period[0]).filter(d=>d<=today):[],end=(span.length?span:all.length?all:[today]).reduce((a,b)=>a>b?a:b);
  const net=near(text,/\b(net+o? ?(pay|salary|salaris|betaal)|take.?home pay)\b/gi);
  if(net&&/pay ?slip|salary advice|salaris|earnings|gross|paye/i.test(low)){
    const p=text.match(/(?:pay(?:ment)? date|date paid|betaaldatum)[^\n]{0,60}/i),d=p&&datesIn(p[0])[0]||end;
    got.kind='payslip';const src=places.find(x=>x.pot==='income'&&/salar|wage|pay/i.test(x.label)&&x.cat);got.items.push({date:d,what:'Net pay',amount:net.c/100,dir:'in',to:(src||places.find(x=>x.pot==='income'&&!x.cat)).key});return got}
  const loan=/credit card|kredietkaart|home loan|personal loan|vehicle finance|instal?ment sale|loan (account|statement)|store account|student loan|revolving/.test(low.slice(0,2500))&&/interest rate|minimum (payment|amount)|instal?ment|credit limit|outstanding/.test(low);
  got.open=signed(near(text,/opening balance|(?:balance )?brought forward|previous balance|vorige saldo|openingsaldo/gi));got.close=signed(near(text,/closing balance|(?:balance )?carried forward|current balance|new balance|sluitingsaldo/gi));
  const rows=rowsOf(text,end);let best={hits:-1};
  for(const flip of[false,true])for(const open of new Set([got.open,null])){const f=follow(rows,open,flip);if(f.hits>best.hits)best={...f,flip}}
  const signs=new Set(rows.map(r=>r.am[0].mark).filter(Boolean)),plain=signs.has('cr')||signs.has('pos')?'out':signs.has('neg')||signs.has('dr')?'in':'';
  const running=rows.length&&best.hits>=Math.max(1,Math.floor((rows.length-1)*.5));
  rows.forEach((r,i)=>{
    const f=running?best.out[i]:null,what=clean(r.words),t=r.words.toLowerCase();let parts,note='';
    if(f?.s)parts=f.s.map((s,k)=>s&&{c:f.am[k].c,dir:s>0?'in':'out',fee:s<0&&f.s.some((q,j)=>q&&j!==k&&(f.am[j].c>f.am[k].c||(f.am[j].c===f.am[k].c&&j<k)))}).filter(Boolean);
    else{const a=r.am[0];let dir=a.mark==='cr'||a.mark==='pos'?'in':a.mark==='neg'||a.mark==='dr'?'out':'';if(!dir&&!running&&plain&&!loan)dir=plain;else if(!dir&&loan&&signs.size)dir='out';if(!dir){dir=INWARD.test(t)?'in':'out';note="Couldn't confirm if this was money in or out"}if(loan&&a.mark==='neg')dir='in';parts=[{c:a.c,dir}]}
    for(const p of parts)if(p.c){const label=p.fee?what.slice(0,70)+' fee':what;got.items.push({date:r.date,what:label,amount:p.c/100,dir:p.dir,to:loan&&p.dir==='in'&&!/refund|reversal/.test(t)?'skip':to(p.fee?'fee':r.words,label,p.dir),note})}
  });
  if(loan){
    const bal=near(text,/outstanding balance|closing balance|total outstanding|balance outstanding|current balance|amount outstanding|uitstaande/gi),rate=text.match(/interest rate[^\d%]{0,40}(\d{1,2}(?:[.,]\d{1,3})?)\s?%/i)||text.match(/(\d{1,2}[.,]\d{1,3})\s?%\s*(?:p\.?a|per annum|interest)/i),pay=near(text,/minimum (?:payment|amount)(?: due)?|(?:monthly )?instal?ment(?: amount)?/gi);
    const type=/credit card|kredietkaart/.test(low)?'Credit card':/home loan/.test(low)?'Home loan':/vehicle|instal?ment sale/.test(low)?'Vehicle':/store account/.test(low)?'Store account':/student/.test(low)?'Student loan':'Personal loan',bank=text.match(/\b(FNB|First National Bank|Absa|Nedbank|Standard Bank|Capitec|Discovery Bank|Investec|TymeBank|African Bank|WesBank|MFC|SA Home Loans|RCS|Truworths|Edgars|Mr Price)\b/i);
    got.kind=type.toLowerCase()+' statement';if(bal?.c)got.debt={name:[bank?.[1],type.toLowerCase()].filter(Boolean).join(' '),type,balance:bal.c/100,rate:rate?+rate[1].replace(',','.'):null,payment:pay?.c?pay.c/100:null,date:end};
    return got}
  if(running){const k=best.flip?0:rows.length-1,f=best.out[k];if(f?.s)got.last={date:rows[k].date,balance:f.bal/100}}
  if(!got.last&&rows.length&&got.open!=null&&got.close!=null&&got.close-got.open===got.items.reduce((t,x)=>t+Math.round(x.amount*100)*(x.dir==='in'?1:-1),0))got.last={date:rows.map(r=>r.date).sort().at(-1),balance:got.close/100};
  if(rows.length>=2){got.kind='bank statement';return got}
  got.items=[];got.open=got.close=null;
  const total=near(text,/total due|amount due|balance due|amount payable|total payable|te betaal/gi)||near(text,/grand total|total(?: \(?incl[^\n\d]{0,12})?|totaal/gi),head=text.split('\n').map(l=>l.trim()).find(l=>/\p{L}{3}/u.test(l)&&!/invoice|receipt|statement|quote|page|date/i.test(l)&&l.length<60),who=head?clean(head):'';
  if(total?.c){
    const amt='R '+(total.c/100).toFixed(2);
    if(/receipt|paid in full|payment received|\bpaid\b|change due|tendered/.test(low)&&!/unpaid|total due|amount due/.test(low)){got.kind='receipt';got.items.push({date:end,what:who||'Receipt',amount:total.c/100,dir:'out',to:to(text.slice(0,400),who,'out')})}
    else{const quote=/\bquot(e|ation)\b|kwotasie/.test(low),d=text.match(/(?:due date|pay(?:ment)? (?:by|due)|due (?:by|on)|payable by|betaalbaar)[^\n]{0,60}/i);got.kind=quote?'quote':'bill';got.tasks.push({title:(quote?'Decide on quote from ':'Pay ')+(who||'bill')+' '+amt,due:d&&datesIn(d[0])[0]||null})}
  }
  return got;
}
const answer=(...a)=>{const g=read(...a);for(const k of['open','close'])if(g[k]!=null)g[k]/=100;const net=g.items.reduce((s,x)=>s+Math.round(x.amount*100)*(x.dir==='in'?1:-1),0),gap=Math.round((g.close-g.open)*100);if(g.open!=null&&g.close!=null&&(gap===net||(g.kind.includes('card')&&gap===-net)))for(const x of g.items)x.note='';return g};
root.grindRead=answer;if(typeof module!=='undefined')module.exports={read:answer,moneys,dateAt,clean};
})(typeof window==='undefined'?globalThis:window);
