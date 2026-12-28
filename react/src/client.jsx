import { hydrateRoot } from 'react-dom/client';
import { App, routePath } from './App.jsx';

history.scrollRestoration = 'manual';
hydrateRoot(document.getElementById('root'), <App initialPath={routePath(location)} />);
