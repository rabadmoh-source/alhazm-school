// Scoped to the private reminders page; no caching or changes to other portal pages.
self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('نبّهني يا حزم', {
    body:'لديكِ متابعة إدارية. افتحي نافذة التنبيهات للاطلاع.',
    tag:'hazm-reminder', icon:'./alhazm-school-logo.png'
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(clients.openWindow(new URL('./nabbihni-hazm.html', self.registration.scope).href));
});
