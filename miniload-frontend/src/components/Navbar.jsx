import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <nav className="bg-white border-b border-surface-alt px-6 py-4 flex items-center justify-between sticky top-0 z-20">
      <Link to="/" className="font-display font-extrabold text-brand-black text-xl">
        Mini<span className="text-brand-yellow">Load</span>
      </Link>

      <div className="flex items-center gap-3">
        {user ? (
          <>
            <span className="text-sm font-medium text-muted hidden sm:block">Hi, {user.name}</span>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-sm font-semibold text-danger hover:brightness-90 px-3 py-2 rounded-full"
            >
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </>
        ) : (
          <>
            <Link to="/login" className="text-sm font-semibold text-brand-black hover:opacity-70">
              Login
            </Link>
            <Link
              to="/register"
              className="text-sm font-display font-bold text-brand-black bg-brand-yellow hover:brightness-95 px-5 py-2 rounded-full"
            >
              Register
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}