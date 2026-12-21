// jsdom check of the incira.ae order form script (synthetic data, fetch mocked).
// Run: npm i jsdom (anywhere), then JSDOM_PATH=/path/node_modules/jsdom node tests/order-form.jsdom.cjs index.html
const {JSDOM}=require(process.env.JSDOM_PATH);
const fs=require("fs");
const html=fs.readFileSync(process.argv[2],"utf8");
let ok=0,bad=0;const check=(l,c)=>{if(c){ok++;console.log("ok -",l)}else{bad++;console.log("FAIL -",l)}};
(async()=>{
const calls=[];let mode="ok";
const dom=new JSDOM(html,{runScripts:"dangerously",url:"https://incira.ae/",pretendToBeVisual:true,beforeParse(w){
  w.fetch=async(u,o)=>{calls.push(JSON.parse(o.body));if(mode==="fail")throw new Error("net");const b=JSON.parse(o.body);return {ok:true,status:201,json:async()=>({ok:true,id:b.id})}};
  w.crypto.randomUUID=()=>"00000000-0000-4000-8000-"+String(calls.length+Math.random()).replace(/\D/g,"").slice(0,12).padEnd(12,"0");
  w.matchMedia=()=>({matches:false,addEventListener(){}});w.scrollTo=()=>{};w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};
}});
const w=dom.window,d=w.document,$=id=>d.getElementById(id);
await new Promise(r=>setTimeout(r,50));
const fill=(phone)=>{$("name").value="عميل تجربة";$("phone").value=phone;$("service").selectedIndex=1;$("details").value="تفاصيل";};
const submit=async()=>{$("orderForm").dispatchEvent(new w.Event("submit",{cancelable:true,bubbles:true}));await new Promise(r=>setTimeout(r,30));};
fill("١٢٣");await submit();
check("short Arabic number rejected, nothing sent",calls.length===0&&/صحيح/.test($("orderStatus").textContent));
fill("٠٥٠١٢٣٤٥٦٧");mode="fail";await submit();
check("network failure keeps WhatsApp fallback",calls.length===1&&!$("orderWhatsApp").hidden&&/لم نتأكد/.test($("orderStatus").textContent));
check("phone sent as ASCII digits",calls[0].phone==="0501234567");
const firstId=calls[0].id;mode="ok";await submit();
check("retry reuses the same reference",calls.length===2&&calls[1].id===firstId);
check("confirmed message shown",/تم تسجيل طلبك/.test($("orderStatus").textContent));
await submit();
check("second press after confirmation sends nothing",calls.length===2&&/سابقاً/.test($("orderStatus").textContent)&&!$("orderWhatsApp").hidden);
$("details").value="تفاصيل معدلة";await submit();
check("edited request gets a new reference",calls.length===3&&calls[2].id!==firstId);
fill("abc0501234567");await submit();
check("letters in the number rejected",calls.length===3);
console.log(bad?"FAILED":"ALL OK");process.exit(bad?1:0);
})();
