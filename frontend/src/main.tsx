import { ColorControl } from './components/colorControl';
import React, { useMemo, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from './lib/api';
import { RouterProvider, createHashRouter } from 'react-router-dom';
import { financeTheme } from './theme';
import { App } from './App';
import { ConnectionStatus } from './components/ConnectionStatus';
const client = new QueryClient({
  queryCache: new QueryCache({
    onError(error, query) {
      if (!(error instanceof ApiError) || error.status !== 401) return;
      if (query.queryKey[0] === 'me') {
        // Keep the session observer mounted for login, discard the previous user's data.
        client.removeQueries({ predicate: q => q.queryKey[0] !== 'me' });
        client.getMutationCache().clear();
      } else if (client.getQueryData(['me'])) {
        // Concurrent failures share the same session check. Never replay a write.
        void client.invalidateQueries({ queryKey: ['me'], exact: true }, { cancelRefetch: false });
      }
    },
  }),
  defaultOptions: {
    queries: { retry: false, staleTime: 15000, refetchOnWindowFocus: false },
    mutations: { retry: false },
  },
});
const router = createHashRouter([{ path: '*', element: <App /> }]);
function Root() {
  const [dark, setDark] = useState(() => localStorage.getItem('finance-color') === 'dark');
  const theme = useMemo(() => financeTheme(dark), [dark]);
  function toggle() {
    localStorage.setItem('finance-color', dark ? 'light' : 'dark');
    setDark(!dark);
  }
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ConnectionStatus />
      <QueryClientProvider client={client}>
        <ColorControl.Provider value={toggle}>
          <RouterProvider router={router} />
        </ColorControl.Provider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      /* A instalação pode ser tentada novamente na próxima visita. */
    });
  });
}
