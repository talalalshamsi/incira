// jsdom check of the incira.ae order form script (synthetic data, fetch mocked).
// Run: npm i jsdom (anywhere), then JSDOM_PATH=/path/node_modules/jsdom node tests/order-form.jsdom.cjs index.html
const {JSDOM}=require(process.env.JSDOM_PATH||"jsdom");
const fs=require("fs"),nodeCrypto=require("crypto");
const html=fs.readFileSync(process.argv[2]||"index.html","utf8");
let ok=0,bad=0;const check=(l,c)=>{if(c){ok++;console.log("ok -",l)}else{bad++;console.log("FAIL -",l)}};
const calls=[];let mode="ok";const saved=new Map();
// A fresh page each time; sessionStorage is carried over like a reload in the same tab.
async function openPage(){
  const dom=new JSDOM(html,{runScripts:"dangerously",url:"https://incira.ae/",pretendToBeVisual:true,beforeParse(w){
    for(const [k,v] of saved)w.sessionStorage.setItem(k,v);
    Object.defineProperty(w.crypto,"subtle",{value:nodeCrypto.webcrypto.subtle});
    w.TextEncoder=TextEncoder;
    w.crypto.randomUUID=()=>nodeCrypto.randomUUID();
    w.fetch=async(u,o)=>{calls.push(JSON.parse(o.body));if(mode==="fail")throw new Error("net");const b=JSON.parse(o.body);return {ok:true,status:201,json:async()=>({ok:true,id:b.id})}};
    w.matchMedia=()=>({matches:false,addEventListener(){}});w.scrollTo=()=>{};w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};
  }});
  await new Promise(r=>setTimeout(r,50));
  const w=dom.window,d=w.document,$=id=>d.getElementById(id);
  return {w,$,
    fill(phone,details="تفاصيل"){$("name").value="عميل تجربة";$("phone").value=phone;$("service").selectedIndex=1;$("details").value=details;},
    async submit(){$("orderForm").dispatchEvent(new w.Event("submit",{cancelable:true,bubbles:true}));await new Promise(r=>setTimeout(r,60));},
    keep(){saved.clear();for(let i=0;i<w.sessionStorage.length;i++){const k=w.sessionStorage.key(i);saved.set(k,w.sessionStorage.getItem(k))}}};
}
(async()=>{
let p=await openPage();
p.fill("١٢٣");await p.submit();
check("short Arabic number rejected, nothing sent",calls.length===0&&/صحيح/.test(p.$("orderStatus").textContent));
p.fill("٠٥٠١٢٣٤٥٦٧");mode="fail";await p.submit();
check("network failure keeps WhatsApp fallback",calls.length===1&&!p.$("orderWhatsApp").hidden&&/لم نتأكد/.test(p.$("orderStatus").textContent));
check("phone sent as ASCII digits",calls[0].phone==="0501234567");
const firstId=calls[0].id;
p.keep();
const stored=[...saved.values()].join(" ");
check("stored state holds no name, phone or details",!/عميل|0501234567|تفاصيل/.test(stored)&&/[0-9a-f]{64}/.test(stored));
// D1: the customer reloads the page, fills the same request and retries.
p=await openPage();mode="ok";
p.fill("٠٥٠١٢٣٤٥٦٧");await p.submit();
check("after a page reload the retry reuses the same reference (D1)",calls.length===2&&calls[1].id===firstId);
check("confirmed message shown",/تم تسجيل طلبك/.test(p.$("orderStatus").textContent));
p.keep();
p=await openPage();
p.fill("٠٥٠١٢٣٤٥٦٧");await p.submit();
check("after confirmation and another reload nothing is sent again",calls.length===2&&/سابقاً/.test(p.$("orderStatus").textContent)&&!p.$("orderWhatsApp").hidden);
p.fill("٠٥٠١٢٣٤٥٦٧","تفاصيل معدلة");await p.submit();
check("edited request gets a new reference",calls.length===3&&calls[2].id!==firstId);
p.fill("abc0501234567");await p.submit();
check("letters in the number rejected",calls.length===3);
p.fill("۰۵۰۹۸۷۶۵۴۳");await p.submit();
check("Persian digits sent as ASCII",calls.length===4&&calls[3].phone==="0509876543");
// Double tap: two submits before the first finishes send one request.
p.fill("0501112233","طلب سريع");mode="ok";
p.$("orderForm").dispatchEvent(new p.w.Event("submit",{cancelable:true,bubbles:true}));
p.$("orderForm").dispatchEvent(new p.w.Event("submit",{cancelable:true,bubbles:true}));
await new Promise(r=>setTimeout(r,80));
check("double tap sends one request",calls.length===5);
console.log(bad?"FAILED":"ALL OK");process.exit(bad?1:0);
})();
