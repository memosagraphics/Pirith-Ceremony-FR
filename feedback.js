// One-time rating popup for signed-in students: once per Google account.
import * as D from './db.js';
let busy=false;
const PAGES=['','#home','#leaders','#students','#groups'];
export async function askFeedback(translate,afterSubmit){
  const user=D.user;
  if(!user||busy)return;
  const key='pf-fb-'+user.uid;
  try{if(localStorage.getItem(key))return}catch{}
  busy=true;
  try{
    if(await D.feedbackDone()){try{localStorage.setItem(key,'1')}catch{}return}
    await new Promise(r=>setTimeout(r,afterSubmit?1500:2500));
    // Do not interrupt if they have moved on to a form, or signed out.
    if(D.user!==user||(!afterSubmit&&!PAGES.includes(location.hash)))return;
    try{localStorage.setItem(key,'1')}catch{}
    show(translate);
  }catch(e){console.warn('Feedback is not available',e.code||e)}
  finally{busy=false}
}
function show(translate){
  const box=document.createElement('div');let stars=0;
  box.id='fb';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');
  box.innerHTML=`<div class="card pad center"><h3>How do you like this website?</h3><p class="mut">Tap a star to rate it.</p><div class="stars">${[1,2,3,4,5].map(n=>`<button data-star="${n}" aria-label="${n} of 5">★</button>`).join('')}</div><textarea maxlength="600" rows="3" placeholder="Tell us what to improve (optional)"></textarea><button class="go wide" id="fbsend" disabled>Send feedback</button><button class="skip">No thanks</button></div>`;
  document.body.append(box);translate();
  box.onclick=async e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.star){
      stars=+b.dataset.star;
      box.querySelectorAll('[data-star]').forEach(x=>x.classList.toggle('on',+x.dataset.star<=stars));
      box.querySelector('#fbsend').disabled=false;
      return;
    }
    if(b.className=='skip'){box.remove();D.sendFeedback(0,'').catch(console.warn);return}
    b.disabled=true;
    try{
      await D.sendFeedback(stars,box.querySelector('textarea').value.trim());
      box.firstChild.innerHTML='<h3>Thank you 🙏</h3>';translate();setTimeout(()=>box.remove(),1500);
    }catch(x){console.error(x);box.remove()}
  };
}
