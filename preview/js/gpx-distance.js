import {sumDistances} from './distance-3d.js';

export const GPX_ELEVATION_SPACING_METERS = 20;

// Profiles use cumulative horizontal distance along the original polyline.
export function sampledGpxDistance(profiles, spacing = GPX_ELEVATION_SPACING_METERS) {
  if (!Number.isFinite(spacing) || spacing <= 0) throw new RangeError('Invalid GPX elevation spacing');
  let ascentMeters = 0;
  let descentMeters = 0;
  const distances = sumDistances(profiles.map(profile => {
    let knownDistance3dMeters = 0;
    let previousSample = null;
    const addSample = (distance, elevation) => {
      if (previousSample) {
        const change = elevation - previousSample[1];
        knownDistance3dMeters += Math.hypot(distance - previousSample[0], change);
        ascentMeters += Math.max(0, change);
        descentMeters += Math.max(0, -change);
      }
      previousSample = [distance, elevation];
    };

    const start = profile[0];
    if (start && Number.isFinite(start[1])) addSample(...start);
    const end = profile.at(-1);

    for (let i = 1; i < profile.length; i++) {
      const [from, fromElevation] = profile[i - 1];
      const [to, toElevation] = profile[i];
      if (!Number.isFinite(fromElevation) || !Number.isFinite(toElevation)) {
        previousSample = null;
        continue;
      }
      if (from === to) continue;

      if (!previousSample && from % spacing === 0) addSample(from, fromElevation);
      const first = (Math.floor(from / spacing) + 1) * spacing;
      let last = Math.floor(to / spacing) * spacing;
      if (last === end[0]) last -= spacing;
      const elevationAt = distance => fromElevation + (toElevation - fromElevation) * ((distance - from) / (to - from));
      if (first <= last) {
        addSample(first, elevationAt(first));
        // Interior samples on this one straight slope sum to the same distance.
        if (last > first) addSample(last, elevationAt(last));
      }
    }
    // Use the actual endpoint, including a short tail or repeated coordinates at the end.
    if (end && end[0] > 0 && Number.isFinite(end[1])) addSample(...end);

    const complete = profile.every(([, elevation]) => Number.isFinite(elevation));
    return {distance3dMeters: complete ? knownDistance3dMeters : null, knownDistance3dMeters};
  }));
  return Number.isFinite(distances.distance3dMeters)
    ? {...distances, ascentMeters, descentMeters}
    : {...distances, ascentMeters:null, descentMeters:null};
}
