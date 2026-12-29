// Public donation pledges: no sign-in. The donor hands the money to the student who invited
// them within a week, and the organiser confirms once it has been received.
import * as D from './db.js';
import {ROSTER} from './roster.js';
import {qrCanvas} from './qr.js';
const due=at=>new Date(at+7*864e5).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Colombo'});
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),$=i=>document.getElementById(i);
const mine=()=>{try{return JSON.parse(localStorage.getItem('pf-don'))||[]}catch{return []}};
const keep=a=>{try{localStorage.setItem('pf-don',JSON.stringify(a.slice(-10)))}catch{}};
let card=null,ref='',poster=null,mineRef='';
// A student's own link carries ?ref=MED-181-36, so the donor has nothing to pick.
const linked=()=>{const k=(new URLSearchParams(location.search).get('ref')||'').replaceAll('-','/');return ROSTER[k]?k:''};
const linkFor=k=>location.origin+location.pathname+'?ref='+k.replaceAll('/','-')+'#donate';
export const donatePage=()=>{const by=ref=linked();return `<div class="intro"><div class="lotus">🙏</div><h2>Donate</h2><p>Anyone can support our Pirith ceremony.</p><span>No sign-in needed</span></div>
<div class="card pad gap"><h3>How it works</h3><p>1. Fill in this form.<br>2. Hand over the money, or bank transfer it, to the student who invited you <b>within one week</b>.</p></div>
<div class="card pad gap"><h3>Your donation</h3><label>Your name<input id="dname" maxlength="60" autocomplete="name"></label><label class="tick"><input id="dshow" type="checkbox" checked> Show my name in Well-wishers</label><label>Amount (Rs.)<input id="damt" type="number" min="1" inputmode="numeric"></label>
${by?`<div id="dby" class="row"><span>Invited by <b>${esc(ROSTER[by])}</b></span><button id="dchange">Change</button></div><br>`:''}<div id="dask"${by?' hidden':''}><label>Who invited you?<input id="dfind" placeholder="Type a name or number" autocomplete="off"></label><div id="dhits"></div></div>
<button class="go wide" id="dsend">Confirm my donation</button></div>
<div id="dcard"></div><h2>Well-wishers 🙏</h2><div id="wish"></div>`};
export function showWishers(){const box=$('wish');if(!box)return;
  const ok=D.wishers,have=new Set(ok.map(w=>w.id)),waiting=mine().filter(x=>x.show&&!have.has(x.id));
  const row=(n,tag)=>`<div class="row"><span>${esc(n)}</span>${tag}</div>`;
  box.innerHTML=waiting.map(x=>row(x.name,'<b class="tag">Pledged</b>')).join('')+[...ok].reverse().map(w=>row(w.n,'')).join('')||'<div class="card pad center"><p>Be the first well-wisher.</p></div>';
}
// Drop this phone's "Verifying" entries once the organiser has decided.
export async function refreshMine(){if(!D.authReady)return;const left=[];
  for(const x of mine()){const s=await D.donationStatus(x.id).catch(()=>'pending');if(s==='pending'||s==null)left.push(x)}
  keep(left);showWishers();
}
export function donateInput(t){
  if(t.id=='ifq')findMe(t.value);
  if(t.id=='dfind'){ref='';const q=t.value.trim().toLowerCase();
    $('dhits').innerHTML=q.length<2?'':Object.entries(ROSTER).filter(([k,n])=>(k+' '+n).toLowerCase().includes(q)).slice(0,5).map(([k,n])=>`<button class="hit" data-ref="${k}">${esc(n)}<small>${k}</small></button>`).join('')||'<p class="mut">No match. Check the spelling.</p>'}
}
export function pick(k){ref=k;$('dfind').value=ROSTER[k]+' ('+k+')';$('dhits').innerHTML=''}
function thankCard(name,amt,to,by){const c=document.createElement('canvas');c.width=1080;c.height=1350;const x=c.getContext('2d');
  x.fillStyle='#2a1605';x.fillRect(0,0,1080,1350);x.strokeStyle='#ffc24d';x.lineWidth=6;x.strokeRect(40,40,1000,1270);x.textAlign='center';
  [['🙏',260,120,'#ffc24d'],['Thank you',440,100,'#ffc24d'],[name,580,70,'#fff3dc'],['for your generous support of',690,44,'#dcc097'],['Rs. '+amt.toLocaleString('en-US'),840,120,'#ffc24d'],['Pirith Ceremony Fund',960,56,'#fff3dc'],['Please hand over or bank transfer to',1070,36,'#dcc097'],[to,1125,44,'#ffc24d'],['by '+by,1180,36,'#fff3dc'],['36th Batch, FMS, USJ',1245,32,'#dcc097'],['A note of appreciation, not a payment receipt',1290,26,'#dcc097']]
  .forEach(([t,y,s,col])=>{x.fillStyle=col;x.font=`bold ${s}px sans-serif`;x.fillText(t,540,y,940)});return c}
export async function send(){
  const name=$('dname').value.trim(),show=$('dshow').checked,amt=Math.floor(+$('damt').value),by=$('dask').hidden?linked():ref;
  if(!name)throw Error('Enter your name.');
  if(!(amt>0)||amt>1000000)throw Error('Enter the amount.');
  if(!ROSTER[by])throw Error('Choose who invited you from the list.');
  if(!D.authReady)throw Error('Still connecting. Please try again in a few seconds.');
  const id=await D.donate({name,show,amt,ref:by}),to=ROSTER[by],date=due(Date.now());
  keep([...mine(),{id,name,show}]);
  card=thankCard(name,amt,to,date);
  for(const i of ['dname','damt','dfind'])$(i).value='';
  ref=$('dask').hidden?by:'';
  $('dcard').innerHTML=`<div class="card pad center gap thanks"><h3>Thank you, ${esc(name)}!</h3><p>Please hand over or bank transfer <b>Rs. ${amt.toLocaleString('en-US')}</b> to <b>${esc(to)}</b> by <b>${date}</b>.</p><button class="go wide" id="dsave">Save my thank-you card</button></div>`;
  card.className='proof';$('dcard').firstChild.prepend(card);showWishers();$('dcard').scrollIntoView({behavior:'smooth'});
}
export function changeInviter(){ref='';$('dby').remove();$('dask').hidden=false}
export const invitePage=()=>`<div class="intro"><div class="lotus">🔗</div><h2>My donation link</h2><p>Donations through your link count for you once approved.</p></div>
<div class="card pad gap" id="ifind"${D.profile?' hidden':''}><label>Find your name<input id="ifq" placeholder="Type a name or number" autocomplete="off"></label><div id="ihits"></div></div><div id="iout"></div>`;
export function showLink(k){
  if(!ROSTER[k])return;mineRef=k;const url=linkFor(k),name=(D.profile?.reg===k&&D.profile.name)||ROSTER[k];
  poster=document.createElement('canvas');poster.width=900;poster.height=1200;const x=poster.getContext('2d');
  x.fillStyle='#2a1605';x.fillRect(0,0,900,1200);x.textAlign='center';
  const q=qrCanvas(url,640);x.drawImage(q,(900-q.width)/2,250);
  [['Pirith Ceremony Fund',110,60,'#ffc24d'],['Scan to donate',180,42,'#fff3dc'],['Invited by',970,34,'#dcc097'],[name,1030,44,'#fff3dc'],['36th Batch, FMS, USJ',1130,34,'#dcc097']]
  .forEach(([t,y,s,c])=>{x.fillStyle=c;x.font=`bold ${s}px sans-serif`;x.fillText(t,450,y,820)});
  poster.className='proof';
  $('iout').innerHTML=`<div class="card pad gap center"><p class="url">${esc(url)}</p><button class="go wide" id="ishare">Share my link</button><div class="actions"><button id="icopy">Copy link</button><button id="isave">Save QR image</button></div></div>`;
  $('iout').firstChild.prepend(poster);$('ifind').hidden=true;
}
export async function linkAction(b,save){
  const url=linkFor(mineRef);
  if(b.id=='isave')return poster.toBlob(x=>save('my-donation-qr.png',x));
  if(b.id=='ishare'&&navigator.share)return navigator.share({title:'Pirith Ceremony Fund',text:'Support our Pirith ceremony through my link:',url}).catch(()=>{});
  await navigator.clipboard.writeText(url);b.textContent='Copied ✓';
}
export function findMe(q){q=q.trim().toLowerCase();
  $('ihits').innerHTML=q.length<2?'':Object.entries(ROSTER).filter(([k,n])=>(k+' '+n).toLowerCase().includes(q)).slice(0,5).map(([k,n])=>`<button class="hit" data-me="${k}">${esc(n)}<small>${k}</small></button>`).join('')||'<p class="mut">No match. Check the spelling.</p>'}
export const saveCard=save=>card.toBlob(b=>save('thank-you.png',b));
