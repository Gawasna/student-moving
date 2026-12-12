import React, { useEffect, useState } from 'react';
import { authFetch } from '../../../services/http';

const avatarBlobCache = new Map<string, Promise<string>>();

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function fetchAvatarBlobUrl(storageKey: string): Promise<string> {
  const existing = avatarBlobCache.get(storageKey);
  if (existing) return existing;

  const safePath = storageKey
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');

  const pending = authFetch(`/api/files/${safePath}`, { actor: 'staff' })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Avatar fetch failed (${res.status})`);
      }
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    })
    .catch((err) => {
      avatarBlobCache.delete(storageKey);
      throw err;
    });

  avatarBlobCache.set(storageKey, pending);
  return pending;
}

export interface StaffAvatarProps {
  avatarKey?: string | null;
  displayName: string;
  size?: number;
  className?: string;
  roleVariant?: 'staff' | 'coordinator';
}

/**
 * Authenticated internal avatar renderer for Staff & Coordinator.
 * Fetches protected `/api/files/avatars/...` via `authFetch` and falls back to initials.
 */
export const StaffAvatar: React.FC<StaffAvatarProps> = ({
  avatarKey,
  displayName,
  size = 32,
  className = '',
  roleVariant = 'staff',
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!avatarKey) {
      setBlobUrl(null);
      return;
    }

    let cancelled = false;
    fetchAvatarBlobUrl(avatarKey)
      .then((url) => {
        if (!cancelled) setBlobUrl(url);
      })
      .catch(() => {
        if (!cancelled) setBlobUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [avatarKey]);

  const bg = roleVariant === 'coordinator' ? '#eff6ff' : '#ecfdf5';
  const color = roleVariant === 'coordinator' ? '#1d4ed8' : '#047857';
  const border = roleVariant === 'coordinator' ? '#bfdbfe' : '#a7f3d0';

  return (
    <span
      className={className}
      style={{
        width: size,
        height: size,
        borderRadius: '9999px',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        flexShrink: 0,
        backgroundColor: bg,
        color,
        border: `1px solid ${border}`,
        fontSize: Math.max(11, Math.round(size * 0.36)),
        fontWeight: 600,
        lineHeight: 1,
        userSelect: 'none',
      }}
    >
      {blobUrl ? (
        <img
          src={blobUrl}
          alt={displayName}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      ) : (
        getInitials(displayName)
      )}
    </span>
  );
};
