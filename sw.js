/**
 * 时空模拟 · 离线缓存 Service Worker
 *
 * 目的：让玩家在弱网/断网时仍能进入游戏（单文件应用，适合全量预缓存）。
 * 策略：缓存优先 + 后台更新（stale-while-revalidate）。
 *   - 首次访问把入口页与 manifest 写入缓存
 *   - 后续访问先给缓存（秒开），同时后台拉新版并更新缓存
 *   - 断网时完全走缓存
 *
 * 更新：改动 chrono-simulation-standalone.html 后，把下面 CACHE 版本号 +1，
 * 玩家下次打开会自动拿到新版。
 */
var CACHE = 'chrono-sim-v4';
var ASSETS = [
  './',
  './index.html',
  './chrono-simulation-standalone.html',
  './manifest.webmanifest'
];

self.addEventListener('install', function(e){
  e.waitUntil(
    caches.open(CACHE).then(function(c){ return c.addAll(ASSETS); })
      .then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){
        return k === CACHE ? null : caches.delete(k);
      }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function(e){
  var req = e.request;
  // 只处理 GET 同源请求
  if(req.method !== 'GET') return;
  var url = new URL(req.url);
  if(url.origin !== self.location.origin) return;

  e.respondWith(
    caches.match(req).then(function(cached){
      var net = fetch(req).then(function(res){
        // 只缓存成功的同源响应
        if(res && res.status === 200 && res.type === 'basic'){
          var copy = res.clone();
          caches.open(CACHE).then(function(c){ c.put(req, copy); });
        }
        return res;
      }).catch(function(){
        // 断网：导航请求回退到缓存的入口页
        if(req.mode === 'navigate') return caches.match('./chrono-simulation-standalone.html');
        return cached;
      });
      // 有缓存先给缓存（秒开），同时后台更新
      return cached || net;
    })
  );
});
