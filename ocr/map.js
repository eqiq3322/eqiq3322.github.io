const el = id => document.getElementById(id);
const chart = el('map');
const coarse = matchMedia('(pointer: coarse)');
async function start(){
 const response = await fetch('observations.json');
 if (!response.ok) throw new Error('Observation file unavailable');
 const {rows,geo,legend,grid} = await response.json();
 const trace = {
  type:'scattergeo', mode:'markers',
  lat:rows.map(r=>r[1]), lon:rows.map(r=>r[2]), customdata:rows,
  marker:{color:rows.map(r=>r[3]),colorscale:legend,cmin:0,cmax:30,showscale:false,size:coarse.matches?4.5:6,opacity:.88},
  hovertemplate:'<b>%{customdata[0]}</b><br>%{lat:.2f}°N · %{lon:.2f}°E<br>Center: %{customdata[5]} hPa<br>Wind: %{customdata[3]:.2f} m/s<br>Tower: %{customdata[4]:.1f} hPa<extra></extra>'
 };
 document.querySelector('.scale').style.background='linear-gradient(90deg,'+legend.map(([x,c])=>c+' '+x*100+'%').join(',')+')';
 Object.assign(geo,{showland:true,landcolor:'#e1eaee',bgcolor:'#f8fbfc',coastlinecolor:'#607d88',countrycolor:'#92aab4'});
 for(const axis of [geo.lataxis,geo.lonaxis])axis.gridcolor='#b6c8d0';
 for(const t of grid){
  t.hoverinfo='skip';
  if(t.line)Object.assign(t.line,{color:'#446571',width:1.2});
  if(t.textfont)Object.assign(t.textfont,{size:10,color:'#395964'});
 }
 const layout={
  geo,showlegend:false,margin:{l:4,r:4,b:4,t:4},paper_bgcolor:'#f8fbfc',
  hovermode:coarse.matches?false:'closest',hoverdistance:12,dragmode:'pan',
  hoverlabel:{bgcolor:'#102f3a',bordercolor:'#fff',font:{color:'#fff',size:13}}
 };
 const config={displayModeBar:false,responsive:true,scrollZoom:true,
  topojsonURL:new URL('./',location.href).href};
 await Plotly.newPlot(chart,[trace,...grid],layout,config);
 el('status').hidden=true;
 let current=592;
 const target=el('target');
 function updateMarker(){
  const node=chart.querySelectorAll('.scattergeo .point')[current];
  const bounds=chart.getBoundingClientRect();
  const rect=node?.getBoundingClientRect();
  target.hidden=!rect?.width || rect.left<bounds.left || rect.top<bounds.top ||
   rect.right>bounds.right || rect.bottom>bounds.bottom;
  if(!target.hidden){
   target.style.left=rect.left+rect.width/2-bounds.left+'px';
   target.style.top=rect.top+rect.height/2-bounds.top+'px';
  }
 }
 function select(i){
  current=(i+rows.length)%rows.length;
  const [date,lat,lon,wind,tower,pressure]=rows[current];
  el('date').textContent=date;
  el('count').textContent=(current+1).toLocaleString('en-US')+' of '+rows.length.toLocaleString('en-US');
  el('lat').textContent=lat.toFixed(2)+'° N';
  el('lon').textContent=lon.toFixed(2)+'° E';
  el('pressure').innerHTML=pressure+' <small>hPa</small>';
  el('wind').innerHTML=wind.toFixed(2)+' <small>m/s</small>';
  el('tower').innerHTML=tower.toFixed(1)+' <small>hPa</small>';
  el('warning').hidden=tower>=900;
  updateMarker();
 }
 select(current);
 chart.on('plotly_hover',event=>{
  const p=event.points[0];
  if(p?.curveNumber===0)select(p.pointNumber);
 });
 chart.on('plotly_afterplot',updateMarker);
 chart.on('plotly_relayout',updateMarker);
 chart.on('plotly_relayouting',()=>{target.hidden=true});
 el('next').onclick=()=>select(current+1);
 el('prev').onclick=()=>select(current-1);
 // Use actual projected screen positions, including after pan and zoom.
 let down;
 chart.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY}},true);
 chart.addEventListener('pointerup',e=>{
  if(!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)return;
  let best=20, index=-1;
  chart.querySelectorAll('.scattergeo .point').forEach((point,i)=>{
   const box=point.getBoundingClientRect();
   if(!box.width)return;
   const dist=Math.hypot(box.x+box.width/2-e.clientX,box.y+box.height/2-e.clientY);
   if(dist<best){best=dist;index=i}
  });
  if(index!==-1)select(index);
 },true);
 const zoom=f=>Plotly.relayout(chart,{'geo.projection.scale':Math.min(20,Math.max(1,chart._fullLayout.geo.projection.scale*f))});
 el('minus').onclick=()=>zoom(1/1.5);
 el('plus').onclick=()=>zoom(1.5);
 el('reset').onclick=()=>Plotly.relayout(chart,{'geo.projection.scale':1,'geo.center':{},'geo.projection.rotation.lon':120});
 el('save').onclick=()=>Plotly.downloadImage(chart,{format:'png',scale:2,filename:'east-asia-high-pressure'});
}
start().catch(err=>{
 console.error(err);
 el('status').hidden=false;
 el('status').innerHTML='Unable to load the interactive map. <a href="../ocr.png">Open the original figure</a>';
});
