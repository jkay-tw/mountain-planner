import {renderProfileHeading} from './profile-heading.js';
import {matchGpxWaypoints} from './gpx-waypoint-match.js';
import {meters} from './osm-pilot-router.js';
import {profileDistance,sumDistances} from './distance-3d.js';
import {GPX_ELEVATION_SPACING_METERS,sampledGpxDistance} from './gpx-distance.js?v=gpx-elevation-gain-2';
const xml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function comparisonProfileData(segments,chainages){
 let distance=0,plotOffset=0;const pieces=[],profiles=[];let piece=[],known=0,missing=0,min=Infinity,max=-Infinity;
 const flush=()=>{if(piece.length)pieces.push(piece);piece=[];};
 for(const [segmentIndex,segment] of segments.entries()){const chainage=chainages?.[segmentIndex];let local=0;const profile=[];for(let i=0;i<segment.length;i++){if(i){const delta=meters(segment[i-1],segment[i]);distance+=delta;local+=delta;}const height=segment[i][2];profile.push([local,height]);if(Number.isFinite(height)){piece.push([plotOffset+(chainage?.[i]??local),height]);known++;min=Math.min(min,height);max=Math.max(max,height);}else{missing++;flush();}}flush();plotOffset+=chainage?.at(-1)??local;profiles.push({...profileDistance(profile,local),profile});}
 const metrics=sumDistances(profiles.filter(p=>p.profile.length));
 let ascentMeters=null,descentMeters=null;
 if(known&&!missing){
  ascentMeters=descentMeters=0;
  for(const p of pieces)for(let i=1;i<p.length;i++){
   const change=p[i][1]-p[i-1][1];
   ascentMeters+=Math.max(0,change);
   descentMeters+=Math.max(0,-change);
  }
 }
 return {distance,pieces,known,missing,min,max,segments:segments.length,...metrics,profiles,ascentMeters,descentMeters};
}
export function comparisonDistanceLabels(data,{heightSource,horizontalDistance=data.distance}={}){
 const useTerrain=heightSource==='dem';
 const metrics=useTerrain?data:sampledGpxDistance(data.profiles.map(p=>p.profile));
 const km=meters=>(meters/1000).toFixed(2)+' km';
 const slope=Number.isFinite(metrics.distance3dMeters)
  ?'含坡度距離約 '+(metrics.distance3dMeters/1000).toFixed(1)+' km'
  :'含坡度距離的高程資料不完整（已知 '+km(metrics.knownDistance3dMeters)+'）';
 const source=useTerrain?'依地形高程資料估算（距離與升降）':`沿原軌跡每 ${GPX_ELEVATION_SPACING_METERS} 公尺取樣 GPX 高程（距離與升降）`;
 const horizontalValue=km(horizontalDistance);
 const horizontal='水平距離 '+horizontalValue;
 const metersLabel=value=>Number.isFinite(value)?Math.round(value)+' m':'—';
 const elevationChange=`↗ ${metersLabel(metrics.ascentMeters)}　↘ ${metersLabel(metrics.descentMeters)}`;
 return {horizontal,horizontalValue,slope,source,elevationChange};
}
export function renderComparisonProfile(segments,name='匯入 GPX',waypoints=[],options={}){
 const data=options.profileData||comparisonProfileData(segments,options.chainages),matchSegments=options.matchSegments||segments;
 const labels=options.distanceLabels||comparisonDistanceLabels(data,options);
 const uniqueWaypoints=[...new Map(waypoints.map(point=>[JSON.stringify([point.name,point.coordinate]),point])).values()];
 const matches=matchGpxWaypoints(matchSegments,uniqueWaypoints),matched=matches.filter(point=>point.matched).flatMap(point=>(point.occurrences||[point]).map(occurrence=>({...point,...occurrence,distanceMeters:occurrence.distanceMeters}))).sort((a,b)=>a.distanceMeters-b.distanceMeters),unmatched=matches.filter(point=>!point.matched),estimated=options.heightSource==='dem',omitted=matches.reduce((sum,point)=>sum+(point.omittedOccurrences||0),0),skipped=matches.reduce((sum,point)=>sum+(point.skippedOccurrences||0),0);
 const waypointInfo=waypoints.length?'<div class="gpx-waypoint-labels"><p>僅使用本 GPX waypoint：距軌跡20公尺內的可信經過位置均標約略里程；同一次連續靠近只標一次，重訪沿用相同名稱，不分去回程。同名且原座標與高程完全相同的重複waypoint合併顯示。不跨軌跡段接線，不使用行程節點。圓點高度只用 waypoint 自身原值；空心點位於圖外表示高度未知。</p>'+ (matched.length?'<ol>'+matched.slice(0,80).map((point,index)=>'<li>'+xml(point.name||'未命名路點')+' · 約 '+(point.distanceMeters/1000).toFixed(2)+' km · 投影距離 '+point.projectionMeters.toFixed(1)+' m · '+(Number.isFinite(point.coordinate[2])?point.coordinate[2]+' m（waypoint原值）':'高度未知')+'</li>').join('')+'</ol>':'')+(matched.length>80?'<p>已匹配'+matched.length+'個經過位置，僅列前80個標籤。</p>':'')+(omitted||skipped?'<p>每個waypoint最多標20次經過；省略'+omitted+'次超額重訪，另有'+skipped+'個近軌區間無法確定位置，未標示。</p>':'')+(unmatched.length?'<details><summary>未匹配 waypoint：'+unmatched.length+' 個</summary><ul>'+unmatched.slice(0,50).map(point=>'<li>'+xml(point.name||'未命名路點')+'：'+xml(point.reason)+'</li>').join('')+'</ul>'+(unmatched.length>50?'<p>僅列前50個未匹配項目。</p>':'')+'</details>':'')+'</div>':'';
 const details=`<details class="gpx-profile-details"><summary>軌跡資料</summary><p>${xml(name)} · ${data.segments} 段 · ${data.known} 點有高程${data.missing?' · '+data.missing+' 點高度未知':''}<br>${xml(labels.source)}${estimated?'；剖面高程來源：'+xml(options.source?.name||'地形高程資料'):'；剖面使用 GPX 原始高程'}</p></details>`;
 const heading=`<header class="gpx-profile-heading"><div class="gpx-profile-title">GPX 高程剖面</div><div class="gpx-profile-distance">水平距離 <strong>${xml(labels.horizontalValue)}</strong>　${xml(labels.elevationChange)}</div><small class="distance-note">${xml(labels.slope)}</small></header>`;
 if(!data.known)return `<section class="profile-card gpx-profile-card">${heading}<p>${estimated?'未取得此軌跡的地形高程。':'此 GPX 未包含軌跡高度，不補零。'}</p>${details}${waypointInfo}</section>`;
 const waypointHeights=matched.map(point=>point.coordinate[2]).filter(Number.isFinite),min=waypointHeights.reduce((v,z)=>Math.min(v,z),data.min),max=waypointHeights.reduce((v,z)=>Math.max(v,z),data.max);
 const horizontalDistance=options.horizontalDistance??data.distance;
 const low=Math.floor(min/100)*100,high=Math.max(low+100,Math.ceil(max/100)*100),X=d=>60+700*d/(horizontalDistance||1),Y=z=>280-180*(z-low)/(high-low);
 let grid='',paths='';for(let i=0;i<=4;i++){const height=low+(high-low)*i/4,y=Y(height);grid+=`<line x1="60" y1="${y}" x2="760" y2="${y}"/><text x="52" y="${y+4}" text-anchor="end">${Math.round(height)}</text>`;const d=horizontalDistance*i/4,x=X(d);grid+=`<line x1="${x}" y1="100" x2="${x}" y2="280"/><text x="${x}" y="300" text-anchor="middle">${(d/1000).toFixed(2)}</text>`;}
 for(const piece of data.pieces){const points=piece.map(([d,z])=>`${X(d).toFixed(1)},${Y(z).toFixed(1)}`).join(' ');if(piece.length>1)paths+=`<polygon points="${X(piece[0][0])},280 ${points} ${X(piece.at(-1)[0])},280" fill="#8c459a" fill-opacity=".1"/><polyline points="${points}" fill="none" stroke="#8c459a" stroke-width="2.5" stroke-linejoin="round"/>`;else paths+=`<circle cx="${X(piece[0][0])}" cy="${Y(piece[0][1])}" r="3" fill="#8c459a"/>`;}
 const marks=matched.slice(0,80).map((point,index)=>{const x=X(point.distanceMeters),known=Number.isFinite(point.coordinate[2]),y=known?Y(point.coordinate[2]):311;return `<g class="gpx-waypoint-marker"><circle cx="${x}" cy="${y}" r="4" fill="${known?'#8c459a':'#fff'}" stroke="#8c459a"/><text x="${x+5}" y="${Math.max(104,y-6-(index%3)*13)}" font-size="10" fill="#672c73">${index+1}</text><title>${xml(point.name||'未命名路點')} · 約略位置 · 投影距離 ${point.projectionMeters.toFixed(1)} m · ${known?point.coordinate[2]+'m（waypoint原值）':'高度未知'}</title></g>`;}).join('');
 return `<section class="profile-card gpx-profile-card"><div class="profile-chart-scroll"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -10 800 350" role="img" aria-label="匯入 GPX ${estimated?'DEM估算':'原始高程'}剖面" style="font-family:system-ui,'Noto Sans TC',sans-serif">${renderProfileHeading({title:'GPX · 高度剖面',summary:labels.horizontal+'　'+labels.elevationChange,note:labels.slope,color:'#8c459a',baseline:20})}<g stroke="#e5ebe9" fill="#60736b" font-size="11" class="profile-grid">${grid}</g><path d="M60 100V280H760" fill="none" stroke="#89988c"/>${paths}${marks}<text x="48" y="91" text-anchor="end" font-size="11" fill="#60736b">m</text><text x="760" y="328" text-anchor="end" font-size="11" fill="#60736b">累計水平距離（km）</text></svg></div>${details}${waypointInfo}</section>`;
}
