import * as D from './db.js';
import {L,ICS} from './words.js';
import {ROSTER} from './roster.js';
import {FAQ} from './faq.js';
import * as N from './donate.js';
import {adminTools} from './admin.js';
import {askFeedback} from './feedback.js';

const m=document.getElementById('m'),$=i=>document.getElementById(i);
const EMPTY={total:0,vac:[],area:[],groups:[]};
let board=EMPTY,lang=+localStorage.getItem('pf-lang')||0;

const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const num=n=>n.toLocaleString('en-US');

// Translation function using the existing words.js dictionary.
const originalText=new WeakMap();

function translate(){
  const walker=document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT
  );

  let node;

  while((node=walker.nextNode())){
    const parent=node.parentElement;

    if(!parent||['SCRIPT','STYLE'].includes(parent.tagName))continue;

    if(!originalText.has(node)){
      originalText.set(node,node.nodeValue);
    }

    const original=originalText.get(node);
    const trimmed=original.trim();

    if(!trimmed)continue;

    const translated=lang===0
      ? trimmed
      : (L[trimmed]?.[lang-1]||trimmed);

    const start=original.match(/^\s*/)[0];
    const end=original.match(/\s*$/)[0];

    node.nodeValue=start+translated+end;
  }
}

// Progressive deduction calculation:
// Starts at 8% for the first Rs. 100,000. The deduction rate then
// rises gradually across 12 bands, with a steeper increase in later
// bands. At Rs. 1,200,000 collected, total deductions equal Rs. 200,000
// and adjusted progress reaches exactly Rs. 1,000,000.
const DEDUCTION_CONFIG = {
  bandSize: 100000,
  bandCount: 12,
  startRate: 0.08,
  progressionPower: 1.7587821210808774,
  averageRate: 1/6
};

function calculateAdjustedProgress(total){
  const {bandSize,bandCount,startRate,progressionPower,averageRate}=DEDUCTION_CONFIG;
  let remaining=Math.max(0,Number(total)||0);
  let adjusted=0;

  // Normalize the curve so the total deduction across 12 full bands
  // is exactly 1/6 of Rs. 1,200,000 (Rs. 200,000).
  let curveTotal=0;
  for(let band=0;band<bandCount;band++){
    curveTotal+=(band/(bandCount-1))**progressionPower;
  }
  const rateIncrease=(averageRate-startRate)*bandCount/curveTotal;

  for(let band=0;band<bandCount&&remaining>0;band++){
    const amount=Math.min(bandSize,remaining);
    const rate=startRate+rateIncrease*(band/(bandCount-1))**progressionPower;
    adjusted+=amount*(1-rate);
    remaining-=amount;
  }

  // Keep the final progressive rate for any collection above Rs. 1,200,000.
  if(remaining>0){
    const finalRate=startRate+rateIncrease;
    adjusted+=remaining*(1-finalRate);
  }

  return Math.floor(adjusted);
}

const save=(name,blob)=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=name;
  a.click();
};

const wave=c=>`<svg class="wave" style="color:${c}" viewBox="0 0 1200 60" preserveAspectRatio="none"><path d="M0 30C200 70 420 0 650 20s380 40 550 5V60H0Z"/></svg>`;
const icon=p=>`<svg viewBox="0 0 24 24"><path d="${p}"/></svg>`;

const rows=r=>r.map((e,i)=>`${i==0?'<p class="group">Top 20</p>':i==20?'<p class="group">Everyone else</p>':''}<div class="row rank${i<20?' top':''}"><i>${i+1}</i><span>${esc(e.n)}${e.h?' <small class="tag">Hidden from others</small>':''}</span><b>Rs. ${e.m}</b></div>`).join('')||'<div class="card pad center"><p>No one is on the board yet.</p></div>';

// One list for students: each person's vacation and area visit money added together.
function students(source){
  const by={};
  for(const e of [...source.vac,...source.area]){
    const x=by[e.r||e.k||e.n]||={n:e.n,h:e.h,t:0};
    x.n=e.n;
    x.t+=Number(String(e.m).replace(/,/g,''))||0;
  }
  return Object.values(by).sort((a,b)=>b.t-a.t||a.n.localeCompare(b.n)).map(x=>({n:x.n,h:x.h,m:num(x.t)}));
}

const thanks='<div class="card pad center thanks"><h3>Thank you 🙏</h3><p>To everyone who is giving and collecting for our Pirith ceremony, we are truly grateful.</p></div>';

const day=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'Asia/Colombo'});

const busy=t=>{
  $('busy').hidden=!t;
  $('busyt').textContent=t||'';
  if(t)translate();
};

const loading='<div class="narrow center"><div class="spin"></div><p>Loading…</p></div>';

let seq=0;

const mid=v=>(v||'').replace(/\s/g,'').toUpperCase().replace(/^BSC\//,'').replace(/^(MED|DEN|HB)\/0*(\d{1,4})(\/36)?$/,(x,c,n)=>c=='MED'?`MED/${n.padStart(3,'0')}/36`:`${c}/${n.padStart(c=='DEN'?4:2,'0')}`);

function home(){
  const actual=Number(board.total)||0;
  const s=calculateAdjustedProgress(actual);
  const next=actual<1e6?1e6:actual<125e4?125e4:15e5;

  const days=Math.max(0,Math.ceil((Date.parse(Date.now()<Date.parse('2027-01-04T00:00+05:30')?'2027-01-04T00:00+05:30':'2027-01-26T00:00+05:30')-Date.now())/864e5));

  const card=(img,href,t,d)=>`<div class="card"><img loading="lazy" decoding="async" src="${img}" alt=""><div class="pad"><h3>${t}</h3><p>${d}</p><a class="btn go" href="#${href}">View board</a></div></div>`;

  return `<section class="hero"><p>Faculty of Medical Sciences, USJ</p><h1>Together for our Pirith ceremony</h1><p>About 228 students from Medical Sciences, Dental Sciences and Human Biology, raising funds together.</p><div><a class="btn go" href="#submit">Submit</a> <a class="btn" href="#donate">Donate</a></div></section>${wave('var(--band)')}

<section class="sec band"><div class="cols"><div class="stat">${icon('M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21c0-9 14-9 14 0M17 4a4 4 0 0 1 0 7M18 14c3 1 4 3 4 7')}<br>About 228 students</div><div class="stat">${icon('M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 12h.1')}<br>Rs. 1,000,000 minimum goal</div><div class="stat">${icon('M5 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM7 8l4 7M17 8l-4 7M8 6h8')}<br>18 body groups</div></div></section>${wave('var(--cream)')}

<section class="sec cream"><div class="cols split"><div><h2>${actual<1e6?'Our target':'Our next target'}</h2><div class="big">Rs. ${num(next)}</div><div class="bar"><i style="width:${s?Math.max(2,Math.min(100,s/next*100)):0}%"></i></div><div class="tally"><div><span>Collected so far</span><b>Rs. ${num(s)}</b></div><div><span>Still to collect</span><b>Rs. ${num(Math.max(0,next-s))}</b></div></div><p><b>Rs. 1,000,000 is our minimum, not our limit.</b></p><p class="mut">Stretch goals: Rs. 1,250,000 and Rs. 1,500,000.</p></div><img loading="lazy" decoding="async" src="photo3.jpg" alt="Offerings to the monks"></div></section>${wave('var(--page)')}

<section class="sec"><div class="cols">${card('photo2.jpg','students','Student leaderboard','Your total from both phases, added together.')}${card('photo1.jpg','groups','Body group race','18 groups climbing together.')}</div></section>

<section class="sec cream"><div class="cols"><div><h2>Our calendar</h2><p><span class="big">${days}</span> <span>days left</span></p></div><div><p><b>Phase 1: Vacation</b><br>18 Dec 2026 – 3 Jan 2027</p><p><b>Phase 2: Body group visits</b><br>4 – 25 Jan 2027</p><p class="mut">Designated areas for body groups will be announced later.</p><button class="go" id="ics">Add to my calendar</button></div></div></section>`;
}

const login=t=>`<div class="card pad center"><h2>${t}</h2><div class="only">This section is only for FMS and FDS students (Faculty of Medical Sciences and Faculty of Dental Sciences), USJ.<br>Not a student? <a href="#donate">Donate here</a>.</div><p>One tap, no new password.</p><button class="go wide" id="in">Continue with Google</button></div>`;

async function draw(){
  const my=++seq,h=location.hash.slice(1)||'home';
  // Old Vacation and Area links now open the single student board.
  const v=/^(vac|area)(-all)?$/.test(h)?'students':h,k=v.replace('-all','');

  document.querySelector('header').className=v=='home'?'':'solid';

  const page=h=>my==seq&&(m.innerHTML=`<div class="narrow"><a class="btn" href="#${v.endsWith('-all')?k:['students','groups'].includes(v)?'leaders':'home'}">← Back</a><br><br>${h}<p id="msg" role="status"></p></div>`);

  if(v=='home')m.innerHTML=home();

  else if(v=='leaders')page('<h2>Leaderboards</h2>'+[['students','Student leaderboard'],['groups','Body group race']].map(([h,t])=>`<a class="row" href="#${h}"><b>${t}</b><span>→</span></a>`).join(''));

  else if(v=='groups')page('<h2>Body group race</h2>'+(board.groups.map((g,i)=>`<div class="row col"><span>${i+1}. ${esc(g.n)} <b>Rs. ${g.m}</b></span><div class="bar"><i style="width:${g.w}%"></i></div></div>`).join('')||'<div class="card pad center"><p>The race starts in Phase 2.</p></div>')+thanks);

  else if(k=='students'){
    const show=source=>page(`<h2>Student leaderboard</h2>${rows(students(source))}${thanks}`);
    show(board);
    // Admins also see the names that are hidden from everyone else.
    if(D.isAdmin?.()&&D.authReady)D.adminBoard().then(full=>{if(my==seq){show(full);translate()}}).catch(console.error);
  }

  else if(v=='donate'){
    page(N.donatePage());
    N.showWishers();
    N.refreshMine();
  }

  else if(v=='invite'){
    page(N.invitePage());
    if(D.profile)N.showLink(D.profile.reg);
  }

  else if(v=='faq'){
    const[t,...qa]=FAQ[lang];
    page(`<h2>${t}</h2>`+qa.map(([q,a])=>`<details class="card faq"><summary>${q}</summary><p>${a}</p></details>`).join(''));
  }

  else if(!D.ready)page('<h2>Firebase is not connected yet</h2><p>Add your project details in config.js.</p>');

  else if(!D.authReady)m.innerHTML=loading;

  else if(!D.user)page(login(v=='submit'?'Sign in to submit':'Sign in'));

  else if(v=='admin'){
    if(!D.isAdmin())return page('<h2>Not allowed</h2><button id="out">Sign out</button>');

    m.innerHTML=loading;

    const [w,dn]=await Promise.all([
      D.pending(),
      D.pendingDonations()
    ]);

    const adjusted=calculateAdjustedProgress(board.total);

    const vacation=board.vac.reduce((s,x)=>s+(Number(String(x.m).replace(/,/g,''))||0),0);
    const area=board.area.reduce((s,x)=>s+(Number(String(x.m).replace(/,/g,''))||0),0);

    page(`
      <h2>Financial overview</h2>
      <div class="card pad gap">
        <p class="mut">Calculated progress after progressive deductions</p>
        <div class="big">Rs. ${num(adjusted)}</div>
        <p class="mut">This is the calculated progress figure using the progressive deduction schedule.</p>
        <div class="row"><span>Phase 1: Vacation</span><b>Rs. ${num(vacation)}</b></div>
        <div class="row"><span>Phase 2: Area visits</span><b>Rs. ${num(area)}</b></div>
        <div class="row"><span>Pending student submissions</span><b>${num(w.length)}</b></div>
        <div class="row"><span>Pending donation pledges</span><b>${num(dn.length)}</b></div>
      </div>

      <h2>Donation pledges (${dn.length})</h2>
      <p class="mut">Confirm only after the money has been received.</p>

      ${dn.map(e=>`<div class="card pad gap">
        <b>${esc(e.name)}</b>${e.show?'':' <span class="mut">(name hidden)</span>'}
        <div class="big">Rs. ${num(e.amt)}</div>
        <p>Hand over to <b>${esc(ROSTER[e.ref]||'not chosen')}</b><br>
        <span class="mut">${esc(e.ref)} · by ${day(e.at+7*864e5)}${Date.now()>e.at+7*864e5?' · <b>Overdue</b>':''}</span></p>
        <div class="actions">
          <button class="go" data-dok="${e.id}">Money received</button>
          <button data-dno="${e.id}">Cancel</button>
        </div>
      </div>`).join('')}

      <h2>Waiting for approval (${w.length})</h2>

      ${w.map(e=>`<div class="card pad gap">
        <b>${esc(e.name)}</b>
        <p class="mut">${esc(e.reg)}</p>
        <div class="big">Rs. ${num(e.amt)}</div>
        <p>${e.phase=='v'?'Vacation':'Group '+e.group}</p>
        <button class="wide" data-img="${e.id}">Show photo</button>
        <div class="actions">
          <button class="go" data-ok="${e.id}">Confirm</button>
          <button data-no="${e.id}">Reject</button>
        </div>
      </div>`).join('')}
    `);
    if(my==seq)adminTools(m.querySelector('.narrow'),{save,mid,redraw:draw});
  }

  else if(v=='tier'){
    m.innerHTML=loading;

    const [e,iv]=await Promise.all([D.myEntries(),D.invited()]);
    const via=iv.filter(x=>x.status=='ok').reduce((s,x)=>s+x.amt,0);
    const a=e.filter(x=>x.status=='ok').reduce((s,x)=>s+x.amt,via);
    const T=[[0,'Starter'],[500,'Bronze'],[2500,'Silver'],[5000,'Gold (your target)'],[10000,'Platinum'],[20000,'Diamond']];
    const i=T.findLastIndex(t=>a>=t[0]),n=T[i+1];

    page(`<div class="card pad center"><h2>Hi, ${esc(D.profile?.name||D.user.displayName)}</h2><div class="big">${T[i][1]}</div><p>${n?`Rs. ${num(n[0]-a)} to go to reach ${n[1]}`:'Top tier reached!'}</p><div class="bar"><i style="width:${n?(a-T[i][0])/(n[0]-T[i][0])*100:100}%"></i></div><p class="mut">Confirmed: Rs. ${num(a)}${via?` (includes Rs. ${num(via)} from people you invited)`:''}</p><div class="actions"><a class="btn go" href="#invite">My donation link and QR</a><button id="out">Sign out</button></div></div>`);
  }

  else if(v=='submit'){
    m.innerHTML=loading;

    const [e,iv]=await Promise.all([D.myEntries(),D.invited()]);
    const p=D.profile;

    page(`<div class="card pad gap">
      <p class="mut">Signed in as <b>${esc(D.user.email)}</b></p>
      ${p?`<h3>${esc(p.name)}</h3><p>${esc(p.reg)}</p>`:''}
      <a class="btn go wide center" href="#invite">My donation link and QR</a>
      <div class="actions">
        <button id="out">Sign out</button>
        ${D.isAdmin()?'<a class="btn go" href="#admin">Approve requests</a>':''}
      </div>
      ${p?`<label class="tick"><input id="anon" type="checkbox"${p.anon?' checked':''}> Show me as Anonymous on the leaderboard</label>`:''}
      ${p?`<details><summary>Change the name on the leaderboard</summary><input id="name" maxlength="100" value="${esc(p.name)}"><button class="wide" id="ren">Save name</button></details>`:''}
    </div>

    <div class="card pad gap">
      <h2>Submit today’s collection</h2>
      ${p?'':'<label>Registration number<input id="reg" placeholder="MED/xxx/36, DEN/xxxx or HB/xxx"></label><label>Name on the leaderboard<input id="name" maxlength="100"></label><label class="tick"><input id="anon0" type="checkbox"> Show me as Anonymous on the leaderboard</label>'}
      <label>Phase<select id="ph"><option value="v">Phase 1: Vacation</option><option value="d">Phase 2: Body group visits</option></select></label>
      <label id="gw" hidden>Your body group<select id="g"><option value="0">Choose</option>${[...Array(18)].map((_,i)=>`<option>${i+1}</option>`).join('')}</select></label>
      <label>Amount (Rs.)<input id="amt" type="number" min="1" inputmode="numeric"></label>
      <label>Photo proof<input id="f" type="file" accept="image/*"></label>
      <button class="go wide" id="send">Send for approval</button>
    </div>

    ${e.length?'<h3>Your requests</h3>'+e.map(x=>`<div class="row"><span>Rs. ${num(x.amt)}</span><b class="tag ${x.status}">${{ok:'Confirmed',rejected:'Not approved',pending:'Pending approval'}[x.status]}</b></div>`).join(''):''}

    ${iv.length?'<h3>From people you invited</h3><p class="mut">Collect pledged money within a week. It is counted for you automatically, so do not submit it again above.</p>'+iv.map(x=>`<div class="row"><span>${esc(x.name)}<br><small class="mut">${x.status=='ok'?'Received':'Collect by '+day(x.at+7*864e5)}</small></span><b>Rs. ${num(x.amt)}</b></div>`).join(''):''}`);
  }

  else location.hash='';

  translate();

  if(['home','leaders','students','groups'].includes(v))askFeedback(translate);
}

async function send(){
  const val=i=>$(i)?.value.trim();
  const amt=Math.floor(+val('amt'));
  const ph=val('ph');
  const g=ph=='d'?+val('g'):0;
  const f=$('f').files[0];
  const reg=mid(val('reg'));

  if(!(amt>0)||!f||(ph=='d'&&!g))throw Error('Add the amount, photo and group.');

  const img=await createImageBitmap(f);
  const c=document.createElement('canvas');
  const z=Math.min(1,700/Math.max(img.width,img.height));

  c.width=img.width*z;
  c.height=img.height*z;
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);

  if(!D.profile){
    if(!ROSTER[reg])throw Error('Enter a number from the batch list, like MED/xxx/36, DEN/xxxx or HB/xxx.');

    await D.register(reg,val('name')||ROSTER[reg],$('anon0').checked).catch(x=>{
      throw Error('Could not register this number. It may already be taken. Contact the organiser. ('+x.code+')');
    });
  }

  await D.submit(amt,ph,g,c.toDataURL('image/jpeg',.6));
  await draw();

  if($('msg'))$('msg').textContent='Sent! Waiting for approval.';
  askFeedback(translate,true);
}

m.addEventListener('click',async e=>{
  const b=e.target.closest('button');
  if(!b)return;

  const {ok,no,img,dok,dno,ref,me}=b.dataset;

  if(ref)return N.pick(ref);
  if(me)return N.showLink(me);
  if(b.id=='dchange')return N.changeInviter();

  b.disabled=true;

  if($('msg'))$('msg').textContent='';

  const wait={
    in:'Signing you in…',
    out:'Signing out…',
    send:'Sending your submission…',
    ren:'Saving…'
  }[b.id]||(ok||no||dok||dno?'Saving…':img?'Loading photo…':b.id=='dsend'?'Sending…':'');

  try{
    if(wait)busy(wait);

    if(b.id=='in'){
      await D.signIn();
      await draw();
    }
    else if(b.id=='out')await D.signOut();
    else if(b.id=='send')await send();
    else if(b.id=='ren'){
      if(!$('name').value.trim())throw Error('Enter a name.');
      await D.rename($('name').value.trim());
      await draw();
    }
    else if(b.id=='dsend')await N.send();
    else if(b.id=='dsave')N.saveCard(save);
    else if(['ishare','icopy','isave'].includes(b.id))await N.linkAction(b,save);
    else if(dok||dno){
      await D.decideDonation(dok||dno,!!dok);
      await draw();
    }
    else if(b.id=='ics')save('pirith-dates.ics',new Blob([ICS],{type:'text/calendar'}));
    else if(img){
      const i=new Image();
      i.className='proof';
      i.src=await D.proof(img);
      b.replaceWith(i);
    }
    else if(ok||no){
      await D.decide(ok||no,!!ok);
      await draw();
    }
  }
  catch(x){
    console.error(x);
    if($('msg'))$('msg').textContent=/popup-closed|cancelled-popup/.test(x.code)?'Sign-in was cancelled.':x.message;
  }

  busy();
  b.disabled=false;
});

m.addEventListener('change',async e=>{
  const box=e.target;
  if(box.id!='anon')return;
  box.disabled=true;
  try{
    await D.setAnon(box.checked);
    $('msg').textContent='Saved. The leaderboard updates after the organiser’s next check.';
  }catch(x){
    console.error(x);
    box.checked=!box.checked;
    $('msg').textContent='Could not save this. Please try again later.';
  }
  box.disabled=false;
  translate();
});

m.addEventListener('input',e=>{
  N.donateInput(e.target);

  if(e.target.id=='reg'){
    const n=ROSTER[mid(e.target.value)];
    if(n)$('name').value=n;
  }

  if(e.target.id=='ph')$('gw').hidden=e.target.value!='d';
});

const root=document.documentElement;

root.dataset.theme=localStorage.getItem('pf-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');

$('th').onclick=()=>{
  const t=root.dataset.theme=='dark'?'light':'dark';
  const go=()=>{
    root.dataset.theme=t;
    localStorage.setItem('pf-theme',t);
  };

  if(!document.startViewTransition)return go();

  const r=$('th').getBoundingClientRect();
  const at=`at ${r.x+23}px ${r.y+23}px`;

  document.startViewTransition(go).ready.then(()=>{
    root.animate({clipPath:[`circle(0 ${at})`,`circle(150% ${at})`]},{duration:800,pseudoElement:'::view-transition-new(root)'});
  });
};

$('mb').onclick=()=>$('nv').classList.toggle('open');

$('nv').onclick=e=>{
  if(e.target.tagName=='A')$('nv').classList.remove('open');
};

$('lang').value=lang;

$('lang').onchange=e=>{
  lang=+e.target.value;
  localStorage.setItem('pf-lang',lang);
  location.hash=='#faq'?draw():translate();
};

const enter=()=>{
  m.classList.remove('enter');
  void m.offsetWidth;
  m.classList.add('enter');
};

D.watchWishers(N.showWishers);

onhashchange=()=>{
  scrollTo(0,0);
  draw();
  enter();
};

D.init(data=>{
  if(data)board={...EMPTY,...data};

  if(location.hash=='#donate'&&$('damt')){
    N.refreshMine();
    return;
  }

  if(!(data&&['#submit','#admin','#faq','#invite'].includes(location.hash)))draw();
}).catch(console.error);

draw();
enter();
