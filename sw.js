const scope=self.registration.scope,prefix='managely-registry:'+scope+':',key=prefix+'v3';
const shell=['./','./index.html','./modules.css','./manifest.webmanifest','./192.png','./512.png','./mask.png','./180.png'];
const address=path=>new URL(path,scope).href;

self.addEventListener('install',event=>event.waitUntil((async()=>{
 const response=await fetch(address('./index.html'),{cache:'reload'});
 if(!response.ok)throw Error('Managely index unavailable');
 const html=await response.clone().text();
 const source=html.match(/<script type="application\/json" id="subject-registry">([\s\S]*?)<\/script>/);
 if(!source)throw Error('Missing subject registry');
 const paths=Object.values(JSON.parse(source[1])).map(subject=>subject.dataFile);
 const cache=await caches.open(key);
 await cache.addAll([...new Set([...shell,...paths])].filter(path=>path!=='./'&&path!=='./index.html').map(path=>new Request(address(path),{cache:'reload'})));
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
  return await cache.match(request,{ignoreSearch:true})||fetch(request);
 })());
});
