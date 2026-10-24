import{c as d,t as c}from"./index-DaXTtWvH.js";import{m,f as u}from"./format-_EXJrpMp.js";import{i as y}from"./pdf-BD9LeU_m.js";const h=[["path",{d:"M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71",key:"1cjeqo"}],["path",{d:"M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71",key:"19qd67"}]],S=d("link",h);const f=[["circle",{cx:"18",cy:"5",r:"3",key:"gq8acd"}],["circle",{cx:"6",cy:"12",r:"3",key:"w7nqdw"}],["circle",{cx:"18",cy:"19",r:"3",key:"1xt0gg"}],["line",{x1:"8.59",x2:"15.42",y1:"13.51",y2:"17.49",key:"47mynk"}],["line",{x1:"15.41",x2:"8.59",y1:"6.51",y2:"10.49",key:"1n3mei"}]],R=d("share-2",f);function o(e){return`${typeof window<"u"?window.location.origin:""}/receipts/${e.id}`}function s(e){const t=e.students?.name??"Student";return`💃🕺 VIBES STUDIO — Payment Received!

Dear ${t}, thank you so much for your fee payment. We are incredibly grateful to have you dancing with us! 🙏✨

--- Receipt Details ---
Student: ${t}
Month: ${m(e.bill_month)}
Amount Paid: ${u(Number(e.amount))}
Payment Date: ${e.payment_date}
Payment Mode: ${e.payment_mode}
Receipt ID: ${String(e.id).slice(0,8).toUpperCase()}
---------------------

📍 Location: https://maps.app.goo.gl/KsSVzf8koTTx4d6UA
📞 Contact: 9490267816`}async function k(e){try{await navigator.clipboard.writeText(o(e)),c.success("Receipt link copied")}catch{c.error("Could not copy")}}function l(e){const t=encodeURIComponent(`VIBES STUDIO Receipt — ${e.students?.name??""} (${m(e.bill_month)})`),n=encodeURIComponent(`${s(e)}

View online: ${o(e)}`);window.location.href=`mailto:?subject=${t}&body=${n}`}function x(e){const t=String(e.students?.phone||"").replace(/\D/g,""),n=`${s(e)}

View online: ${o(e)}`,a=t?`https://wa.me/${t}?text=${encodeURIComponent(n)}`:`https://wa.me/?text=${encodeURIComponent(n)}`;window.open(a,"_blank")}async function I(e){const t=e.students?.name??"student",n=`receipt-${String(t).replace(/\s+/g,"_")}-${e.bill_month}.pdf`,a=`${s(e)}

View online: ${o(e)}`;try{const i=y(e,e.students?.name??void 0),p=new File([i],n,{type:"application/pdf"}),r=navigator;if(r.canShare&&r.canShare({files:[p]})){await r.share({files:[p],title:"VIBES STUDIO Receipt",text:a,url:o(e)});return}if(navigator.share){await navigator.share({title:"VIBES STUDIO Receipt",text:a,url:o(e)});return}await navigator.clipboard.writeText(a),c.success("Receipt summary copied — sharing not supported here")}catch(i){i?.name!=="AbortError"&&c.error("Could not share")}}export{S as L,R as S,k as c,l as e,I as s,x as w};
