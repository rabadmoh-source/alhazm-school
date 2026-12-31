// نبّهني يا حزم — قواعد مواعيد الإنماء، دون تغيير سجلات الخطة.
export function omanDay(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Muscat',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const part = k => parts.find(p => p.type===k).value;
  return part('year')+'-'+part('month')+'-'+part('day');
}
export function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value+'T00:00:00Z');
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0,10)===value;
}
export function shiftDay(day, offset) {
  const d = new Date(day+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+offset);
  return d.toISOString().slice(0,10);
}
export function reminders(records, today=omanDay()) {
  if (!validDay(today)) throw Error('Invalid local day');
  const tomorrow=shiftDay(today,1), groups={today:[],tomorrow:[],overdue:[],upcoming:[],undated:[]};
  for (const r of records) {
    const executed=r.execution==='تم التنفيذ', evaluated=r.evaluation==='تم التقييم';
    if (executed && evaluated) continue;
    const item={id:String(r.id),title:String(r.program||''),date:r.plannedDate||'',executed,evaluated};
    if (!validDay(item.date)) { groups.undated.push(item); continue; }
    if (item.date<today) groups.overdue.push(item);
    else if (!executed && item.date===today) groups.today.push(item);
    else if (!executed && item.date===tomorrow) groups.tomorrow.push(item);
    else if (!executed && item.date>tomorrow) groups.upcoming.push(item);
    else if (executed && item.date===today) groups.today.push(item);
    else if (executed) groups.upcoming.push(item);
  }
  for(const list of Object.values(groups)) list.sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'ar'));
  return groups;
}
export function extractSeed(source) {
  const encoded=new DOMParser().parseFromString(source,'text/html').getElementById('embedded-pd')?.textContent.trim();
  if (!encoded) throw Error('لم يُعثر على سجل الإنماء');
  const embedded=new TextDecoder().decode(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
  const match=embedded.match(/const SEED=(\[.*?\]);/s);
  if(!match) throw Error('تعذر استخراج سجل الإنماء');
  return JSON.parse(match[1]);
}
export function mergeRecords(seed,saved) {
  const updates=new Map((Array.isArray(saved?.records)?saved.records:[]).map(x=>[String(x.id),x]));
  return seed.map(r=>({...r,...updates.get(String(r.id))}));
}
