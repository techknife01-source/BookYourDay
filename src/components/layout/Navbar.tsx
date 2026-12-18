import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Search, Heart, Ticket, Bell, ShieldCheck, Building2, Menu, X, LogIn, LogOut } from 'lucide-react';
import { BookingService } from '../../services/bookingService';
import { useAuth } from '../../context/AuthContext';

interface NavbarProps {
  currentCity: string;
  onOpenLocationModal: () => void;
  onOpenSearchModal: () => void;
  onOpenNotifications: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentCity,
  onOpenLocationModal,
  onOpenSearchModal,
  onOpenNotifications
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user: currentUser, openAuthModal, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [wishlistCount, setWishlistCount] = useState(() => BookingService.getWishlist().length);

  useEffect(() => {
    const syncCounts = () => {
      setWishlistCount(BookingService.getWishlist().length);
    };
    syncCounts();
    window.addEventListener('byd_auth_change', syncCounts);
    window.addEventListener('storage', syncCounts);
    return () => {
      window.removeEventListener('byd_auth_change', syncCounts);
      window.removeEventListener('storage', syncCounts);
    };
  }, [currentUser]);

  const handleLogout = () => {
    logout();
    setMobileMenuOpen(false);
    // Redirect away from protected role pages if currently viewing them
    if (['/admin', '/partner', '/profile', '/tickets'].includes(location.pathname)) {
      navigate('/');
    }
  };

  const unreadNotifsCount = BookingService.getNotifications().filter((n) => !n.isRead).length;

  const navLinks = [
    { label: 'Home', path: '/' },
    { label: 'AI Planner ✨', path: '/planner' },
    { label: 'Nearby 📍', path: '/nearby' },
    { label: 'Movies', path: '/movies' },
    { label: 'Events', path: '/events' },
    { label: 'Sports', path: '/sports' },
    { label: 'Parks', path: '/attractions' },
    { label: 'Play', path: '/experiences' },
    { label: 'Dining', path: '/dining' },
    { label: 'Travel', path: '/travel' },
    { label: 'Offers', path: '/offers' }
  ];

  return (
    <nav className="sticky top-0 z-40 bg-[#020617]/90 backdrop-blur-xl border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-18">
          {/* Brand Logo */}
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="w-9 h-9 bg-rose-600 rounded-xl flex items-center justify-center shadow-lg shadow-rose-900/40 group-hover:scale-105 transition-transform">
                <div className="w-5 h-5 border-2 border-white rounded-sm flex items-center justify-center relative">
                  <div className="w-2 h-2 bg-white rounded-full" />
                </div>
              </div>
              <div className="flex flex-col">
                <span className="font-black text-lg tracking-tight text-white group-hover:text-rose-400 transition-colors">
                  BOOK YOUR DAY
                </span>
                <span className="text-[9px] font-bold text-slate-400 tracking-wider uppercase -mt-1 hidden sm:block">
                  DISCOVER • BOOK • ENJOY
                </span>
              </div>
            </Link>

            {/* Desktop Navigation Links */}
            <div className="hidden xl:flex items-center gap-5 text-xs font-semibold text-slate-400">
              {navLinks.map((link) => {
                const isActive = location.pathname === link.path;
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    className={`transition-colors py-1 ${
                      isActive
                        ? 'text-white font-extrabold border-b-2 border-rose-600'
                        : 'hover:text-white'
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            {/* Search Trigger */}
            <button
              onClick={onOpenSearchModal}
              className="flex items-center gap-2 px-3.5 py-1.5 bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-full text-xs text-slate-400 hover:text-white transition-all shadow-sm"
            >
              <Search className="w-3.5 h-3.5 text-rose-500" />
              <span className="hidden sm:inline">Search shows, events...</span>
            </button>

            {/* City Location Button */}
            <button
              onClick={onOpenLocationModal}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 border border-slate-800 hover:border-rose-500/50 rounded-full text-xs font-semibold text-slate-200 transition-all"
            >
              <span className="text-rose-500">📍</span>
              <span className="uppercase text-[11px] font-bold tracking-wider max-w-[80px] sm:max-w-none truncate">
                {currentCity}
              </span>
            </button>

            {/* Wishlist Link */}
            <Link
              to="/wishlist"
              className="relative w-8 h-8 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-300 hover:text-white transition-all"
              title="Wishlist"
            >
              <Heart className="w-4 h-4" />
              {wishlistCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-600 text-white font-bold text-[9px] rounded-full flex items-center justify-center">
                  {wishlistCount}
                </span>
              )}
            </Link>

            {/* Notifications Trigger */}
            <button
              onClick={onOpenNotifications}
              className="relative w-8 h-8 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-300 hover:text-white transition-all"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifsCount > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full animate-ping" />
              )}
            </button>

            {/* Role-specific quick portal links when signed in */}
            {currentUser?.role === 'admin' && (
              <Link
                to="/admin"
                className="hidden md:flex items-center gap-1 px-2.5 py-1.5 bg-rose-600/20 border border-rose-500/40 rounded-full text-[11px] font-bold text-rose-300 hover:bg-rose-600 hover:text-white transition-all"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin</span>
              </Link>
            )}

            {(currentUser?.role === 'partner' || currentUser?.role === 'admin') && (
              <Link
                to="/partner"
                className="hidden md:flex items-center gap-1 px-2.5 py-1.5 bg-teal-600/20 border border-teal-500/40 rounded-full text-[11px] font-bold text-teal-300 hover:bg-teal-600 hover:text-white transition-all"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Partner</span>
              </Link>
            )}

            {/* User Profile / Tickets */}
            <Link
              to="/tickets"
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-rose-600/10 border border-rose-500/30 rounded-full text-xs font-bold text-rose-400 hover:bg-rose-600 hover:text-white transition-all"
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>My Tickets</span>
            </Link>

            {/* Auth / Profile Actions */}
            {currentUser ? (
              <div className="flex items-center gap-2" data-testid="navbar-user-session">
                <Link
                  to="/profile"
                  data-testid="navbar-profile-link"
                  className="flex items-center gap-1.5 py-1 px-2.5 rounded-full bg-slate-900 border border-slate-700 text-xs font-bold text-slate-200 hover:border-slate-500 transition-all"
                  title="Profile & Settings"
                >
                  <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-rose-500 to-indigo-500 flex items-center justify-center text-white text-[10px]">
                    {currentUser.name ? currentUser.name.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <span className="hidden md:inline max-w-[90px] truncate">{currentUser.name}</span>
                  {currentUser.role && currentUser.role !== 'user' && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 uppercase">
                      {currentUser.role}
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  data-testid="navbar-logout-btn"
                  aria-label="Sign Out"
                  className="p-1.5 text-slate-400 hover:text-rose-400"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                data-testid="navbar-signin-btn"
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-full shadow-lg shadow-rose-900/30 transition-all"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}

            {/* Mobile Hamburger Menu button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle mobile menu"
              className="xl:hidden w-8 h-8 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-300"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="xl:hidden bg-[#0b1329] border-b border-slate-800 p-4 space-y-2 animate-fade-in">
          <div className="grid grid-cols-2 gap-2 text-xs font-bold">
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                onClick={() => setMobileMenuOpen(false)}
                className="p-2.5 bg-slate-900 rounded-xl border border-slate-800 text-slate-300 hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
            {currentUser?.role === 'admin' && (
              <Link
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="text-slate-400 hover:text-rose-400 font-semibold"
              >
                Admin Portal
              </Link>
            )}
            {(currentUser?.role === 'partner' || currentUser?.role === 'admin') && (
              <Link
                to="/partner"
                onClick={() => setMobileMenuOpen(false)}
                className="text-slate-400 hover:text-teal-400 font-semibold"
              >
                Partner Portal
              </Link>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};
