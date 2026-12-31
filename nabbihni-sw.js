// No caching or changes to other portal pages.
self.addEventListener('install',event=>{event.waitUntil(self.skipWaiting())});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim())});
self.addEventListener('push', event => {
  let payload={};
  try { payload=event.data?.json()||{}; } catch { /* generic notification */ }
  event.waitUntil(self.registration.showNotification('نبّهني يا حزم', {
    body:payload.test?'وصل إشعار الحزم التجريبي.':'لديكِ متابعة إدارية. افتحي نافذة التنبيهات للاطلاع.',
    tag:payload.test?'hazm-test':'hazm-reminder', silent:payload.silent===true, icon:'./alhazm-school-logo.png'
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(clients.openWindow(new URL('./nabbihni-hazm.html', self.registration.scope).href));
});
