import React from 'react';
import { RefreshCw, CheckCircle2, Clock } from 'lucide-react';
import { SyncQueueItem } from '@student-moving/shared';

interface SyncStatusDrawerProps {
  queue: SyncQueueItem[];
  onTriggerSync: () => void;
  isSyncing: boolean;
}

export const SyncStatusDrawer: React.FC<SyncStatusDrawerProps> = ({
  queue,
  onTriggerSync,
  isSyncing,
}) => {
  return (
    <div className="container" style={{ maxWidth: '800px' }}>
      <div className="glass-panel" style={{ padding: '2rem' }}>
        <div className="flex-between" style={{ marginBottom: '1.5rem' }}>
          <div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Hàng Đợi Đồng Bộ (Offline Sync Queue)</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
              Theo dõi các thao tác phát sinh khi ngoại tuyến chờ đồng bộ lên máy chủ.
            </p>
          </div>
          <button
            onClick={onTriggerSync}
            disabled={isSyncing || queue.length === 0}
            className="btn-primary"
            style={{ fontSize: '0.85rem' }}
          >
            <RefreshCw size={16} className={isSyncing ? 'pulse' : ''} />
            {isSyncing ? 'Đang đồng bộ...' : 'Đồng Bộ Ngay'}
          </button>
        </div>

        {queue.length === 0 ? (
          <div className="glass-panel-subtle" style={{ padding: '2rem', textAlign: 'center' }}>
            <CheckCircle2 size={40} color="#10b981" style={{ margin: '0 auto 0.75rem auto' }} />
            <div style={{ fontWeight: 600 }}>Tất cả dữ liệu đã được đồng bộ an toàn</div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Không có thao tác nào tồn đọng trong Local IndexedDB.
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {queue.map((item) => (
              <div
                key={item.operationId}
                className="glass-panel-subtle"
                style={{
                  padding: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Clock size={16} color="var(--warning)" />
                    <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{item.type}</span>
                    <span className="badge badge-warning" style={{ fontSize: '0.7rem' }}>
                      {item.status}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                    Operation ID: {item.operationId} | Retries: {item.retryCount}
                  </div>
                </div>

                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {new Date(item.createdAt).toLocaleTimeString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
