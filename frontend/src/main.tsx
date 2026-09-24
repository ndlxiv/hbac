import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { HttpTransport, installApi, MockTransport } from './api';
import { AuthProvider, readStoredToken } from './contexts/auth';
import { ConfirmProvider } from './contexts/confirm';
import { ThemeProvider } from './contexts/theme';
import { ToastProvider } from './contexts/toast';
import './index.css';
import { router } from './routes/router';

/**
 * Swapping the backend happens HERE and nowhere else — no screen imports a
 * transport. The mock is opt-in only; it is never a silent fallback, because
 * a misconfigured deploy should look like a config error, not a data bug.
 */
const transport =
  import.meta.env.VITE_USE_MOCK === '1'
    ? new MockTransport()
    : // The API lives on the same origin: one Worker serves the SPA and /api.
      new HttpTransport('/api', readStoredToken);

installApi(transport);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // The app is a dashboard people leave open; refetching on every window
      // focus turns that into constant background traffic.
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 30_000,
    },
  },
});

const container = document.getElementById('root');
if (!container) throw new Error('#root missing from index.html');

createRoot(container).render(
  <ThemeProvider>
    <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>
          <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
          </QueryClientProvider>
        </AuthProvider>
      </ConfirmProvider>
    </ToastProvider>
  </ThemeProvider>,
);
