import webpush from "npm:web-push@3.6.7";
import { timingSafeEqual } from "node:crypto";
import {localClock,dailyDigest} from "./digest.mjs";
const root=Deno.env.get("SUPABASE_URL")!, service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const origin="https://rabadmoh-source.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-hazm-job","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Content-Type":"application/json; charset=utf-8"};
const res=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:cors});
const fail=(message:string,status=400)=>res({error:message},status);
type Row=Record<string,any>;
async function db(path:string,method="GET",body?:unknown,prefer?:string){
 const r=await fetch(root+"/rest/v1/"+path,{method,headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json",...(prefer?{Prefer:prefer}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 if(!r.ok){const e=new Error("Database request failed");(e as any).status=r.status;throw e}
 const text=await r.text();return text?JSON.parse(text):null;
}
const uidFilter=(id:string)=>"owner_id=eq."+encodeURIComponent(id);
async function adminUser(req:Request){
 const token=req.headers.get("Authorization");if(!token?.startsWith("Bearer "))return null;
 const auth=await fetch(root+"/auth/v1/user",{headers:{apikey:service,Authorization:token}});if(!auth.ok)return null;
 const user=await auth.json();if(!user?.id)return null;
 const admins=await db("riwaq_admins?select=user_id&user_id=eq."+encodeURIComponent(user.id));return admins.length?String(user.id):null;
}
async function stillAdmin(id:string){return (await db("riwaq_admins?select=user_id&user_id=eq."+encodeURIComponent(id))).length>0}
async function pref(id:string){const rows=await db("hazm_notify_preferences?"+uidFilter(id));return rows[0]||null}
async function device(id:string){const rows=await db("hazm_notify_devices?"+uidFilter(id));return rows[0]||null}
async function cfg(){const rows=await db("hazm_notify_config?id=eq.true");return rows[0]}
async function keypair(){
 let c=await cfg();if(!c.vapid_public||!c.vapid_private){
  const keys=webpush.generateVAPIDKeys();
  await db("hazm_notify_config?id=eq.true&vapid_public=is.null","PATCH",{vapid_public:keys.publicKey,vapid_private:keys.privateKey},"return=minimal");
  c=await cfg();
 }
 if(!c.vapid_public||!c.vapid_private)throw Error("Push keys unavailable");
 return c;
}
function subscription(value:any){
 if(!value||typeof value.endpoint!=="string"||value.endpoint.length>2048||typeof value.keys?.p256dh!=="string"||typeof value.keys?.auth!=="string")throw Error("Invalid subscription");
 const url=new URL(value.endpoint),h=url.hostname;
 if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash||!(h.endsWith(".push.apple.com")||h==="push.apple.com"||h==="fcm.googleapis.com"||h==="updates.push.services.mozilla.com"))throw Error("Unsupported push endpoint");
 if(!/^[A-Za-z0-9_-]{80,100}$/.test(value.keys.p256dh)||!/^[A-Za-z0-9_-]{20,30}$/.test(value.keys.auth))throw Error("Invalid subscription keys");
 return {endpoint:url.href,keys:{p256dh:value.keys.p256dh,auth:value.keys.auth}};
}
function cleanSnapshot(value:any){
 if(!Array.isArray(value)||value.length>500)throw Error("Invalid snapshot");
 const ids=new Set();
 return value.map((r:Row)=>{
  if(!r||typeof r.id!=="string"||r.id.length>100||ids.has(r.id)||typeof r.program!=="string"||r.program.length>500)throw Error("Invalid program");
  ids.add(r.id);
  const d=r.plannedDate||"";let valid=d===""||typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(+new Date(d+"T00:00:00Z"))&&new Date(d+"T00:00:00Z").toISOString().slice(0,10)===d;
  if(!valid)throw Error("Invalid program date");
  return {id:r.id,program:r.program,plannedDate:d,execution:String(r.execution||"").slice(0,80),evaluation:String(r.evaluation||"").slice(0,80)};
 });
}
function sameSecret(a:string,b:string){const x=new TextEncoder().encode(a),y=new TextEncoder().encode(b);return x.length===y.length&&timingSafeEqual(x,y)}
const pushReasons=new Set(["BadTtl","BadUrgency","BadWebPushRequest","BadWebPushTopic","VapidPkHashMismatch","IdleTimeout","BadAuthorizationHeader","BadJwtToken","BadVapidPublicKey","BadNotification","BadDeviceToken","Unregistered","TooManyRequests","Forbidden","PayloadTooLarge","ExpiredProviderToken","BadMessageId"]);
async function send(sub:any,sound:boolean,test=false,counts?:{today:number,tomorrow:number,overdue:number}){
 const c=await keypair();const payload=JSON.stringify({silent:!sound,test,...(counts?{counts:{today:counts.today,tomorrow:counts.tomorrow,overdue:counts.overdue}}:{})});
 let details:any;
 try{
  details=webpush.generateRequestDetails(subscription(sub),payload,{TTL:3600,urgency:test?"high":"normal",vapidDetails:{subject:"https://rabadmoh-source.github.io/alhazm-school/",publicKey:c.vapid_public,privateKey:c.vapid_private}});
 }catch(e:any){
  const code=typeof e?.code==="string"&&/^ERR_[A-Z0-9_]{1,70}$/.test(e.code)?e.code:"unknown";
  console.warn("hazm-notify push generation failed",code);
  throw Object.assign(new Error("Push generation failed"),{stage:"generate"});
 }
 const headers=new Headers();
 for(const [key,value] of Object.entries(details.headers))if(!["content-length","host","connection"].includes(key.toLowerCase()))headers.set(key,String(value));
 let response:Response;
 try{
  response=await fetch(details.endpoint,{method:details.method,headers,body:new Uint8Array(details.body),redirect:"error",signal:AbortSignal.timeout(10000)});
 }catch(e:any){
  console.warn("hazm-notify push transport failed",e?.name==="TimeoutError"?"timeout":"network");
  throw Object.assign(new Error("Push transport failed"),{stage:"transport"});
 }
 if(!response.ok){
  let reason="unknown";
  try{const data=await response.json();if(pushReasons.has(data?.reason))reason=data.reason}catch{}
  console.warn("hazm-notify push provider rejected",response.status,reason);
  throw Object.assign(new Error("Push provider rejected"),{statusCode:response.status,stage:"provider",reason});
 }
 console.info("hazm-notify push provider accepted",response.status);
 return response.status;
}
async function dispatch(req:Request){
 const c=await cfg();if(!sameSecret(req.headers.get("x-hazm-job")||"",c.job_token))return fail("Unauthorized",401);
 const clock=localClock();const rows=await db("hazm_notify_preferences?enabled=eq.true&morning_hour=eq."+clock.hour);
 let accepted=0,skipped=0;
 for(const row of rows){
  const id=row.owner_id;if(!await stillAdmin(id)){skipped++;continue}
  const counts=dailyDigest(row.snapshot,clock.day);if(!counts.total){skipped++;continue}
  const d=await device(id);if(!d||!d.test_accepted_at){skipped++;continue}
  const claim=await db("hazm_notify_daily_log?on_conflict=owner_id,local_day","POST",{owner_id:id,local_day:clock.day},"resolution=ignore-duplicates,return=representation");
  if(!claim?.length){skipped++;continue}
  let status="failed";const latest=await pref(id),current=await device(id);
  if(!latest?.enabled||!current||current.updated_at!==d.updated_at||!current.test_accepted_at||!dailyDigest(latest.snapshot,clock.day).total){status="cancelled"}
  else try{await send(current.subscription,latest.sound_enabled,false,dailyDigest(latest.snapshot,clock.day));status="sent";accepted++}catch(e:any){if(e.statusCode===404||e.statusCode===410){status="expired";await db("hazm_notify_devices?"+uidFilter(id)+"&updated_at=eq."+encodeURIComponent(d.updated_at),"DELETE");}}
  await db("hazm_notify_daily_log?"+uidFilter(id)+"&local_day=eq."+clock.day,"PATCH",{status});
 }
 return res({accepted,skipped});
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return fail("Method not allowed",405);
 try{
  const raw=await req.text();if(raw.length>300000)return fail("Request too large",413);
  const body=JSON.parse(raw||"{}");
  if(body.action==="dispatch")return await dispatch(req);
  const id=await adminUser(req);if(!id)return fail("يلزم دخول إدارة الحزم",401);
  if(body.action==="status"){
   const [p,d,c]=await Promise.all([pref(id),device(id),keypair()]);
   return res({preferences:p?{enabled:p.enabled,sound_enabled:p.sound_enabled,morning_hour:p.morning_hour,snapshot:p.snapshot,synced_at:p.synced_at,source_updated_at:p.source_updated_at}:null,registered:!!d,testAccepted:!!d?.test_accepted_at,publicKey:c.vapid_public});
  }
  if(body.action==="sync"){
   const snapshot=cleanSnapshot(body.snapshot),ts=new Date(body.sourceUpdatedAt);
   if(!Number.isFinite(+ts)||+ts>Date.now()+300000||+ts<0)return fail("تاريخ نسخة السجل غير صالح");
   const stamp=ts.toISOString();const p=await pref(id);
   if(p?.source_updated_at&&+new Date(p.source_updated_at)>=+ts)return fail("توجد نسخة سحابية أحدث أو مماثلة؛ لم تُستبدل",409);
   if(!p){try{await db("hazm_notify_preferences","POST",{owner_id:id,snapshot,source_updated_at:stamp,synced_at:new Date().toISOString()});}catch(e:any){if(e.status===409)return fail("توجد نسخة سحابية، أعيدي المحاولة بعد التحديث",409);throw e}}
   else {
    const condition=p.source_updated_at?"&source_updated_at=eq."+encodeURIComponent(p.source_updated_at):"&source_updated_at=is.null";
    const changed=await db("hazm_notify_preferences?"+uidFilter(id)+condition,"PATCH",{snapshot,source_updated_at:stamp,synced_at:new Date().toISOString()},"return=representation");
    if(!changed.length)return fail("تغيرت النسخة السحابية؛ أعيدي التحميل",409);
   }
   return res({synced:true});
  }
  if(body.action==="register"){
   const sub=subscription(body.subscription);
   const old=await device(id);if(old?.subscription?.endpoint===sub.endpoint&&old.subscription.keys.p256dh===sub.keys.p256dh&&old.subscription.keys.auth===sub.keys.auth)return res({registered:true});
   // Device replacement always disables automation until new device passes a test.
   await db("hazm_notify_preferences?on_conflict=owner_id","POST",{owner_id:id,enabled:false},"resolution=merge-duplicates");
   await db("hazm_notify_devices?on_conflict=owner_id","POST",{owner_id:id,subscription:sub,updated_at:new Date().toISOString(),last_test_at:null,test_accepted_at:null},"resolution=merge-duplicates");
   return res({registered:true});
  }
  if(body.action==="test"){
   const d=await device(id);if(!d)return fail("فعّلي اشتراك الجهاز أولًا");
   if(body.endpoint!==d.subscription.endpoint)return fail("الجهاز غير مسجل",403);
   const current=new Date(),limit=new Date(+current-60000).toISOString();
   const claim=await db("hazm_notify_devices?"+uidFilter(id)+"&updated_at=eq."+encodeURIComponent(d.updated_at)+"&or=(last_test_at.is.null,last_test_at.lt."+encodeURIComponent(limit)+")","PATCH",{last_test_at:current.toISOString()},"return=representation");
   if(!claim.length)return fail("انتظري دقيقة قبل إعادة اختبار الإشعار",429);
   try{
    // Allow the administrator to lock the phone after initiating the cloud test.
    await new Promise(resolve=>setTimeout(resolve,8000));
    const currentDevice=await device(id);
    if(!currentDevice||currentDevice.updated_at!==d.updated_at||!await stillAdmin(id))return fail('أُلغي الاختبار قبل الإرسال',409);
    await send(d.subscription,body.sound!==false,true);
    await db("hazm_notify_devices?"+uidFilter(id)+"&updated_at=eq."+encodeURIComponent(d.updated_at),"PATCH",{test_accepted_at:new Date().toISOString()});
    return res({acceptedByProvider:true});
   }catch(e:any){if(e.statusCode===404||e.statusCode===410){await db("hazm_notify_devices?"+uidFilter(id)+"&updated_at=eq."+encodeURIComponent(d.updated_at),"DELETE");}return fail(e.statusCode===404||e.statusCode===410?"انتهى اشتراك الجهاز؛ أعيدي تسجيله":e.stage==="provider"?"رفض مزود الإشعارات الطلب (رمز "+e.statusCode+(e.reason!=="unknown"?"، "+e.reason:"")+")":e.stage==="generate"?"تعذر تجهيز الإشعار المشفر":e.stage==="transport"?"تعذر اتصال الخادم بمزود الإشعارات":"تعذر إكمال اختبار الإشعار",502)}
  }
  if(body.action==="settings"){
   if(typeof body.enabled!=="boolean"||typeof body.sound!=="boolean"||![6,7,8,9,10].includes(body.hour))return fail("إعدادات غير صالحة");
   const p=await pref(id),d=await device(id);
   if(body.enabled&&(!p?.synced_at||!d?.test_accepted_at||body.endpoint!==d.subscription.endpoint))return fail("يلزم مزامنة السجل واختبار هذا الجهاز قبل التفعيل");
   await db("hazm_notify_preferences?on_conflict=owner_id","POST",{owner_id:id,enabled:body.enabled,sound_enabled:body.sound,morning_hour:body.hour},"resolution=merge-duplicates");
   return res({saved:true});
  }
  if(body.action==="disable"){
   await db("hazm_notify_preferences?"+uidFilter(id),"PATCH",{enabled:false});
   await db("hazm_notify_devices?"+uidFilter(id),"DELETE");
   return res({disabled:true});
  }
  return fail("طلب غير معروف",400);
 }catch(e){console.error("hazm-notify request failed",e instanceof Error?e.name:"unknown");return fail("تعذر تنفيذ الطلب الآن",500)}
});
