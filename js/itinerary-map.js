import {bindNameEnter} from './name-enter.js';
import {itineraryExportName} from './export-name.js';
import {bindRouteDrag} from './route-drag.js';
import {mountReview} from './osm-pilot-review.js?v=waypoint-card-4';
import {joinLegCoordinates} from './dem-profile.js';
import {attachOsmPlanner} from './osm-planner-integration.js?v=compactedit1123';
import {addFreeImagery} from './free-imagery.js';
import {attachPathEditor} from './path-editor-ui.js?v=editonoff1124';
import {chooseSaveTarget,writeDownload,reportSaveError} from './save-file.js?v=v086';
import {placeMapLabels} from './map-label-layout.js?v=daylabels1124';
import {twd97Label} from './twd97.js?v=v0731';
import {nodeAliases} from './node-aliases.js?v=aliases1';
import {resolveItineraryGeometry,geometryToGpx,formatTerrain,terrainDistanceNote,renderTerrainProfile,terrainDayColor,distanceMeters} from './itinerary-geometry.js?v=shared-profile-heading';
import {mountTrackImageExport} from './track-image-export.js?v=drag-pan-1';

// Optional path edits use the host editor callback; map failure must not block the DAY editor.
export function createItineraryMap({host,getDays,getTripName=()=>'',getRoute=()=>null,initialData=null,getNode=()=>null,getExportName=(ext,options)=>itineraryExportName({dayCount:getDays().length},ext,options),onChange=()=>{},onRenameManual=()=>{},onDeleteManual=()=>{}}){
  let data=initialData,map=null,group=null,labelGroup=null,latest=null,ready=null,selectedNode=null;
  let editor=null,imagery=null,osmPlanner=null;
  const hiddenDays=new Set();
  const colors=Array.from({length:10},(_,i)=>terrainDayColor(i));
  host.innerHTML='<summary>行程地圖與 GPX</summary><div class="geometry-body"><div class="geometry-actions"><button type="button" data-action="load">載入行程地圖</button><button type="button" data-action="fit" disabled>縮放至行程</button><button type="button" data-action="export" disabled>匯出候選 GPX</button><button type="button" data-toggle-profiles aria-expanded="false">每日剖面</button></div><p class="geometry-label-hint">點選節點標籤，可查看海拔與座標</p><div class="geometry-summary"><p data-status role="status">地圖尚未載入。</p><div data-legend class="geometry-legend" aria-label="每日路線圖例"></div></div><ul data-warnings></ul><p data-dem-status role="status" hidden></p><div data-profile class="terrain-profiles" hidden></div><div data-map class="itinerary-map" aria-label="行程候選路徑地圖"></div><div class="geometry-source"><span>地圖 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · 高程：<a href="https://rudymap.tw/">魯地圖 DEM</a></span><details><summary>資料來源與說明</summary><p>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>，ODbL 1.0。規劃座標另參考 TWMap、Happyman 與具來源記錄點。參考線形包含 OSM 步行路網與另有標示的山友歷史行跡；不代表即時通行狀態。缺座標或缺線形會逐段提示，統計只計已知部分。OSM 全臺快照：2026-11-03。高度來源：<a href="https://rudymap.tw/">魯地圖 DEM mix v2026</a>，約30m格網估算。</p></details></div></div>';
  const status=host.querySelector('[data-status]'),warnings=host.querySelector('[data-warnings]'),load=host.querySelector('[data-action="load"]'),exp=host.querySelector('[data-action="export"]'),fit=host.querySelector('[data-action="fit"]');
  const profiles=host.querySelector('[data-profile]'),profileToggle=host.querySelector('[data-toggle-profiles]');
  const imageExport=mountTrackImageExport({host,getSnapshot:()=>({latest,days:getDays(),hiddenDays,tripName:getTripName()}),getExportName,colors});
  profileToggle.onclick=()=>{profiles.hidden=!profiles.hidden;profileToggle.setAttribute('aria-expanded',String(!profiles.hidden))};
  function refresh(){
    if(!data)return;
    latest=resolveItineraryGeometry(getDays(),data);
    const demStatus=host.querySelector('[data-dem-status]');
    if(demStatus&&!demStatus.dataset.busy){const stale=getDays().some((day,index)=>day.items.some(item=>item.demSnapshot&&JSON.stringify(item.demSnapshot.shape)!==JSON.stringify(joinLegCoordinates(latest.days[index].features.filter(f=>f.toItemId===item.id)))));if(stale){demStatus.dataset.transient='true';demStatus.hidden=false;demStatus.textContent='路徑已變更，高度需更新；舊快照不會套用到新線形。';}else if(latest.days.some(day=>day.features.some(f=>!f.profile))){demStatus.dataset.transient='true';demStatus.hidden=false;demStatus.textContent='部分路徑高度尚未取得，可更新 DEM；資料缺漏仍會標示未知。';}else if(demStatus.dataset.transient){demStatus.hidden=true;demStatus.textContent='';delete demStatus.dataset.transient;}}
    status.innerHTML=`水平距離 ${(latest.distanceMeters/1000).toFixed(2)} km · ${latest.gaps.length||latest.unlocated.length?`${latest.gaps.length} 段缺漏 · ${latest.unlocated.length} 點未定位`:'路徑完整'}<small class="distance-note">${terrainDistanceNote(latest)}</small>`;
    warnings.replaceChildren();
    const notes=[...latest.unlocated.map(n=>`${n.name}：${n.note}`),...latest.days.flatMap(d=>d.features.filter(f=>f.routingAmbiguity).map(f=>`Day ${d.dayIndex+1} ${f.from} → ${f.to}：${f.routingAmbiguity}`)),...latest.gaps.map(g=>`Day ${g.dayIndex+1} ${g.from} → ${g.to}：${g.reason}`)];
    for(const message of notes){const li=document.createElement('li');li.textContent=message;warnings.append(li)}
    const hasTracks=latest.days.some(d=>d.features.length);
    imageExport.update();
    exp.disabled=!hasTracks&&!latest.waypoints.length;exp.textContent=!hasTracks?'匯出節點 GPX':latest.gaps.length?'匯出部分參考 GPX':'匯出參考 GPX';
    host.querySelector('[data-profile]').innerHTML=latest.days.filter(d=>d.features.length||d.gaps.length).map(d=>`<details><summary>Day ${d.dayIndex+1} 高度剖面 · ${formatTerrain(d,{partial:!!d.gaps.length})}</summary>${renderTerrainProfile(d)}</details>`).join('');
    const legend=host.querySelector('[data-legend]');legend.replaceChildren();
    for(const day of latest.days){
      if(!day.features.length&&!day.gaps.length)continue;
      const label=document.createElement('label'),checkbox=document.createElement('input'),swatch=document.createElement('span'),text=document.createElement('span');
      checkbox.type='checkbox';checkbox.checked=!hiddenDays.has(day.dayIndex);checkbox.setAttribute('aria-label',`顯示 Day ${day.dayIndex+1} 路線`);
      checkbox.onchange=()=>{if(checkbox.checked)hiddenDays.delete(day.dayIndex);else hiddenDays.add(day.dayIndex);refresh()};
      swatch.className='geometry-swatch';swatch.style.backgroundColor=colors[day.dayIndex%colors.length];
      text.innerHTML=`Day ${day.dayIndex+1} · 水平距離 ${(day.distanceMeters/1000).toFixed(2)} km${day.gaps.length?` · ${day.gaps.length} 段缺漏`:''}<small class="distance-note">${terrainDistanceNote(day)}</small>`;
      label.append(checkbox,swatch,text);legend.append(label);
    }
    if(!map)return;
    group.clearLayers();
    for(const day of latest.days)for(const f of day.features){
      if(hiddenDays.has(day.dayIndex))continue;
      const label=document.createElement('span');label.textContent=`Day ${day.dayIndex+1} ${f.from} → ${f.to}（${f.sourceName} 參考）`;
      if(f.sourceUrl){const a=document.createElement('a');a.href=f.sourceUrl;a.target='_blank';a.rel='noreferrer';a.textContent=' 查看來源';label.append(a)}
      const points=f.coordinates.map(p=>[p[1],p[0]]);
      L.polyline(points,{interactive:false,weight:7,color:map.hasLayer(imagery?.aerial)?'#111820':'#ffffff',opacity:.65}).addTo(group);
      L.polyline(points,{interactive:false,weight:5,dashArray:f.unconfirmedAccess?'3 7':f.manual?'10 8':null,opacity:f.unconfirmedAccess?0.65:1,color:colors[day.dayIndex%colors.length]}).addTo(group);
      // A continuous, transparent target keeps dashed lines usable on touch screens.
      const line=L.polyline(points,{pane:'routeEditPane',bubblingMouseEvents:false,weight:24,opacity:0.01,color:colors[day.dayIndex%colors.length]}).addTo(group);
      const context={manual:!!f.manual,scope:f.coordinates.map(p=>p.slice(0,2)),intervalKey:f.intervalKey,sourceName:f.sourceName,sourceUrl:f.sourceUrl};
      const openRoutePopup=event=>{
        if(performance.now()<(map._pathDragUntil||0))return;
        if(!editor?.isEnabled()){line.bindPopup(label).openPopup(event.latlng);return}
        editor.select(day.dayIndex,f.toItemId);const geometry=editableGeometry(day.dayIndex,f.toItemId),box=document.createElement('div');box.className='path-popup';
        const p=document.createElement('p');p.textContent=f.unconfirmedAccess?'未確認接入線':f.manual?'手動連接':'自動路網';box.append(p);
        const failureReason=f.failureReason||getDays()[day.dayIndex]?.items.find(item=>item.id===f.toItemId)?.pathEdit?.routingError;if(failureReason){const reason=document.createElement('p');reason.textContent=failureReason;box.append(reason);}
        if(geometry){const at=[event.latlng.lng,event.latlng.lat],toggle=document.createElement('button');toggle.type='button';toggle.textContent=f.manual?'嘗試自動連接':'改為手動連接';toggle.onclick=clickEvent=>{clickEvent.preventDefault();clickEvent.stopPropagation();editor.toggleAt(day.dayIndex,f.toItemId,geometry,at,context);};box.append(toggle);const add=document.createElement('button');add.type='button';add.textContent='加入行程點';add.onclick=clickEvent=>{clickEvent.preventDefault();clickEvent.stopPropagation();editor.nameForm(box,name=>editor.splitAt(day.dayIndex,f.toItemId,geometry,at,name,context));};box.append(add);}
        line.bindPopup(box,{autoPan:true,autoPanPadding:[16,16],autoPanPaddingTopLeft:[16,56],maxWidth:240,className:'path-map-popup'}).openPopup(event.latlng);
      };
      line.on('click',openRoutePopup);
      let ghost=null;
      const clearGhost=()=>{if(ghost){map.removeLayer(ghost);ghost=null;}};
      const unbind=bindRouteDrag({element:line.getElement(),map,enabled:()=>!!editor?.isEnabled()&&!!editableGeometry(day.dayIndex,f.toItemId),
        onPreview:(start,end,moved)=>{if(!moved)return;if(!ghost)ghost=L.polyline([start,end],{pane:'routeEditPane',interactive:false,color:'#f58220',weight:4,dashArray:'5 5'}).addTo(map);else ghost.setLatLngs([start,end]);},
        onFinish:(start,end)=>{clearGhost();const geometry=editableGeometry(day.dayIndex,f.toItemId);if(geometry)editor.insertAt(day.dayIndex,f.toItemId,geometry,[start.lng,start.lat],[end.lng,end.lat],context);},
        onTap:(latlng,originalEvent)=>openRoutePopup({latlng,originalEvent}),onCancel:clearGhost});
      line.on('remove',unbind);
    }
    const visibleIds=new Set(getDays().flatMap((d,i)=>hiddenDays.has(i)?[]:(d.items||[]).filter(x=>x.type!=='rest').map(x=>x.type==='manual-location'?x.id:x.nodeId)));
    const visible=latest.waypoints.filter(n=>visibleIds.has(n.nodeId));
    if(selectedNode&&!visible.some(n=>n.nodeId===selectedNode))selectedNode=null;
    for(const n of visible){
      const marker=L.circleMarker([n.coordinate[1],n.coordinate[0]],{radius:5,color:'#254936',fillOpacity:.9}).addTo(group);
      marker.on('click',e=>{L.DomEvent.stopPropagation(e);if(manualItem(n.nodeId))openManual(n);else{selectedNode=selectedNode===n.nodeId?null:n.nodeId;drawLabels()}});
    }
    drawLabels();
    fit.disabled=!group.getBounds().isValid();
  }
  function editableGeometry(dayIndex,toId){
    const items=(getDays()[dayIndex]?.items||[]).filter(i=>i.type!=='rest'),index=items.findIndex(i=>i.id===toId),from=items[index-1];
    if(!from)return null;const features=latest.days[dayIndex].features.filter(f=>f.toItemId===toId);if(!features.length||features.some(f=>f.fromItemId!==from.id||f.viaItemIds?.length))return null;
    const points=[];for(const feature of features){const coords=feature.coordinates;if(points.length&&distanceMeters(points.at(-1),coords[0])>2)return null;points.push(...(points.length?coords.slice(1):coords).map(p=>p.slice(0,2)))}
    return points.length>=2&&points.length<=5000?points:null;
  }
  function manualItem(id){return getDays().flatMap(d=>d.items||[]).find(item=>item.type==='manual-location'&&item.id===id)}
  function openManual(n){
    const item=manualItem(n.nodeId);if(!item)return;
    const box=document.createElement('div'),label=document.createElement('label'),input=document.createElement('input'),save=document.createElement('button');
    box.className='path-popup';label.textContent='手動節點名稱';input.type='text';input.value=item.name;input.maxLength=250;input.setAttribute('aria-label','手動節點名稱');label.append(input);
    save.type='button';save.textContent='儲存名稱';save.onclick=()=>{onRenameManual(item.id,input.value);map.closePopup()};bindNameEnter(input,()=>save.click());box.append(label,save);const remove=document.createElement('button');remove.type='button';remove.textContent='刪除節點';remove.onclick=()=>{map.closePopup();onDeleteManual(item.id)};box.append(remove);
    const coordinate=document.createElement('p');coordinate.textContent=twd97Label(n.coordinate);box.append(coordinate);
    box.prepend(coordinate);L.popup({autoPan:true,autoPanPadding:[16,16],autoPanPaddingTopLeft:[16,56],maxWidth:240,className:'path-map-popup'}).setLatLng([n.coordinate[1],n.coordinate[0]]).setContent(box).openOn(map);
  }
  function drawLabels(){
    if(!map||!latest||!labelGroup)return;
    labelGroup.clearLayers();
    const visibleIds=new Set(getDays().flatMap((d,i)=>hiddenDays.has(i)?[]:(d.items||[]).filter(x=>x.type!=='rest').map(x=>x.type==='manual-location'?x.id:x.nodeId)));
    const nodes=latest.waypoints.filter(n=>visibleIds.has(n.nodeId));
    const point=n=>map.latLngToContainerPoint([n.coordinate[1],n.coordinate[0]]);
    const points=nodes.map(point),segments=[];
    for(const day of latest.days)if(!hiddenDays.has(day.dayIndex))for(const f of day.features){
      const coords=f.coordinates.map(p=>map.latLngToContainerPoint([p[1],p[0]]));
      for(let i=1;i<coords.length;i++)segments.push([coords[i-1],coords[i]]);
    }
    function measure(element){
      element.classList.add('geometry-label-measure');host.append(element);
      const rect=element.getBoundingClientRect();element.remove();element.classList.remove('geometry-label-measure');
      return {w:Math.ceil(rect.width),h:Math.ceil(rect.height)};
    }
    function nodeLabel(n){
      const button=document.createElement('button');button.type='button';button.className='geometry-map-label geometry-map-node';
      const title=document.createElement('span');title.textContent=n.name;button.append(title);
      const selected=n.nodeId===selectedNode;button.setAttribute('aria-expanded',String(selected));
      if(selected){const height=document.createElement('span');height.className='geometry-label-height';height.textContent=Number.isFinite(n.elevationMeters)?`約 ${Math.round(n.elevationMeters).toLocaleString('en-US')} m`:'高度未取得';button.append(height);
        const coord=document.createElement('span');coord.className='geometry-label-coordinate';coord.textContent=twd97Label(n.coordinate);button.append(coord);
        const aliases=nodeAliases(getNode(n.nodeId));
        if(aliases.length){const details=document.createElement('span');details.className='geometry-label-aliases';details.textContent='別稱：'+aliases.join('、');button.append(details)}
      }
      button.onclick=e=>{e.stopPropagation();if(manualItem(n.nodeId)){openManual(n);return}selectedNode=selected?null:n.nodeId;drawLabels()};
      return {element:button,point:point(n),selected,...measure(button)};
    }
    const selected=nodes.filter(n=>n.nodeId===selectedNode).map(nodeLabel);
    const dayLabels=latest.days.filter(d=>!hiddenDays.has(d.dayIndex)&&d.features.length).map(day=>{
      const longest=day.features.reduce((a,b)=>a.distanceMeters>=b.distanceMeters?a:b),p=longest.coordinates[Math.floor(longest.coordinates.length/2)];
      const element=document.createElement('span');element.className='geometry-map-label geometry-map-day';element.textContent=`Day ${day.dayIndex+1}`;element.style.borderColor=colors[day.dayIndex%colors.length];
      return {element,point:map.latLngToContainerPoint([p[1],p[0]]),dayLabel:true,...measure(element)};
    });
    const labels=[...selected,...nodes.filter(n=>n.nodeId!==selectedNode).map(nodeLabel),...dayLabels];
    for(const item of placeMapLabels(labels,points,segments,map.getSize())){
      const {box,element}=item;
      const icon=L.divIcon({className:'geometry-label-icon',html:element,iconSize:[box.w,box.h],iconAnchor:[0,0]});
      L.marker(map.containerPointToLatLng([box.x,box.y]),{icon,keyboard:false}).addTo(labelGroup);
    }
  }
  async function initialize(){
    status.textContent='正在載入節點座標與地圖…';
    if(!data){const response=await fetch('data/geometry/planner-terrain-v1.json?v=v084');if(!response.ok)throw Error('候選線形載入失敗');data=await response.json()}
    if(!window.L)throw Error('地圖元件無法載入，請檢查網路後重試。');
    if(!map){
      map=L.map(host.querySelector('[data-map]')).setView([24.388,121.266],13);map.createPane('routeEditPane').style.zIndex=450;
      const tracksPane=map.createPane('happymanTracksPane');tracksPane.style.zIndex=250;tracksPane.style.pointerEvents='none';
      map.on('zoomend moveend',drawLabels);
      const osm=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map);
      const corridor=L.featureGroup(data.spans.filter(s=>!s.aggregate).map(s=>{const line=L.polyline(s.coordinates.map(p=>[p[1],p[0]]),{color:'#00a9db',weight:3,opacity:.9,bubblingMouseEvents:false});line.on('click',event=>editor?.addOnSpan(s,event.latlng));return line}));
      const layers=L.control.layers({'OpenStreetMap':osm},{'上河行程參考線形（非完整 OSM）':corridor}).addTo(map);
      imagery=addFreeImagery({L,map,layers,onError:message=>{status.textContent=message}});
      const happyman=L.tileLayer('https://tile.happyman.idv.tw/mp/service?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=happyman&STYLE=default&TILEMATRIXSET=gm_grid&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image%2Fpng',{
        pane:'happymanTracksPane',minZoom:7,maxZoom:19,opacity:.7,attribution:'行跡參考 © <a href="https://twmap.happyman.idv.tw/map/" target="_blank" rel="noreferrer">Happyman／山友貢獻</a>'
      });
      layers.addOverlay(happyman,'Happyman 山友行跡（參考疊圖）');
      const overlayOptions=document.createElement('details'),overlaySummary=document.createElement('summary'),overlayText=document.createElement('p'),opacity=document.createElement('input'),opacityLabel=document.createElement('label');
      overlaySummary.textContent='Happyman 行跡疊圖說明';overlayText.textContent='可在地圖圖層選單開啟。行跡與文字為來源圖磚內容，僅供參考，不會自動納入尋路、DAY 或 GPX。個別行跡的作者、日期及原始檔請至來源網站查詢。';
      opacity.type='range';opacity.min='0';opacity.max='1';opacity.step='.1';opacity.value='.7';opacity.setAttribute('aria-label','Happyman 行跡透明度');opacity.oninput=()=>happyman.setOpacity(Number(opacity.value));opacityLabel.append(document.createTextNode('行跡透明度 '),opacity);overlayOptions.append(overlaySummary,overlayText,opacityLabel);host.querySelector('.geometry-source').append(overlayOptions);
      happyman.on('tileerror',()=>{status.textContent='Happyman 圖磚暫時無法載入；可關閉該圖層，行程仍可編輯。'});
      fetch('https://tiles.rudymap.tw/tilejson').then(r=>{if(!r.ok)throw Error();return r.json()}).then(t=>{
        if(!Array.isArray(t.tiles)||typeof t.tiles[0]!=='string'||typeof t.attribution!=='string')throw Error();
        layers.addBaseLayer(L.tileLayer(t.tiles[0],{maxZoom:t.maxzoom||18,minZoom:t.minzoom||7,attribution:t.attribution}),'魯地圖');
      }).catch(()=>{const p=document.createElement('li');p.textContent='魯地圖目前無法載入，可先使用 OpenStreetMap。';warnings.append(p)});
      map.on('baselayerchange',()=>refresh());
      group=L.featureGroup().addTo(map);labelGroup=L.layerGroup().addTo(map);
      editor=attachPathEditor({host,map,getDays,getRoute,data,onChange,refitNetwork:(day,toId,force)=>osmPlanner?.refit(day,toId,force)});
      osmPlanner=attachOsmPlanner({host,getDays,data,onChange,onStatus:message=>editor?.setStatus(message)});
      mountReview(host.querySelector('[data-map]'),map,{layers,onExportImage:getGpx=>imageExport.openGpx(getGpx)});
    }
    refresh();load.hidden=true;map.invalidateSize();if(group.getBounds().isValid())map.fitBounds(group.getBounds(),{padding:[25,25],maxZoom:16});
  }
  function startLoading(){
    if(ready||load.hidden)return;
    load.hidden=true;load.disabled=true;
    ready=initialize().catch(error=>{status.textContent=error.message;load.textContent='重新載入地圖';load.hidden=false;load.disabled=false}).finally(()=>{ready=null});
  }
  load.onclick=startLoading;
  fit.onclick=()=>{if(group?.getBounds().isValid())map.fitBounds(group.getBounds(),{padding:[25,25],maxZoom:16})};
  host.addEventListener('toggle',event=>{if(event.target!==host||!host.open)return;if(map&&load.hidden)requestAnimationFrame(()=>map.invalidateSize());else startLoading()});
  if(host.open)startLoading();
  exp.onclick=async()=>{
    refresh();
    const hasTracks=latest.days.some(d=>d.features.length);
    if((latest.gaps.length||latest.unlocated.length||!hasTracks)&&!confirm(`${!hasTracks?'目前僅可匯出已定位節點。':''}有 ${latest.gaps.length} 段缺少線形、${latest.unlocated.length} 個節點未定位。僅匯出已取得部分，各段分開且不補直線，是否繼續？`))return;
    const name=getExportName('gpx',{partial:latest.gaps.length>0||latest.unlocated.length>0});
    try{const handle=await chooseSaveTarget(name,'application/gpx+xml','gpx');const blob=new Blob([geometryToGpx(latest,data,{allowPartial:latest.gaps.length>0,allowWaypointsOnly:!hasTracks})],{type:'application/gpx+xml'});await writeDownload(blob,name,handle)}catch(error){reportSaveError(error)}
  };
  return {update:()=>{try{refresh();editor?.refresh()}catch(error){status.textContent=error.message;exp.disabled=true}}};
}
