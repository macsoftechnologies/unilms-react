import './unilms/utils/date.js'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './unilms/career.css'
import './unilms/pages/lms/lms.css'
import AppRoutes from './unilms/AppRoutes.jsx'
import { startOverlayPolish } from './unilms/components/ui/overlayPolish.js'
import { startNoticePolish } from './unilms/components/ui/noticePolish.js'
import { startTablePolish } from './unilms/components/ui/tablePolish.js'
import { TenantProvider } from './unilms/context/TenantContext.jsx'
import { AuthProvider } from './unilms/context/AuthContext.jsx'

// Auto-reload once if a stale chunk hash from a previous build fails to load
window.addEventListener('vite:preloadError', () => {
  window.location.reload();
});

window.addEventListener('error', (e) => {
  if (e?.message && /Failed to fetch dynamically imported module/i.test(e.message)) {
    const lastReload = sessionStorage.getItem('last_chunk_reload');
    const now = Date.now();
    if (!lastReload || now - parseInt(lastReload, 10) > 10000) {
      sessionStorage.setItem('last_chunk_reload', now.toString());
      window.location.reload();
    }
  }
});

startOverlayPolish()
startNoticePolish()
startTablePolish()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <TenantProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </TenantProvider>
  </StrictMode>,
)
