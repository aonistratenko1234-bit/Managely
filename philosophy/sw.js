const scope=self.registration.scope,prefix='managely-registry:'+scope+':',key=prefix+'v5-study-today-intro';
const shell=['./','./index.html','./modules.css','./study.css','./intro.css','./study-state.js','./study-ui.js','./manifest.webmanifest','./192.png','./512.png','./mask.png','./180.png'];
const address=path=>new URL(path,scope).href;

self.addEventListener('install',event=>event.waitUntil((async()=>{
 const response=await fetch(address('./index.html'),{cache:'reload'});
 if(!response.ok)throw Error('Managely index unavailable');
 const html=await response.clone().text();
 const source=html.match(/<script type="application\/json" id="subject-registry">([\s\S]*?)<\/script>/);
 if(!source)throw Error('Missing subject registry');
 const subjectFiles=Object.values(JSON.parse(source[1])).map(subject=>subject.dataFile);
 const cache=await caches.open(key);
 const subjectImages=await Promise.all(subjectFiles.map(async path=>{
  const request=new Request(address(path),{cache:'reload'});
  const data=await fetch(request);
  if(!data.ok)throw Error('Subject unavailable: '+path);
  const subject=await data.clone().json();
  await cache.put(request,data);
  return subject.tickets.map(ticket=>ticket.image?.src).filter(path=>
   typeof path==='string'&&/^\.\/assets\/math\/[a-z0-9-]+\.png$/.test(path));
 }));
 const files=[...new Set([...shell,...subjectImages.flat()])].filter(path=>path!=='./'&&path!=='./index.html');
 for(let i=0;i<files.length;i+=20){
  await cache.addAll(files.slice(i,i+20).map(path=>new Request(address(path),{cache:'reload'})));
 }
 await cache.put(address('./index.html'),response.clone());
 await cache.put(address('./'),response);
 await self.skipWaiting();
})()));

self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==key)await caches.delete(name);
 await self.clients.claim();
})()));

self.addEventListener('fetch',event=>{
 const request=event.request,u=new URL(request.url);
 if(request.method!=='GET'||!u.href.startsWith(scope))return;
 event.respondWith((async()=>{
  const cache=await caches.open(key);
  const cached=await cache.match(request,{ignoreSearch:true});
  return cached||fetch(request);
 })());
});
