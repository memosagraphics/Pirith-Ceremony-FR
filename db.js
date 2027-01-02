import {firebaseConfig,ADMIN_EMAILS} from './config.js';
import {ROSTER} from './roster.js';
export let wishers=[];
const ALERT='https://ntfy.sh/pcfr-approvals-88e41c00cd41?title=Pirith+Fund&click=https%3A%2F%2Fpcfr.online%2F%23admin';
export const ready=!firebaseConfig.apiKey.startsWith('PASTE');
let F,A,db,auth;export let user=null,profile=null,authReady=false;
let signedIn;
const V='https://www.gstatic.com/firebasejs/10.14.1/firebase-';
export async function init(changed){
  if(!ready)return;
  const [app,a,f]=await Promise.all(['app','auth','firestore'].map(n=>import(V+n+'.js')));
  A=a;F=f;const x=app.initializeApp(firebaseConfig);auth=A.getAuth(x);db=F.getFirestore(x);
  F.onSnapshot(F.doc(db,'public','board'),d=>changed(d.data()),console.error);
  F.onSnapshot(F.doc(db,'public','wishers'),d=>{wishers=d.data()?.list||[];onWishers?.()},console.error);
  A.onAuthStateChanged(auth,async u=>{
    // Load the profile first, so the page never shows a half signed-in state.
    let p=null;try{if(u)p=(await F.getDoc(F.doc(db,'students',u.uid))).data()||null}catch(e){console.error(e)}
    user=u;profile=p;authReady=true;if(u)signedIn?.();changed();
  });
}
export const isAdmin=()=>ADMIN_EMAILS.includes(user?.email);
export async function signIn(){
  const g=new A.GoogleAuthProvider();g.setCustomParameters({prompt:'select_account'});
  const done=new Promise(r=>signedIn=r);await A.signInWithPopup(auth,g);await done;
}
export const signOut=()=>A.signOut(auth);
const ref=(...p)=>F.doc(db,...p);
const list=async(field,val)=>(await F.getDocs(F.query(F.collection(db,'entries'),F.where(field,'==',val)))).docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>b.at-a.at);
export const myEntries=()=>list('uid',user.uid);
export const pending=()=>list('status','pending');
export const proof=async id=>(await F.getDoc(ref('proofs',id))).data()?.img;
// First submission locks the name and number to this Google account.
export async function register(reg,name,anon=false){
  const key=reg.replaceAll('/','-'),p={reg,regKey:key,name,email:user.email,anon},b=F.writeBatch(db);
  b.set(ref('students',user.uid),p);b.set(ref('regs',key),{uid:user.uid});await b.commit();profile=p;
}
export async function rename(name){await F.updateDoc(ref('students',user.uid),{name});profile={...profile,name}}
export async function submit(amt,phase,group,img){
  const e=F.doc(F.collection(db,'entries')),b=F.writeBatch(db);
  b.set(e,{uid:user.uid,reg:profile.reg,name:profile.name,amt,phase,group,status:'pending',at:Date.now()});
  b.set(ref('proofs',e.id),{uid:user.uid,img});await b.commit();
  // Alert the admin's phone. No personal details are sent; a failed alert must not fail the submission.
  alertAdmin('New request waiting for approval');
}
const money=n=>Math.floor(n).toLocaleString('en-US');
// Admin only. Leaderboards show exact confirmed amounts.
let onWishers;export const watchWishers=fn=>onWishers=fn;
const alertAdmin=msg=>fetch(ALERT,{method:'POST',body:msg,keepalive:true}).catch(()=>{});
export async function donate(d){
  const r=await F.addDoc(F.collection(db,'donations'),{...d,status:'pending',at:Date.now()});
  alertAdmin('New donation pledge');return r.id;
}
export const donationStatus=async id=>(await F.getDoc(ref('donations',id))).data()?.status;
// Pledged and confirmed donations that named this student as the inviter.
export async function invited(){
  if(!profile)return [];
  try{return (await F.getDocs(F.query(F.collection(db,'donations'),F.where('ref','==',profile.reg),F.where('status','in',['ok','pending'])))).docs.map(d=>d.data()).sort((a,b)=>b.at-a.at)}
  catch(e){console.error(e);return []}
}
export const pendingDonations=async()=>(await F.getDocs(F.query(F.collection(db,'donations'),F.where('status','==','pending')))).docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>b.at-a.at);
// Public leaderboards and total, built from the private totals.
// Numbers of the students who chose to be anonymous. Only admins can read this list.
const hidden=async()=>new Set((await F.getDocs(F.query(F.collection(db,'students'),F.where('anon','==',true)))).docs.map(d=>d.data().reg));
export async function setAnon(anon){await F.updateDoc(ref('students',user.uid),{anon});profile={...profile,anon}}
// Apply the latest choices to the public leaderboard.
export async function syncBoard(){
  const hide=await hidden();
  await F.runTransaction(db,async t=>{const T=(await t.get(ref('private','totals'))).data();if(T)t.set(ref('public','board'),boardFrom(T,hide))});
}
// Admin only: the leaderboard with every name, marking those hidden from others.
export async function adminBoard(){
  const [hide,T]=await Promise.all([hidden(),F.getDoc(ref('private','totals'))]);
  return boardFrom(T.data()||{users:{},groups:{}},hide,true);
}
// A hidden student's name and number are left out of the public board altogether.
function boardFrom(T,hide,full){
  // One row per student: their own entries and donations they invited are added together.
  const by={};
  for(const [id,u] of Object.entries(T.users)){const r=by[u.reg||id]||={name:u.name,reg:u.reg,v:0,d:0};r.v+=u.v;r.d+=u.d;if(!id.startsWith('ref:'))r.name=u.name}
  // k lets the site add one anonymous person's two phases together without knowing who it is.
  const all=Object.values(by).map((u,i)=>!hide.has(u.reg)?u:full?{...u,h:true}:{name:'Anonymous',k:'a'+i,v:u.v,d:u.d});
  const rank=k=>all.filter(u=>u[k]).sort((a,b)=>b[k]-a[k]||a.name.localeCompare(b.name)).map(u=>({n:u.name,...(u.k?{k:u.k}:{r:u.reg||''}),...(u.h?{h:true}:{}),m:money(u[k])}));
  const g=Object.entries(T.groups).sort((a,b)=>b[1]-a[1]),max=g[0]?.[1];
  const sum=Object.values(T.users).reduce((s,u)=>s+u.v+u.d,0)+(T.extra||0);
  return {total:Math.floor(sum),vac:rank('v'),area:rank('d'),groups:g.map(([n,a])=>({n:'Body group '+n,m:money(a),w:Math.round(a/max*100)}))};
}
export async function decideDonation(id,ok){
  const hide=await hidden();
  await F.runTransaction(db,async t=>{
    const dr=ref('donations',id),tr=ref('private','totals'),wr=ref('public','wishers');
    const d=(await t.get(dr)).data(),T=(await t.get(tr)).data()||{users:{},groups:{}},W=(await t.get(wr)).data()||{list:[]};
    if(d.status!=='pending')return;
    if(ok){
      // An invited donation counts for that student, in the phase it was sent.
      if(ROSTER[d.ref]){const u=T.users['ref:'+d.ref]||={name:ROSTER[d.ref],reg:d.ref,v:0,d:0};u[d.at<Date.parse('2027-01-04T00:00+05:30')?'v':'d']+=d.amt}
      else T.extra=(T.extra||0)+d.amt;
      if(d.show)t.set(wr,{list:[...W.list,{id,n:d.name}]});
      t.set(tr,T);t.set(ref('public','board'),boardFrom(T,hide));
    }
    t.update(dr,{status:ok?'ok':'rejected'});
  });
}
export async function decide(id,ok){
  const hide=await hidden();
  await F.runTransaction(db,async t=>{
    const er=ref('entries',id),tr=ref('private','totals'),e=(await t.get(er)).data(),T=(await t.get(tr)).data()||{users:{},groups:{}};
    if(e.status!=='pending')return;
    if(ok){
      const u=T.users[e.uid]||={v:0,d:0};u.name=e.name;u.reg=e.reg;u[e.phase]+=e.amt;
      if(e.phase==='d')T.groups[e.group]=(T.groups[e.group]||0)+e.amt;
      t.set(tr,T);
      t.set(ref('public','board'),boardFrom(T,hide));
    }
    t.update(er,{status:ok?'ok':'rejected'});
  });
}

// Admin only: every submission and pledge, for the audit.
export async function allRecords(){
  const get=async n=>(await F.getDocs(F.collection(db,n))).docs.map(d=>({id:d.id,...d.data()}));
  const [entries,donations]=await Promise.all([get('entries'),get('donations')]);
  return {entries,donations};
}

// ---- Admin corrections. Each one is logged with who did it and when. ----
const logged=(t,snap,what)=>t.set(ref('private','log'),{list:[...(snap.data()?.list||[]),{at:Date.now(),by:user.email,what}]});
export const adminLog=async()=>(await F.getDoc(ref('private','log'))).data()?.list||[];

// Put a confirmed or rejected record back to pending, taking confirmed money out of the totals.
export async function undoRecord(kind,id){
  const hide=await hidden();
  await F.runTransaction(db,async t=>{
    const r=ref(kind,id),tr=ref('private','totals'),wr=ref('public','wishers');
    const x=(await t.get(r)).data(),T=(await t.get(tr)).data()||{users:{},groups:{}},W=(await t.get(wr)).data()||{list:[]},L=await t.get(ref('private','log'));
    if(!x||x.status==='pending')throw Error('This record is already pending. Refresh the page.');
    if(x.status==='ok'){
      const bad=()=>{throw Error('The totals do not match this record, so nothing was changed.')};
      const key=kind==='entries'?x.uid:'ref:'+x.ref,phase=kind==='entries'?x.phase:x.at<Date.parse('2027-01-04T00:00+05:30')?'v':'d',u=T.users[key];
      if(u){if(!(u[phase]>=x.amt))bad();u[phase]-=x.amt;if(!u.v&&!u.d)delete T.users[key]}
      else{if(kind==='entries'||!((T.extra||0)>=x.amt))bad();T.extra-=x.amt}
      if(kind==='entries'&&x.phase==='d'){if(!(T.groups[x.group]>=x.amt))bad();T.groups[x.group]-=x.amt;if(!T.groups[x.group])delete T.groups[x.group]}
      if(kind==='donations'&&W.list.some(w=>w.id===id))t.set(wr,{list:W.list.filter(w=>w.id!==id)});
      t.set(tr,T);t.set(ref('public','board'),boardFrom(T,hide));
    }
    t.update(r,{status:'pending'});
    logged(t,L,`Undid ${x.status==='ok'?'confirmation':'rejection'}: Rs. ${money(x.amt)}, ${x.name}${kind==='entries'?' ('+x.reg+')':' (donation)'}`);
  });
}

// Free a number that the wrong account registered.
export async function releaseNumber(reg,confirmOwner){
  const r=ref('regs',reg.replaceAll('/','-')),uid=(await F.getDoc(r)).data()?.uid;
  if(!uid)throw Error('No account has registered '+reg+'.');
  if((await list('uid',uid)).some(e=>e.status!=='rejected'))throw Error('This account still has pending or confirmed submissions. Undo and reject them first.');
  const p=(await F.getDoc(ref('students',uid))).data()||{};
  if(!confirmOwner(p))return false;
  await F.runTransaction(db,async t=>{
    const L=await t.get(ref('private','log'));
    t.delete(r);t.delete(ref('students',uid));
    logged(t,L,`Released ${reg}, was held by ${p.name||'?'} (${p.email||uid})`);
  });
  return true;
}

export async function removeWisher(id){
  await F.runTransaction(db,async t=>{
    const wr=ref('public','wishers'),dr=ref('donations',id);
    const W=(await t.get(wr)).data()||{list:[]},d=await t.get(dr),L=await t.get(ref('private','log'));
    const w=W.list.find(x=>x.id===id);if(!w)return;
    t.set(wr,{list:W.list.filter(x=>x.id!==id)});
    if(d.exists())t.update(dr,{show:false});
    logged(t,L,'Removed well-wisher name: '+w.n);
  });
}

// ---- Expenses. Kept under private/, so only admins can read them. ----
export const expenses=async()=>(await F.getDoc(ref('private','expenses'))).data()?.list||[];
export const receipt=async id=>(await F.getDoc(ref('private','receipt-'+id))).data()?.img;
export async function addExpense(x,img){
  const id=F.doc(F.collection(db,'private')).id,er=ref('private','expenses');
  await F.runTransaction(db,async t=>{
    const all=(await t.get(er)).data()?.list||[];
    if(img)t.set(ref('private','receipt-'+id),{img});
    t.set(er,{list:[...all,{...x,id,receipt:!!img,by:user.email,at:Date.now()}]});
  });
}
export async function deleteExpense(id){
  const er=ref('private','expenses');
  await F.runTransaction(db,async t=>{
    const all=(await t.get(er)).data()?.list||[],L=await t.get(ref('private','log')),x=all.find(e=>e.id===id);
    if(!x)return;
    t.set(er,{list:all.filter(e=>e.id!==id)});t.delete(ref('private','receipt-'+id));
    logged(t,L,`Deleted expense: Rs. ${money(x.amt)}, ${x.what} (${x.date})`);
  });
}

// ---- One-time website feedback. One document per account, which cannot be changed. ----
export const feedbackDone=async()=>(await F.getDoc(ref('feedback',user.uid))).exists();
export const sendFeedback=(stars,text)=>F.setDoc(ref('feedback',user.uid),{email:user.email,stars,text,at:Date.now()});
export const allFeedback=async()=>(await F.getDocs(F.collection(db,'feedback'))).docs.map(d=>d.data());
