const {JSDOM}=require(process.env.JSDOM_PATH||'jsdom');
const fs=require('node:fs'),crypto=require('node:crypto');
const test=require('node:test'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||'index.html','utf8');
const pending='incira_pending_request_v1';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function page(t,{saved,fail=false,preview=false,replay=false,badResponse=false}={}){
 const calls=[];
 const dom=new JSDOM(preview?html.replace('<head>','<head><meta name="incira-order-endpoint" content="/request">'):html,{url:'https://incira.ae/',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
   if(saved)w.sessionStorage.setItem(pending,saved);
   Object.defineProperty(w.crypto,'subtle',{value:crypto.webcrypto.subtle});
   w.TextEncoder=TextEncoder;
   w.fetch=async(url,o)=>{const payload=JSON.parse(o.body);calls.push({url,payload});if(fail)throw Error('offline');return {ok:true,status:replay?200:201,json:async()=>({ok:true,id:badResponse?'external-wrong-reference':payload.id})}};
   w.matchMedia=()=>({matches:false,addEventListener(){}});w.scrollTo=()=>{};w.IntersectionObserver=class{observe(){}};
 }});
 t.after(()=>dom.window.close());
 const w=dom.window,d=w.document,$=id=>d.getElementById(id);
 const pick=(value)=>{$('service').value=value;$('service').dispatchEvent(new w.Event('change',{bubbles:true}));};
 const click=selector=>d.querySelector(selector).dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 const fill=(values)=>{for(const [k,v] of Object.entries({name:'اختبار الزبون',phone:'٠٥٠٠٠٠٠٠٠٠',details:'تفاصيل اختبار',...values}))$(k).value=v;};
 const submit=async()=>{$('orderForm').dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}));await delay(35);};
 return {w,d,$,calls,pick,click,fill,submit};
}
test('digital shows approved packages and sends no physical fields even if stale values exist',async t=>{
 const p=await page(t);
 p.pick('دعوة رقمية');
 p.fill({digitalPackage:'video-custom',emirate:'دبي',address:'عنوان قديم',date:'2030-01-02'});
 assert.deepEqual([...p.$('digitalPackage').options].map(o=>o.textContent.trim()).filter(x=>x.includes('درهم')).map(x=>Number(x.match(/\d+/)[0])),[20,45,55,65]);
 assert.equal(p.$('emirate').disabled,true);
 assert.equal(p.$('address').disabled,true);
 assert.equal(p.$('date').disabled,true);
 await p.submit();
 assert.equal(p.calls.length,1);
 assert.deepEqual(p.calls[0].payload.workflow,{kind:'digital',package:'video-custom'});
 assert.equal(p.calls[0].payload.emirate,'');
 assert.equal(p.calls[0].payload.delivery,'');
 assert.equal(p.calls[0].payload.phone,'+971500000000');
 assert.equal(p.calls[0].payload.country,'AE');
 assert.equal(p.$('orderWhatsApp').hidden,true);
 assert.match(p.$('orderStatus').textContent,new RegExp(p.calls[0].payload.id));
});
test('an unpriced digital item does not inherit an invitation price',async t=>{
 const p=await page(t);p.pick('منتج رقمي آخر');p.fill({digitalPackage:'other-digital'});
 assert.equal(p.$('digitalPackage').disabled,true);
 assert.match(p.$('digitalPriceNote').textContent,/بعد مراجعة/);
 await p.submit();
 assert.deepEqual(p.calls[0].payload.workflow,{kind:'digital',package:'other-digital'});
 assert.equal(p.calls[0].payload.service,'دعوة رقمية');
});
test('coordination service card selects form; short notice remains submittable and creates WhatsApp draft only after save',async t=>{
 const p=await page(t,{preview:true,replay:true});
 p.click('.svc[data-svc="تنسيق مناسبة"]');
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dubai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 p.fill({date,area:'القطارة',venueAddress:'بيت 12، شارع الجيمي'});
 assert.match(p.$('coordNotice').textContent,/أسبوع/);
 assert.equal(p.$('emirate').disabled,true);
 assert.equal(p.$('orderWhatsApp').hidden,true);
 await p.submit();
 assert.equal(p.calls.length,1);
 assert.equal(p.calls[0].url,'https://incira.ae/request');
 assert.deepEqual(p.calls[0].payload.workflow,{kind:'coordination',eventDate:date,emirate:'العين',area:'القطارة',venueAddress:'بيت 12، شارع الجيمي'});
 assert.equal(p.$('orderWhatsApp').hidden,false);
 assert.match(decodeURIComponent(p.$('orderWhatsApp').href),new RegExp(p.calls[0].payload.id));
 assert.match(p.$('orderWhatsApp').textContent,/أسعار التنسيق/);
});
test('3D requires a delivery address and quantity; no physical data is included after switching to digital',async t=>{
 const p=await page(t);p.pick('طباعة ثلاثية الأبعاد');
 p.fill({emirate:'دبي',area:'وسط دبي',quantity:'٢',inspiration:'https://example.com/photo'});
 await p.submit();assert.equal(p.calls.length,0);assert.match(p.$('orderStatus').textContent,/عنوان/);
 p.fill({address:'عنوان تجريبي'});
 await p.submit();assert.equal(p.calls.length,1);
 assert.deepEqual(p.calls[0].payload.workflow,{kind:'print3d',quantity:2,emirate:'دبي',area:'وسط دبي',address:'عنوان تجريبي',inspiration:'https://example.com/photo'});
 assert.equal(p.calls[0].payload.quantity,'2');
 p.pick('دعوة رقمية');p.fill({digitalPackage:'image-template'});
 await p.submit();
 assert.deepEqual(p.calls[1].payload.workflow,{kind:'digital',package:'image-template'});
});
test('unconfirmed requests do not offer WhatsApp and retry after refresh keeps opaque ID without customer text',async t=>{
 const p=await page(t,{fail:true});p.pick('طباعة ثلاثية الأبعاد');const fields={emirate:'العين',area:'القطارة',address:'عنوان تجريبي',quantity:'١'};p.fill(fields);
 await p.submit();assert.equal(p.calls.length,1);assert.equal(p.$('orderWhatsApp').hidden,true);
 const value=p.w.sessionStorage.getItem(pending);
 assert.doesNotMatch(value,/اختبار الزبون|0500000000|عنوان تجريبي/);
 const re=await page(t,{saved:value});re.pick('طباعة ثلاثية الأبعاد');re.fill(fields);
 await re.submit();assert.equal(re.calls[0].payload.id,p.calls[0].payload.id);
 assert.equal(re.$('orderWhatsApp').hidden,false);
 await re.submit();assert.equal(re.calls.length,1);
});
test('mismatched server reference never shows success or enables WhatsApp',async t=>{
 const p=await page(t,{badResponse:true});p.pick('تنسيق مناسبة');p.fill({date:'2030-01-02',area:'العين',venueAddress:'قاعة اختبار'});
 await p.submit();assert.equal(p.calls.length,1);assert.equal(p.$('orderWhatsApp').hidden,true);
 assert.match(p.$('orderStatus').textContent,/لم نتأكد/);
});
test('a digital invitation never exposes the live city or quantity fields',async t=>{
 const p=await page(t);p.pick('دعوة رقمية');
 assert.equal(p.$('emirate').disabled,true);
 assert.equal(p.$('quantity').disabled,true);
});
test('information survives today’s legacy API: package and separate occasion, no delivery address',async t=>{
 const p=await page(t);p.pick('دعوة رقمية');
 p.fill({digitalPackage:'video-custom',inviteOccasion:'عرس',inviteDate:'2030-01-02',emirate:'دبي',area:'عنوان قديم',address:'عنوان قديم',quantity:'5'});
 await p.submit();const data=p.calls[0].payload;
 assert.equal(data.occasion,'عرس');assert.equal(data.emirate,'');assert.equal(data.quantity,'');assert.equal(data.delivery,'');
 assert.match(data.details,/تصميم فيديو جديد · 65 درهم/);
 assert.match(data.details,/تاريخ المناسبة: 2030-01-02/);
 assert.doesNotMatch(data.details,/عنوان قديم|دبي/);
});
test('physical delivery address survives current Worker details column',async t=>{
 const p=await page(t);p.pick('طباعة ثلاثية الأبعاد');
 p.fill({emirate:'دبي',area:'منطقة تجريبية',address:'عنوان تجريبي',quantity:'٢'});
 await p.submit();assert.match(p.calls[0].payload.details,/عنوان التوصيل: عنوان تجريبي/);
});

test('styling requires the venue address and stores it as its own field',async t=>{
 const p=await page(t);p.pick('تنسيق مناسبة');
 assert.equal(p.$('venueAddress').disabled,false);assert.equal(p.$('venueAddress').required,true);
 p.fill({date:'2030-01-02',area:'الجيمي',coordPackage:'coord-2',occasion:'مولود'});
 await p.submit();assert.equal(p.calls.length,0);assert.match(p.$('orderStatus').textContent,/عنوان مكان المناسبة/);
 p.fill({venueAddress:'قاعة الورد، شارع 5'});await p.submit();
 assert.equal(p.calls.length,1);
 assert.deepEqual(p.calls[0].payload.workflow,{kind:'coordination',eventDate:'2030-01-02',emirate:'العين',area:'الجيمي',venueAddress:'قاعة الورد، شارع 5',occasion:'مولود',package:'coord-2'});
 assert.match(p.calls[0].payload.details,/عنوان المناسبة: قاعة الورد/);
});
test('digital invitation keeps occasion and date as structured fields, still with no delivery',async t=>{
 const p=await page(t);p.pick('دعوة رقمية');
 p.fill({digitalPackage:'image-custom',inviteOccasion:'تخرج',inviteDate:'2030-05-06'});
 assert.equal(p.$('venueAddress').disabled,true);
 await p.submit();
 assert.deepEqual(p.calls[0].payload.workflow,{kind:'digital',package:'image-custom',occasion:'تخرج',eventDate:'2030-05-06'});
 assert.equal(p.calls[0].payload.emirate,'');assert.equal(p.calls[0].payload.delivery,'');
});
test('styling shows the 200 AED refundable security deposit',async t=>{
 const p=await page(t);p.pick('تنسيق مناسبة');
 const hint=[...p.d.querySelectorAll('[data-order-kind="coordination"] .hint')].map(x=>x.textContent).join(' ');
 assert.match(hint,/التأمين 200 درهم قابل للاسترداد/);
 assert.doesNotMatch(hint,/500 درهم|يعفيك/);
});

test('digital: choosing Saudi Arabia prefixes +966 and stores the full mobile',async t=>{
 const p=await page(t);p.pick('دعوة رقمية');
 p.fill({digitalPackage:'image-template',country:'SA',phone:'512345678'});
 p.$('country').dispatchEvent(new p.w.Event('change',{bubbles:true}));
 await p.submit();assert.equal(p.calls.length,1);
 assert.equal(p.calls[0].payload.phone,'+966512345678');
 assert.equal(p.calls[0].payload.country,'SA');
 assert.equal(p.$('phonePrefix').textContent,'+966');
});
test('an incomplete mobile is blocked and never sent',async t=>{
 const p=await page(t);p.pick('دعوة رقمية');
 p.fill({digitalPackage:'image-template',phone:'50123'});
 await p.submit();assert.equal(p.calls.length,0);
 assert.match(p.$('orderStatus').textContent,/ناقص/);
});
test('a UAE landline pattern is blocked as not-a-mobile',async t=>{
 const p=await page(t);p.pick('دعوة رقمية');
 p.fill({digitalPackage:'image-template',phone:'423456789'});
 await p.submit();assert.equal(p.calls.length,0);
 assert.match(p.$('orderStatus').textContent,/جوال/);
});
test('coordination stays locked to the UAE code',async t=>{
 const p=await page(t);p.pick('تنسيق مناسبة');
 assert.equal(p.$('country').disabled,true);
 assert.equal(p.$('phonePrefix').textContent,'+971');
 p.fill({date:'2030-01-02',area:'الجيمي',venueAddress:'قاعة الورد'});
 await p.submit();assert.equal(p.calls.length,1);
 assert.equal(p.calls[0].payload.phone,'+971500000000');
 assert.equal(p.calls[0].payload.country,'AE');
});
test('3D: the country list is the GCC six only; Kuwait uses a city instead of an emirate',async t=>{
 const p=await page(t);p.pick('طباعة ثلاثية الأبعاد');
 assert.deepEqual([...p.$('country').options].map(o=>o.value),['AE','SA','KW','QA','BH','OM']);
 p.fill({country:'KW',city:'مدينة الكويت',address:'شارع الخليج، عمارة 4',quantity:'3',phone:'91234567'});
 p.$('country').dispatchEvent(new p.w.Event('change',{bubbles:true}));
 assert.equal(p.$('emirate').disabled,true);
 assert.equal(p.$('city').disabled,false);
 await p.submit();assert.equal(p.calls.length,1);
 assert.deepEqual(p.calls[0].payload.workflow,{kind:'print3d',quantity:3,country:'KW',city:'مدينة الكويت',address:'شارع الخليج، عمارة 4'});
 assert.equal(p.calls[0].payload.phone,'+96591234567');
 assert.equal(p.calls[0].payload.country,'KW');
 assert.match(p.calls[0].payload.details,/المدينة: مدينة الكويت/);
});
test('3D: a too-short Kuwaiti number is blocked',async t=>{
 const p=await page(t);p.pick('طباعة ثلاثية الأبعاد');
 p.fill({country:'KW',city:'حولي',address:'عنوان',quantity:'1',phone:'912345'});
 p.$('country').dispatchEvent(new p.w.Event('change',{bubbles:true}));
 await p.submit();assert.equal(p.calls.length,0);
 assert.match(p.$('orderStatus').textContent,/ناقص/);
});
