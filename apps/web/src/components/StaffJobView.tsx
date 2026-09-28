import React, { useState } from 'react';
import {
  CheckSquare,
  MapPin,
  ClipboardList,
  Plus,
  CheckCircle2
} from 'lucide-react';
import {
  JobStatus,
  ItemCondition,
  InspectionCheckpoint,
  JobModel,
  ItemModel
} from '@student-moving/shared';

interface StaffJobViewProps {
  onQueueMutation: (type: string, payload: unknown) => void;
}

export const StaffJobView: React.FC<StaffJobViewProps> = ({ onQueueMutation }) => {
  // Demo mock active job in local state
  const [job, setJob] = useState<JobModel>({
    id: 'job-demo-001',
    bookingId: 'booking-demo-001',
    assignedStaffId: 'staff-demo-001',
    scheduledAt: new Date().toISOString(),
    status: JobStatus.IN_PROGRESS,
    version: 1,
    pickupCheckinAt: new Date().toISOString(),
    deliveryAt: null,
    abandonedReason: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    items: [
      {
        id: 'item-01',
        jobId: 'job-demo-001',
        name: 'Tu lanh mini Aqua 90L',
        quantity: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        inspections: [
          {
            id: 'insp-01',
            itemId: 'item-01',
            checkpoint: InspectionCheckpoint.PICKUP,
            quantity: 1,
            condition: ItemCondition.GOOD,
            note: 'Hoạt động bình thường',
            inspectedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
      },
      {
        id: 'item-02',
        jobId: 'job-demo-001',
        name: 'Thùng sách vở & tài liệu (3 thùng)',
        quantity: 3,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        inspections: [],
      },
    ],
  });

  const [newItemName, setNewItemName] = useState('');
  const [activeCheckpoint, setActiveCheckpoint] = useState<InspectionCheckpoint>(
    InspectionCheckpoint.PICKUP
  );

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;

    const newItem: ItemModel = {
      id: `local-item-${Date.now()}`,
      jobId: job.id,
      name: newItemName,
      quantity: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      inspections: [],
    };

    setJob((prev) => ({
      ...prev,
      items: [...(prev.items || []), newItem],
    }));

    onQueueMutation('CREATE_ITEM', {
      jobId: job.id,
      itemId: newItem.id,
      name: newItem.name,
      quantity: 1,
    });

    setNewItemName('');
  };

  const handleUpdateInspection = (
    itemId: string,
    checkpoint: InspectionCheckpoint,
    condition: ItemCondition
  ) => {
    setJob((prev) => {
      const items = (prev.items || []).map((item) => {
        if (item.id === itemId) {
          const existingInspections = item.inspections || [];
          const filtered = existingInspections.filter((i) => i.checkpoint !== checkpoint);
          return {
            ...item,
            inspections: [
              ...filtered,
              {
                id: `insp-local-${Date.now()}`,
                itemId,
                checkpoint,
                quantity: item.quantity,
                condition,
                note: `Ghi nhận ${checkpoint} - ${condition}`,
                inspectedAt: new Date().toISOString(),
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            ],
          };
        }
        return item;
      });
      return { ...prev, items };
    });

    onQueueMutation('INSPECT_ITEM', {
      itemId,
      checkpoint,
      condition,
      inspectedAt: new Date().toISOString(),
    });
  };

  const handleCompleteJob = () => {
    setJob((prev) => ({
      ...prev,
      status: JobStatus.COMPLETED,
      deliveryAt: new Date().toISOString(),
    }));

    onQueueMutation('COMPLETE_JOB', {
      jobId: job.id,
      completedAt: new Date().toISOString(),
      confirmedByName: 'Khách hàng SV (Offline Signed)',
    });
  };

  return (
    <div className="container" style={{ maxWidth: '900px' }}>
      {/* Job Header Card */}
      <div className="glass-panel" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div className="flex-between" style={{ marginBottom: '1rem' }}>
          <div>
            <span className="badge badge-indigo" style={{ marginBottom: '0.5rem' }}>
              Mã Job: {job.id}
            </span>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Chuyển Trọ KTX Khu A → Võ Văn Ngân</h2>
          </div>
          <div>
            <span
              className={
                job.status === JobStatus.COMPLETED
                  ? 'badge badge-success'
                  : 'badge badge-warning'
              }
              style={{ fontSize: '0.85rem', padding: '0.4rem 0.8rem' }}
            >
              {job.status}
            </span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <MapPin size={16} color="var(--accent-secondary)" />
            <span>Đón: KTX Khu A ĐHQG (Check-in đã xong)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <MapPin size={16} color="var(--accent-primary)" />
            <span>Giao: 123 Võ Văn Ngân, Thủ Đức</span>
          </div>
        </div>
      </div>

      {/* Checkpoint Selector */}
      <div className="flex-between" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            onClick={() => setActiveCheckpoint(InspectionCheckpoint.PICKUP)}
            className={activeCheckpoint === InspectionCheckpoint.PICKUP ? 'btn-primary' : 'btn-secondary'}
            style={{ fontSize: '0.85rem' }}
          >
            <ClipboardList size={16} />
            1. Kiểm Kê Lấy Đồ (PICKUP)
          </button>
          <button
            onClick={() => setActiveCheckpoint(InspectionCheckpoint.DELIVERY)}
            className={activeCheckpoint === InspectionCheckpoint.DELIVERY ? 'btn-primary' : 'btn-secondary'}
            style={{ fontSize: '0.85rem' }}
          >
            <CheckSquare size={16} />
            2. Đối Chiếu Bàn Giao (DELIVERY)
          </button>
        </div>

        <button
          onClick={handleCompleteJob}
          disabled={job.status === JobStatus.COMPLETED}
          className="btn-primary"
          style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)' }}
        >
          <CheckCircle2 size={16} />
          {job.status === JobStatus.COMPLETED ? 'Đã Hoàn Tất' : 'Hoàn Tất Job'}
        </button>
      </div>

      {/* Items Inventory Checklist */}
      <div className="glass-panel" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <ClipboardList size={20} color="var(--accent-primary)" />
          Danh Sách Tài Sản & Trạng Thái ({activeCheckpoint})
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
          {(job.items || []).map((item) => {
            const currentInspection = (item.inspections || []).find(
              (i) => i.checkpoint === activeCheckpoint
            );

            return (
              <div
                key={item.id}
                className="glass-panel-subtle"
                style={{
                  padding: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>{item.name}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    Số lượng: {item.quantity} | Tình trạng: {currentInspection?.condition || 'Chưa kiểm tra'}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <button
                    onClick={() => handleUpdateInspection(item.id, activeCheckpoint, ItemCondition.GOOD)}
                    className={currentInspection?.condition === ItemCondition.GOOD ? 'btn-primary' : 'btn-secondary'}
                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                  >
                    Tốt
                  </button>
                  <button
                    onClick={() => handleUpdateInspection(item.id, activeCheckpoint, ItemCondition.MINOR_DAMAGE)}
                    className={currentInspection?.condition === ItemCondition.MINOR_DAMAGE ? 'btn-primary' : 'btn-secondary'}
                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                  >
                    Trầy xước
                  </button>
                  <button
                    onClick={() => handleUpdateInspection(item.id, activeCheckpoint, ItemCondition.DAMAGED)}
                    className={currentInspection?.condition === ItemCondition.DAMAGED ? 'btn-primary' : 'btn-secondary'}
                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                  >
                    Hư hỏng
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Item Offline Form */}
        <form onSubmit={handleAddItem} style={{ display: 'flex', gap: '0.75rem' }}>
          <input
            type="text"
            className="input-field"
            placeholder="Thêm đồ phát sinh tại hiện trường (VD: Quạt máy, bàn ủi)..."
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
          />
          <button type="submit" className="btn-secondary" style={{ whiteSpace: 'nowrap' }}>
            <Plus size={16} /> Thêm đồ
          </button>
        </form>
      </div>
    </div>
  );
};
