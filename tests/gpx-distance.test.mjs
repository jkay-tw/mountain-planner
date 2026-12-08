import test from 'node:test';
import assert from 'node:assert/strict';
import {sampledGpxDistance} from '../preview/js/gpx-distance.js';
import {comparisonDistanceLabels,comparisonProfileData,renderComparisonProfile} from '../preview/js/gpx-comparison-profile.js';

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6, `${actual} ≠ ${expected}`);
const longitudeAt=distance=>distance/6371000*180/Math.PI;

test('20 m statistics preserve a flat hairpin and use interpolated slope plus the short tail',()=>{
 const hairpin=[[0,0,5],[longitudeAt(12),0,5],[longitudeAt(1),0,5]];
 const flat=comparisonProfileData([hairpin]);
 close(flat.distance,23);
 close(sampledGpxDistance(flat.profiles.map(p=>p.profile)).distance3dMeters,flat.distance);
 const constantSlope=[[0,0],[6,3],[23,11.5],[47,23.5]];
 close(sampledGpxDistance([constantSlope]).distance3dMeters,Math.hypot(47,23.5));
 const shortTail=[[0,0],[20,0],[23,4]];
 close(sampledGpxDistance([shortTail]).distance3dMeters,25);
 const exactEnd=[[0,0],[20,0],[40,20]];
 close(sampledGpxDistance([exactEnd]).distance3dMeters,20+Math.hypot(20,20));
 close(sampledGpxDistance([[[0,0],[20,0],[23,0],[23,4]]]).distance3dMeters,25);
});

test('fixed 20 m intervals are distinct from the 10 m internal comparison',()=>{
 const profile=[[0,0],[10,10],[20,0],[23,4]];
 const standard=sampledGpxDistance([profile]);
 close(standard.distance3dMeters,25);
 assert.equal(standard.ascentMeters,4);
 assert.equal(standard.descentMeters,0);
 const finer=sampledGpxDistance([profile],10);
 close(finer.distance3dMeters,2*Math.hypot(10,10)+5);
 assert.equal(finer.ascentMeters,14);
 assert.equal(finer.descentMeters,10);
});

test('3D statistics restart on each track segment and skip intervals across unknown elevation',()=>{
 const segments=[[[0,0],[23,0]],[[0,100],[3,104]]];
 close(sampledGpxDistance(segments).distance3dMeters,28);
 const gap=sampledGpxDistance([[[0,0],[20,0],[25,0],[27,null],[29,0],[40,0],[63,0]]]);
 assert.equal(gap.distance3dMeters,null);
 assert.equal(gap.ascentMeters,null);
 assert.equal(gap.descentMeters,null);
 close(gap.knownDistance3dMeters,43);
});

test('the distance note uses 20 m statistics while the elevation curve retains original samples',()=>{
 const points=[[0,0,0],[longitudeAt(10),0,100],[longitudeAt(23),0,0]];
 const profile=comparisonProfileData([points]);
 assert.equal(profile.pieces[0].length,3);
 assert.equal(profile.pieces[0][1][1],100);
 const html=renderComparisonProfile([points]);
 const [,plot]=html.split('<svg');
 const [svg,details]=plot.split('</svg>');
 assert.match(svg,/class="profile-heading"/);
 assert.match(svg,/水平距離 0\.02 km/);
 assert.match(svg,/↗ \d+ m　↘ \d+ m/);
 assert.match(svg,/含坡度距離約/);
 assert.doesNotMatch(svg,/20 公尺|點有高程/);
 assert.match(details,/每 20 公尺取樣 GPX 高程/);
 assert.match(html,/累計水平距離/);
 const terrainLabels=comparisonDistanceLabels(profile,{heightSource:'dem'});
 assert.match(terrainLabels.source,/依地形高程資料估算/);
 assert.doesNotMatch(terrainLabels.source,/20 公尺/);
});
