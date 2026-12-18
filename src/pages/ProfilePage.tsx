import React, { useEffect, useState } from 'react';
import { Wallet, Sparkles, CheckCircle, Loader2, Shield, AlertCircle } from 'lucide-react';
import { BookingService } from '../services/bookingService';
import { useAuth } from '../context/AuthContext';
import { UserProfile } from '../types';

export const ProfilePage: React.FC = () => {
  const { user: authUser, refreshUser } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(authUser);
  const [loading, setLoading] = useState<boolean>(true);
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(authUser?.name || '');
  const [email, setEmail] = useState(authUser?.email || '');
  const [phone, setPhone] = useState(authUser?.phone || '');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let mounted = true;
    async function loadProfile() {
      setLoading(true);
      try {
        const fetched = await BookingService.getUserProfileAsync();
        if (!mounted) return;
        const resolved = fetched || authUser;
        if (resolved) {
          setProfile(resolved);
          setName(resolved.name);
          setEmail(resolved.email);
          setPhone(resolved.phone || '');
        }
      } catch (err) {
        console.error('Failed to load user profile:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadProfile();
    return () => { mounted = false; };
  }, [authUser?.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setStatusMessage(null);
    const updated = await BookingService.updateUserProfileAsync({ name, phone });
    if (updated) {
      setProfile(updated);
      setIsEditing(false);
      setStatusMessage({ type: 'success', text: 'Profile updated successfully.' });
      await refreshUser();
    } else {
      setStatusMessage({ type: 'error', text: 'Failed to update profile.' });
    }
  };

  const handleAddWalletMoney = async () => {
    if (!profile) return;
    setStatusMessage(null);
    const updated = await BookingService.updateUserProfileAsync({ walletBalance: (profile.walletBalance || 0) + 500 });
    if (updated) {
      setProfile(updated);
      setStatusMessage({ type: 'success', text: '₹500 added to your BYD Wallet!' });
      await refreshUser();
    } else {
      setStatusMessage({ type: 'error', text: 'Failed to add wallet funds.' });
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-slate-400 gap-3">
        <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
        <span className="text-xs font-bold uppercase tracking-wider">Loading User Profile...</span>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-white">Profile Unavailable</h2>
        <p className="text-xs text-slate-400">Please log in to view your profile and wallet details.</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header Profile Card */}
      <div className="p-8 bg-gradient-to-br from-slate-900 via-slate-900/90 to-rose-950/30 border border-slate-800 rounded-3xl shadow-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 relative overflow-hidden">
        <div className="flex items-center gap-5 relative z-10">
          <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-rose-500 to-indigo-500 border-2 border-slate-700 flex items-center justify-center text-white text-2xl font-black shadow-xl shrink-0">
            {profile.name ? profile.name.charAt(0) : 'U'}
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black text-white">{profile.name}</h1>
              {profile.role && (
                <span className="bg-slate-800 border border-slate-700 text-slate-200 font-bold text-[10px] uppercase px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                  <Shield className="w-3 h-3 text-rose-400" />
                  {profile.role}
                </span>
              )}
              {profile.isMemberPlus && (
                <span className="bg-gradient-to-r from-amber-500 to-rose-500 text-white font-black text-[10px] uppercase px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  BOOK YOUR DAY+
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">{profile.email} • {profile.phone}</p>
          </div>
        </div>

        <button
          onClick={() => setIsEditing(!isEditing)}
          className="py-2.5 px-5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl border border-slate-700 transition-all shrink-0"
        >
          {isEditing ? 'Cancel Edit' : 'Edit Profile'}
        </button>
      </div>

      {/* Status Feedback */}
      {statusMessage && (
        <div
          className={`p-3.5 rounded-2xl flex items-center gap-2 text-xs font-semibold ${
            statusMessage.type === 'success'
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
              : 'bg-rose-500/10 border border-rose-500/30 text-rose-400'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Edit Form */}
      {isEditing && (
        <form onSubmit={handleSave} className="p-6 bg-slate-900/60 border border-slate-800 rounded-3xl space-y-4">
          <h3 className="font-bold text-sm text-white">Update Contact Information</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[10px] font-bold text-slate-400 block mb-1">NAME</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-400 block mb-1">EMAIL (READ-ONLY)</label>
              <input
                type="email"
                value={email}
                disabled
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-400 cursor-not-allowed focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-400 block mb-1">PHONE</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
              />
            </div>
          </div>
          <button
            type="submit"
            className="py-2.5 px-6 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-md"
          >
            Save Changes
          </button>
        </form>
      )}

      {/* BYD Wallet & Membership Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Wallet */}
        <div className="p-6 bg-slate-900/40 border border-slate-800 rounded-3xl space-y-4 shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-white">BYD Digital Wallet</h3>
                <p className="text-xs text-slate-400">Instant refunds & 1-click checkout</p>
              </div>
            </div>
          </div>

          <div className="p-4 bg-slate-950/80 rounded-2xl border border-slate-800/80 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase block">AVAILABLE BALANCE</span>
              <span className="text-2xl font-black text-emerald-400">₹{profile.walletBalance}</span>
            </div>
            <button
              onClick={handleAddWalletMoney}
              className="py-2 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md transition-all"
            >
              + Add ₹500
            </button>
          </div>
        </div>

        {/* Member Plus Card */}
        <div className="p-6 bg-gradient-to-br from-rose-950/40 via-slate-900 to-indigo-950/40 border border-slate-800 rounded-3xl space-y-4 shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-600/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-white">BOOK YOUR DAY+</h3>
                <p className="text-xs text-slate-400">Zero convenience fees & priority seats</p>
              </div>
            </div>
          </div>

          <div className="p-4 bg-slate-950/80 rounded-2xl border border-slate-800/80 space-y-1">
            <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5" /> Active VIP Subscription
            </span>
            <p className="text-[11px] text-slate-400">Renews on {profile.memberPlusExpiry || 'Auto-renew active'}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
