import { createRoot } from 'react-dom/client';
import { GasTransport, installApi, MockTransport } from './api';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider } from './contexts/auth';
import { ConfirmProvider } from './contexts/confirm';
import { ThemeProvider } from './contexts/theme';
import { ToastProvider } from './contexts/toast';
import './index.css';

/**
 * The deployed Apps Script /exec URL. Overridable per environment so a staging
 * deployment can point at a staging Sheet; the production URL is the default so
 * a missing env var cannot silently break the build.
 */
const WEB_APP_URL =
  import.meta.env.VITE_WEB_APP_URL ??
  'https://script.google.com/macros/s/AKfycbzbLpmWRR4cyEGom2Q9nBoIaD8tI0VXx9grKg3m7ZK8MKydxbjpVPdT2cVoDOpi70hwUQ/exec';

/**
 * Swapping the backend happens HERE and nowhere else — no screen imports a
 * transport. The mock is opt-in only; it is never a silent fallback, because
 * the old "empty URL means mock" behaviour made a misconfigured deploy look
 * like a data bug instead of a config error.
 */
const transport = import.meta.env.VITE_USE_MOCK === '1'
  ? new MockTransport()
  : new GasTransport(WEB_APP_URL);

installApi(transport);

const container = document.getElementById('root');
if (!container) throw new Error('#root missing from index.html');

createRoot(container).render(
  <ThemeProvider>
    <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>
          <ErrorBoundary>
            <App />
          </ErrorBoundary>
        </AuthProvider>
      </ConfirmProvider>
    </ToastProvider>
  </ThemeProvider>,
);
