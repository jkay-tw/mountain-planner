import {chooseSaveTarget,writeDownload} from './save-file.js?v=v086';

const fonts={chenyu:['辰宇落雁體','../assets/fonts/ChenYuluoyan-2.0-Thin.ttf'],naikai:['內海字體','../assets/fonts/NaikaiFont-Regular-Lite.ttf'],...Object.fromEntries([1,2,5,6,8].map(n=>['jason'+n,['清松手寫體 '+n,'../assets/fonts/JasonHandwriting'+n+'.ttf']]))};
const loaded=new Map();
async function loadFont(key){
 if(!loaded.has(key)){
  const promise=(async()=>{const face=new FontFace('track-'+key,`url("${new URL(fonts[key][1],import.meta.url).href}")`);await face.load();document.fonts.add(face)})();
  loaded.set(key,promise);promise.catch(()=>loaded.delete(key));
 }
 await loaded.get(key);return 'track-'+key;
}
const project=([lon,lat])=>({x:lon*Math.PI/180,y:-Math.log(Math.tan(Math.PI/4+Math.max(-85,Math.min(85,lat))*Math.PI/360))});
const defaultStyle=(size)=>({font:'sans-serif',size,color:'#254936',bold:false,italic:false,underline:false});
const fontCss=s=>`${s.italic?'italic ':''}${s.bold?'bold ':''}${s.size}px "${s.font}", sans-serif`;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export function titleBounds(ctx,text,style,position,width,height){
 ctx.font=fontCss(style);const w=Math.min(ctx.measureText(text).width,width-40),h=style.size*1.3;
 return {x:clamp(position.x*width-w/2,20,width-w-20),y:clamp(position.y*height-h/2,10,height-h-10),w,h};
}
function drawText(ctx,text,box,style){
 ctx.font=fontCss(style);ctx.fillStyle=style.color;ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(text,box.x,box.y+box.h/2,box.w);
 if(style.underline){ctx.beginPath();ctx.strokeStyle=style.color;ctx.lineWidth=Math.max(1,style.size/18);ctx.moveTo(box.x,box.y+box.h*.9);ctx.lineTo(box.x+box.w,box.y+box.h*.9);ctx.stroke()}
}
export function trackImageData({latest,days,hiddenDays,tripName}){
 if(!latest)return null;
 const visible=latest.days.filter(d=>!hiddenDays.has(d.dayIndex));
 const ids=new Set(days.flatMap((d,i)=>hiddenDays.has(i)?[]:(d.items||[]).filter(x=>x.type!=='rest'&&x.showInTable!==false).map(x=>x.type==='manual-location'?x.id:x.nodeId)));
 return {features:visible.flatMap(d=>d.features.map(f=>({...f,dayIndex:d.dayIndex}))),nodes:latest.waypoints.filter(n=>ids.has(n.nodeId)),gaps:visible.flatMap(d=>d.gaps),unlocated:latest.unlocated.filter(n=>ids.has(n.nodeId)),tripName};
}
export function gpxImageData(gpx){
 if(!gpx)return null;
 return {features:gpx.segments.filter(s=>s.length>=2).map((coordinates,dayIndex)=>({coordinates,dayIndex,sourceName:'匯入 GPX'})),nodes:gpx.waypoints.filter(p=>p.imageName).map(p=>({...p,name:p.imageName})),tripName:gpx.name.replace(/\.gpx$/i,''),gaps:[],unlocated:[],isGpx:true};
}
export function drawTrackImage(canvas,data,options,colors){
 const features=data.features.filter(f=>f.coordinates?.length>=2);
 if(!features.length)throw Error('目前所選日期沒有可繪製的路徑線形。');
 canvas.width=1600;canvas.height=1200;const ctx=canvas.getContext('2d');if(!ctx)throw Error('瀏覽器不支援圖片繪製。');
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 const include=p=>{const q=project(p);minX=Math.min(minX,q.x);maxX=Math.max(maxX,q.x);minY=Math.min(minY,q.y);maxY=Math.max(maxY,q.y)};
 for(const f of features)for(const p of f.coordinates)include(p);
 if(options.nodes)for(const n of data.nodes)if(n.coordinate)include(n.coordinate);
 const pad=160,top=options.title&&data.tripName?160:100,bottom=110,scale=Math.min((canvas.width-2*pad)/Math.max(maxX-minX,1e-9),(canvas.height-top-bottom)/Math.max(maxY-minY,1e-9));
 const map=p=>{const q=project(p);return {x:canvas.width/2+(q.x-(minX+maxX)/2)*scale,y:top+(canvas.height-top-bottom)/2+(q.y-(minY+maxY)/2)*scale}};
 ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=6;
 for(const f of features){ctx.beginPath();f.coordinates.forEach((p,i)=>{const q=map(p);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y)});ctx.strokeStyle=options.separate?colors[f.dayIndex%colors.length]:'#254936';ctx.globalAlpha=options.separate&&f.unconfirmedAccess ? .65 : 1;ctx.setLineDash(options.separate?(f.unconfirmedAccess?[4,10]:f.manual?[14,10]:[]):[]);ctx.stroke()}
 ctx.globalAlpha=1;ctx.setLineDash([]);ctx.fillStyle='#254936';
 const titleStyle={...defaultStyle(64),font:options.font||'sans-serif',...options.titleStyle},nodeStyle={...defaultStyle(36),font:options.font||'sans-serif',...options.nodeStyle};
 let titleBox=null;
 if(options.title&&data.tripName){titleBox=titleBounds(ctx,data.tripName,titleStyle,options.titlePosition||{x:.5,y:.065},canvas.width,canvas.height);drawText(ctx,data.tripName,titleBox,titleStyle)}
 const nodeBoxes=[];
 if(options.nodes){
  ctx.font=fontCss(nodeStyle);const boxes=titleBox?[titleBox]:[];
  const nodePoints=data.nodes.filter(x=>x.coordinate).map(x=>map(x.coordinate));
  const linePoints=features.flatMap(f=>{const stride=Math.max(1,Math.ceil(f.coordinates.length/500));return f.coordinates.filter((_,i)=>i%stride===0).map(map)});
  for(const [index,n] of data.nodes.entries()){if(!n.coordinate)continue;const p=map(n.coordinate);if(p.x<0||p.x>canvas.width||p.y<0||p.y>canvas.height)continue;
   ctx.fillStyle=nodeStyle.color;ctx.beginPath();ctx.arc(p.x,p.y,6,0,Math.PI*2);ctx.fill();ctx.font=fontCss(nodeStyle);
   const label=String(n.name||''),w=Math.min(ctx.measureText(label).width,600),h=nodeStyle.size*1.3;
   const choices=[[14,-h-8],[14,12],[-w-14,-h-8],[-w-14,12],[14,-2*h-12],[-w-14,-2*h-12]];
   const candidates=choices.map(([dx,dy])=>({x:clamp(p.x+dx,5,canvas.width-w-5),y:clamp(p.y+dy,5,canvas.height-h-35),w,h}));
   const intersects=(b,q,pad=0)=>q.x>=b.x-pad&&q.x<=b.x+b.w+pad&&q.y>=b.y-pad&&q.y<=b.y+b.h+pad;
   const score=b=>{let penalty=0;for(const o of boxes)if(b.x<o.x+o.w+6&&b.x+b.w+6>o.x&&b.y<o.y+o.h+4&&b.y+b.h+4>o.y)penalty+=10000;for(const q of nodePoints)if(intersects(b,q,7))penalty+=2500;for(const q of linePoints)if(intersects(b,q,4))penalty+=40;const nearX=clamp(p.x,b.x,b.x+b.w),nearY=clamp(p.y,b.y,b.y+b.h);return penalty+Math.hypot(p.x-nearX,p.y-nearY)};
   const key=n.nodeId!=null?'node:'+n.nodeId:'gpx:'+index,custom=options.nodePositions?.get(key);
   const b=custom?{x:clamp(custom.x*canvas.width-w/2,5,canvas.width-w-5),y:clamp(custom.y*canvas.height-h/2,5,canvas.height-h-5),w,h}:candidates.reduce((best,c)=>score(c)<score(best)?c:best);boxes.push(b);nodeBoxes.push({key,...b});
   if(custom||Math.hypot(p.x-clamp(p.x,b.x,b.x+b.w),p.y-clamp(p.y,b.y,b.y+b.h))>30){ctx.beginPath();ctx.strokeStyle=nodeStyle.color;ctx.lineWidth=1.5;ctx.moveTo(p.x,p.y);ctx.lineTo(clamp(p.x,b.x,b.x+b.w),clamp(p.y,b.y,b.y+b.h));ctx.stroke()}
   drawText(ctx,label,b,nodeStyle);
  }
 }
 // OSM-derived route geometry requires attribution when the image is shared.
 if(!data.isGpx){ctx.font='18px sans-serif';ctx.fillStyle='#254936';ctx.textAlign='right';ctx.textBaseline='bottom';ctx.fillText('© OpenStreetMap contributors',canvas.width-20,canvas.height-16)}
 options.onLayout?.(nodeBoxes);return titleBox;
}
const png=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG 產生失敗。')),'image/png'));

export function mountTrackImageExport({host,getSnapshot,getExportName,colors}){
 const button=document.createElement('button');button.type='button';button.textContent='匯出透明軌跡圖片';host.querySelector('.geometry-actions').append(button);
 const dialog=document.createElement('dialog');dialog.className='track-image-export';dialog.setAttribute('aria-labelledby','track-image-title');
 const styleControls=(key,name,size)=>`<div class="track-image-style" data-style-panel="${key}" ${key==='node'?'hidden':''}><div class="track-image-options"><label>字型 <select data-${key}-font>${Object.entries(fonts).map(([id,[label]])=>`<option value="${id}">${label}</option>`).join('')}</select></label><label>大小 <input data-${key}-size type="number" min="16" max="120" step="2" value="${size}"></label><label>顏色 <input data-${key}-color type="color" value="#254936"></label><label><input data-${key}-bold type="checkbox"> 粗體</label><label><input data-${key}-italic type="checkbox"> 斜體</label><label><input data-${key}-underline type="checkbox"> 底線</label></div></div>`;
 dialog.innerHTML=`<div class="track-image-header"><h2 id="track-image-title">匯出透明軌跡圖片</h2><button type="button" data-close aria-label="關閉匯出視窗">關閉</button></div><div class="track-image-options"><label><input type="checkbox" data-nodes checked> 節點名稱</label><label><input type="checkbox" data-title checked> 行程名稱</label><label>路線樣式 <select data-style><option value="separate">每日區分</option><option value="unified">完整路線（統一線型）</option></select></label><button type="button" data-reset-title>重置標題位置</button></div>${styleControls('title','行程名稱',64)}${styleControls('node','節點名稱',36)}<p>可在預覽圖拖曳標題；也可選取預覽圖後使用方向鍵移動。</p><p data-image-warning></p><p data-image-notice>參考路徑包含 OpenStreetMap 資料；圖片含來源標示。缺漏不會補線，統一線型不區分手動或未確認接入線。</p><p data-image-sources></p><div class="track-image-preview"><canvas tabindex="0" aria-label="透明軌跡圖片預覽，可使用方向鍵移動行程名稱"></canvas></div><div class="geometry-actions"><button type="button" data-image-copy>複製圖片</button><button type="button" data-image-save>下載 PNG</button><span role="status" data-image-status></span></div>`;
 host.append(dialog);
 const tabs=document.createElement('div');tabs.className='track-image-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','文字樣式');tabs.innerHTML='<button type="button" role="tab" aria-selected="true" data-tab="title">行程名稱</button><button type="button" role="tab" aria-selected="false" data-tab="node">節點名稱</button>';dialog.querySelector('[data-style-panel="title"]').before(tabs);
 tabs.onclick=e=>{const tab=e.target.closest('[data-tab]');if(!tab)return;tabs.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-selected',String(b===tab)));dialog.querySelectorAll('[data-style-panel]').forEach(p=>p.hidden=p.dataset.stylePanel!==tab.dataset.tab)};
 const canvas=dialog.querySelector('canvas'),warning=dialog.querySelector('[data-image-warning]'),status=dialog.querySelector('[data-image-status]'),copy=dialog.querySelector('[data-image-copy]'),save=dialog.querySelector('[data-image-save]');let revision=0,renderPromise=null,titlePosition={x:.5,y:.065},nodePositions=new Map(),nodeBoxes=[],lastDraw=null,titleBox=null,drag=null,gpxSource=null;
 dialog.querySelector('[data-image-warning]').previousElementSibling.textContent='可拖曳行程名稱或節點名稱；調整後以引線指向節點。放大後可拖曳空白處移動畫面。';
 const preview=dialog.querySelector('.track-image-preview'),actions=dialog.querySelector('.geometry-actions'),sourceInfo=document.createElement('div');sourceInfo.className='track-image-source-info';
 for(const selector of ['[data-image-warning]','[data-image-notice]','[data-image-sources]'])sourceInfo.append(dialog.querySelector(selector));
 preview.before(actions);preview.after(sourceInfo);
 let zoom=1;const zoomTools=document.createElement('div');zoomTools.className='track-preview-zoom';zoomTools.innerHTML='<button type="button" data-zoom-out aria-label="縮小預覽">−</button><input type="range" data-zoom-slider min="100" max="400" step="10" value="100" aria-label="預覽縮放比例"><span data-zoom-value>100%</span><button type="button" data-zoom-in aria-label="放大預覽">＋</button><button type="button" data-zoom-fit>回到完整畫面</button>';preview.before(zoomTools);
 const slider=zoomTools.querySelector('[data-zoom-slider]');
 const setZoom=(value,anchor=null,previousAnchor=anchor)=>{const oldRect=canvas.getBoundingClientRect();const origin=anchor&&previousAnchor?{x:(previousAnchor.x-oldRect.left)/oldRect.width,y:(previousAnchor.y-oldRect.top)/oldRect.height}:null;zoom=clamp(Math.round(value*10)/10,1,4);canvas.style.width=(zoom*100)+'%';preview.style.maxHeight=zoom===1?'none':'65vh';slider.value=String(Math.round(zoom*100));zoomTools.querySelector('[data-zoom-value]').textContent=slider.value+'%';if(origin){const rect=canvas.getBoundingClientRect();preview.scrollLeft+=rect.left+origin.x*rect.width-anchor.x;preview.scrollTop+=rect.top+origin.y*rect.height-anchor.y}else if(zoom===1){preview.scrollLeft=0;preview.scrollTop=0}};
 slider.oninput=()=>setZoom(Number(slider.value)/100);zoomTools.querySelector('[data-zoom-in]').onclick=()=>setZoom(zoom+.1);zoomTools.querySelector('[data-zoom-out]').onclick=()=>setZoom(zoom-.1);zoomTools.querySelector('[data-zoom-fit]').onclick=()=>setZoom(1);
 preview.addEventListener('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();setZoom(zoom+(e.deltaY<0?.1:-.1),{x:e.clientX,y:e.clientY})},{passive:false});
 const resetNodes=document.createElement('button');resetNodes.type='button';resetNodes.textContent='重置節點名稱位置';dialog.querySelector('[data-reset-title]').after(resetNodes);resetNodes.onclick=()=>{nodePositions.clear();redraw()};
 const icons={pen:'<path d="m4 20 4-.8L19 8.2 15.8 5 4.8 16z"/><path d="m14.5 6.3 3.2 3.2M4 20l.8-4"/>',pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3"/>',reset:'<path d="M4 11a8 8 0 1 1 2 6M4 4v7h7"/>',close:'<path d="M5 5l14 14M19 5 5 19"/>'};
 for(const [selector,icon] of [['[data-tab="title"]','pen'],['[data-tab="node"]','pin'],['[data-image-copy]','copy'],['[data-image-save]','download'],['[data-reset-title]','reset'],['[data-reset-title]+button','reset'],['[data-close]','close']]){const el=dialog.querySelector(selector);el.insertAdjacentHTML('afterbegin',`<svg class="track-ui-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[icon]}</svg>`)}
 const currentData=()=>gpxSource?gpxImageData(gpxSource()):trackImageData(getSnapshot());
 const style=key=>({font:dialog.querySelector(`[data-${key}-font]`).value,size:clamp(Number(dialog.querySelector(`[data-${key}-size]`).value)||36,16,120),color:dialog.querySelector(`[data-${key}-color]`).value,bold:dialog.querySelector(`[data-${key}-bold]`).checked,italic:dialog.querySelector(`[data-${key}-italic]`).checked,underline:dialog.querySelector(`[data-${key}-underline]`).checked});
 const options=()=>({nodes:dialog.querySelector('[data-nodes]').checked,title:dialog.querySelector('[data-title]').checked,separate:dialog.querySelector('[data-style]').value==='separate',titleStyle:style('title'),nodeStyle:style('node'),titlePosition});
 function redraw(){if(lastDraw){lastDraw.opts.titlePosition=titlePosition;lastDraw.opts.nodePositions=nodePositions;lastDraw.opts.onLayout=boxes=>{nodeBoxes=boxes};titleBox=drawTrackImage(canvas,lastDraw.data,lastDraw.opts,colors)}}
 function update(){
  const data=currentData();const valid=!!data?.features.some(f=>f.coordinates?.length>=2);copy.disabled=save.disabled=!valid;
  warning.textContent=data?(data.isGpx?'匯入 GPX：僅顯示檔案內的軌跡和路點；各段保持分開。':`所選日期：${data.gaps.length} 段缺少線形、${data.unlocated.length} 個節點未定位；僅輸出已知部分。`):'沒有可匯出的路徑。';
  dialog.querySelector('[data-image-notice]').hidden=!!data?.isGpx;
  dialog.querySelector('[data-style] option[value=separate]').textContent=data?.isGpx?'依軌跡分段區分':'每日區分';
  dialog.querySelector('[data-image-sources]').textContent=data?'所選路徑來源：'+([...new Set(data.features.map(f=>[f.sourceName,f.sourceUrl].filter(Boolean).join(' ')).filter(Boolean))].join('；')||'未提供') : '';
  if(!dialog.open||!valid){revision++;lastDraw=null;titleBox=null;if(!valid)canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height);return}
  const current=++revision,opts=options();lastDraw=null;titleBox=null;status.textContent='正在產生預覽…';copy.disabled=save.disabled=true;
  renderPromise=(async()=>{try{let fallback=false;await Promise.all([opts.titleStyle,opts.nodeStyle].map(async s=>{try{s.font=await loadFont(s.font)}catch{s.font='Microsoft JhengHei';fallback=true}}));if(current!==revision)return;lastDraw={data,opts};redraw();copy.disabled=save.disabled=false;status.textContent=fallback?'字型載入失敗，已改用系統字型。':'預覽已更新。'}catch(error){if(current===revision){status.textContent='預覽失敗：'+error.message;copy.disabled=save.disabled=true;}throw error}})();renderPromise.catch(()=>{});
 }
 button.onclick=()=>{if(gpxSource)nodePositions.clear();gpxSource=null;dialog.showModal();update()};dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{revision++;lastDraw=null;titleBox=null});
 dialog.addEventListener('input',e=>{if(e.target.matches('input,select')&&!e.target.matches('[data-zoom-slider]'))update()});dialog.addEventListener('change',e=>{if(e.target.matches('input[type=number]'))e.target.value=clamp(Number(e.target.value)||36,16,120);if(e.target.matches('input,select')&&!e.target.matches('[data-zoom-slider]'))update()});
 dialog.querySelector('[data-reset-title]').onclick=()=>{titlePosition={x:.5,y:.065};redraw()};
 const position=e=>{const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height}};
 const touches=new Map();let pinch=null,pan=null;
 const gesture=()=>{const [a,b]=[...touches.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(a.x-b.x,a.y-b.y)}};
 canvas.addEventListener('pointerdown',e=>{if(!lastDraw)return;if(e.pointerType==='touch'){touches.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);if(touches.size===2){drag=null;pan=null;canvas.classList.remove('is-panning');const g=gesture();pinch={startDistance:Math.max(g.distance,1),startZoom:zoom,last:g};e.preventDefault();return}if(touches.size>2){drag=null;pan=null;pinch=null;canvas.classList.remove('is-panning');return}}const p=position(e),inside=b=>b&&p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h;const box=[...nodeBoxes].reverse().find(inside)||(inside(titleBox)?titleBox:null);if(!box){if(e.pointerType==='mouse'&&e.button!==0)return;pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:preview.scrollLeft,top:preview.scrollTop};canvas.classList.add('is-panning');canvas.setPointerCapture(e.pointerId);e.preventDefault();return}drag={id:e.pointerId,key:box.key,dx:p.x-(box.x+box.w/2),dy:p.y-(box.y+box.h/2)};canvas.setPointerCapture(e.pointerId);e.preventDefault()});
 canvas.addEventListener('pointermove',e=>{if(touches.has(e.pointerId)){touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch&&touches.size===2){const g=gesture();setZoom(pinch.startZoom*g.distance/pinch.startDistance,g,pinch.last);pinch.last=g;e.preventDefault();return}}if(pan&&e.pointerId===pan.id&&touches.size<=1){preview.scrollLeft=pan.left-(e.clientX-pan.x);preview.scrollTop=pan.top-(e.clientY-pan.y);e.preventDefault();return}if(!drag||e.pointerId!==drag.id||touches.size>1)return;const p=position(e),next={x:clamp((p.x-drag.dx)/canvas.width,0,1),y:clamp((p.y-drag.dy)/canvas.height,0,1)};if(drag.key)nodePositions.set(drag.key,next);else titlePosition=next;redraw();e.preventDefault()});
 const endDrag=e=>{if(pan?.id===e.pointerId){pan=null;canvas.classList.remove('is-panning')}if(drag?.id===e.pointerId)drag=null;if(touches.has(e.pointerId)){touches.delete(e.pointerId);pinch=null;drag=null}};canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',endDrag);canvas.addEventListener('lostpointercapture',endDrag);
 canvas.addEventListener('keydown',e=>{if(!titleBox||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;const step=e.shiftKey ? .02 : .005;titlePosition={x:clamp(titlePosition.x+(e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0),0,1),y:clamp(titlePosition.y+(e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0),0,1)};redraw();e.preventDefault()});
 copy.onclick=async()=>{try{if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')throw Error('此瀏覽器不支援複製圖片，請使用下載 PNG。');const blob=(async()=>{await renderPromise;return png(canvas)})();await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);status.textContent='已複製圖片。'}catch(error){status.textContent='無法複製圖片，請使用下載 PNG。'}};
 save.onclick=async()=>{try{const data=currentData(),name=data.isGpx?(data.tripName.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').slice(0,100)||'GPX軌跡')+'.png':getExportName('png',{partial:!!(data.gaps.length||data.unlocated.length)});const handle=await chooseSaveTarget(name,'image/png','png');await renderPromise;await writeDownload(await png(canvas),name,handle);status.textContent='已產生 PNG。'}catch(error){if(error.name!=='AbortError')status.textContent='下載失敗：'+error.message}};
 return {update,openGpx:getGpx=>{gpxSource=getGpx;nodePositions.clear();titlePosition={x:.5,y:.065};dialog.showModal();update()}};
}
