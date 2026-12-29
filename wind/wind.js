'use strict';
const $=id=>document.getElementById(id);
const columns={
 wind:['WS_100','WS_69W','WS_38W','WD_97','WD_35'],
 met:['AT_95','RH_95','BP_93','GustFactor','TI_10min'],
 ma:['MA_10min','MA_1h','MA_6h','MA_1mo']
};
const keys=Object.values(columns).flat();
const names=['100 m','69 m W','38 m W','97 m','35 m','95 m','95 m','93 m','Gust factor','TI · 10 min','10 min','1 hour','6 hours','30 days'];
const colors=['#27bfaf','#7eacff','#f29ee4','#ffbb5e','#caa1ff','#ff9986','#65c2ff','#67e2b1','#ffae6e','#58d3f4','#77ffe0','#fe8ba8','#ceabff','#e5ed82'];
const groups={
 speed:['Wind speed','m/s',[0,1,2]],dir:['Wind direction','°',[3,4]],avg:['100 m average','m/s',[10,11,12,13]],
 temp:['Air temperature','°C',[5]],rh:['Humidity','%',[6]],bp:['Air pressure','hPa',[7]],
 gust:['Gust factor','ratio',[8]],ti:['Turbulence · 10 min','ratio',[9]]
};
const modes={wind:['speed','dir','avg'],met:['temp','rh','bp'],turb:['gust','ti']};
const enabled=new Set([0,3,5,6,7,8,9,10]);
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const pad=n=>String(n).padStart(2,'0');
const mono='Consolas,monospace';
let meta,monthsList,month,mode='wind',first,N,start=0,span,cursor,pinned=false,ready=false;
let values={},panes=[],plot={},frame=0,dirty=true,drag=null,inspector={},overviewCache=null;
const worker=new Worker('decode.js'), cache=new Map(),pending=new Map();
let serial=0;
function date(i){return new Date(first+i*60000)}
function label(i,year=false){
 const t=date(i);
 return pad(t.getUTCDate())+' '+months[t.getUTCMonth()]+(year?' '+t.getUTCFullYear():'')+' '+pad(t.getUTCHours())+':'+pad(t.getUTCMinutes());
}
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
const valid=Number.isFinite;
function report(msg,retry=false){
 const notice=$('notice');
 notice.hidden=!msg;notice.textContent=msg;
 if(retry){
  const b=document.createElement('button');b.textContent='Retry';b.onclick=()=>load(month,true);notice.append(b);
 }
}
function refresh(){
 const needed=[mode==='wind'?'wind':'met'];
 if(mode==='wind'&&groups.avg[2].some(i=>enabled.has(i)))needed.push('ma');
 const wanted=needed.map(k=>month+'-'+k);
 for(const key of pending.keys())if(!wanted.includes(key)){
  worker.postMessage({key,cancel:true});pending.delete(key);
 }
 ready=false;values={};
 for(const k of needed){
  const key=month+'-'+k, entry=cache.get(key);
  if(entry){cache.delete(key);cache.set(key,entry);Object.assign(values,entry)}
  else if(!pending.has(key)){
   pending.set(key,++serial);worker.postMessage({key,serial,count:N,columns:columns[k]});
  }
 }
 if(pending.size){
  report('Loading '+months[Number(month.slice(4))-1]+' '+month.slice(0,4)+'…');
  $('timestamp').textContent='—';$('stats').replaceChildren();$('coverage').textContent='';
  $('statsTitle').textContent='';$('interval').textContent='Loading observations…';
  $('csv').disabled=true; $('overview').style.visibility='hidden';
  for(const out of Object.values(inspector))out.textContent='—';
  return;
 }
 report('');ready=true;$('csv').disabled=false;$('overview').style.visibility='';
 invalidate();
}
worker.onmessage=({data:{key,serial:request,arrays,columns:ids,error}})=>{
 if(pending.get(key)!==request)return;
 pending.delete(key);
 if(error){
  for(const k of pending.keys())worker.postMessage({key:k,cancel:true});
  pending.clear();report('Unable to load this month.',true);return;
 }
 cache.set(key,Object.fromEntries(ids.map((name,i)=>[keys.indexOf(name),arrays[i]])));
 while(cache.size>7)cache.delete(cache.keys().next().value);
 refresh();
};
worker.onerror=()=>report('Please reload to start the data reader.');
function initial(){
 span=Math.min(N,10080);
 start=month==='201603'?(Date.UTC(2016,2,19)-first)/60000:0;
 cursor=start+Math.floor(span*.70);pinned=false;
}
function load(m,keep=false){
 const whole=span===N;
 month=m; $('month').value=m;
 $('previous').disabled=m===monthsList[0];$('following').disabled=m===monthsList.at(-1);
 first=Date.parse(meta[m][0]+'Z');N=meta[m][1];
 if(!keep){
  const previousLength=span;
  initial();
  if(previousLength){span=whole?N:Math.min(previousLength,N);start=clamp(start,0,N-span);cursor=start+Math.floor(span*.7)}
 }
 drag=null;overviewCache=null;refresh();
}
function buildPanel(){
 $('channels').replaceChildren();inspector={};
 for(const g of modes[mode]){
  const [title,unit,ids]=groups[g], block=document.createElement('div');
  block.innerHTML='<div class="group"><span>'+title+'</span><span>'+unit+'</span></div>';
  for(const id of ids){
   const row=document.createElement('div');
   row.className='channel';row.style.setProperty('--c',colors[id]);
   row.innerHTML='<label title="'+keys[id]+'"><input type="checkbox" aria-label="'+title+' '+names[id]+'">'+names[id]+'</label><output>—</output>';
   const input=row.querySelector('input');
   input.checked=enabled.has(id);
   input.onchange=()=>{
    if(input.checked)enabled.add(id);else enabled.delete(id);
    if(!activeIds().length){enabled.add(id);input.checked=true;return}
    overviewCache=null;refresh();
   };
   inspector[id]=row.querySelector('output');block.append(row);
  }
  $('channels').append(block);
 }
}
const activeIds=()=>modes[mode].flatMap(g=>groups[g][2]).filter(id=>enabled.has(id));
function panels(){
 const ids=mode==='wind'?[[0,1,2,10,11,12,13],[3,4]]:modes[mode].map(g=>groups[g][2]);
 return ids.map((list,i)=>({name:modes[mode][i],ids:list.filter(n=>enabled.has(n))})).filter(g=>g.ids.length);
}
function setup(id){
 const canvas=$(id),w=canvas.clientWidth,h=canvas.clientHeight,k=Math.min(2,devicePixelRatio||1);
 if(canvas.width!==Math.round(w*k)||canvas.height!==Math.round(h*k)){
  canvas.width=Math.round(w*k);canvas.height=Math.round(h*k);
 }
 const c=canvas.getContext('2d');c.setTransform(k,0,0,k,0,0);c.clearRect(0,0,w,h);
 return {c,w,h};
}
function line(c,x,y,x2,y2,color){
 c.beginPath();c.strokeStyle=color;c.lineWidth=1;c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();
}
function extent(data,a,b){
 let min=Infinity,max=-Infinity,sum=0,n=0;
 for(let i=a;i<b;i++){
  const v=data[i];if(!valid(v))continue;
  if(v<min)min=v;if(v>max)max=v;sum+=v;n++;
 }
 return {min,max,mean:n?sum/n:NaN,n};
}
function scaleFor(pane,steps){
 if(pane.name==='dir')return [0,360,90];
 let lo=Infinity,hi=-Infinity;
 for(const i of pane.ids){
  const {min,max}=extent(values[i],start,start+span);lo=Math.min(lo,min);hi=Math.max(hi,max);
 }
 if(!valid(lo))return [0,1,.5];
 if(['speed','ti','gust','rh'].includes(pane.name))lo=Math.min(lo,0);
 if(hi===lo)hi=lo+1;
 const ideal=(hi-lo)/steps,base=10**Math.floor(Math.log10(ideal));
 const tick=[1,2,2.5,5,10].find(v=>v*base>=ideal)*base||base*10;
 return [Math.floor(lo/tick)*tick,Math.ceil(hi/tick)*tick,tick];
}
// Draw extrema in time order in each pixel bucket. Never join missing runs or wrap across north.
function series(c,data,a,n,w,x,y,color,dir=false,thickness=1.15){
 const step=Math.max(1,Math.floor(n/w));
 let last=-1;
 c.beginPath();c.strokeStyle=color;c.lineWidth=thickness;
 function emit(i){
  if(i===last)return;
  if(last<0||(dir&&Math.abs(data[i]-data[last])>180))c.moveTo(x(i),y(data[i]));
  else c.lineTo(x(i),y(data[i]));
  last=i;
 }
 for(let j=a;j<a+n;j+=step){
  const end=Math.min(a+n,j+step);
  let min=-1,max=-1;
  for(let i=j;i<end;i++){
   if(!valid(data[i])){
    if(min>=0){emit(Math.min(min,max));emit(Math.max(min,max));emit(i-1)}
    last=min=max=-1;continue;
   }
   if(dir&&i>j&&min>=0&&Math.abs(data[i]-data[i-1])>180){
    emit(Math.min(min,max));emit(Math.max(min,max));emit(i-1);last=min=max=-1;
   }
   if(min<0){min=max=i;if(last<0)emit(i)}
   if(data[i]<data[min])min=i;if(data[i]>data[max])max=i;
  }
  if(min>=0){emit(Math.min(min,max));emit(Math.max(min,max))}
 }
 if(valid(data[a+n-1]))emit(a+n-1);
 c.stroke();
}
function area(c,data,x,y,bottom,width){
 const gradient=c.createLinearGradient(0,y(extent(data,start,start+span).max),0,bottom);
 gradient.addColorStop(0,'#2edabd42');gradient.addColorStop(1,'#2edabd04');
 c.fillStyle=gradient;
 const step=Math.max(1,Math.floor(span/width));
 // Close each continuous run separately so missing samples remain blank.
 let i=start;
 while(i<start+span){
  if(!valid(data[i])){i++;continue}
  c.beginPath();c.moveTo(x(i),bottom);
  const first=i;
  while(i<start+span&&valid(data[i])){
   if((i-first)%step===0)c.lineTo(x(i),y(data[i]));
   i++;
  }
  c.lineTo(x(i-1),y(data[i-1]));c.lineTo(x(i-1),bottom);c.fill();
 }
}
function plotAll(){
 const {c,w,h}=setup('chart'),mobile=w<560;
 const left=mobile?39:49,right=w-10,width=right-left;
 const x=i=>left+(i-start)/(span-1)*width;
 panes=panels();plot={left,right,width,h,w,x};
 const count=panes.length,each=(h-25)/count;
 const ticks=[5,10,15,30,60,120,180,360,720,1440,2880,4320,7200,10080,14400,21600].find(m=>m>=span/(width/(mobile?64:98)))||43200;
 const origin=first/60000+start;
 const grid=[];
 for(let t=Math.ceil(origin/ticks)*ticks;t<origin+span;t+=ticks)grid.push(t-origin+start);
 c.textBaseline='middle';
 for(const [k,p] of panes.entries()){
  const top=k*each+24,bottom=(k+1)*each-9;
  const [lo,hi,tick]=scaleFor(p,each<135?3:5);
  const y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
  Object.assign(p,{top,bottom,y});
  const [title,unit]=groups[p.name];
  c.font='600 12px Arial';c.fillStyle='#c8d9e3';c.textAlign='left';
  c.fillText(title+'  ('+unit+')',3,top-15);
  c.font='11px '+mono;c.textAlign='right';
  for(let v=lo;v<=hi+tick*.01;v+=tick){
   const py=Math.round(y(v))+.5;
   line(c,left,py,right,py,'#223344');c.fillStyle='#90a9bc';
   c.fillText(p.name==='dir'?['N','E','S','W','N'][v/90]:String(+v.toFixed(4)),left-9,py);
  }
  for(const i of grid){
   const px=Math.round(x(i))+.5;
   line(c,px,top,px,bottom,'#1a2d3d');
   if(k===count-1){
    const text=ticks>=1440?label(i).slice(0,6):(date(i).getUTCHours()===0&&date(i).getUTCMinutes()===0?label(i).slice(0,6):label(i).slice(-5));
    (plot.ticks??=[]).push([text,Math.min(px,w-23)]);
   }
  }
  c.save();c.beginPath();c.rect(left,top-1,width,bottom-top+2);c.clip();
  let any=false;
  if(p.name==='speed'&&p.ids.includes(0)&&extent(values[0],start,start+span).n){
   area(c,values[0],x,y,bottom,width);
  }
  for(const id of p.ids){
   if(!extent(values[id],start,start+span).n)continue;
   any=true;
   c.globalAlpha=id===0&&p.ids.some(v=>v>=10) ? .63 : .92;
   series(c,values[id],start,span,width,x,y,colors[id],p.name==='dir',id>=10?1.45:1.1);
  }
  c.restore();
  if(!any){c.fillStyle='#a1b8c9';c.textAlign='center';c.fillText('No readings in this interval',left+width/2,(top+bottom)/2)}
 }
 $('interval').textContent=label(start)+'  —  '+label(start+span-1);
 for(const b of $('ranges').children)b.setAttribute('aria-pressed',(+b.dataset.size||N)===span);
 summary();overview();
}
function primary(){
 const ids=activeIds();
 return ids.find(id=>extent(values[id],0,N).n)||ids[0];
}
function summary(){
 const id=primary(),data=values[id],s=extent(data,start,start+span);
 const title=groups[modes[mode].find(g=>groups[g][2].includes(id))];
 $('statsTitle').textContent=keys[id]+'  /  '+title[1];
 const fmt=v=>valid(v)?v.toFixed(2):'—';
 const stats=[['Minimum',s.min],['Maximum',s.max]];
 let mean=s.mean;
 if(id===3||id===4){
  let sx=0,sy=0;
  for(let i=start;i<start+span;i++)if(valid(data[i])){const a=data[i]*Math.PI/180;sx+=Math.cos(a);sy+=Math.sin(a)}
  mean=Math.hypot(sx,sy)>1e-8?(Math.atan2(sy,sx)*180/Math.PI+360)%360:NaN;
 }
 stats.splice(1,0,[id===3||id===4?'Circular mean':'Mean',mean]);
 $('stats').innerHTML=stats.map(([l,v])=>'<div class="stat"><span>'+l+'</span><b>'+fmt(v)+'</b></div>').join('');
 $('coverage').textContent=s.n.toLocaleString('en-US')+' / '+span.toLocaleString('en-US')+' valid samples';
}
function overview(){
 const {c,w,h}=setup('overview'),id=primary(),data=values[id];
 const x=i=>i/N*w;
 if(!overviewCache||overviewCache.width!==c.canvas.width||overviewCache.height!==c.canvas.height){
  const base=overviewCache=document.createElement('canvas');
  base.width=c.canvas.width;base.height=c.canvas.height;
  const pen=base.getContext('2d');pen.setTransform(c.getTransform());
  const {min,max}=extent(data,0,N);
  if(valid(min))series(pen,data,0,N,w,x,v=>h-5-(h-10)*(v-min)/(max-min||1),colors[id],id===3||id===4,1);
 }
 c.drawImage(overviewCache,0,0,w,h);
 const l=x(start),r=x(start+span);
 c.fillStyle='#06111dc4';c.fillRect(0,0,l,h);c.fillRect(r,0,w-r,h);
 c.fillStyle='#63cfef13';c.fillRect(l,0,r-l,h);c.strokeStyle='#75c9cc';c.strokeRect(l+.5,.5,r-l-1,h-1);
 c.fillStyle='#a2ebdf';
 for(const px of [l,r])c.fillRect(clamp(px-2,0,w-4),h/2-8,4,16);
}
function inspect(){
 const {c,w,h}=setup('overlay');
 const x=plot.x(cursor);
 $('timestamp').textContent=label(cursor,true);
 $('pin').textContent=pinned?'Unpin':'Pin';$('pin').setAttribute('aria-pressed',pinned);
 for(const [id,out] of Object.entries(inspector)){
  const v=values[id]?.[cursor];out.textContent=valid(v)?v.toFixed(3):'—';
 }
 const px=clamp(x-46,0,w-92);
 c.font='11px '+mono;c.textAlign='center';c.fillStyle='#96afbf';
 for(const [text,at] of plot.ticks||[])if(at<px-24||at>px+116)c.fillText(text,at,h-10);
 if(x<plot.left||x>plot.right)return;
 c.setLineDash([3,4]);
 for(const p of panes)line(c,x,p.top,x,p.bottom,'#c3ddecaa');
 c.setLineDash([]);
 for(const p of panes)for(const id of p.ids){
  const v=values[id][cursor];if(!valid(v))continue;
  c.beginPath();c.arc(x,p.y(v),3.6,0,Math.PI*2);c.fillStyle=colors[id];c.fill();
  c.strokeStyle='#102231';c.lineWidth=1.6;c.stroke();
 }
 c.fillStyle='#cde8ea';c.fillRect(px,h-25,92,23);
 c.fillStyle='#0d2231';c.font='bold 11px '+mono;c.textAlign='center';c.fillText(label(cursor),px+46,h-10);
}
function invalidate(full=true){
 dirty=dirty||full;
 if(!frame)frame=requestAnimationFrame(()=>{
  frame=0;if(!ready)return;
  if(dirty){plotAll();dirty=false}
  inspect();
 });
}
function view(from,length){
 if(!ready)return;
 span=clamp(Math.round(length),Math.min(N,30),N);
 start=clamp(Math.round(from),0,N-span);
 if(cursor<start||cursor>=start+span){cursor=start+Math.floor(span/2);pinned=false}
 invalidate();
}
function zoom(len,ratio=.5){
 len=clamp(Math.round(len),Math.min(30,N),N);
 view(start+(span-len)*ratio,len);
}
function fraction(e){return clamp((e.clientX-$('overlay').getBoundingClientRect().left-plot.left)/plot.width,0,1)}
const stage=$('overlay'),over=$('overview');
function at(e){return start+Math.round(fraction(e)*(span-1))}
stage.onwheel=e=>{
 if(!ready||!plot.width||e.ctrlKey||e.metaKey)return;
 const factor=e.deltaY>0?1.25:.8;
 if((span>=N&&factor>1)||(span<=30&&factor<1))return;
 e.preventDefault();zoom(span*factor,fraction(e));
};
stage.onpointerdown=e=>{
 if(!ready||!e.isPrimary||e.button!==0)return;
 stage.setPointerCapture(e.pointerId);
 drag={target:stage,px:e.clientX,start,moved:false};
};
stage.onpointermove=e=>{
 if(!ready||!plot.width)return;
 if(drag?.target===stage){
  const dx=e.clientX-drag.px;
  if(Math.abs(dx)>4)drag.moved=true;
  if(drag.moved)view(drag.start-dx*(span-1)/plot.width,span);
 }else if(!pinned&&e.pointerType!=='touch'){
  cursor=at(e);invalidate(false);
 }
};
stage.onpointerup=e=>{
 if(drag?.target===stage&&!drag.moved&&ready){
  const i=at(e);
  pinned=e.pointerType==='touch'||!pinned||cursor!==i;cursor=i;invalidate(false);
 }
 drag=null;
};
stage.onpointercancel=()=>drag=null;
stage.onkeydown=e=>{
 if(!ready)return;
 if(e.key==='Escape')pinned=false;
 else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  cursor=clamp(cursor+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?60:1),start,start+span-1);pinned=true;
 }else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?span*2:span/2,(cursor-start)/(span-1));
 else return;
 e.preventDefault();invalidate(false);
};
over.onpointerdown=e=>{
 if(!ready||!e.isPrimary||e.button!==0)return;
 over.setPointerCapture(e.pointerId);
 const {left,width}=over.getBoundingClientRect(),x=e.clientX-left;
 const l=start/N*width,r=(start+span)/N*width;
 const dist=Math.min(Math.abs(x-l),Math.abs(x-r));
 const side=dist<=Math.min(13,(r-l)*.3)?(x<(l+r)/2?'left':'right'):'pan';
 if(side==='pan'&&(x<l||x>r))view(x/width*N-span/2,span);
 drag={target:over,px:e.clientX,start,span,side};
};
over.onpointermove=e=>{
 const w=over.clientWidth;
 if(!ready)return;
 if(drag?.target!==over){
  const x=e.clientX-over.getBoundingClientRect().left;
  over.style.cursor=Math.min(Math.abs(x-start/N*w),Math.abs(x-(start+span)/N*w))<10?'ew-resize':'grab';return;
 }
 const dx=Math.round((e.clientX-drag.px)*N/w),end=drag.start+drag.span;
 if(drag.side==='left'){
  const l=clamp(drag.start+dx,0,end-30);view(l,end-l);
 }else if(drag.side==='right')view(drag.start,clamp(drag.span+dx,30,N-drag.start));
 else view(drag.start+dx,drag.span);
};
over.onpointerup=over.onpointercancel=()=>drag=null;
$('pin').onclick=()=>{if(ready){pinned=!pinned;invalidate(false)}};
$('reset').onclick=()=>{if(ready){initial();invalidate()}};
$('ranges').onclick=e=>{
 const b=e.target.closest('button');if(!b||!ready)return;
 const len=+b.dataset.size||N;view(cursor-Math.floor(len/2),len);
};
$('modes').onclick=e=>{
 const b=e.target.closest('button');if(!b||!month)return;
 mode=b.dataset.mode;
 for(const button of $('modes').children)button.setAttribute('aria-pressed',b===button);
 overviewCache=null;buildPanel();refresh();
};
$('month').onchange=e=>load(e.target.value);
$('previous').onclick=()=>{if(month)load(monthsList[monthsList.indexOf(month)-1])};
$('following').onclick=()=>{if(month)load(monthsList[monthsList.indexOf(month)+1])};
$('csv').onclick=()=>{
 if(!ready)return;
 const indices=activeIds(),lines=['TIMESTAMP,'+indices.map(i=>keys[i]).join(',')];
 for(let i=start;i<start+span;i++){
  lines.push(date(i).toISOString().slice(0,19).replace('T',' ')+','+indices.map(id=>valid(values[id][i])?values[id][i].toFixed(3):'').join(','));
 }
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'}));
 a.download='BSMI-'+month+'-'+mode+'-'+start+'-'+span+'.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};
new ResizeObserver(()=>invalidate()).observe(stage.parentElement);
async function init(){
 try{
  meta=await (await fetch('data/months.json')).json();
  monthsList=Object.keys(meta).sort();
  for(const m of monthsList)$('month').add(new Option(months[+m.slice(4)-1]+' '+m.slice(0,4),m));
  buildPanel();load('201603');
 }catch{report('Could not load the archive. Reload the page to retry.')}
}
init();
