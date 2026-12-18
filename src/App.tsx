/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider } from './context/AuthContext';
import { ClinicalProvider } from './context/ClinicalContext';
import { OverviewPage } from './pages/OverviewPage';

const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const ScannerPage = lazy(() =>
  import('./pages/ScannerPage').then((m) => ({ default: m.ScannerPage }))
);
const SimulatorPage = lazy(() =>
  import('./pages/SimulatorPage').then((m) => ({ default: m.SimulatorPage }))
);
const ArenaPage = lazy(() =>
  import('./pages/ArenaPage').then((m) => ({ default: m.ArenaPage }))
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-[85vh] max-w-[1280px] mx-auto px-5 sm:px-8 py-16 flex flex-col items-center justify-center gap-3 text-[#574C44]"
    >
      <div className="w-7 h-7 rounded-full border-2 border-[#D6D0C2] border-t-[#892243] animate-spin" />
      <p className="text-sm font-medium">Loading workspace…</p>
    </div>
  );
}

export default function App() {
  return (
    <ClinicalProvider>
      <AuthProvider>
        <BrowserRouter>
          <Layout>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                <Route path="/" element={<OverviewPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/scanner" element={<ScannerPage />} />
                <Route path="/simulator" element={<SimulatorPage />} />
                <Route path="/arena" element={<ArenaPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </Layout>
        </BrowserRouter>
      </AuthProvider>
    </ClinicalProvider>
  );
}
