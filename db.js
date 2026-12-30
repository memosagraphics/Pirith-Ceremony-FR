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
export async function register(reg,name){
  const key=reg.replaceAll('/','-'),p={reg,regKey:key,name,email:user.email},b=F.writeBatch(db);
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
function boardFrom(T){
  // One row per student: their own entries and donations they invited are added together.
  const rank=k=>{const by={};for(const [id,u] of Object.entries(T.users)){const r=by[u.reg||id]||={name:u.name,reg:u.reg,v:0,d:0};r.v+=u.v;r.d+=u.d;if(!id.startsWith('ref:'))r.name=u.name}
    return Object.values(by).filter(u=>u[k]).sort((a,b)=>b[k]-a[k]||a.name.localeCompare(b.name)).map(u=>({n:u.name,r:u.reg||'',m:money(u[k])}))};
  const g=Object.entries(T.groups).sort((a,b)=>b[1]-a[1]),max=g[0]?.[1];
  const sum=Object.values(T.users).reduce((s,u)=>s+u.v+u.d,0)+(T.extra||0);
  return {total:Math.floor(sum),vac:rank('v'),area:rank('d'),groups:g.map(([n,a])=>({n:'Body group '+n,m:money(a),w:Math.round(a/max*100)}))};
}
export async function decideDonation(id,ok){
  await F.runTransaction(db,async t=>{
    const dr=ref('donations',id),tr=ref('private','totals'),wr=ref('public','wishers');
    const d=(await t.get(dr)).data(),T=(await t.get(tr)).data()||{users:{},groups:{}},W=(await t.get(wr)).data()||{list:[]};
    if(d.status!=='pending')return;
    if(ok){
      // An invited donation counts for that student, in the phase it was sent.
      if(ROSTER[d.ref]){const u=T.users['ref:'+d.ref]||={name:ROSTER[d.ref],reg:d.ref,v:0,d:0};u[d.at<Date.parse('2027-01-05T00:00+05:30')?'v':'d']+=d.amt}
      else T.extra=(T.extra||0)+d.amt;
      if(d.show)t.set(wr,{list:[...W.list,{id,n:d.name}]});
      t.set(tr,T);t.set(ref('public','board'),boardFrom(T));
    }
    t.update(dr,{status:ok?'ok':'rejected'});
  });
}
export async function decide(id,ok){
  await F.runTransaction(db,async t=>{
    const er=ref('entries',id),tr=ref('private','totals'),e=(await t.get(er)).data(),T=(await t.get(tr)).data()||{users:{},groups:{}};
    if(e.status!=='pending')return;
    if(ok){
      const u=T.users[e.uid]||={v:0,d:0};u.name=e.name;u.reg=e.reg;u[e.phase]+=e.amt;
      if(e.phase==='d')T.groups[e.group]=(T.groups[e.group]||0)+e.amt;
      t.set(tr,T);
      t.set(ref('public','board'),boardFrom(T));
    }
    t.update(er,{status:ok?'ok':'rejected'});
  });
}

// Admin only: every submission and pledge, for the audit.
export async function allRecords(){
  const get=async n=>(await F.getDocs(F.collection(db,n))).docs.map(d=>d.data());
  const [entries,donations]=await Promise.all([get('entries'),get('donations')]);
  return {entries,donations};
}
