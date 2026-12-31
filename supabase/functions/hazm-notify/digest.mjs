// Shared server-side digest rules; no reminders for missing exact dates.
export function localClock(now=new Date()){
 const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Muscat',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const get=k=>p.find(x=>x.type===k).value;
 return {day:get('year')+'-'+get('month')+'-'+get('day'),hour:Number(get('hour'))};
}
function validDay(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s}
function shift(day,n){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
export function dailyDigest(rows,day){
 if(!validDay(day))throw Error('invalid day');
 const yesterday=shift(day,-1),tomorrow=shift(day,1),out={today:0,tomorrow:0,overdue:0};
 for(const r of rows){
  if(!validDay(r.plannedDate))continue;
  const executed=r.execution==='تم التنفيذ',evaluated=r.evaluation==='تم التقييم';
  if(executed&&evaluated)continue;
  if(r.plannedDate===day)out.today++;
  else if(!executed&&r.plannedDate===tomorrow)out.tomorrow++;
  else if(r.plannedDate===yesterday)out.overdue++;
 }
 return {...out,total:out.today+out.tomorrow+out.overdue};
}
