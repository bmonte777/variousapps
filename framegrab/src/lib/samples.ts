// Generated stand-in screenshots for the browser preview (no native shell to capture with).

export interface Sample {
  id: string;
  url: string;
  width: number;
  height: number;
  bytes: number;
}

function desktop(w: number, h: number, hue: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, `hsl(${hue} 45% 32%)`);
  bg.addColorStop(1, `hsl(${hue + 40} 50% 18%)`);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // A couple of app windows
  const win = (x: number, y: number, ww: number, hh: number, title: string, light: boolean) => {
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(x + 6, y + 10, ww, hh);
    g.fillStyle = light ? '#f6f7f9' : '#23262d';
    g.fillRect(x, y, ww, hh);
    g.fillStyle = light ? '#e4e7ec' : '#30343c';
    g.fillRect(x, y, ww, 34);
    g.fillStyle = light ? '#2a2f38' : '#d8dbe2';
    g.font = '600 15px system-ui, sans-serif';
    g.fillText(title, x + 14, y + 22);
    for (let i = 0; i < 9; i++) {
      g.fillStyle = light ? '#c9ced8' : '#454a55';
      const lw = ww * (0.35 + ((i * 37) % 50) / 100);
      g.fillRect(x + 20, y + 60 + i * 26, Math.min(lw, ww - 40), 10);
    }
    g.fillStyle = `hsl(${hue + 180} 70% 55%)`;
    g.fillRect(x + ww - 140, y + hh - 54, 120, 34);
  };
  win(w * 0.08, h * 0.1, w * 0.5, h * 0.62, 'Flight plan — LPPT to LEMD', true);
  win(w * 0.46, h * 0.3, w * 0.44, h * 0.55, 'Rumo — ships near Lisbon', false);
  g.fillStyle = 'rgba(12,14,18,0.86)';
  g.fillRect(0, h - 48, w, 48);
  return c;
}

function phone(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f3f1ec';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#1f2a36';
  g.fillRect(0, 0, w, 120);
  g.fillStyle = '#fff';
  g.font = '700 38px system-ui, sans-serif';
  g.fillText('Tide times — Cascais', 36, 84);
  for (let i = 0; i < 7; i++) {
    const y = 170 + i * 190;
    g.fillStyle = '#ffffff';
    g.fillRect(28, y, w - 56, 160);
    g.fillStyle = `hsl(${190 + i * 12} 60% 45%)`;
    g.fillRect(28, y, 14, 160);
    g.fillStyle = '#26303a';
    g.font = '600 30px system-ui, sans-serif';
    g.fillText(`${String(6 + i).padStart(2, '0')}:${(i * 17) % 60}`.padEnd(5, '0') + (i % 2 ? '  low' : '  high'), 70, y + 64);
    g.fillStyle = '#7a848e';
    g.font = '400 24px system-ui, sans-serif';
    g.fillText(`${(1.1 + i * 0.37).toFixed(2)} m`, 70, y + 112);
  }
  return c;
}

export async function makeSamples(): Promise<Sample[]> {
  const list = [
    { id: '20261107-091204-118', c: desktop(1920, 1080, 210) },
    { id: '20261106-221530-402', c: phone(720, 1600) },
    { id: '20261106-174405-007', c: desktop(1600, 900, 150) },
    { id: '20261105-083012-551', c: desktop(1280, 800, 20) },
  ];
  return list.map(({ id, c }) => {
    const url = c.toDataURL('image/png');
    return { id, url, width: c.width, height: c.height, bytes: Math.round(url.length * 0.75) };
  });
}
