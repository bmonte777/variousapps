import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';

try {
  const t = localStorage.getItem('cruise-previs:theme');
  if (t === 'day' || t === 'night') document.documentElement.dataset.theme = t;
} catch { /* storage unavailable */ }

const app = mount(App, { target: document.getElementById('app')! });

export default app;
