import React from 'react';
import { Navigate } from 'react-router-dom';

export default function ProtectedRoute({ children, allowedRoles }) {
  const token = localStorage.getItem('miniload_token');
  const user = JSON.parse(localStorage.getItem('miniload_user') || 'null');

  // Login nahi hai to seedha login page pe bhejo
  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  // Agar specific roles allowed hain aur is user ka role match nahi karta
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  // Sab sahi hai, andar jaane do
  return children;
}