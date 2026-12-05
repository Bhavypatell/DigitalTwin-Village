import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ThemeProvider } from './lib/theme.tsx';
import { VillageStoreProvider } from './store/villageStore.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <VillageStoreProvider>
      <App />
    </VillageStoreProvider>
  </ThemeProvider>,
);
