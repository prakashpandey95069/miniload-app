import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';

export default function ProtectedRoute({ children, allowedRoles }) {
  const location = useLocation();
  const token = localStorage.getItem('miniload_token');
  let user = null;

  try {
    user = JSON.parse(localStorage.getItem('miniload_user') || 'null');
  } catch {
    user = null;
  }

  // Login nahi hai to seedha login page pe bhejo (original route preserve karke)
  if (!token || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // Agar specific roles allowed hain aur is user ka role match nahi karta
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  // Sab sahi hai, andar jaane do
  return children;
}