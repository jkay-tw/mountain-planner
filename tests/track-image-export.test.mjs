import test from 'node:test';
import assert from 'node:assert/strict';
import {drawTrackImage,trackImageData,titleBounds,gpxImageData} from '../preview/js/track-image-export.js';

const feature=(dayIndex,manual=false)=>({dayIndex,manual,coordinates:[[121,24],[121.01,24.01]]});
test('GPX image uses original segments and only named GPX waypoints',()=>{
 const gpx={name:'行跡.gpx',segments:[[[121,24],[121.1,24.1]],[[122,25],[122.1,25.1]]],waypoints:[{name:'山屋',imageName:'山屋',coordinate:[121,24]},{name:'路點',imageName:'',coordinate:[122,25]}]};
 const snapshot=JSON.stringify(gpx),data=gpxImageData(gpx);assert.equal(data.tripName,'行跡');assert.equal(data.features.length,2);assert.deepEqual(data.features.map(f=>f.coordinates),gpx.segments);assert.deepEqual(data.nodes.map(n=>n.name),['山屋']);assert.equal(data.isGpx,true);assert.equal(JSON.stringify(gpx),snapshot);
});
test('GPX drawing keeps disconnected tracks separate and does not attribute them to OSM',()=>{
 const paths=[],texts=[];let current=[];const ctx={beginPath(){current=[]},moveTo(x,y){current.push(['M',x,y])},lineTo(x,y){current.push(['L',x,y])},stroke(){paths.push(current)},setLineDash(){},arc(){},fill(){},fillText(t){texts.push(t)},measureText(){return {width:10}}};
 const gpx={name:'步道.gpx',segments:[[[121,24],[121.1,24.1]],[[122,25],[122.1,25.1]]],waypoints:[]};
 drawTrackImage({getContext:()=>ctx},gpxImageData(gpx),{nodes:false,title:false,separate:true},['blue','red']);
 assert.equal(paths.length,2);assert.deepEqual(paths.map(p=>p.map(v=>v[0])),[['M','L'],['M','L']]);assert.ok(!texts.some(t=>t.includes('OpenStreetMap')));
});
test('node placement uses node identity and preserves manually moved labels',()=>{
 let layout=[];const ctx={beginPath(){},lineTo(){},moveTo(){},stroke(){},setLineDash(){},arc(){},fill(){},fillText(){},measureText(){return {width:100}}};
 const data={features:[feature(0)],nodes:[{nodeId:'a',name:'同名',coordinate:[121,24]},{nodeId:'b',name:'同名',coordinate:[121.01,24.01]}],tripName:''};
 const options={nodes:true,title:false,separate:false,nodePositions:new Map([['node:a',{x:.5,y:.5}]]),onLayout:boxes=>{layout=boxes}};
 drawTrackImage({getContext:()=>ctx},data,options,['blue']);assert.equal(layout.length,2);assert.equal(layout[0].key,'node:a');assert.equal(layout[0].x+layout[0].w/2,800);assert.equal(layout[0].y+layout[0].h/2,600);assert.equal(layout[1].key,'node:b');
});
test('export includes only visible days, their located nodes and their gaps',()=>{
 const latest={days:[{dayIndex:0,features:[feature(0)],gaps:[{reason:'缺線'}]},{dayIndex:1,features:[feature(1)],gaps:[]}],waypoints:[{nodeId:'a',name:'甲',coordinate:[121,24]},{nodeId:'b',name:'乙',coordinate:[121,24]}],unlocated:[{nodeId:'c',name:'丙'}]};
 const days=[{items:[{type:'location',nodeId:'a'},{type:'location',nodeId:'c'}]},{items:[{type:'location',nodeId:'b'}]}];
 const data=trackImageData({latest,days,hiddenDays:new Set([1]),tripName:'山行'});
 assert.equal(data.features.length,1);assert.deepEqual(data.nodes.map(n=>n.name),['甲']);assert.equal(data.gaps.length,1);assert.equal(data.unlocated.length,1);
});
test('title bounds stay inside image after moving to corners and changing size',()=>{
 const ctx={measureText:()=>({width:500})};
 for(const position of [{x:0,y:0},{x:1,y:1}])for(const size of [16,120]){const b=titleBounds(ctx,'名稱',{font:'test',size},position,1600,1200);assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=1600&&b.y+b.h<=1200)}
});
test('title and node text retain independent font and color styles including underline',()=>{
 const texts=[],lines=[];const ctx={beginPath(){},lineTo(){},moveTo(){},stroke(){lines.push(this.strokeStyle)},setLineDash(){},arc(){},fill(){},fillText(t){texts.push({t,font:this.font,color:this.fillStyle})},measureText(){return {width:100}}};
 drawTrackImage({getContext:()=>ctx},{features:[feature(0)],nodes:[{name:'甲',coordinate:[121,24]}],tripName:'山行'},{nodes:true,title:true,separate:false,titleStyle:{font:'title',size:70,color:'#123456',bold:true,underline:true},nodeStyle:{font:'node',size:30,color:'#abcdef',italic:true}},['blue']);
 assert.match(texts.find(x=>x.t==='山行').font,/bold 70px "title"/);assert.equal(texts.find(x=>x.t==='山行').color,'#123456');assert.match(texts.find(x=>x.t==='甲').font,/italic 30px "node"/);assert.equal(texts.find(x=>x.t==='甲').color,'#abcdef');assert.ok(lines.includes('#123456'));
});
test('drawing keeps background transparent and switches route styles and labels independently',()=>{
 const strokes=[],texts=[];const ctx={beginPath(){},lineTo(){},moveTo(){},stroke(){strokes.push({color:this.strokeStyle,dash:this.dash})},setLineDash(d){this.dash=d},arc(){},fill(){},fillText(t){texts.push(t)},measureText(t){return {width:t.length*20}}};
 const canvas={getContext:()=>ctx},data={features:[feature(0),feature(1,true)],nodes:[{name:'甲',coordinate:[121,24]}],tripName:'山行'};
 drawTrackImage(canvas,data,{nodes:true,title:false,separate:true,font:'test'},['blue','red']);
 assert.deepEqual(strokes.map(s=>s.color),['blue','red']);assert.deepEqual(strokes[1].dash,[14,10]);assert.ok(texts.includes('甲'));assert.ok(!texts.includes('山行'));
 strokes.length=0;texts.length=0;drawTrackImage(canvas,data,{nodes:false,title:true,separate:false,font:'test'},['blue','red']);
 assert.deepEqual(strokes.map(s=>s.color),['#254936','#254936']);assert.deepEqual(strokes[1].dash,[]);assert.ok(texts.includes('山行'));assert.ok(!texts.includes('甲'));
});

test('hidden itinerary names are excluded while their route remains',()=>{
 const latest={days:[{dayIndex:0,features:[feature(0)],gaps:[]}],waypoints:[{nodeId:'a',name:'甲',coordinate:[121,24]},{nodeId:'b',name:'乙',coordinate:[121.01,24.01]}],unlocated:[]};
 const data=trackImageData({latest,days:[{items:[{type:'location',nodeId:'a',showInTable:false},{type:'location',nodeId:'b'}]}],hiddenDays:new Set(),tripName:''});
 assert.deepEqual(data.nodes.map(n=>n.name),['乙']);assert.equal(data.features.length,1);
});
