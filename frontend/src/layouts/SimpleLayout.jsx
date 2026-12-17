import React from 'react';
import { Link } from 'react-router-dom';
import { BrandLogoLink } from '../components/common/Logo';

/**
 * Minimal layout for standalone text pages (Privacy, Terms, FAQ).
 * Has a thin nav bar but NOT the full AppLayout header, so there is no double header.
 */
export default function SimpleLayout({ children }) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F0FAFF] text-[#163344] font-sans">
      <header className="bg-white/95 border-b border-[#BAE6FD] sticky top-0 z-30 shadow-xs">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <BrandLogoLink size={28} dark={false} tagline={false} />
          <div className="flex items-center gap-4 text-xs font-medium text-[#547181]">
            <Link to="/faq" className="hover:text-[#0284C7] transition-colors">FAQ</Link>
            <Link to="/privacy" className="hover:text-[#0284C7] transition-colors">Privacy</Link>
            <Link to="/terms" className="hover:text-[#0284C7] transition-colors">Terms</Link>
            <Link to="/" className="hover:text-[#0284C7] transition-colors">← Home</Link>
          </div>
        </div>
      </header>
      <main className="flex-1 py-10 px-4 sm:px-6">
        {children}
      </main>
      <footer className="border-t border-[#BAE6FD] bg-white/80 py-4 text-center text-[11px] text-[#64748B]">
        © 2026 JalDrishti — CS508 Minor Project · Acropolis Institute of Technology and Research, Indore
      </footer>
    </div>
  );
}
