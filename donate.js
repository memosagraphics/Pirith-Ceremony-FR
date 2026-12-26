// Public donations: no sign-in. Names appear only after the organiser approves the slip.
import * as D from './db.js';
import {ROSTER} from './roster.js';
import {qrCanvas} from './qr.js';
const BANK={bank:'HNB (Hatton National Bank)',name:'Chamidu Wijayarathna',no:'061020463985'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),$=i=>document.getElementById(i);
const mine=()=>{try{return JSON.parse(localStorage.getItem('pf-don'))||[]}catch{return []}};
const keep=a=>{try{localStorage.setItem('pf-don',JSON.stringify(a.slice(-10)))}catch{}};
let card=null,ref='',poster=null,mineRef='';
// A student's own link carries ?ref=MED-181-36, so the donor has nothing to pick.
const linked=()=>{const k=(new URLSearchParams(location.search).get('ref')||'').replaceAll('-','/');return ROSTER[k]?k:''};
const linkFor=k=>location.origin+location.pathname+'?ref='+k.replaceAll('/','-')+'#donate';
export const donatePage=()=>{const by=ref=linked();return `<div class="intro"><div class="lotus">🙏</div><h2>Donate</h2><p>Anyone can support our Pirith ceremony.</p><span>No sign-in needed</span></div>
<div class="card pad gap"><h3>1. Transfer to this account</h3><p class="mut">${BANK.bank}</p><div class="acc">${BANK.no}</div><div class="holder"><b>${BANK.name}</b><small>Treasurer, 36th Batch, FMS, USJ</small></div><button class="wide" id="copy">Copy account number</button></div>
<div class="card pad gap"><h3>2. Send us your slip</h3><label>Your name<input id="dname" maxlength="60" autocomplete="name"></label><label class="tick"><input id="dshow" type="checkbox" checked> Show my name in Well-wishers</label><label>Amount (Rs.)<input id="damt" type="number" min="1" inputmode="numeric"></label>
${by?`<div id="dby" class="row"><span>Invited by <b>${esc(ROSTER[by])}</b></span><button id="dchange">Change</button></div><br>`:''}<div id="dask"${by?' hidden':''}><label>Did someone from the faculty invite you?<select id="dinv"><option value="">No</option><option value="y">Yes</option></select></label><div id="dwho" hidden><label>Who invited you?<input id="dfind" placeholder="Type a name or number" autocomplete="off"></label><div id="dhits"></div></div></div>
<label>Photo or screenshot of the slip<input id="dfile" type="file" accept="image/*"></label><button class="go wide" id="dsend">Submit slip</button></div>
<div id="dcard"></div><h2>Well-wishers 🙏</h2><div id="wish"></div><br><a class="row promo" href="#invite"><div><b>36th Batch student?</b><small>Get your own donation link and QR code</small></div><span>→</span></a>`};
export function showWishers(){const box=$('wish');if(!box)return;
  const ok=D.wishers,have=new Set(ok.map(w=>w.id)),waiting=mine().filter(x=>x.show&&!have.has(x.id));
  const row=(n,tag)=>`<div class="row"><span>${esc(n)}</span>${tag}</div>`;
  box.innerHTML=waiting.map(x=>row(x.name,'<b class="tag">Verifying</b>')).join('')+[...ok].reverse().map(w=>row(w.n,'')).join('')||'<div class="card pad center"><p>Be the first well-wisher.</p></div>';
}
// Drop this phone's "Verifying" entries once the organiser has decided.
export async function refreshMine(){if(!D.authReady)return;const left=[];
  for(const x of mine()){const s=await D.donationStatus(x.id).catch(()=>'pending');if(s==='pending'||s==null)left.push(x)}
  keep(left);showWishers();
}
export function donateInput(t){
  if(t.id=='ifq')findMe(t.value);
  if(t.id=='dinv'){$('dwho').hidden=!t.value;ref=''}
  if(t.id=='dfind'){ref='';const q=t.value.trim().toLowerCase();
    $('dhits').innerHTML=q.length<2?'':Object.entries(ROSTER).filter(([k,n])=>(k+' '+n).toLowerCase().includes(q)).slice(0,5).map(([k,n])=>`<button class="hit" data-ref="${k}">${esc(n)}<small>${k}</small></button>`).join('')||'<p class="mut">No match. Check the spelling.</p>'}
}
export function pick(k){ref=k;$('dfind').value=ROSTER[k]+' ('+k+')';$('dhits').innerHTML=''}
export const copy=async b=>{await navigator.clipboard.writeText(BANK.no);b.textContent='Copied ✓'};
async function shrink(f){
  const img=await createImageBitmap(f).catch(()=>{throw Error('Please choose a photo or screenshot of the slip.')}),c=document.createElement('canvas');
  for(const size of [1200,900,700]){const z=Math.min(1,size/Math.max(img.width,img.height));c.width=img.width*z;c.height=img.height*z;c.getContext('2d').drawImage(img,0,0,c.width,c.height);const u=c.toDataURL('image/jpeg',.65);if(u.length<390000)return u}
  return c.toDataURL('image/jpeg',.4);
}
function thankCard(name,amt){const c=document.createElement('canvas');c.width=1080;c.height=1350;const x=c.getContext('2d');
  x.fillStyle='#2a1605';x.fillRect(0,0,1080,1350);x.strokeStyle='#ffc24d';x.lineWidth=6;x.strokeRect(40,40,1000,1270);x.textAlign='center';
  [['🙏',260,120,'#ffc24d'],['Thank you',440,100,'#ffc24d'],[name,580,70,'#fff3dc'],['for your generous support of',690,44,'#dcc097'],['Rs. '+amt.toLocaleString('en-US'),840,120,'#ffc24d'],['Pirith Ceremony Fund',990,56,'#fff3dc'],['36th Batch, FMS, USJ',1070,44,'#dcc097'],['A note of appreciation, not a payment receipt',1240,30,'#dcc097']]
  .forEach(([t,y,s,col])=>{x.fillStyle=col;x.font=`bold ${s}px sans-serif`;x.fillText(t,540,y,940)});return c}
export async function send(){
  const name=$('dname').value.trim(),show=$('dshow').checked,amt=Math.floor(+$('damt').value),f=$('dfile').files[0],invited=!$('dask').hidden&&$('dinv').value,by=$('dask').hidden?linked():ref;
  if(show&&!name)throw Error('Enter your name, or untick "Show my name".');
  if(!(amt>0)||amt>1000000||!f)throw Error('Add the amount and the slip photo.');
  if(invited&&!ref)throw Error('Pick who invited you from the list, or choose No.');
  if(!D.authReady)throw Error('Still connecting. Please try again in a few seconds.');
  const id=await D.donate({name:name||'A well-wisher',show,amt,ref:invited?ref:$('dask').hidden?by:''},await shrink(f));
  keep([...mine(),{id,name:name||'A well-wisher',show}]);
  card=thankCard(name||'Dear well-wisher',amt);
  for(const i of ['dname','damt','dfile','dfind'])$(i).value='';
  $('dinv').value='';$('dwho').hidden=true;ref=$('dask').hidden?by:'';
  $('dcard').innerHTML='<div class="card pad center gap thanks"><h3>Slip received. Thank you!</h3><p>We will check it with the bank.</p><button class="go wide" id="dsave">Save my thank-you card</button></div>';
  card.className='proof';$('dcard').firstChild.prepend(card);showWishers();$('dcard').scrollIntoView({behavior:'smooth'});
}
export function changeInviter(){ref='';$('dby').remove();$('dask').hidden=false}
export const invitePage=()=>`<h2>My donation link</h2><p>Anyone who donates through your link is counted to your account once approved.</p>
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
