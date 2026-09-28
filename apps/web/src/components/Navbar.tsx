import React from 'react';
import { Wifi, WifiOff, RefreshCw, Smartphone, Globe } from 'lucide-react';

interface NavbarProps {
  isOnline: boolean;
  activeTab: 'customer' | 'staff' | 'sync';
  onSelectTab: (tab: 'customer' | 'staff' | 'sync') => void;
  pendingSyncCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  isOnline,
  activeTab,
  onSelectTab,
  pendingSyncCount,
}) => {
  return (
    <header className="glass-panel" style={{ margin: '1rem', padding: '0.85rem 1.5rem' }}>
      <div className="flex-between">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #6366f1 0%, #06b6d4 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '1.1rem',
              color: '#fff',
            }}
          >
            SM
          </div>
          <div>
            <h1 style={{ fontSize: '1.1rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
              Student Moving
            </h1>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Cross-Platform & Offline-First Field Service
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav style={{ display: 'flex', gap: '0.5rem', background: 'rgba(0,0,0,0.2)', padding: '0.25rem', borderRadius: '12px' }}>
          <button
            onClick={() => onSelectTab('customer')}
            className={activeTab === 'customer' ? 'btn-primary' : 'btn-secondary'}
            style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
          >
            <Globe size={16} />
            Customer Web
          </button>
          <button
            onClick={() => onSelectTab('staff')}
            className={activeTab === 'staff' ? 'btn-primary' : 'btn-secondary'}
            style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
          >
            <Smartphone size={16} />
            Staff Mobile View
          </button>
          <button
            onClick={() => onSelectTab('sync')}
            className={activeTab === 'sync' ? 'btn-primary' : 'btn-secondary'}
            style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
          >
            <RefreshCw size={16} className={pendingSyncCount > 0 ? 'pulse' : ''} />
            Sync Queue ({pendingSyncCount})
          </button>
        </nav>

        {/* Network Indicator Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {isOnline ? (
            <span className="badge badge-success">
              <Wifi size={14} />
              Online (Server Connected)
            </span>
          ) : (
            <span className="badge badge-danger">
              <WifiOff size={14} />
              Offline Mode (Field Cache)
            </span>
          )}
        </div>
      </div>
    </header>
  );
};
