import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { VillageStoreProvider } from './store/villageStore.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <VillageStoreProvider>
    <App />
  </VillageStoreProvider>,
);
