/* Vivaah Suite - Service Worker v3
   v3: audio/video and any Range request now bypass the worker, so the song plays continuously.
   The version bump also clears the old cache (which could hold a broken copy of the song). */
var CACHE = 'vivaah-v3';
var ASSETS = ['/', '/index.html', '/manifest.json', '/icon-192.svg', '/icon-512.svg'];

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(ASSETS); }));
  self.skipWaiting();
});

self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){return k!==CACHE;}).map(function(k){return caches.delete(k);}));
  }));
  self.clients.claim();
});

self.addEventListener('fetch', function(e){
  var req = e.request;
  if(req.method !== 'GET') return;

  var url = new URL(req.url);

  /* Songs, audio, video and partial (Range) requests: never touch them.
     The browser streams these straight from the network. */
  if(req.headers.has('range') || req.destination === 'audio' || req.destination === 'video' ||
     /\.(mp3|m4a|aac|ogg|wav|mp4|webm)$/i.test(url.pathname)){
    return;
  }

  /* Always go to network for Google APIs */
  if(req.url.includes('googleapis') || req.url.includes('google.com') || req.url.includes('gstatic.com')){
    e.respondWith(fetch(req));
    return;
  }

  /* Only handle this site's own files */
  if(url.origin !== self.location.origin) return;

  /* Network-first for HTML - always get latest index.html */
  if(req.mode === 'navigate' || req.url.endsWith('.html') || req.url.endsWith('/')){
    e.respondWith(
      fetch(req).then(function(response){
        if(response.status === 200){
          var clone = response.clone();
          caches.open(CACHE).then(function(c){ c.put(req, clone); }).catch(function(){});
        }
        return response;
      }).catch(function(){
        return caches.match(req).then(function(m){ return m || caches.match('/index.html'); });
      })
    );
    return;
  }

  /* Cache-first for other small assets (icons, manifest) */
  e.respondWith(
    caches.match(req).then(function(cached){
      return cached || fetch(req).then(function(response){
        if(response.status === 200){
          var clone = response.clone();
          caches.open(CACHE).then(function(c){ c.put(req, clone); }).catch(function(){});
        }
        return response;
      });
    }).catch(function(){
      return caches.match('/index.html');
    })
  );
});
