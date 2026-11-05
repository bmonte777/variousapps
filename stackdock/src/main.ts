import './app.css';
import { mount } from 'svelte';
import Dock from './views/Dock.svelte';
import Popup from './views/Popup.svelte';
import Settings from './views/Settings.svelte';

const view = new URLSearchParams(location.search).get('view') ?? 'settings';
document.documentElement.dataset.view = view;

const views = { dock: Dock, popup: Popup, settings: Settings } as const;
const App = views[view as keyof typeof views] ?? Settings;

mount(App, { target: document.getElementById('app')! });
