// Horizontal chainage remains the source coordinate for DEM and map operations.
export function profileDistance(profile,total){
 if(total===0&&(!profile?.length||profile.length===1&&Number.isFinite(profile[0][1])))return {distance3dMeters:0,knownDistance3dMeters:0,distance2dMeters:0,samples:[[0,0]]};
 let known=0,complete=Array.isArray(profile)&&profile.length>=2;
 const samples=[];
 if(complete){
  complete=Math.abs(profile[0][0])<.1&&Math.abs(profile.at(-1)[0]-total)<.1;
  for(let i=0;i<profile.length;i++){
   const [d,z]=profile[i];
   if(!Number.isFinite(d)||!Number.isFinite(z))complete=false;
   if(i){const [previous,height]=profile[i-1],delta=d-previous;
    if(delta<0||!Number.isFinite(delta))complete=false;
    else if(Number.isFinite(z)&&Number.isFinite(height))known+=Math.hypot(delta,z-height);
   }
   samples.push([d,known]);
  }
 }
 return {distance3dMeters:complete?known:null,knownDistance3dMeters:known,distance2dMeters:total,samples};
}
export function mappedDistance(samples,d){
 if(!Number.isFinite(d)||!samples.length)return null;
 let lo=0,hi=samples.length-1;
 while(lo<hi){const mid=(lo+hi)>>1;if(samples[mid][0]<d)lo=mid+1;else hi=mid;}
 const b=samples[lo],a=samples[Math.max(0,lo-1)];
 return a[1]+(b[1]-a[1])*Math.max(0,Math.min(1,(d-a[0])/(b[0]-a[0]||1)));
}
export function sumDistances(features){
 const complete=features.every(f=>Number.isFinite(f.distance3dMeters));
 return {distance3dMeters:complete?features.reduce((n,f)=>n+f.distance3dMeters,0):null,knownDistance3dMeters:features.reduce((n,f)=>n+(f.knownDistance3dMeters||0),0)};
}
export function distanceSummary(value){
 return Number.isFinite(value?.distance3dMeters)?`3D 約 ${(value.distance3dMeters/1000).toFixed(2)} km`:`3D 未完整（已知 ${((value?.knownDistance3dMeters||0)/1000).toFixed(2)} km）`;
}
