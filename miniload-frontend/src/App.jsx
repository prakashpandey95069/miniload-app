import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Booking from './pages/Booking';
import Login from './pages/Login';
import Register from './pages/Register';
import Tracking from './pages/Tracking';
import Navbar from './components/Navbar';
import UserDashboard from './pages/dashboard/UserDashboard';
import DriverDashboard from './pages/dashboard/DriverDashboard';
import AdminDashboard from './pages/dashboard/AdminDashboard';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="min-h-screen bg-gray-50 text-gray-900">
          <Navbar />
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/booking" element={<Booking />} />
            <Route path="/tracking/:bookingId" element={<Tracking />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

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
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;