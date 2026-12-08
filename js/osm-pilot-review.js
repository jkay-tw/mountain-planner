import {MainlandWorkerClient} from './mainland-worker-client.js?v=horizontal-profile';
import {renderComparisonProfile,comparisonProfileData,comparisonDistanceLabels} from './gpx-comparison-profile.js?v=gpx-elevation-gain-2';
export function mountReview(mapHost,initialMap=null,{advancedHost=null,layers=null,onExportImage=null}={}){
 const panel=document.createElement('details');panel.className='gpx-comparison';
 panel.innerHTML='<summary>GPX 比較 <span data-import-state>未匯入</span></summary><div class="gpx-comparison-body"><label>匯入 GPX（最多 25 MiB、100,000 個軌跡點） <input id="review-file" type="file" accept=".gpx"></label><button id="review-remove" hidden>移除匯入</button><button data-gpx-dem hidden>使用 DEM 估算剖面</button><button data-gpx-original hidden>顯示原始 GPX</button><p id="review-status" role="status">可匯入軌跡與目前行程比較；只在本機處理。</p><div id="import-profile" hidden></div></div>';
 mapHost.after(panel);const $=s=>panel.querySelector(s),profile=$('#import-profile'),status=$('#review-status'),state=$('[data-import-state]'),remove=$('#review-remove');
 // Sample inspection stays inside the advanced tools, outside the main flow.
 const sample=document.createElement('details');sample.className='osm-sample-review';sample.innerHTML='<summary>樣本與候選檢查</summary><p data-extent>手動載入樣本後顯示其範圍。</p><div data-candidate-profile></div>';(advancedHost||panel).append(sample);
 if(initialMap&&!advancedHost)sample.hidden=true;
 document.addEventListener('pilot-route',event=>{const data=comparisonProfileData([event.detail]);sample.querySelector('[data-candidate-profile]').textContent=`候選 2D ${(data.distance/1000).toFixed(2)} km、${event.detail.length} 個原頂點；目前行程 DEM 請查看每日剖面。`;});
 let comparisonMap=initialMap,imported=null,original=null,derived=null,generation=0,selectionId=0;const demClient=new MainlandWorkerClient(),demButton=$('[data-gpx-dem]'),originalButton=$('[data-gpx-original]');
 const imageButton=document.createElement('button');imageButton.type='button';imageButton.textContent='匯出 GPX 透明軌跡圖片';imageButton.hidden=true;remove.after(imageButton);imageButton.onclick=()=>{if(original)onExportImage?.(()=>visibleGpx())};
 const waypointPanel=document.createElement('details');waypointPanel.hidden=true;waypointPanel.className='gpx-waypoint-visibility';waypointPanel.innerHTML='<summary><svg class="gpx-waypoint-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg><span class="gpx-waypoint-title">路點名稱顯示</span><span data-waypoint-count></span><span class="gpx-waypoint-chevron" aria-hidden="true"></span></summary><div><button type="button" data-all>全選</button> <button type="button" data-none>全不選</button><div data-list class="gpx-waypoint-list"></div></div>';profile.before(waypointPanel);
 let waypointMarkers=[];
 const visibleGpx=()=>({...original,waypoints:original.waypoints.filter(p=>p.labelVisible!==false)});
 const refreshWaypoints=()=>{if(!original)return;const named=original.waypoints.filter(p=>p.imageName),selected=named.filter(p=>p.labelVisible!==false);waypointPanel.querySelector('[data-waypoint-count]').textContent=named.length?`${selected.length}／${named.length}`:'沒有具名路點';for(const [i,p] of original.waypoints.entries()){const marker=waypointMarkers[i];if(!marker)continue;if(p.imageName&&p.labelVisible!==false){const label=document.createElement('span');label.textContent=p.imageName;marker.bindTooltip(label,{permanent:true,direction:'top'});}else marker.unbindTooltip();}};
 const renderWaypoints=()=>{const list=waypointPanel.querySelector('[data-list]');list.replaceChildren();for(const p of original.waypoints){if(!p.imageName)continue;const label=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span');input.type='checkbox';input.checked=p.labelVisible!==false;name.textContent=p.imageName;input.onchange=()=>{p.labelVisible=input.checked;refreshWaypoints()};label.append(input,name);list.append(label)}refreshWaypoints()};
 waypointPanel.querySelector('[data-all]').onclick=()=>{original.waypoints.forEach(p=>p.labelVisible=true);renderWaypoints()};waypointPanel.querySelector('[data-none]').onclick=()=>{original.waypoints.forEach(p=>p.labelVisible=false);renderWaypoints()};
 const showDistance=({horizontal,slope})=>{
  const detail=document.createElement('small');
  detail.className='distance-note';
  detail.textContent=slope;
  state.replaceChildren('已匯入 ・ '+horizontal,detail);
 };
 const comparisonView=(segments,name,waypoints,options={})=>{
  const profileData=comparisonProfileData(segments,options.chainages);
  const distanceLabels=comparisonDistanceLabels(profileData,options);
  const html=renderComparisonProfile(segments,name,waypoints,{...options,profileData,distanceLabels});
  return {horizontalDistance:profileData.distance,hasElevation:profileData.known>0,distanceLabels,html};
 };
 const cancelDem=()=>{generation++;demClient.stop('已取消匯入GPX的DEM取樣。');demButton.disabled=false;};
 const showOriginal=()=>{
  if(!original)return;
  profile.innerHTML=original.view.html;
  showDistance(original.view.distanceLabels);
  status.textContent=original.name+'：顯示GPX原始資料；只在本機比較，未加入行程。';
 };
 const showDerived=()=>{
  const view=comparisonView(derived.segments,original.name,original.waypoints,{
   heightSource:'dem',source:derived.source,matchSegments:original.segments,chainages:derived.chainages,
   horizontalDistance:original.view.horizontalDistance
  });
  profile.innerHTML=view.html;
  showDistance(view.distanceLabels);
  status.textContent=`DEM 估算 · ${derived.source?.name||'DEM'} · ${derived.version} · 約30m取樣 ${derived.samples}點，${derived.unknownSamples}點高度未知；DEM區塊下載 ${derived.downloadBytes} bytes、快取 ${derived.cacheBytes} bytes（不含索引及其他資源）。原始GPX與行程未更動。`;
 };
 originalButton.onclick=showOriginal;
 demButton.onclick=async()=>{if(!original)return;if(derived){showDerived();return;}const token=generation;demButton.disabled=true;status.textContent='正在按需取得DEM並估算匯入GPX剖面…';try{const response=await demClient.request('gpxDem',{segments:original.segments});if(token!==generation)return;derived=response.result;showDerived();originalButton.hidden=false;demButton.textContent='顯示 DEM 估算剖面';}catch(error){if(token===generation)status.textContent='DEM估算未完成：'+error.message+'；原始GPX保留，可重試。';}finally{if(token===generation)demButton.disabled=false;}};
 document.addEventListener('pilot-data',event=>{comparisonMap=event.detail.map;let west=180,east=-180,south=90,north=-90;for(const point of Object.values(event.detail.nodes)){west=Math.min(west,point[0]);east=Math.max(east,point[0]);south=Math.min(south,point[1]);north=Math.max(north,point[1]);}sample.querySelector('[data-extent]').textContent=`手動樣本包圍範圍：東經 ${west.toFixed(4)}～${east.toFixed(4)}，北緯 ${south.toFixed(4)}～${north.toFixed(4)}；範圍內仍可能沒有連通路網。`;});
 remove.onclick=()=>{selectionId++;panel.setAttribute('aria-busy','false');cancelDem();original=null;derived=null;waypointPanel.hidden=true;waypointMarkers=[];demButton.hidden=true;originalButton.hidden=true;imageButton.hidden=true;if(imported){layers?.removeLayer(imported);imported.remove();}imported=null;profile.replaceChildren();profile.hidden=true;remove.hidden=true;state.textContent='未匯入';status.textContent='匯入資料已移除';$('#review-file').value='';};
 $('#review-file').onchange=async event=>{const selection=++selectionId;try{
  const file=event.target.files[0];if(!file)return;if(file.size>25*1024*1024)throw Error('檔案超過 25 MiB，請選擇較小的 GPX');
  panel.setAttribute('aria-busy','true');status.textContent='正在讀取 GPX…大型檔案可能需要較長時間。';
  const text=await file.text();if(selection!==selectionId)return;status.textContent='正在解析 GPX…大型檔案可能需要較長時間。';
  await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));if(selection!==selectionId)return;if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('不接受含外部實體的 XML');const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror')||doc.documentElement.localName!=='gpx')throw Error('無效 GPX');
  const point=node=>{const lat=Number(node.getAttribute('lat')),lon=Number(node.getAttribute('lon')),ele=node.getElementsByTagNameNS('*','ele')[0]?.textContent;if(!node.hasAttribute('lat')||!node.hasAttribute('lon')||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw Error('無效座標');return [lon,lat,ele?.trim()&&Number.isFinite(Number(ele))?Number(ele):null];};
  const trackSegments=[...doc.getElementsByTagNameNS('*','trkseg')].map(segment=>segment.getElementsByTagNameNS('*','trkpt'));if(trackSegments.reduce((n,segment)=>n+segment.length,0)>100000)throw Error('檔案大小符合 25 MiB 限制，但軌跡超過 100,000 點；請先分割或減少軌跡點');
  const segments=trackSegments.map(segment=>[...segment].map(point));if(!segments.some(segment=>segment.length>1))throw Error('沒有軌跡點');if(!comparisonMap)throw Error('請先載入地圖');
  const waypoints=[...doc.getElementsByTagNameNS('*','wpt')].map(node=>{const imageName=node.getElementsByTagNameNS('*','name')[0]?.textContent?.trim()||'';return {coordinate:point(node),name:imageName||'路點',imageName}});
  const group=L.featureGroup();for(const segment of segments)if(segment.length)L.polyline(segment.map(p=>[p[1],p[0]]),{color:'#8c459a'}).addTo(group);const markers=waypoints.map(p=>L.circleMarker([p.coordinate[1],p.coordinate[0]],{radius:5}).addTo(group));
  const view=comparisonView(segments,file.name,waypoints);
  const visible=!imported||comparisonMap.hasLayer(imported);cancelDem();original={segments,waypoints,name:file.name,view};waypointMarkers=markers;waypointPanel.hidden=false;renderWaypoints();derived=null;demButton.textContent='使用 DEM 估算剖面';demButton.hidden=view.hasElevation;originalButton.hidden=true;if(imported){layers?.removeLayer(imported);imported.remove();}imported=group;layers?.addOverlay(group,'匯入 GPX 參考軌跡');if(visible){group.addTo(comparisonMap);comparisonMap.fitBounds(group.getBounds());}profile.innerHTML=view.html;profile.hidden=false;remove.hidden=false;imageButton.hidden=!onExportImage;showDistance(view.distanceLabels);status.textContent=file.name+'：只在本機比較，未加入行程。';
 }catch(error){if(selection===selectionId)status.textContent=error.message+(original?'；原先匯入的 GPX 已保留。':'');}finally{if(selection===selectionId){panel.setAttribute('aria-busy','false');$('#review-file').value='';}}};
 return {panel};
}
if(typeof document!=='undefined'&&document.querySelector('#sample'))mountReview(document.querySelector('#map'));
