// Roonging Service Worker — PWA 설치 지원용 (캐싱 없음)
self.addEventListener('install', function(e){
  self.skipWaiting();
});
self.addEventListener('activate', function(e){
  e.waitUntil(clients.claim());
});
// 모든 요청은 네트워크 그대로 통과 (캐싱 안 함)
self.addEventListener('fetch', function(e){
  e.respondWith(fetch(e.request));
});

// 📱 알림 받기 (상단 작은 아이콘 = badge-96.png: 투명 배경 흰 룽잉 실루엣 · 안드로이드는 모양만 써요)
// 서버가 { t: 제목, b: 내용, u: 열 주소, tag } 를 보내요
self.addEventListener('push', function(e){
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (er) { try { d = { b: e.data.text() }; } catch (er2) {} }
  var opt = { body: d.b || '', icon: '/icon-192.png', badge: '/badge-96.png', data: { u: d.u || '/' } };
  if (d.tag) { opt.tag = d.tag; opt.renotify = true; }
  e.waitUntil(self.registration.showNotification(d.t || '룽잉닷컴', opt));
});

// 알림을 누르면: 이미 열린 룽잉닷컴 창이 있으면 그 창에서, 없으면 새로 열어요
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var u = (e.notification.data && e.notification.data.u) || '/';
  var target = new URL(u, self.location.origin).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list){
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url && c.url.indexOf(self.location.origin) === 0 && 'focus' in c) {
        return c.focus().then(function(w){ return (w && 'navigate' in w) ? w.navigate(target).catch(function(){ return w; }) : w; });
      }
    }
    return clients.openWindow ? clients.openWindow(target) : null;
  }));
});
