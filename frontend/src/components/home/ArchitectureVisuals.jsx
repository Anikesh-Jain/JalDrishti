import React from 'react';

/**
 * JalDrishti Architecture Stage 1: Virtual Station Baselines (4 Indore Stations)
 * Illustrates the 4 canonical virtual Indore stations modeling pH, turbidity, TDS, and temperature.
 */
export function Stage1SensorVisual({ className = 'w-full h-full' }) {
  return (
    <svg className={className} viewBox="0 0 320 180" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Virtual Monitoring Stations modeling four standardized water parameters">
      <defs>
        <linearGradient id="bgGrad1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F0FAFF" />
          <stop offset="100%" stopColor="#E0F7FF" />
        </linearGradient>
        <linearGradient id="stationHeaderGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#0369A1" />
        </linearGradient>
      </defs>

      <rect width="320" height="180" rx="12" fill="url(#bgGrad1)" />
      <rect x="0.5" y="0.5" width="319" height="179" rx="11.5" stroke="#BAE6FD" strokeWidth="1" />

      {/* Virtual Station Profile Card */}
      <rect x="24" y="20" width="272" height="122" rx="10" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.5" />
      <rect x="24" y="20" width="272" height="28" rx="10" fill="url(#stationHeaderGrad)" />
      <rect x="24" y="38" width="272" height="10" fill="url(#stationHeaderGrad)" />
      <circle cx="40" cy="34" r="4" fill="#4ADE80" />
      <text x="52" y="37" fill="#FFFFFF" fontSize="9" fontWeight="bold" fontFamily="Inter, sans-serif">Indore Virtual Station Profiles (4 Nodes)</text>

      {/* Four Parameter Baseline Boxes */}
      <g transform="translate(36, 58)">
        <rect width="118" height="32" rx="6" fill="#F0FAFF" stroke="#BAE6FD" />
        <text x="10" y="13" fill="#0369A1" fontSize="7.5" fontWeight="bold" fontFamily="Inter, sans-serif">pH Level</text>
        <text x="10" y="25" fill="#0F172A" fontSize="9.5" fontWeight="bold" fontFamily="'IBM Plex Mono', monospace">6.5 – 8.5 pH</text>

        <rect x="130" width="118" height="32" rx="6" fill="#FFFBEB" stroke="#FDE68A" />
        <text x="140" y="13" fill="#92400E" fontSize="7.5" fontWeight="bold" fontFamily="Inter, sans-serif">Turbidity</text>
        <text x="140" y="25" fill="#0F172A" fontSize="9.5" fontWeight="bold" fontFamily="'IBM Plex Mono', monospace">0.0 – 5.0 NTU</text>
      </g>

      <g transform="translate(36, 98)">
        <rect width="118" height="32" rx="6" fill="#ECFDF5" stroke="#A7F3D0" />
        <text x="10" y="13" fill="#065F46" fontSize="7.5" fontWeight="bold" fontFamily="Inter, sans-serif">TDS Concentration</text>
        <text x="10" y="25" fill="#0F172A" fontSize="9.5" fontWeight="bold" fontFamily="'IBM Plex Mono', monospace">0 – 500 ppm</text>

        <rect x="130" width="118" height="32" rx="6" fill="#FFF1F2" stroke="#FECDD3" />
        <text x="140" y="13" fill="#9F1239" fontSize="7.5" fontWeight="bold" fontFamily="Inter, sans-serif">Water Temperature</text>
        <text x="140" y="25" fill="#0F172A" fontSize="9.5" fontWeight="bold" fontFamily="'IBM Plex Mono', monospace">10 – 40 °C</text>
      </g>

      <rect x="66" y="156" width="188" height="16" rx="8" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1" />
      <text x="160" y="167" fill="#0284C7" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Diurnal Models • Station-Specific Baselines</text>
    </svg>
  );
}

/**
 * JalDrishti Architecture Stage 2: Continuous Simulation Engine & Scenarios
 * Illustrates the 30-second auto-scheduler and environmental scenario simulation.
 */
export function Stage2SimulationVisual({ className = 'w-full h-full' }) {
  return (
    <svg className={className} viewBox="0 0 320 180" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Automated 30-second simulation scheduler and environmental scenario engine">
      <defs>
        <linearGradient id="bgGrad2" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F0FAFF" />
          <stop offset="100%" stopColor="#E0F7FF" />
        </linearGradient>
        <linearGradient id="engineGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>

      <rect width="320" height="180" rx="12" fill="url(#bgGrad2)" />
      <rect x="0.5" y="0.5" width="319" height="179" rx="11.5" stroke="#BAE6FD" strokeWidth="1" />

      {/* Left Block: 30s Scheduler */}
      <g transform="translate(22, 40)">
        <rect width="84" height="92" rx="8" fill="url(#engineGrad)" stroke="#38BDF8" strokeWidth="1.5" />
        <circle cx="42" cy="30" r="14" fill="#0C4A6E" stroke="#38BDF8" strokeWidth="1.5" />
        <text x="42" y="34" fill="#FFFFFF" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace">30s</text>
        <text x="42" y="58" fill="#E2E8F0" fontSize="7.5" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Auto-Scheduler</text>
        <rect x="14" y="68" width="56" height="14" rx="4" fill="#065F46" />
        <text x="42" y="77.5" fill="#D1FAE5" fontSize="6.5" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">ACTIVE LOOP</text>
      </g>

      {/* Connector Arrow */}
      <path d="M 110 86 H 134 M 130 82 L 136 86 L 130 90" stroke="#0284C7" strokeWidth="1.75" strokeLinecap="round" />

      {/* Right Block: Environmental Scenarios */}
      <g transform="translate(142, 30)">
        <rect width="156" height="112" rx="8" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.5" />
        <text x="12" y="18" fill="#0369A1" fontSize="8" fontWeight="bold" fontFamily="Inter, sans-serif">Environmental Scenarios</text>
        <line x1="12" y1="24" x2="144" y2="24" stroke="#E2E8F0" strokeWidth="1" />

        <rect x="12" y="32" width="62" height="18" rx="4" fill="#DDF8E8" stroke="#86EFAC" />
        <text x="43" y="44" fill="#15803D" fontSize="6.5" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Normal</text>

        <rect x="82" y="32" width="62" height="18" rx="4" fill="#E0F7FF" stroke="#7DD3FC" />
        <text x="113" y="44" fill="#0369A1" fontSize="6.5" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Monsoon</text>

        <rect x="12" y="56" width="62" height="18" rx="4" fill="#FEE2E2" stroke="#FCA5A5" />
        <text x="43" y="68" fill="#B91C1C" fontSize="6.5" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Effluent</text>

        <rect x="82" y="56" width="62" height="18" rx="4" fill="#FEF3C7" stroke="#FCD34D" />
        <text x="113" y="68" fill="#92400E" fontSize="6.5" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Temp Spike</text>

        <rect x="12" y="80" width="62" height="18" rx="4" fill="#ECFDF5" stroke="#6EE7B7" />
        <text x="43" y="92" fill="#047857" fontSize="6.5" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Algal Bloom</text>

        <rect x="82" y="80" width="62" height="18" rx="4" fill="#F1F5F9" stroke="#CBD5E1" />
        <text x="113" y="92" fill="#334155" fontSize="6.5" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Recovery</text>
      </g>

      <rect x="52" y="156" width="216" height="16" rx="8" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1" />
      <text x="160" y="167" fill="#0284C7" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Continuous Synthetic Generation • Smooth Drift</text>
    </svg>
  );
}

/**
 * JalDrishti Architecture Stage 3: Backend & Database (Node.js & MongoDB)
 */
export function Stage3BackendVisual({ className = 'w-full h-full' }) {
  return (
    <svg className={className} viewBox="0 0 320 180" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Backend Processing and MongoDB Database">
      <defs>
        <linearGradient id="bgGrad3" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F0FAFF" />
          <stop offset="100%" stopColor="#E0F7FF" />
        </linearGradient>
        <linearGradient id="serverGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id="dbGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>

      <rect width="320" height="180" rx="12" fill="url(#bgGrad3)" />
      <rect x="0.5" y="0.5" width="319" height="179" rx="11.5" stroke="#BAE6FD" strokeWidth="1" />

      <g transform="translate(16, 34)">
        <rect width="94" height="104" rx="8" fill="url(#serverGrad)" stroke="#38BDF8" strokeWidth="1.5" />
        <rect x="6" y="6" width="82" height="16" rx="3" fill="#0B132B" stroke="#334155" strokeWidth="0.75" />
        <circle cx="14" cy="14" r="2.5" fill="#38BDF8" />
        <text x="49" y="17.5" fill="#93C5FD" fontSize="7.5" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Node.js Server</text>

        <rect x="6" y="26" width="82" height="23" rx="4" fill="#0F172A" stroke="#38BDF8" strokeWidth="1" />
        <circle cx="15" cy="37.5" r="3" fill="#38BDF8" />
        <text x="25" y="41" fill="#FFFFFF" fontSize="9" fontWeight="bold" fontFamily="Inter, sans-serif">API Gateway</text>

        <rect x="6" y="52" width="82" height="23" rx="4" fill="#0F172A" stroke="#4ADE80" strokeWidth="1" />
        <circle cx="15" cy="63.5" r="3" fill="#4ADE80" />
        <text x="25" y="67" fill="#FFFFFF" fontSize="9" fontWeight="bold" fontFamily="Inter, sans-serif">Simulator</text>

        <rect x="6" y="78" width="82" height="23" rx="4" fill="#0F172A" stroke="#FBBF24" strokeWidth="1" />
        <circle cx="15" cy="89.5" r="3" fill="#F59E0B" />
        <text x="25" y="93" fill="#FFFFFF" fontSize="9" fontWeight="bold" fontFamily="Inter, sans-serif">JWT / RBAC</text>
      </g>

      <g transform="translate(130, 42)">
        <rect width="68" height="86" rx="8" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.5" />
        <path d="M 34 16 L 52 24 V 42 C 52 54 44 64 34 68 C 24 64 16 54 16 42 V 24 Z" fill="#E0F7FF" stroke="#0284C7" strokeWidth="1.5" />
        <path d="M 28 42 L 32 46 L 40 38" stroke="#15803D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <text x="34" y="77" fill="#0369A1" fontSize="7" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Threshold Engine</text>
      </g>

      <path d="M 112 85 L 128 85 M 124 81 L 129 85 L 124 89" stroke="#0284C7" strokeWidth="1.5" strokeLinecap="round" />

      <g transform="translate(220, 42)">
        <ellipse cx="38" cy="20" rx="36" ry="12" fill="#34D399" stroke="#059669" strokeWidth="1.5" />
        <rect x="2" y="20" width="72" height="24" fill="url(#dbGrad)" />
        <ellipse cx="38" cy="44" rx="36" ry="12" fill="url(#dbGrad)" stroke="#059669" strokeWidth="1.5" />

        <rect x="2" y="44" width="72" height="24" fill="url(#dbGrad)" />
        <ellipse cx="38" cy="68" rx="36" ry="12" fill="url(#dbGrad)" stroke="#059669" strokeWidth="1.5" />

        <rect x="2" y="68" width="72" height="22" fill="url(#dbGrad)" />
        <ellipse cx="38" cy="90" rx="36" ry="12" fill="#047857" stroke="#065F46" strokeWidth="1.5" />

        <text x="38" y="52" fill="#FFFFFF" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">MongoDB</text>
        <text x="38" y="62" fill="#D1FAE5" fontSize="6.5" textAnchor="middle" fontFamily="Inter, sans-serif">Time-Series Data</text>
      </g>

      <path d="M 200 85 L 216 85 M 212 81 L 217 85 L 212 89" stroke="#059669" strokeWidth="1.5" strokeLinecap="round" />

      <g transform="translate(134, 16)">
        <rect width="52" height="18" rx="5" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1" />
        <circle cx="8" cy="9" r="2.5" fill="#D97706" />
        <text x="30" y="12.5" fill="#92400E" fontSize="7" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Alert Engine</text>
      </g>

      <rect x="55" y="156" width="210" height="16" rx="8" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1" />
      <text x="160" y="167" fill="#0284C7" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">BIS Limits Verification • Secure MongoDB Records</text>
    </svg>
  );
}

/**
 * JalDrishti Architecture Stage 4: Citizen Web Application
 */
export function Stage4WebAppVisual({ className = 'w-full h-full' }) {
  return (
    <svg className={className} viewBox="0 0 320 180" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="JalDrishti Citizen Web Application">
      <defs>
        <linearGradient id="bgGrad4" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F0FAFF" />
          <stop offset="100%" stopColor="#E0F7FF" />
        </linearGradient>
        <linearGradient id="appScreenGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F8FAFC" />
        </linearGradient>
      </defs>

      <rect width="320" height="180" rx="12" fill="url(#bgGrad4)" />
      <rect x="0.5" y="0.5" width="319" height="179" rx="11.5" stroke="#BAE6FD" strokeWidth="1" />

      <g transform="translate(24, 20)">
        <rect width="272" height="128" rx="8" fill="url(#appScreenGrad)" stroke="#BAE6FD" strokeWidth="1.5" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.04))" />

        <rect width="272" height="22" rx="8" fill="#E0F7FF" />
        <rect y="14" width="272" height="8" fill="#E0F7FF" />
        <line x1="0" y1="22" x2="272" y2="22" stroke="#BAE6FD" strokeWidth="1" />

        <circle cx="12" cy="11" r="3" fill="#EF4444" />
        <circle cx="22" cy="11" r="3" fill="#F59E0B" />
        <circle cx="32" cy="11" r="3" fill="#10B981" />

        <rect x="52" y="4" width="168" height="14" rx="4" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="0.75" />
        <text x="136" y="14" fill="#0284C7" fontSize="7" fontWeight="semibold" textAnchor="middle" fontFamily="Inter, sans-serif">jaldrishti.org/citizen</text>

        <g transform="translate(10, 30)">
          <rect width="56" height="24" rx="4" fill="#F0FAFF" stroke="#BAE6FD" strokeWidth="0.75" />
          <text x="28" y="40" fill="#0284C7" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace">pH 7.4</text>
          <text x="28" y="49" fill="#15803D" fontSize="6" textAnchor="middle" fontFamily="Inter, sans-serif">Safe</text>

          <rect x="62" width="56" height="24" rx="4" fill="#F0FAFF" stroke="#BAE6FD" strokeWidth="0.75" />
          <text x="90" y="40" fill="#D97706" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace">1.8 NTU</text>
          <text x="90" y="49" fill="#15803D" fontSize="6" textAnchor="middle" fontFamily="Inter, sans-serif">Clear</text>

          <rect x="124" width="60" height="24" rx="4" fill="#F0FAFF" stroke="#BAE6FD" strokeWidth="0.75" />
          <text x="154" y="40" fill="#10B981" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace">142 ppm</text>
          <text x="154" y="49" fill="#15803D" fontSize="6" textAnchor="middle" fontFamily="Inter, sans-serif">Normal</text>

          <rect x="190" width="62" height="24" rx="4" fill="#DDF8E8" stroke="#86EFAC" strokeWidth="0.75" />
          <circle cx="199" cy="42" r="2.5" fill="#15803D" />
          <text x="226" y="45" fill="#15803D" fontSize="6.5" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">SIMULATED</text>
        </g>

        <g transform="translate(10, 60)">
          <rect width="180" height="60" rx="4" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="0.75" />
          <line x1="8" y1="20" x2="172" y2="20" stroke="#F1F5F9" strokeWidth="1" />
          <line x1="8" y1="40" x2="172" y2="40" stroke="#F1F5F9" strokeWidth="1" />
          <path d="M 12 44 Q 45 25 80 34 T 130 22 T 168 28" fill="none" stroke="#0284C7" strokeWidth="2" strokeLinecap="round" />
          <path d="M 12 50 Q 50 42 90 48 T 140 38 T 168 44" fill="none" stroke="#10B981" strokeWidth="1.75" strokeLinecap="round" />
          <text x="16" y="14" fill="#64748B" fontSize="6.5" fontWeight="bold" fontFamily="Inter, sans-serif">Multi-Parameter Trends</text>
        </g>

        <g transform="translate(196, 60)">
          <rect width="66" height="60" rx="4" fill="#E0F7FF" stroke="#BAE6FD" strokeWidth="0.75" />
          <path d="M 6 30 Q 30 18 60 36" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="2 2" fill="none" />
          <path d="M 20 10 L 46 52" stroke="#CBD5E1" strokeWidth="1.5" fill="none" />
          <circle cx="33" cy="26" r="6" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="33" cy="26" r="2.5" fill="#FFFFFF" />
          <text x="33" y="48" fill="#0284C7" fontSize="6" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Station 1</text>
        </g>
      </g>

      <rect x="55" y="156" width="210" height="16" rx="8" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1" />
      <text x="160" y="167" fill="#0284C7" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="Inter, sans-serif">Live Dashboards • Parameter Trends • GIS Maps</text>
    </svg>
  );
}
