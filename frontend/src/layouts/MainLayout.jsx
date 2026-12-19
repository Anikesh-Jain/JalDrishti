import React, { useState } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import Footer from './Footer';

/**
 * JalDrishti Authenticated Main Layout Shell
 *
 * - Persistent fresh light water-blue left sidebar (w-64 on desktop, drawer on mobile)
 * - Compact top header with search, station dropdown, live simulation indicator, and avatar menu
 * - Responsive content container and cohesive application footer
 */
export default function MainLayout({ children, theme = 'default' }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const isAdminTheme = theme === 'admin';

  return (
    <div
      className={`min-h-screen flex font-sans ${
        isAdminTheme
          ? 'admin-portal-theme bg-[#F0FDF4] text-[#14532D]'
          : 'bg-[#F0FAFF] text-[#163344]'
      }`}
    >
      {/* 1. Persistent Left Sidebar */}
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        theme={theme}
      />

      {/* 2. Main Content Column (offset by sidebar width on desktop) */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0 min-h-screen">
        {/* Top Header */}
        <Header
          onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
          theme={theme}
        />

        {/* Dynamic Page View Area */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto min-w-0">
          {children}
        </main>

        {/* Global Footer */}
        <Footer theme={theme} />
      </div>
    </div>
  );
}
