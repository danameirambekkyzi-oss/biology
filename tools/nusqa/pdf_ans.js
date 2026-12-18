const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:810}});
await p.goto('file://'+__dirname+'/deck_ans.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);
// overflow check
const of=await p.evaluate(()=>[...document.querySelectorAll('section')].map((s,i)=>{const r=s.getBoundingClientRect();let bad=[...s.querySelectorAll('.o,.it,h2,img,.grid,.wimg,.match')].filter(e=>e.getBoundingClientRect().bottom>r.bottom-40).length;return bad?i+1:0}).filter(x=>x));
console.log('overflow pages',of, await p.evaluate(()=>document.fonts.check('20px Montserrat')));
await p.pdf({path:__dirname+'/out_ans.pdf',width:'1440px',height:'810px',printBackground:true});await b.close();})();
