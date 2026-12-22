// Records a ride: where you are (GPS) and how much the phone shakes (motion sensor).
//
// Each point stores "shake": how much the size of the acceleration varied since the point
// before it, in m/s2. Gravity is constant, so it drops out however the phone is held.
// Speed is stored too, because the same road shakes more when you go faster. The stored
// numbers are plain measurements; what they say about the road is decided in roughness.js.
import { metresBetween } from "./network.js";

const MIN_STEP = 5;        // metres between two points
const WORST_ACCURACY = 25; // metres; GPS fixes less certain than this are ignored
const MIN_SAMPLES = 10;    // fewer motion samples than this say nothing about the road

function spread(values) {
  if (values.length < MIN_SAMPLES) return null;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length);
}

// about: what to remember with the ride (way of travelling, gear, where the phone is).
// onPoint(ride) is called after every new point, onProblem(text) when the GPS fails.
export async function startRecorder(about, onPoint, onProblem) {
  // iPhones only give motion data after asking, and only right after a tap.
  if (typeof DeviceMotionEvent !== "undefined" && DeviceMotionEvent.requestPermission) {
    const answer = await DeviceMotionEvent.requestPermission().catch(() => "denied");
    if (answer !== "granted") onProblem("No motion access: recording the route only.");
  }

  const ride = { id: crypto.randomUUID(), started: Date.now(), ...about, points: [] };
  let samples = [];
  let wakeLock = null;

  const onMotion = (event) => {
    const a = event.accelerationIncludingGravity;
    if (a && a.x !== null) samples.push(Math.hypot(a.x, a.y, a.z));
  };

  // The phone stops the sensors when the screen goes off, so keep it on.
  const keepAwake = async () => {
    if (document.visibilityState !== "visible" || !navigator.wakeLock) return;
    wakeLock = await navigator.wakeLock.request("screen").catch(() => null);
  };

  const watch = navigator.geolocation.watchPosition((fix) => {
    const { longitude: lng, latitude: lat, accuracy, speed } = fix.coords;
    if (accuracy > WORST_ACCURACY) return;
    const last = ride.points.at(-1);
    const point = { lng, lat, time: fix.timestamp, accuracy, speed, shake: null };
    if (last && metresBetween([last.lng, last.lat], [lng, lat]) < MIN_STEP) return;
    if (last) point.shake = spread(samples);
    samples = [];
    ride.points.push(point);
    onPoint(ride);
  }, (error) => onProblem("GPS problem: " + (error.message || "no position right now")), { enableHighAccuracy: true, maximumAge: 0 });

  window.addEventListener("devicemotion", onMotion);
  document.addEventListener("visibilitychange", keepAwake);
  keepAwake();

  return {
    about(change) { Object.assign(ride, change); },
    stop() {
      navigator.geolocation.clearWatch(watch);
      window.removeEventListener("devicemotion", onMotion);
      document.removeEventListener("visibilitychange", keepAwake);
      wakeLock?.release();
      return ride;
    },
  };
}
