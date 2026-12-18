import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, X, Send, Bot, LogIn } from 'lucide-react';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';

interface ChatMsg {
  _id: string;
  senderRole: 'customer' | 'admin' | 'user' | 'system';
  senderName: string;
  message: string;
  createdAt: string;
}

export const LiveChatWidget: React.FC = () => {
  const { isAuthenticated, user, openAuthModal } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchMessages = async () => {
    if (!isAuthenticated) {
      setMessages([
        {
          _id: 'welcome_guest',
          senderRole: 'system',
          senderName: 'BookYourDay Helpdesk',
          message: 'Hello! 👋 Sign in to start a live conversation with our support team about your bookings, refunds, or tickets.',
          createdAt: new Date().toISOString()
        }
      ]);
      return;
    }

    try {
      const res = await apiClient.get('/chat/my');
      if (res.data && res.data.success && Array.isArray(res.data.data)) {
        const list = res.data.data.map((m: any) => ({
          ...m,
          _id: m._id || m.id
        }));
        if (list.length > 0) {
          setMessages(list);
        } else {
          setMessages([
            {
              _id: 'welcome_1',
              senderRole: 'system',
              senderName: 'BookYourDay Helpdesk',
              message: `Hi ${user?.name || 'there'}! 👋 How can we help you today with ticket bookings, payments, or cancellations?`,
              createdAt: new Date().toISOString()
            }
          ]);
        }
      }
    } catch {
      if (messages.length === 0) {
        setMessages([
          {
            _id: 'welcome_1',
            senderRole: 'system',
            senderName: 'BookYourDay Helpdesk',
            message: 'Hello! 👋 How can we help you today with ticket bookings, payments, or cancellations?',
            createdAt: new Date().toISOString()
          }
        ]);
      }
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchMessages();
      if (isAuthenticated) {
        const interval = setInterval(fetchMessages, 5000);
        return () => clearInterval(interval);
      }
    }
  }, [isOpen, isAuthenticated, user?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }
    if (!inputText.trim() || sending) return;

    const userText = inputText.trim();
    setInputText('');

    const tempId = `temp_${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        _id: tempId,
        senderRole: 'customer',
        senderName: user?.name || 'You',
        message: userText,
        createdAt: new Date().toISOString()
      }
    ]);

    try {
      setSending(true);
      const res = await apiClient.post('/chat/send', { message: userText });
      if (res.data && res.data.success) {
        fetchMessages();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {/* Floating Trigger Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-6 right-6 z-40 p-4 bg-rose-600 hover:bg-rose-500 text-white rounded-full shadow-2xl shadow-rose-900/50 flex items-center gap-2.5 transition-transform hover:scale-105"
        title="Live Support Chat"
      >
        <MessageSquare className="w-5 h-5" />
        <span className="text-xs font-bold hidden sm:inline">Live Chat</span>
      </button>

      {/* Chat Drawer Window */}
      {isOpen && (
        <div className="fixed bottom-24 right-6 z-50 w-[360px] sm:w-[400px] h-[520px] bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-fadeIn text-slate-200">
          {/* Header */}
          <div className="p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-rose-600/20 border border-rose-500/30 flex items-center justify-center text-rose-500 font-bold">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-white flex items-center gap-2">
                  <span>Customer Support</span>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                </h4>
                <p className="text-[10px] text-slate-400">Average response time: &lt; 2 minutes</p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#020617]/50 text-xs">
            {messages.map((m) => {
              const isMe = m.senderRole === 'customer' || m.senderRole === 'user';
              return (
                <div
                  key={m._id}
                  className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                >
                  <span className="text-[9px] text-slate-500 mb-1 px-1">{m.senderName}</span>
                  <div
                    className={`max-w-[80%] p-3.5 rounded-2xl ${
                      isMe
                        ? 'bg-rose-600 text-white rounded-br-none shadow-md shadow-rose-900/20'
                        : 'bg-slate-800 text-slate-200 rounded-bl-none border border-slate-700/80'
                    }`}
                  >
                    <p className="leading-relaxed whitespace-pre-wrap">{m.message}</p>
                  </div>
                  <span className="text-[8px] text-slate-500 mt-0.5 px-1">
                    {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Form */}
          {isAuthenticated ? (
            <form onSubmit={handleSendMessage} className="p-3 bg-slate-950 border-t border-slate-800 flex items-center gap-2">
              <input
                type="text"
                placeholder="Type your question..."
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-rose-500"
              />
              <button
                type="submit"
                disabled={sending || !inputText.trim()}
                className="p-2.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white rounded-xl transition-all shadow-md"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">Sign in to message support</span>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
};
