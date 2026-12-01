export const MISSION_COLORS: Record<string, string> = { T0: '#f08c00', S: '#e0245e', S1: '#e0245e', S2: '#b5179e', S3: '#7209b7', D: '#13a06a', C1: '#e0a800', C2: '#9b4dff', C3: '#adb5bd' };
export const missionColor = (id: string) => MISSION_COLORS[id] ?? '#e0245e';
