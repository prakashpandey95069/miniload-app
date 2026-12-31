import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Booking from './pages/Booking';
import Login from './pages/Login';
import Register from './pages/Register';
import AdminRegister from './pages/AdminRegister';
import ForgotPassword from './pages/ForgotPassword';
import Tracking from './pages/Tracking';
import SharedTracking from './pages/SharedTracking';
import SystemArchitecture from './pages/SystemArchitecture';
import About from './pages/About';
import ReturnLoads from './pages/ReturnLoads';
import Navbar from './components/Navbar';
import UserDashboard from './pages/dashboard/UserDashboard';
import DriverDashboard from './pages/dashboard/DriverDashboard';
import AdminDashboard from './pages/dashboard/AdminDashboard';
import ProtectedRoute from './components/ProtectedRoute';
import NotificationToastContainer from './components/NotificationToastContainer';
import MobileBottomNav from './components/MobileBottomNav';
import OfflineIndicator from './components/OfflineIndicator';
import PWAUpdatePrompt from './components/PWAUpdatePrompt';
import ErrorBoundary from './components/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import { AppUpdateProvider } from './context/AppUpdateContext';

function App() {
  const [mapsQuotaReached, setMapsQuotaReached] = useState(false);
  const [quotaBannerDismissed, setQuotaBannerDismissed] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaReached(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  return (
    <ThemeProvider>
      <LanguageProvider>
        <AppUpdateProvider>
          <AuthProvider>
            <Router>
              <NotificationProvider>
              <div className="min-h-dvh bg-surface text-brand-black transition-colors duration-200 pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-0">
              {mapsQuotaReached && !quotaBannerDismissed && (
                <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 text-xs md:text-sm flex items-center justify-center gap-3">
                  <span className="text-center">
                    Google Maps Platform quota reached — using fallback live map automatically. If you are the app owner, visit{' '}
                    <a
                      href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline font-semibold text-amber-950 hover:text-amber-800"
                    >
                      maps developer site
                    </a>{' '}
                    to update billing.
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuotaBannerDismissed(true)}
                    aria-label="Dismiss notice"
                    className="shrink-0 px-2 py-0.5 rounded-md text-amber-900 hover:bg-amber-200/60 font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}
              <Navbar />
              <ErrorBoundary>
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/return-loads" element={<ReturnLoads />} />
                  <Route path="/about" element={<About />} />
                  <Route path="/architecture" element={<SystemArchitecture />} />
                  <Route
                    path="/tracking/:bookingId"
                    element={
                      <ProtectedRoute allowedRoles={['customer', 'admin']}>
                        <Tracking />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/track/shared/:token" element={<SharedTracking />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/register" element={<Register />} />
                  <Route path="/admin/register" element={<AdminRegister />} />
                  <Route path="/forgot-password" element={<ForgotPassword />} />

                  <Route
                    path="/dashboard/user"
                    element={
                      <ProtectedRoute allowedRoles={['customer']}>
                        <UserDashboard />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/booking"
                    element={
                      <ProtectedRoute allowedRoles={['customer']}>
                        <Booking />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/dashboard/driver"
                    element={
                      <ProtectedRoute allowedRoles={['driver']}>
                        <DriverDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/dashboard/admin"
                    element={
                      <ProtectedRoute allowedRoles={['admin']}>
                        <AdminDashboard />
                      </ProtectedRoute>
                    }
                  />
                </Routes>
              </ErrorBoundary>
                <NotificationToastContainer />
                <OfflineIndicator />
                <PWAUpdatePrompt />
                <MobileBottomNav />
              </div>
            </NotificationProvider>
          </Router>
        </AuthProvider>
        </AppUpdateProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;