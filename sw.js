// GitHub Pages lets browsers reuse files for 10 minutes. This asks the server whether
// the page, scripts and styles have changed, so a refresh always gets the latest version.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin||r.destination==='image')return;
  e.respondWith(fetch(r.url,{cache:'no-cache',credentials:'same-origin'}));
});
