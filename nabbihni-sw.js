// Scoped to the private reminders page; no caching or changes to other portal pages.
self.addEventListener('push', event => {
  let silent = false;
  try { silent = event.data?.json()?.silent === true; } catch { /* use normal OS notification settings */ }
  event.waitUntil(self.registration.showNotification('نبّهني يا حزم', {
    body:'لديكِ متابعة إدارية. افتحي نافذة التنبيهات للاطلاع.',
    tag:'hazm-reminder', silent, icon:'./alhazm-school-logo.png'
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(clients.openWindow(new URL('./nabbihni-hazm.html', self.registration.scope).href));
});
