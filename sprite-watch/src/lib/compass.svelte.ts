// Live compass heading and camera tilt from the phone's orientation sensors.

export const compass = $state({
  active: false,
  /** compass heading the back of the phone points at, degrees, 0 = north */
  heading: null as number | null,
  /** elevation of that direction above the horizon, degrees */
  tilt: null as number | null,
  error: '',
});

const RAD = Math.PI / 180;
let handler: ((e: DeviceOrientationEvent) => void) | null = null;
let eventName = 'deviceorientationabsolute';

function circularSmooth(prev: number | null, next: number, k = 0.25): number {
  if (prev == null) return next;
  const d = ((next - prev + 540) % 360) - 180;
  return (prev + d * k + 360) % 360;
}

export async function startCompass(): Promise<void> {
  compass.error = '';
  const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } })
    .DeviceOrientationEvent;
  try {
    if (DOE?.requestPermission) {
      const r = await DOE.requestPermission();
      if (r !== 'granted') throw new Error('Motion sensor permission was not granted');
    }
  } catch (e) {
    compass.error = e instanceof Error ? e.message : 'Compass unavailable';
    return;
  }
  stopCompass();
  eventName = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
  let got = false;
  handler = (e) => {
    if (e.alpha == null || e.beta == null || e.gamma == null) return;
    got = true;
    const a = e.alpha * RAD;
    const b = e.beta * RAD;
    const g = e.gamma * RAD;
    const rA = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g);
    const rB = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g);
    const heading = (((Math.atan2(rA, rB) / RAD) % 360) + 360) % 360;
    compass.heading = circularSmooth(compass.heading, heading);
    compass.tilt = Math.asin(Math.max(-1, Math.min(1, -Math.cos(b) * Math.cos(g)))) / RAD;
  };
  window.addEventListener(eventName, handler as EventListener, true);
  compass.active = true;
  setTimeout(() => {
    if (compass.active && !got) {
      compass.error = 'This device did not report compass data';
      stopCompass();
    }
  }, 2500);
}

export function stopCompass(): void {
  if (handler) window.removeEventListener(eventName, handler as EventListener, true);
  handler = null;
  compass.active = false;
  compass.heading = null;
  compass.tilt = null;
}
