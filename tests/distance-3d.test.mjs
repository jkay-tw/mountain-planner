import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {profileDistance,mappedDistance,sumDistances} from '../preview/js/distance-3d.js';
import {resolveItineraryGeometry,geometryToGpx,renderTerrainProfile,distanceMeters} from '../preview/js/itinerary-geometry.js';
import {aggregateTerrain} from '../preview/js/path-editor.js';
import {comparisonProfileData,renderComparisonProfile} from '../preview/js/gpx-comparison-profile.js';
import {matchGpxWaypoints} from '../preview/js/gpx-waypoint-match.js';
import {exportExcel} from '../preview/js/exporter.js';

test('3D integrates every rise and fall, maps interior chainage and rejects incomplete coverage',()=>{
 const m=profileDistance([[0,0],[3,4],[6,0]],6);
 assert.equal(m.distance3dMeters,10);assert.equal(mappedDistance(m.samples,1.5),2.5);
 assert.equal(profileDistance([[0,0],[6,0]],6).distance3dMeters,6);
 assert.equal(profileDistance([[0,0],[3,null],[6,0]],6).distance3dMeters,null);
 assert.equal(profileDistance([[1,0],[6,0]],6).distance3dMeters,null);
 assert.equal(profileDistance([[0,0],[5,0]],6).distance3dMeters,null);
 assert.equal(sumDistances([m,profileDistance(null,2)]).distance3dMeters,null);
 assert.equal(sumDistances([m,profileDistance(null,2)]).knownDistance3dMeters,10);
 assert.equal(profileDistance(null,0).distance3dMeters,0);
 assert.equal(profileDistance([[0,25]],0).distance3dMeters,0);
});

const coordinates=[[121,24],[121.001,24],[121.002,24]];
const horizontal=coordinates.slice(1).reduce((n,p,i)=>n+distanceMeters(coordinates[i],p),0);
const data={schemaVersion:1,source:{url:'https://example.org',attribution:'test'},nodes:[{nodeId:'a',coordinate:coordinates[0],anchor:coordinates[0]},{nodeId:'b',coordinate:coordinates[2],anchor:coordinates[2]}],spans:[{id:'ab',fromId:'a',toId:'b',reversible:true,coordinates,distanceMeters:horizontal,profile:[[0,0],[horizontal/2,100],[horizontal,0]]}]};
function day(reverse=false){const ids=reverse?['b','a']:['a','b'];return {items:ids.map((id,i)=>({id,type:'location',nodeId:id,name:id,incoming:i?{kind:'official',fromNodeId:ids[0],toNodeId:id,actualMinutes:25}:null}))};}

test('itinerary 3D, reverse, repeated visits, hidden aggregation and profile labels agree without changing source or GPX',()=>{
 const input=[day()],before=JSON.stringify(input),r=resolveItineraryGeometry(input,data),d=r.days[0];
 assert.ok(d.distance3dMeters>d.distanceMeters);assert.equal(d.distance3dMeters,r.distance3dMeters);
 assert.equal(resolveItineraryGeometry([day(true)],data).distance3dMeters,r.distance3dMeters);
 const repeated=day();repeated.items.push({id:'a2',type:'location',nodeId:'a',name:'a',incoming:{kind:'official',fromNodeId:'b',toNodeId:'a'}});
 const repeat=resolveItineraryGeometry([repeated],data).days[0];assert.equal(repeat.distance3dMeters,2*d.distance3dMeters);
 assert.equal(aggregateTerrain(repeat.features,['b','a2']).distance3dMeters,repeat.distance3dMeters);
 const html=renderTerrainProfile(d);assert.match(html,/累計水平距離/);assert.ok(html.includes((d.distance3dMeters/1000).toFixed(2)+' km'));assert.match(html,/水平距離/);
 const gpx=geometryToGpx(r,data);assert.match(gpx,/<ele>100.0<\/ele>/);assert.equal(JSON.stringify(input),before);
 assert.equal(d.features[0].profile[1][0],horizontal/2);
 const split=resolveItineraryGeometry([day(),day(true)],data);assert.equal(split.distance3dMeters,repeat.distance3dMeters);
});

test('DEM snapshot remains horizontal and is invalidated after shape edits',()=>{
 const input=day();input.items[1].demSnapshot={shape:coordinates,profile:[[0,10],[horizontal/2,110],[horizontal,10]],source:{url:'test'}};
 const d=resolveItineraryGeometry([input],data).days[0];assert.equal(d.features[0].profile[1][0],horizontal/2);assert.equal(d.features[0].profile[1][1],110);
 input.items[1].demSnapshot.shape=[[0,0],[1,1]];
 assert.equal(resolveItineraryGeometry([input],data).days[0].features[0].profile[1][1],100);
 const incomplete=structuredClone(data);incomplete.spans[0].profile[1][1]=null;
 const partial=resolveItineraryGeometry([day()],incomplete).days[0];assert.equal(partial.distance3dMeters,null);assert.match(renderTerrainProfile(partial),/含坡度距離資料不完整/);assert.match(renderTerrainProfile(partial),/累計水平距離/);
});

test('GPX comparison keeps repeated waypoint occurrences on the horizontal axis and preserves source elevations and segment gaps',()=>{
 const segments=[coordinates.map((p,i)=>[...p,i===1?100:0]),coordinates.slice().reverse().map((p,i)=>[...p,i===1?100:0])],before=JSON.stringify(segments);
 const d=comparisonProfileData(segments);assert.ok(d.distance3dMeters>d.distance);assert.equal(d.pieces.at(-1).at(-1)[0],d.distance);
 const matches=matchGpxWaypoints(segments,[{name:'mid',coordinate:[...coordinates[1],999]}]);assert.equal(matches[0].occurrences.length,2);
 const positions=matches[0].occurrences.map(o=>o.distanceMeters);assert.ok(Math.abs(positions[0]-d.distance/4)<.001);assert.ok(Math.abs(positions[1]-3*d.distance/4)<.001);
 const html=renderComparisonProfile(segments,'test',[{name:'mid',coordinate:[...coordinates[1],999]}]);assert.match(html,/累計水平距離/);assert.match(html,/999 m（waypoint原值）/);assert.equal(JSON.stringify(segments),before);
 const missing=comparisonProfileData([[[121,24,0],[121.001,24,null],[121.002,24,100]]]);assert.equal(missing.distance3dMeters,null);assert.equal(missing.pieces.length,2);
});

test('every existing Preview terrain span has complete usable DEM for 3D',()=>{
 const terrain=JSON.parse(readFileSync(new URL('../preview/data/geometry/planner-terrain-v1.json',import.meta.url)));
 for(const f of terrain.spans){const total=f.coordinates.slice(1).reduce((n,p,i)=>n+distanceMeters(f.coordinates[i],p),0),metrics=profileDistance(f.profile,total);assert.ok(Number.isFinite(metrics.distance3dMeters),f.id);assert.ok(metrics.distance3dMeters>=total-.1,f.id);}
});

test('DEM comparison plots the resampled DEM profile using original horizontal chainage',()=>{
 const raw=[coordinates.map(p=>[...p,null])];
 const sampled=[[[121,24,0],[121.0005,24,100],[121.001,24,200],[121.0015,24,100],[121.002,24,0]]];
 const chainages=[[0,horizontal/4,horizontal/2,3*horizontal/4,horizontal]];
 const d=comparisonProfileData(sampled,chainages);
 assert.equal(d.pieces[0][2][0],horizontal/2);
 assert.match(renderComparisonProfile(sampled,'DEM',[],{heightSource:'dem',matchSegments:raw,chainages,horizontalDistance:horizontal}),/累計水平距離/);
});

test('Excel uses numeric horizontal distances and shows slope only below the daily total',async()=>{
 let sheet;
 class Row{constructor(){this.values=[];this.cells=new Map();}getCell(i){if(!this.cells.has(i))this.cells.set(i,{});return this.cells.get(i);}eachCell(fn){this.values.forEach((v,i)=>fn(this.getCell(i+1),i+1));}}
 class Workbook{constructor(){this.xlsx={writeBuffer:async()=>new ArrayBuffer(0)};}addWorksheet(){return sheet={rows:new Map(),pageSetup:{},properties:{},mergeCells(){},getCell(){return {};},getRow(i){if(!this.rows.has(i))this.rows.set(i,new Row());return this.rows.get(i);}};}}
 globalThis.window={ExcelJS:{Workbook}};globalThis.ExcelJS=window.ExcelJS;
 try{
  const input=day(),terrain=resolveItineraryGeometry([input],data).days[0];
  await exportExcel({route:{route_id:'test',route_name:'test'},days:[input],terrainData:data,handle:{createWritable:async()=>({write:async()=>{},close:async()=>{}})}});
  const rows=[...sheet.rows.values()],leg=rows.find(r=>r.values[0]==='b'),total=rows.find(r=>r.values[0]==='每日統計');
  assert.equal(rows.find(r=>r.values[0]==='地點／事件').values[5],'距離 km');
  assert.equal(leg.values[5],terrain.distanceMeters/1000);assert.equal(total.values[5],leg.values[5]);
  assert.doesNotMatch(leg.values[8]+total.values[8],/含坡度距離|水平距離/);
  assert.equal(rows[rows.indexOf(total)+1].getCell(1).value,'含坡度距離約 '+(terrain.distance3dMeters/1000).toFixed(2)+' km（地形高程估算）');

  const via={id:'middle',type:'location',nodeId:'middle',name:'中途點',incoming:{kind:'official',fromNodeId:'a',toNodeId:'middle',actualMinutes:10}};
  input.items.splice(1,0,via);
  input.items[2].incoming.fromNodeId='middle';
  const continuous=structuredClone(data);
  continuous.nodes.push({nodeId:'middle'});
  Object.assign(continuous.spans[0],{viaNodeIds:['middle'],intermediateCoordinatesUnknown:true});
  const options={route:{route_id:'test',route_name:'test'},days:[input],terrainData:continuous,handle:{createWritable:async()=>({write:async()=>{},close:async()=>{}})}};
  await exportExcel(options);
  const visibleRows=[...sheet.rows.values()];
  assert.equal(visibleRows.find(r=>r.values[0]==='中途點').values[5],'');
  assert.match(visibleRows.find(r=>r.values[0]==='b').values[8],/a至b全段/);
  via.showInTable=false;
  await exportExcel(options);
  const hiddenRows=[...sheet.rows.values()];
  assert.equal(hiddenRows.some(r=>r.values[0]==='中途點'),false);
  assert.equal(hiddenRows.find(r=>r.values[0]==='b').values[5],horizontal/1000);
  assert.doesNotMatch(hiddenRows.find(r=>r.values[0]==='b').values[8],/a至b全段|跨未定位/);
 }finally{delete globalThis.window;delete globalThis.ExcelJS;}
});
