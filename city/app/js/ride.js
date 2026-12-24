// A ride as a line with holes in it: where the phone went quiet, nobody knows where you were.

import { metresBetween } from "./network.js";

export const QUIET = 10;       // seconds without a point, and further than FAR from the last one: a hole
const FAR = 30;                // metres; closer by and you were probably just standing still
const FASTEST = 15;            // m/s; faster is GPS jumping, not riding

export const at = (point) => [point.lng, point.lat];
export const isHole = (a, b) => {
  const metres = metresBetween(at(a), at(b)), seconds = (b.time - a.time) / 1000;
  return (seconds > QUIET && metres > FAR) || (metres > FAR && metres > FASTEST * seconds);
};

export const rideMetres = (ride) => ride.points.slice(1).reduce((sum, point, k) => sum + metresBetween(at(ride.points[k]), at(point)), 0);

// { ridden: [line, ...], missed: [[from, to], ...], seconds: how long the phone recorded nothing }
export function pieces(ride) {
  const ridden = [], missed = [];
  let seconds = 0;
  ride.points.forEach((point, k) => {
    const last = ride.points[k - 1];
    if (last && !isHole(last, point)) return ridden.at(-1).push(at(point));
    if (last) {
      missed.push([at(last), at(point)]);
      seconds += Math.max(0, (point.time - last.time) / 1000);
    }
    ridden.push([at(point)]);
  });
  return { ridden: ridden.filter((line) => line.length > 1), missed, seconds };
}

// The rides that went through a street, newest first.
export function ridesOn(network, rides, street) {
  const line = network.line(street), edge = 0.0004;
  const [xs, ys] = [line.map((p) => p[0]), line.map((p) => p[1])];
  const [west, east, south, north] = [Math.min(...xs) - edge, Math.max(...xs) + edge, Math.min(...ys) - edge, Math.max(...ys) + edge];
  return rides.filter((ride) => ride.points.some(({ lng, lat }) => lng > west && lng < east && lat > south && lat < north
    && network.nearest([lng, lat], 15)?.street === street)).sort((a, b) => b.started - a.started);
}
