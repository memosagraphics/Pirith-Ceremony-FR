// Admin tools on the Approve page, split into tabs. These use the real, unadjusted records.
import * as D from './db.js';
import {ROSTER} from './roster.js';
const STATUS={ok:'Confirmed',pending:'Pending',rejected:'Not approved'};
const PHASE2=Date.parse('2027-01-04T00:00+05:30'),WEEK=7*864e5;
const when=t=>new Date(t).toLocaleString('en-GB',{timeZone:'Asia/Colombo'});
const day=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'Asia/Colombo'});
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Colombo'});
const rs=n=>'Rs. '+n.toLocaleString('en-US');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const total=a=>a.reduce((t,x)=>t+x.amt,0);
// Quote every cell, and stop spreadsheet apps treating typed names as formulas.
const cell=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};

let tab='approve';

export function adminTools(box,{save,mid,redraw}){
  if(!box)return;
  // Opening this page applies any anonymous choices made since the last approval.
  D.syncBoard().catch(console.error);
  const csv=(name,rows)=>save(`pirith-${name}-${today()}.csv`,new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv'}));

  // The approval list built by app.js becomes the first tab.
  const msg=box.querySelector('#msg'),approve=document.createElement('div'),tools=document.createElement('div'),bar=document.createElement('div');
  let n=box.querySelector('h2');
  while(n&&n!==msg){const next=n.nextSibling;approve.append(n);n=next}
  bar.className='tabs';approve.className=tools.className='adm';
  bar.innerHTML=[['approve','Approve','M9 12l2 2 4-4M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z'],['people','People','M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4'],['overdue','Overdue','M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2'],['expenses','Expenses','M6 3h12v18l-3-2-3 2-3-2-3 2ZM9 8h6M9 12h6'],['reports','Reports','M5 21V11M12 21V4M19 21v-7']].map(([k,t,i])=>`<button data-tab="${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${i}"/></svg>${t}</button>`).join('');
  msg.before(bar,approve,tools);

  let cache,dirty=false,query='';
  const records=()=>cache||=D.allRecords().then(({entries,donations})=>[
    ...entries.map(e=>({...e,kind:'entries',label:e.phase=='v'?'Vacation':'Group '+e.group})),
    ...donations.map(d=>({...d,kind:'donations',reg:d.ref,label:'Donation, invited by '+(ROSTER[d.ref]||d.ref||'-')}))
  ].sort((a,b)=>a.at-b.at)).catch(e=>{cache=null;throw e});
  const changed=()=>{cache=null;dirty=true};

  const views={
    async people(){
      const all=await records();
      return [`<input id="ad-q" placeholder="Search a name or number" autocomplete="off" value="${esc(query)}"><div id="ad-hits">${hits(all)}</div>
        <details><summary>Release a wrongly registered number</summary><input id="ad-reg" placeholder="MED/xxx/36, DEN/xxxx or HB/xxx" autocomplete="off"><button class="wide" data-act="release">Release number</button></details>
        <details><summary>Well-wisher names (${D.wishers.length})</summary>${[...D.wishers].reverse().map(w=>`<div class="row"><span>${esc(w.n)}</span><button class="small" data-act="wisher" data-id="${esc(w.id)}">Remove</button></div>`).join('')||'<p class="mut">None yet.</p>'}</details>`];
    },
    async overdue(){
      const late=(await records()).filter(r=>r.kind=='donations'&&r.status=='pending'&&Date.now()>r.at+WEEK),by={};
      for(const r of late)(by[r.ref]||=[]).push(r);
      return [Object.entries(by).map(([reg,a])=>{
        const who=ROSTER[reg]||reg;
        const text=`Hi ${who}, a reminder about the Pirith ceremony fund. These pledges made through you are past one week:\n${a.map(r=>`- ${r.name}: ${rs(r.amt)} (pledged ${day(r.at)})`).join('\n')}\nPlease collect and hand over, or let me know if a pledge was cancelled. Thank you!`;
        return `<div class="card pad gap"><b>${esc(who)}</b><p class="mut">${esc(reg)}</p>${a.map(r=>`<p>${esc(r.name)}: <b>${rs(r.amt)}</b> <span class="mut">due ${day(r.at+WEEK)}</span></p>`).join('')}<div class="actions"><button class="go" data-act="copy" data-text="${esc(text)}">Copy reminder</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">WhatsApp</a></div></div>`;
      }).join('')||'<div class="card pad center"><p>No overdue pledges.</p></div>'];
    },
    async expenses(){
      const list=(await D.expenses()).sort((a,b)=>b.date.localeCompare(a.date)||b.at-a.at);
      return [`<div class="card pad gap stat-hero"><p class="mut">Total spent</p><div class="big">${rs(total(list))}</div>
        <details><summary>Add an expense</summary><label>Date<input id="ad-date" type="date" value="${today()}"></label><label>What was it for?<input id="ad-what" maxlength="120"></label><label>Amount (Rs.)<input id="ad-amt" type="number" min="1" inputmode="numeric"></label><label>Receipt photo (optional)<input id="ad-file" type="file" accept="image/*"></label><button class="go wide" data-act="add">Save expense</button></details></div>
        ${list.map(x=>`<div class="card pad line"><div class="row"><span>${esc(x.what)}<br><small class="mut">${esc(x.date)} · ${esc(x.by)}</small></span><b>${rs(x.amt)}</b></div><div class="actions">${x.receipt?`<button class="small" data-act="receipt" data-id="${esc(x.id)}">Show receipt</button>`:''}<button class="small" data-act="delete" data-id="${esc(x.id)}">Delete</button></div></div>`).join('')}
        ${list.length?'<button class="wide" data-act="csvx">Download expenses (CSV)</button>':''}`,list];
    },
    async reports(){
      const [all,ex,log,fb]=await Promise.all([records(),D.expenses(),D.adminLog(),D.allFeedback().catch(()=>null)]);
      const rated=(fb||[]).filter(f=>f.stars).sort((a,b)=>b.at-a.at),avg=rated.length?(rated.reduce((t,f)=>t+f.stars,0)/rated.length).toFixed(1):'-';
      const ok=all.filter(r=>r.status=='ok'),got=total(ok),spent=total(ex);
      return [`<div class="card pad gap stat-hero"><p class="mut">Real confirmed total (admins only)</p><div class="big">${rs(got)}</div><div class="tally"><div><span>Still pending</span><b>${rs(total(all.filter(r=>r.status=='pending')))}</b></div><div><span>Spent</span><b>${rs(spent)}</b></div></div><p>Left after expenses: <b>${rs(got-spent)}</b></p></div>
        <p class="group">Downloads</p>${[['csv','All records'],['students','Collected by student'],['groups','Collected by body group']].map(([a,t])=>`<button class="dl" data-act="${a}"><span>${t}<small>CSV file</small></span><i aria-hidden="true">↓</i></button>`).join('')}
        <details><summary>Website feedback (${rated.length}, average ${avg} ★)</summary>${fb?rated.map(f=>`<div class="card pad line"><p><b>${'★'.repeat(f.stars)}</b> <span class="mut">${esc(f.email)}</span></p>${f.text?`<p>${esc(f.text)}</p>`:''}</div>`).join('')||'<p class="mut">No ratings yet.</p>':'<p class="mut">Publish the latest Firestore rules to collect feedback.</p>'}</details>
        <details><summary>Change history (${log.length})</summary>${[...log].reverse().slice(0,30).map(l=>`<div class="card pad line"><p>${esc(l.what)}</p><p class="mut">${when(l.at)} · ${esc(l.by)}</p></div>`).join('')||'<p class="mut">No changes yet.</p>'}${log.length?'<button class="wide" data-act="csvlog">Download history (CSV)</button>':''}</details>`,log];
    }
  };

  // With no search text, show the latest decisions, which are the ones most likely to need an undo.
  function hits(all){
    const q=query.trim().toLowerCase();
    const found=all.filter(r=>q?[r.name,r.reg,ROSTER[r.reg]].some(v=>String(v||'').toLowerCase().includes(q)):r.status!='pending').reverse();
    const sum=q&&found.length?`<p>Confirmed in these results: <b>${rs(total(found.filter(r=>r.status=='ok')))}</b></p>`:'';
    return (q?sum:'<p class="mut">Latest decisions</p>')+(found.slice(0,q?50:5).map(r=>`<div class="card pad line"><div class="row"><span>${esc(r.name)}<br><small class="mut">${esc(r.label)}${r.kind=='entries'?' · '+esc(r.reg):''} · ${day(r.at)}</small></span><b>${rs(r.amt)}</b></div><div class="actions"><b class="tag ${esc(r.status)}">${STATUS[r.status]||esc(r.status)}</b>${r.status=='pending'?'':`<button class="small" data-act="undo" data-kind="${r.kind}" data-id="${esc(r.id)}">Undo</button>`}</div></div>`).join('')||'<p class="mut">Nothing found.</p>');
  }

  let data,turn=0;
  async function show(){
    const my=++turn;
    bar.querySelectorAll('button').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab==tab));
    approve.hidden=tab!='approve';tools.hidden=tab=='approve';
    // Restart the fade each time a tab opens.
    for(const x of [approve,tools]){x.classList.remove('adm');void x.offsetWidth;x.classList.add('adm')}
    if(tab=='approve')return;
    tools.innerHTML='<div class="spin"></div>';
    try{
      const [html,extra]=await views[tab]();
      if(my!=turn)return;
      tools.innerHTML=html;data=extra;
    }catch(x){console.error(x);if(my==turn)tools.textContent='Could not load: '+x.message}
  }

  const actions={
    async undo(b){
      if(!confirm('Move this record back to pending? Confirmed money will be taken out of the totals.'))return;
      await D.undoRecord(b.dataset.kind,b.dataset.id);changed();await show();
      return 'Done. It is waiting in the Approve tab again.';
    },
    async release(){
      const reg=mid(tools.querySelector('#ad-reg').value);
      if(!ROSTER[reg])throw Error('Enter a number from the batch list.');
      if(!await D.releaseNumber(reg,p=>confirm(`Release ${reg}? It is held by ${p.name||'?'} (${p.email||'no email'}).`)))return;
      changed();await show();
      return reg+' is free to register again.';
    },
    async wisher(b){
      if(!confirm('Remove this name from Well-wishers?'))return;
      await D.removeWisher(b.dataset.id);cache=null;b.parentElement.remove();
      return 'Name removed.';
    },
    async copy(b){await navigator.clipboard.writeText(b.dataset.text);return 'Reminder copied.'},
    async add(){
      const v=i=>tools.querySelector(i).value.trim(),x={date:v('#ad-date'),what:v('#ad-what'),amt:Math.floor(+v('#ad-amt'))},f=tools.querySelector('#ad-file').files[0];
      if(!x.date||!x.what||!(x.amt>0))throw Error('Add the date, description and amount.');
      let img='';
      if(f){
        const i=await createImageBitmap(f),c=document.createElement('canvas');
        // Shrink until the photo fits comfortably in one database record.
        for(let max=1200;!img||img.length>390000;max*=.8){
          const z=Math.min(1,max/Math.max(i.width,i.height));
          c.width=i.width*z;c.height=i.height*z;c.getContext('2d').drawImage(i,0,0,c.width,c.height);
          img=c.toDataURL('image/jpeg',.7);
        }
      }
      await D.addExpense(x,img);await show();
      return 'Expense saved.';
    },
    async delete(b){
      if(!confirm('Delete this expense and its receipt?'))return;
      await D.deleteExpense(b.dataset.id);await show();
      return 'Expense deleted.';
    },
    async receipt(b){
      const i=new Image();i.className='proof';i.src=await D.receipt(b.dataset.id);b.replaceWith(i);
    },
    csvx(){csv('expenses',[['Date','Description','Amount','Added by','Added at','Has receipt'],...data.map(x=>[x.date,x.what,x.amt,x.by,when(x.at),x.receipt?'Yes':'No'])])},
    csvlog(){csv('history',[['Date','Admin','Change'],...data.map(l=>[when(l.at),l.by,l.what])])},
    async csv(){
      csv('records',[['Date','Type','Name','Number','Amount','Phase / invited by','Status'],...(await records()).map(r=>[when(r.at),r.kind=='entries'?'Student submission':'Donation pledge',r.name,r.reg,r.amt,r.label,STATUS[r.status]||r.status])]);
    },
    async students(){
      const by={};
      for(const r of await records()){
        if(r.status!='ok')continue;
        const key=ROSTER[r.reg]?r.reg:r.kind=='entries'?r.reg:'';
        const s=by[key]||={name:ROSTER[key]||(key?r.name:'No inviter'),v:0,d:0,inv:0};
        if(r.kind=='entries'){s.name=r.name;s[r.phase]+=r.amt}
        else{s[r.at<PHASE2?'v':'d']+=r.amt;s.inv+=r.amt}
      }
      csv('by-student',[['Number','Name','Vacation','Area visits','Of which from invited donations','Total'],...Object.entries(by).sort(([,a],[,b])=>b.v+b.d-a.v-a.d).map(([k,s])=>[k,s.name,s.v,s.d,s.inv,s.v+s.d])]);
    },
    async groups(){
      const a=(await records()).filter(r=>r.status=='ok'&&r.kind=='entries'&&r.phase=='d');
      csv('by-group',[['Body group','Confirmed amount','Submissions'],...[...Array(18)].map((_,i)=>{const g=a.filter(r=>r.group==i+1);return [i+1,total(g),g.length]})]);
    }
  };

  // Handled here, so app.js does not also treat these buttons as its own.
  const click=async e=>{
    const b=e.target.closest('button');
    if(!b)return;
    e.stopPropagation();
    if(b.dataset.tab){
      tab=b.dataset.tab;msg.textContent='';
      // Rebuild the approval list if a correction changed it.
      if(tab=='approve'&&dirty)return redraw();
      return show();
    }
    b.disabled=true;msg.textContent='';
    try{msg.textContent=await actions[b.dataset.act](b)||''}
    catch(x){console.error(x);msg.textContent=x.message}
    b.disabled=false;
  };
  bar.onclick=click;tools.onclick=click;
  tools.addEventListener('input',async e=>{
    if(e.target.id!='ad-q')return;
    query=e.target.value;
    const all=await records();tools.querySelector('#ad-hits').innerHTML=hits(all);
  });
  // #msg floats over the page; let a tap dismiss it.
  msg.onclick=()=>msg.textContent='';
  show();
}
