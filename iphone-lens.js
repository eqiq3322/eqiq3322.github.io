// iPhone Safari cannot use the SVG displacement map as a backdrop.
// Paint the measured lines under the bar, then magnify thin horizontal
// slices toward its rim. The real document and navigation stay interactive.
const bar = document.querySelector('header');
const main = document.querySelector('main');
const reduced = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more), print');
const lens = document.createElement('canvas');
const sheet = document.createElement('canvas');
const out = lens.getContext('2d');
const ink = sheet.getContext('2d');
lens.setAttribute('aria-hidden','true');
lens.className = 'iphone-lens';
lens.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-2;pointer-events:none;'+
 'background:transparent;border-radius:inherit;filter:saturate(1.35) brightness(.98) blur(.95px)';

let runs = [], slices = [], width, height, scale, frame, dirty = true;
let sheetTop, sheetLeft;
const margin = 150;

function measure() {
 const box = bar.getBoundingClientRect();
 width = Math.round(box.width);
 height = Math.round(box.height);
 scale = Math.min(2, devicePixelRatio);
 lens.width = sheet.width = Math.round(width*scale);
 lens.height = Math.round(height*scale);
 sheet.height = Math.round((height+margin*2)*scale);
 ink.setTransform(scale,0,0,scale,0,0);
 ink.textBaseline = 'middle';
 runs = [];
 // Read actual line breaks after layout, including links and enlarged text.
 const walker = document.createTreeWalker(main,NodeFilter.SHOW_TEXT);
 const range = document.createRange();
 let node;
 while ((node=walker.nextNode())) {
  if (!node.data.trim()) continue;
  const style=getComputedStyle(node.parentElement);
  const font=[style.fontStyle,style.fontWeight,style.fontSize,style.fontFamily].join(' ');
  let line;
  for (const word of node.data.matchAll(/\S+/gu)) {
   range.setStart(node,word.index);
   range.setEnd(node,word.index+word[0].length);
   for (const rect of range.getClientRects()) {
    if (!rect.width || !rect.height) continue;
    const y=rect.top+scrollY;
    if (!line || Math.abs(y-line.top)>.5) {
     line={top:y,bottom:y+rect.height,x:rect.left+scrollX,font,color:style.color,
      start:word.index,underline:style.textDecorationLine.includes('underline')};
     runs.push(line);
    }
    line.text=node.data.slice(line.start,word.index+word[0].length).replace(/\s+/g,' ');
    line.width=rect.right+scrollX-line.x;
   }
  }
 }
 for(const el of main.querySelectorAll('img, section, aside, .entry')) {
  const rect=el.getBoundingClientRect(), style=getComputedStyle(el);
  const top=rect.top+scrollY, bottom=rect.bottom+scrollY, x=rect.left+scrollX;
  if(el.tagName==='IMG') runs.push({el,top,bottom,x,width:rect.width});
  else {
   if(parseFloat(style.borderLeftWidth)) runs.push({x,top,bottom,width:parseFloat(style.borderLeftWidth),color:style.borderLeftColor});
   if(parseFloat(style.borderBottomWidth)) runs.push({x,top:bottom-1,bottom,width:rect.width,color:style.borderBottomColor});
   if(parseFloat(style.borderTopWidth)) runs.push({x,top,bottom:top+1,width:rect.width,color:style.borderTopColor});
  }
 }
 // Sample the same curved shoulder as the desktop lens. Precompute the
 // geometry on resize, so scrolling needs no pixel readback or SVG filters.
 slices=[];
 const sample=y=>{
  const edge=Math.max(0,1-Math.min(y,height-y)/18);
  const slope=2*y/height-1;
  return y-8.5*(.31*slope*Math.abs(slope)**.3+.88*Math.sign(slope)*edge*edge*(3-2*edge));
 };
 for(let y=0;y<height;y++){
  const start=sample(y), end=sample(y+1);
  const inset=1.2+4*Math.abs(2*(y+.5)/height-1)**1.5;
  slices.push([inset*scale, Math.min(start,end)*scale, (width-2*inset)*scale,
   Math.max(.5,Math.abs(end-start))*scale,0,y*scale,lens.width,scale]);
 }
 sheetTop=undefined;
 dirty=false;
}

// Cache a small strip above and below the lens, never a full-page bitmap.
function paintStrip(left,top) {
 sheetLeft=left;
 sheetTop=top-margin;
 ink.fillStyle='white';
 ink.fillRect(0,0,width,height+margin*2);
 for(const run of runs) {
  if(run.bottom<sheetTop || run.top>sheetTop+height+margin*2) continue;
  const x=run.x-left, y=run.top-sheetTop, h=run.bottom-run.top;
  if(run.el) {
   if(run.el.naturalWidth) ink.drawImage(run.el,x,y,run.width,h);
   continue;
  }
  ink.fillStyle=run.color;
  if(!run.text) {ink.fillRect(x,y,run.width,h);continue;}
  ink.font=run.font;
  ink.save();
  ink.translate(x,y+h/2);
  ink.scale(run.width/Math.max(1,ink.measureText(run.text).width),1);
  ink.fillText(run.text,0,0);
  ink.restore();
  if(run.underline) ink.fillRect(x,y+h-1,run.width,1);
 }
}
function draw() {
 frame=0;
 if(reduced.matches) {lens.remove();return;}
 if(dirty) measure();
 const box=bar.getBoundingClientRect();
 const top=box.top+scrollY, left=box.left+scrollX;
 if(sheetTop===undefined || left!==sheetLeft || top<sheetTop || top>sheetTop+margin*2) paintStrip(left,top);
 const offset=(top-sheetTop)*scale;
 for(const [x,y,w,h,dx,dy,dw,dh] of slices) {
  out.drawImage(sheet,x,offset+y,w,h,dx,dy,dw,dh);
 }
 if(!lens.isConnected) bar.prepend(lens);
}
function schedule(){
 if(!frame && !reduced.matches) frame=requestAnimationFrame(draw);
}
function invalidate(){
 dirty=true;
 if(reduced.matches) lens.remove();
 else schedule();
}
if(out && ink && window.ResizeObserver){
 const observer=new ResizeObserver(invalidate);
 observer.observe(main);
 observer.observe(bar);
 addEventListener('scroll',schedule,{passive:true});
 // Safari's collapsing address bar changes viewport height on scroll.
 // Only recompute line breaks when the observed content boxes change.
 addEventListener('resize',schedule);
 addEventListener('pageshow',invalidate);
 main.addEventListener('load',invalidate,true);
 reduced.addEventListener('change',invalidate);
 document.fonts.ready.then(invalidate);
 schedule();
}
