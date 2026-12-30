// Audit tools on the Approve page. These use the real, unadjusted records.
import * as D from './db.js';
import {ROSTER} from './roster.js';
const STATUS={ok:'Confirmed',pending:'Pending',rejected:'Not approved'};
const when=t=>new Date(t).toLocaleString('en-GB',{timeZone:'Asia/Colombo'});
// Quote every cell, and stop spreadsheet apps treating typed names as formulas.
const cell=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
export async function adminTools(box,save){
  if(!box)return;
  const card=document.createElement('div');card.className='card pad gap';card.textContent='Loading audit records…';
  box.querySelector('h2').before(card);
  try{
    const {entries,donations}=await D.allRecords();
    const rows=[...entries.map(e=>({at:e.at,type:'Student submission',name:e.name,reg:e.reg,amt:e.amt,phase:e.phase=='v'?'Vacation':'Group '+e.group,status:e.status})),
      ...donations.map(d=>({at:d.at,type:'Donation pledge',name:d.name,reg:d.ref,amt:d.amt,phase:'Invited by '+(ROSTER[d.ref]||d.ref||'-'),status:d.status}))].sort((a,b)=>a.at-b.at);
    const sum=s=>rows.filter(r=>r.status==s).reduce((t,r)=>t+r.amt,0),rs=n=>'Rs. '+n.toLocaleString('en-US');
    card.innerHTML=`<p class="mut">Real confirmed total (admins only)</p><div class="big">${rs(sum('ok'))}</div><p>Still pending: ${rs(sum('pending'))}</p><button class="go wide">Download all records (CSV)</button>`;
    card.querySelector('button').onclick=()=>{
      const csv=[['Date','Type','Name','Number','Amount','Phase / invited by','Status'],...rows.map(r=>[when(r.at),r.type,r.name,r.reg,r.amt,r.phase,STATUS[r.status]||r.status])].map(r=>r.map(cell).join(',')).join('\r\n');
      save('pirith-records-'+new Date().toISOString().slice(0,10)+'.csv',new Blob(['\ufeff'+csv],{type:'text/csv'}));
    };
  }catch(x){console.error(x);card.textContent='Could not load the records: '+x.message}
}
