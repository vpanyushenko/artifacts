// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
// The page a stand-in makes: `step` 1 is a first whole page, 2 fills it in, and each later one changes it.
export const page = (step) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Split the bill</title>
<style>
*{box-sizing:border-box;margin:0}
body{font:16px/1.45 system-ui,sans-serif;color:#1c1917;background:${step > 2 ? '#f0f7f4' : '#fafaf9'};min-height:100dvh;display:grid;place-items:start center;padding:28px 20px}
main{width:min(100%,440px);display:grid;gap:22px}
h1{font-size:1.6rem;letter-spacing:-.01em}
label{display:grid;gap:6px;font-weight:600;font-size:.95rem}
input{font:inherit;font-size:1.3rem;height:54px;padding:0 14px;border:1px solid #d6d3d1;border-radius:12px;background:#fff}
.tips,.people{display:flex;gap:8px}
button{flex:1;height:48px;border:1px solid #d6d3d1;border-radius:12px;background:#fff;font:600 1rem system-ui;color:inherit}
button[aria-pressed=true]{background:#14532d;color:#fff;border-color:#14532d}
.total{padding:20px;border-radius:16px;background:#14532d;color:#fff;display:grid;gap:2px}
.total strong{font-size:${step > 2 ? '3.4rem' : '2.2rem'};line-height:1.1;font-variant-numeric:tabular-nums}
</style></head><body><main>
<h1>Split the bill</h1>
<label>Bill <input id="bill" inputmode="decimal" value="86.40"></label>
${
	step > 1
		? `<div><p style="font-weight:600;font-size:.95rem;margin-bottom:6px">Tip</p><div class="tips" id="tips"><button>15%</button><button aria-pressed="true">18%</button><button>20%</button></div></div>
<div><p style="font-weight:600;font-size:.95rem;margin-bottom:6px">People</p><div class="people" id="people"><button>2</button><button aria-pressed="true">3</button><button>4</button><button>5</button></div></div>
<section class="total" aria-live="polite"><span>Each pays</span><strong id="each">$33.98</strong><span id="sum">$101.95 with the tip</span></section>`
		: ''
}
</main><script>
const pick=(id)=>{const box=document.getElementById(id);box?.addEventListener('click',e=>{if(e.target.localName!=='button')return;for(const b of box.children)b.setAttribute('aria-pressed',b===e.target);count()})};
const on=(id)=>parseFloat(document.querySelector('#'+id+' [aria-pressed=true]').textContent);
const count=()=>{const sum=(parseFloat(bill.value)||0)*(1+on('tips')/100);each.textContent='$'+(sum/on('people')).toFixed(2);document.getElementById('sum').textContent='$'+sum.toFixed(2)+' with the tip'};
pick('tips');pick('people');bill.addEventListener('input',count);
</script></body></html>
`;
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
