// No caching or changes to other portal pages.
self.addEventListener('install',event=>{event.waitUntil(self.skipWaiting())});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim())});
self.addEventListener('push', event => {
  let payload={};
  try { payload=event.data?.json()||{}; } catch { /* generic notification */ }
  const counts=payload.counts;
  const summary=counts&&['today','tomorrow','overdue'].every(k=>Number.isInteger(counts[k])&&counts[k]>=0)?[['اليوم',counts.today],['الغد',counts.tomorrow],['متأخرة',counts.overdue]].filter(x=>x[1]>0).map(x=>x[0]+': '+x[1]).join(' • '):'';
  event.waitUntil(self.registration.showNotification('نبّهني يا حزم', {
    body:payload.test?'وصل إشعار الحزم التجريبي.':(summary||'لديكِ متابعة إدارية. افتحي نافذة التنبيهات للاطلاع.'),
    tag:payload.test?'hazm-test':'hazm-reminder', silent:payload.silent===true, icon:'./alhazm-school-logo.png'
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(clients.openWindow(new URL('./nabbihni-hazm.html', self.registration.scope).href));
});
