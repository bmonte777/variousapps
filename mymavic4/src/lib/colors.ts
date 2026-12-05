export const MISSION_COLORS: Record<string, string> = { T0: '#f08c00', S: '#e0245e', S1: '#e0245e', S2: '#ff8fab', S3: '#c9184a', D: '#13a06a', C1: '#e0a800', C2: '#20c997', C3: '#adb5bd' };
export const missionColor = (id: string) => MISSION_COLORS[id] ?? '#e0245e';
