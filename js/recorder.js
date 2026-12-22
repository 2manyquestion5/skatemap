// Records a ride: where you are (GPS) and how much the phone shakes (motion sensor).
//
// Each point stores "shake": how much the size of the acceleration varied since the point
// before it, in m/s2. Gravity is constant, so it drops out however the phone is held.
// Speed is stored too, because the same road shakes more when you go faster. The stored
// numbers are plain measurements; what they say about the road is decided in roughness.js.
// Height (altitude, in metres) is null when the phone does not know it, and can be many metres off.
//
// Beside the points goes everything the motion sensor said, in blocks, so that a push can be told
// from a brick later on. One sample is seven whole numbers: milliseconds since the sample before it,
// acceleration with gravity over x, y and z (0.01 m/s2), and turning over alpha, beta and gamma
// (0.1 degree per second). An hour is about 3 MB.

import { metresBetween } from "./network.js";
import { at, isHole } from "./ride.js";

const MIN_STEP = 5;        // metres between two points
const WORST_ACCURACY = 25; // metres; GPS fixes less certain than this are ignored
const MIN_SAMPLES = 10;    // fewer motion samples than this say nothing about the road
const NUMBERS = 7, BLOCK = 1000 * NUMBERS;

function spread(values) {
  if (values.length < MIN_SAMPLES) return null;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length);
}

const whole = (value, times) => Math.max(-32767, Math.min(32767, Math.round((value ?? 0) * times)));

// about: what to remember with the ride (way of travelling, gear, where the phone is).
// point(ride) is called after every new point, motion(block) with raw motion to keep, problem(text)
// when a sensor fails, gone() when the screen goes off or you leave the page, back(seconds) after it.
export async function startRecorder(about, { point: onPoint, motion: onBlock, problem, gone, back }) {
  // iPhones only give motion data after asking, and only right after a tap.
  if (typeof DeviceMotionEvent !== "undefined" && DeviceMotionEvent.requestPermission) {
    const answer = await DeviceMotionEvent.requestPermission().catch(() => "denied");
    if (answer !== "granted") problem("No motion access: recording the route only.");
  }

  const ride = { id: crypto.randomUUID(), started: Date.now(), ...about, points: [], off: [], changes: [] };
  let samples = [], heard = Date.now(), away = null, stopped = false;
  let block = new Int16Array(BLOCK), filled = 0, blocks = 0, blockStart = 0, lastSample = 0;

  const flush = () => {
    if (filled) onBlock({ id: ride.id + "-" + String(blocks++).padStart(5, "0"), ride: ride.id, start: blockStart, data: block.slice(0, filled) });
    filled = 0;
  };
  const onMotion = (event) => {
    const a = event.accelerationIncludingGravity, turn = event.rotationRate, now = Date.now();
    if (!a || a.x === null) return;
    samples.push(Math.hypot(a.x, a.y, a.z));
    if (filled === BLOCK || now - lastSample > 5000) flush();
    if (!filled) blockStart = lastSample = now;
    block.set([whole(now - lastSample, 1), whole(a.x, 100), whole(a.y, 100), whole(a.z, 100),
      whole(turn?.alpha, 10), whole(turn?.beta, 10), whole(turn?.gamma, 10)], filled);
    filled += NUMBERS;
    lastSample = now;
  };

  // The phone stops the sensors when the screen goes off, so keep it on. The phone may take this
  // back at any moment, for instance to save its battery; then ask again.
  let wakeLock = null, asking = false;
  const keepAwake = async () => {
    if (stopped || asking || wakeLock || document.visibilityState !== "visible" || !navigator.wakeLock) return;
    asking = true;
    const lock = await navigator.wakeLock.request("screen").catch(() => null);
    asking = false;
    if (stopped) return lock?.release();
    wakeLock = lock;
    lock?.addEventListener("release", () => { if (wakeLock === lock) wakeLock = null; });
  };
  const awake = setInterval(keepAwake, 3000);

  const onVisible = () => {
    if (document.visibilityState === "hidden") {
      if (away) return;
      away = Date.now();
      flush();
      gone();
    } else if (away) {
      ride.off.push({ from: away, to: Date.now() });
      samples = [];
      back((Date.now() - away) / 1000);
      away = null;
      keepAwake();
    }
  };

  const watch = navigator.geolocation.watchPosition((fix) => {
    const { longitude: lng, latitude: lat, accuracy, speed, altitude, altitudeAccuracy } = fix.coords;
    if (accuracy > WORST_ACCURACY) return;
    heard = Date.now();
    const last = ride.points.at(-1);
    const point = { lng, lat, time: fix.timestamp, accuracy, speed, altitude, altitudeAccuracy, shake: null };
    if (last && (point.time <= last.time || metresBetween(at(last), [lng, lat]) < MIN_STEP)) return;
    if (last && !isHole(last, point)) point.shake = spread(samples);
    samples = [];
    ride.points.push(point);
    onPoint(ride);
  }, (error) => {
    // Losing GPS for a moment is normal; health() tells when it stays away.
    if (error.code === error.PERMISSION_DENIED) problem("This page may not use your location, so nothing is recorded. Allow it in your browser's settings.");
  }, { enableHighAccuracy: true, maximumAge: 0 });

  window.addEventListener("devicemotion", onMotion);
  document.addEventListener("visibilitychange", onVisible);
  keepAwake();

  return {
    ride,
    // Right at the start this is about the whole ride, later on only about the rest of it.
    about(change, wholeRide = ride.points.length < 4) {
      if (wholeRide) Object.assign(ride, change);
      else ride.changes.push({ point: ride.points.length, ...change });
    },
    // quiet: seconds without a usable GPS position. awake: will the phone keep its screen on?
    health: () => ({ quiet: (Date.now() - heard) / 1000, awake: Boolean(wakeLock) }),
    stop() {
      stopped = true;
      navigator.geolocation.clearWatch(watch);
      clearInterval(awake);
      window.removeEventListener("devicemotion", onMotion);
      document.removeEventListener("visibilitychange", onVisible);
      flush();
      wakeLock?.release();
      return ride;
    },
  };
}
