import {firebaseConfig,ADMIN_EMAIL} from './config.js';
export const ready=!firebaseConfig.apiKey.startsWith('PASTE');
let F,A,db,auth;export let user=null,profile=null,authReady=false;
let signedIn;
const V='https://www.gstatic.com/firebasejs/10.14.1/firebase-';
export async function init(changed){
  if(!ready)return;
  const [app,a,f]=await Promise.all(['app','auth','firestore'].map(n=>import(V+n+'.js')));
  A=a;F=f;const x=app.initializeApp(firebaseConfig);auth=A.getAuth(x);db=F.getFirestore(x);
  F.onSnapshot(F.doc(db,'public','board'),d=>changed(d.data()),console.error);
  A.onAuthStateChanged(auth,async u=>{
    // Load the profile first, so the page never shows a half signed-in state.
    let p=null;try{if(u)p=(await F.getDoc(F.doc(db,'students',u.uid))).data()||null}catch(e){console.error(e)}
    user=u;profile=p;authReady=true;if(u)signedIn?.();changed();
  });
}
export const isAdmin=()=>user?.email===ADMIN_EMAIL;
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
  fetch('https://ntfy.sh/pcfr-approvals-88e41c00cd41?title=Pirith+Fund&click=https%3A%2F%2Fpcfr.online%2F%23admin',{method:'POST',body:'New request waiting for approval',keepalive:true}).catch(()=>{});
}
const money=n=>Math.floor(n).toLocaleString('en-US');
// Admin only. Leaderboards show exact confirmed amounts.
export async function decide(id,ok){
  await F.runTransaction(db,async t=>{
    const er=ref('entries',id),tr=ref('private','totals'),e=(await t.get(er)).data(),T=(await t.get(tr)).data()||{users:{},groups:{}};
    if(e.status!=='pending')return;
    if(ok){
      const u=T.users[e.uid]||={v:0,d:0};u.name=e.name;u.reg=e.reg;u[e.phase]+=e.amt;
      if(e.phase==='d')T.groups[e.group]=(T.groups[e.group]||0)+e.amt;
      const rank=k=>Object.values(T.users).filter(u=>u[k]).sort((a,b)=>b[k]-a[k]||a.name.localeCompare(b.name)).map(u=>({n:u.name,r:u.reg,m:money(u[k])}));
      const g=Object.entries(T.groups).sort((a,b)=>b[1]-a[1]),max=g[0]?.[1];
      const sum=Object.values(T.users).reduce((s,u)=>s+u.v+u.d,0);
      t.set(tr,T);
      t.set(ref('public','board'),{total:Math.floor(sum/1000)*1000,vac:rank('v'),area:rank('d'),groups:g.map(([n,a])=>({n:'Body group '+n,m:money(a),w:Math.round(a/max*100)}))});
    }
    t.update(er,{status:ok?'ok':'rejected'});
  });
}
