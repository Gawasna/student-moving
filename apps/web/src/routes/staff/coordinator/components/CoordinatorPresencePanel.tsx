import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, Select } from 'antd';
import { Activity, RefreshCw, Shield, Truck, Users } from 'lucide-react';
import type {
  PresenceActorSnapshot,
  PresenceActorType,
  PresenceStatsResponse,
  PresenceStatus,
  PresenceUpdatedEvent,
} from '@student-moving/shared';
import { Button, Heading, Inline, Stack, StatusBadge, Text } from '@/design-system';
import { authService } from '../../../../services/auth.service';
import { presenceService } from '../../../../services/presence.service';
import { connectRealtimeSocket } from '../../../../features/chat/chat.service';

const ACTOR_LABELS: Record<PresenceActorType, string> = {
  customer: 'Khách hàng',
  staff: 'Nhân viên',
  coordinator: 'Điều phối',
};

function formatTime(iso: string | null): string {
  if (!iso) return 'Chưa ghi nhận';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Chưa ghi nhận';
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const CoordinatorPresencePanel: React.FC = () => {
  const [stats, setStats] = useState<PresenceStatsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actorFilter, setActorFilter] = useState<'ALL' | PresenceActorType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PresenceStatus>('ALL');

  const loadStats = useCallback(async () => {
    const token = (await authService.ensureValidStaffToken()) ?? authService.getStaffSession()?.token;
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await presenceService.fetchPresenceStats(token);
      setStats(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  useEffect(() => {
    const token = authService.getStaffSession()?.token;
    if (!token) return;
    const socket = connectRealtimeSocket(token);

    const handlePresenceUpdated = (event: PresenceUpdatedEvent) => {
      setStats((prev) => {
        if (!prev) return prev;
        const updateList = (list: PresenceActorSnapshot[]) =>
          list.map((item) =>
            item.id === event.userId
              ? {
                  ...item,
                  status: event.status,
                  lastSeenAt: event.lastSeenAt,
                  lastActiveAt: event.lastActiveAt,
                  activeSockets: event.activeSockets,
                  awayReason: event.awayReason ?? null,
                }
              : item
          );

        const nextCustomers =
          event.actorType === 'customer' ? updateList(prev.actors.customers) : prev.actors.customers;
        const nextStaff = event.actorType === 'staff' ? updateList(prev.actors.staff) : prev.actors.staff;
        const nextCoordinators =
          event.actorType === 'coordinator'
            ? updateList(prev.actors.coordinators)
            : prev.actors.coordinators;

        const recount = (total: number, list: PresenceActorSnapshot[]) => {
          const online = list.filter((x) => x.status === 'ONLINE').length;
          const away = list.filter((x) => x.status === 'AWAY').length;
          return { online, away, offline: Math.max(0, total - online - away), total };
        };

        return {
          ...prev,
          generatedAt: new Date().toISOString(),
          summary: {
            customer: recount(prev.summary.customer.total, nextCustomers),
            staff: recount(prev.summary.staff.total, nextStaff),
            coordinator: recount(prev.summary.coordinator.total, nextCoordinators),
          },
          actors: {
            customers: nextCustomers,
            staff: nextStaff,
            coordinators: nextCoordinators,
          },
        };
      });
    };

    socket.on('presence:updated', handlePresenceUpdated);
    return () => {
      socket.off('presence:updated', handlePresenceUpdated);
    };
  }, []);

  const filteredActors = useMemo(() => {
    if (!stats) return [];
    const combined: PresenceActorSnapshot[] = [
      ...stats.actors.coordinators,
      ...stats.actors.staff,
      ...stats.actors.customers,
    ];
    return combined.filter((item) => {
      if (actorFilter !== 'ALL' && item.actorType !== actorFilter) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      return true;
    });
  }, [stats, actorFilter, statusFilter]);

  return (
    <Card size="small" data-testid="coordinator-presence-panel">
      <Stack gap="md">
        <Inline justify="space-between" align="center" wrap>
          <Stack gap="xs">
            <Inline gap="xs" align="center">
              <Activity size={16} aria-hidden="true" />
              <Heading level={3}>Trạng thái trực tuyến 3 vai trò (Realtime)</Heading>
            </Inline>
            <Text variant="secondary">
              Chỉ Điều phối viên xem được. Phân biệt đang xem màn hình, rời ứng dụng (chuyển tab/nền) và ngoại tuyến.
            </Text>
          </Stack>
          <Button
            variant="secondary"
            size="small"
            loading={loading}
            icon={<RefreshCw size={14} aria-hidden="true" />}
            onClick={() => void loadStats()}
          >
            Làm mới
          </Button>
        </Inline>

        {error ? (
          <Text variant="body-sm" style={{ color: 'var(--color-danger, #dc2626)' }}>
            {error}
          </Text>
        ) : null}

        {stats ? (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 12,
              }}
            >
              <Card size="small">
                <Stack gap="xs">
                  <Inline gap="xs" align="center">
                    <Users size={14} aria-hidden="true" />
                    <Text variant="body-sm"><strong>Khách hàng ({stats.summary.customer.total})</strong></Text>
                  </Inline>
                  <Inline gap="md" wrap>
                    <Text variant="body-sm">Trực tuyến: <strong>{stats.summary.customer.online}</strong></Text>
                    <Text variant="body-sm">Rời app: <strong>{stats.summary.customer.away}</strong></Text>
                    <Text variant="body-sm">Ngoại tuyến: <strong>{stats.summary.customer.offline}</strong></Text>
                  </Inline>
                </Stack>
              </Card>

              <Card size="small">
                <Stack gap="xs">
                  <Inline gap="xs" align="center">
                    <Truck size={14} aria-hidden="true" />
                    <Text variant="body-sm"><strong>Nhân viên ({stats.summary.staff.total})</strong></Text>
                  </Inline>
                  <Inline gap="md" wrap>
                    <Text variant="body-sm">Trực tuyến: <strong>{stats.summary.staff.online}</strong></Text>
                    <Text variant="body-sm">Rời app: <strong>{stats.summary.staff.away}</strong></Text>
                    <Text variant="body-sm">Ngoại tuyến: <strong>{stats.summary.staff.offline}</strong></Text>
                  </Inline>
                </Stack>
              </Card>

              <Card size="small">
                <Stack gap="xs">
                  <Inline gap="xs" align="center">
                    <Shield size={14} aria-hidden="true" />
                    <Text variant="body-sm"><strong>Điều phối ({stats.summary.coordinator.total})</strong></Text>
                  </Inline>
                  <Inline gap="md" wrap>
                    <Text variant="body-sm">Trực tuyến: <strong>{stats.summary.coordinator.online}</strong></Text>
                    <Text variant="body-sm">Rời app: <strong>{stats.summary.coordinator.away}</strong></Text>
                    <Text variant="body-sm">Ngoại tuyến: <strong>{stats.summary.coordinator.offline}</strong></Text>
                  </Inline>
                </Stack>
              </Card>
            </div>

            <Inline gap="sm" wrap>
              <Select
                size="small"
                style={{ minWidth: 160 }}
                value={actorFilter}
                onChange={(v) => setActorFilter(v)}
                options={[
                  { value: 'ALL', label: 'Tất cả vai trò' },
                  { value: 'customer', label: 'Khách hàng' },
                  { value: 'staff', label: 'Nhân viên' },
                  { value: 'coordinator', label: 'Điều phối' },
                ]}
              />
              <Select
                size="small"
                style={{ minWidth: 160 }}
                value={statusFilter}
                onChange={(v) => setStatusFilter(v)}
                options={[
                  { value: 'ALL', label: 'Tất cả trạng thái' },
                  { value: 'ONLINE', label: 'Trực tuyến' },
                  { value: 'AWAY', label: 'Rời ứng dụng' },
                  { value: 'OFFLINE', label: 'Ngoại tuyến' },
                ]}
              />
            </Inline>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
              {filteredActors.length === 0 ? (
                <Text variant="secondary">Không có tài khoản nào khớp bộ lọc.</Text>
              ) : (
                filteredActors.map((actor) => (
                  <div
                    key={`${actor.actorType}-${actor.id}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--color-border-subtle, #e2e8f0)',
                    }}
                  >
                    <Stack gap="xs">
                      <Inline gap="xs" align="center" wrap>
                        <Text variant="body-sm">
                          <strong>{actor.displayName}</strong>
                        </Text>
                        <Text variant="caption">({ACTOR_LABELS[actor.actorType]} • {actor.phone})</Text>
                      </Inline>
                      <Text variant="caption">
                        Hoạt động cuối: {formatTime(actor.lastActiveAt)} • Tín hiệu cuối: {formatTime(actor.lastSeenAt)}
                      </Text>
                    </Stack>
                    <StatusBadge status={actor.status} />
                  </div>
                ))
              )}
            </div>
          </>
        ) : null}
      </Stack>
    </Card>
  );
};
