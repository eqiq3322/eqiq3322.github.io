'use strict';
const $ = selector => document.querySelector(selector);
const frame = $('iframe');
const settingsLine = /^const options = (.+);$/m;
const controls = [
 ['bend','Refraction',0,42,1,''],
 ['edge','Edge width',4,30,1,' px'],
 ['split','RGB separation',0,5,.1,' px'],
 ['blur','Blur',0,5,.1,' px'],
 ['glow','Rim light',0,2,.05,'×'],
 ['tint','Hue shift',0,360,1,'°'],
 ['speed','Scroll response',0,3,.1,'×'],
 ['height','Bar height',42,80,1,' px']
];
let template, defaults, settings, pending;
const presets = {
 Original:{},
 Clear:{bend:13,edge:10,split:.4,blur:.3,glow:.45,speed:.7},
 Prism:{bend:34,edge:23,split:4,blur:.6,glow:1.85,tint:105,speed:1.8}
};
function html() {
 const json = JSON.stringify(settings).replace(/</g,'\\u003c');
 return template.replace(settingsLine, () => 'const options = '+json+';');
}
function render(){
 pending = 0;
 frame.contentWindow.applyGlass(settings);
 if ($('#source').open) $('#code').value = html();
}
function update(name){
 $('#status').textContent = '';
 for (const button of document.querySelectorAll('[data-preset]')) {
  button.setAttribute('aria-pressed', String(button.dataset.preset === name));
 }
 for (const [key,,,,,unit] of controls) {
  $('#'+key).value = settings[key];
  $('output[for="'+key+'"]').value = settings[key]+unit;
 }
 if (!pending) pending = requestAnimationFrame(render);
}
function preset(name,keepBrand=true){
 settings = {...defaults,...presets[name]};
 if (keepBrand) settings.brand = $('#brand').value || defaults.brand;
 $('#brand').value = settings.brand;
 update(name);
}
function init(){
 const win=frame.contentWindow;
 if (!win.applyGlass) throw Error('Preview unavailable');
 for (const [key,label,min,max,step] of controls) {
  const row=document.createElement('label');
  row.className='control';
  row.htmlFor=key;
  row.innerHTML=label+'<output for="'+key+'"></output><input id="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'">';
  row.querySelector('input').oninput=e=>{
   settings[key]=e.target.valueAsNumber;
   update();
  };
  $('#sliders').append(row);
 }
 $('#brand').oninput=e=>{settings.brand=e.target.value || defaults.brand;update()};
 $('form').onsubmit=e=>e.preventDefault();
 $('form').onreset=e=>{e.preventDefault();preset('Original',false)};
 for (const button of document.querySelectorAll('[data-preset]')) {
  button.onclick=()=>preset(button.dataset.preset);
 }
 preset('Original');
 const mode=()=>{ $('#mode').textContent=win.document.querySelector('.iphone-lens')?'iPhone Safari':win.document.querySelector('.lens')?'SVG displacement':'Backdrop blur' };
 new MutationObserver(mode).observe(win.document.querySelector('header'),{childList:true,attributeFilter:['class']});
 mode();
 const maxScroll=()=>Math.max(1,win.document.documentElement.scrollHeight-win.innerHeight);
 const sync=()=>{$('#scroll').value=win.scrollY/maxScroll()*1000};
 $('#scroll').oninput=e=>win.scrollTo(0,maxScroll()*e.target.value/1000);
 win.addEventListener('scroll',sync,{passive:true});
 win.addEventListener('resize',sync);
 win.document.querySelectorAll('nav a').forEach(a=>a.onclick=e=>{
  e.preventDefault();
  if(a.hash==='#top') win.scrollTo(0,0);
  else win.document.querySelector(a.hash).scrollIntoView();
 });
 win.scrollTo(0,win.document.querySelector('img').offsetTop+10);
 sync();
 $('#source').ontoggle=()=>{if($('#source').open) $('#code').value=html()};
 $('#code').value=html();
 $('#copy').onclick=()=>copy(html(),$('#status'),'HTML');
 $('#download').onclick=()=>save(html(),'liquid-glass.html','text/html');
 $('fieldset').disabled=$('#copy').disabled=$('#download').disabled=false;
}
async function copy(value,status,label){
 try{
  await navigator.clipboard.writeText(value);
 }catch{
  const area=document.createElement('textarea');
  area.value=value;
  area.style.cssText='position:fixed;top:0;opacity:0';
  document.body.append(area);
  area.select();
  let ok=false;
  try{ok=document.execCommand('copy')}catch{}
  area.remove();
  if(!ok){
   if(label==='HTML'){
    $('#source').open=true; $('#code').value=value; $('#code').select();
   }else{
    const range=document.createRange();
    range.selectNodeContents($('#instructions'));
    getSelection().removeAllRanges(); getSelection().addRange(range);
   }
   status.textContent='Text selected. Use Copy or download the file.';
   return;
  }
 }
 status.textContent=label+' copied.';
}
function save(value,name,mime){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([value],{type:mime+';charset=utf-8'}));
 link.download=name;
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
const guide='Liquid Glass Lab — Setup guide\n\n'+$('#instructions').innerText;
$('#copyGuide').onclick=()=>copy(guide,$('#guideStatus'),'Guide');
$('#saveGuide').onclick=()=>save(guide,'glass-setup.txt','text/plain');
const failed=()=>{$('#status').textContent='Could not load preview. Refresh the page to retry.'};
fetch('template.html').then(response=>{
 if(!response.ok) throw Error(response.status);
 return response.text();
}).then(text=>{
 template=text;
 defaults=JSON.parse(template.match(settingsLine)[1]);
 frame.onload=()=>{try{init()}catch(err){failed();console.error(err)}};
 frame.srcdoc=template;
}).catch(failed);
