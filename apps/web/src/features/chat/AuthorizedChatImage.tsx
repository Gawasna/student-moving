import React, { useEffect, useState } from 'react';
import { Spin } from 'antd';
import { ImageOff } from 'lucide-react';
import { chatService } from './chat.service';

interface AuthorizedChatImageProps {
  token: string;
  storageKey: string;
  alt?: string;
  width?: number | null;
  height?: number | null;
  onClick?: () => void;
}

const MAX_DOCK_BOX = 220;

function computeDisplayBox(
  width?: number | null,
  height?: number | null
): { width: number; height: number } {
  if (!width || !height || width <= 0 || height <= 0) {
    return { width: 180, height: 120 };
  }
  const scale = Math.min(MAX_DOCK_BOX / width, MAX_DOCK_BOX / height, 1);
  return {
    width: Math.max(48, Math.round(width * scale)),
    height: Math.max(48, Math.round(height * scale)),
  };
}

export const AuthorizedChatImage: React.FC<AuthorizedChatImageProps> = ({
  token,
  storageKey,
  alt = 'Hình ảnh đính kèm',
  width,
  height,
  onClick,
}) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const box = computeDisplayBox(width, height);
  const hasKnownDimensions = Boolean(width && height && width > 0 && height > 0);

  useEffect(() => {
    let active = true;
    setFailed(false);
    setObjectUrl(null);

    chatService
      .fetchAttachmentBlobUrl(token, storageKey)
      .then((url) => {
        if (active) {
          setObjectUrl(url);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [token, storageKey]);

  if (failed) {
    return (
      <div
        style={{
          width: box.width,
          height: box.height,
          maxWidth: '100%',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          padding: '6px 10px',
          borderRadius: 12,
          backgroundColor: 'rgba(15, 23, 42, 0.08)',
          fontSize: 12,
        }}
      >
        <ImageOff size={14} />
        <span>Không tải được ảnh</span>
      </div>
    );
  }

  if (!objectUrl) {
    return (
      <div
        style={{
          width: box.width,
          height: box.height,
          maxWidth: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 12,
          backgroundColor: 'rgba(15, 23, 42, 0.06)',
          border: '1px solid var(--ds-color-border)',
        }}
      >
        <Spin size="small" />
      </div>
    );
  }

  return (
    <img
      src={objectUrl}
      alt={alt}
      onClick={onClick}
      style={{
        display: 'block',
        width: hasKnownDimensions ? box.width : undefined,
        height: hasKnownDimensions ? box.height : undefined,
        maxWidth: '100%',
        maxHeight: MAX_DOCK_BOX,
        borderRadius: 12,
        objectFit: 'cover',
        cursor: onClick ? 'pointer' : 'default',
        border: '1px solid var(--ds-color-border)',
      }}
    />
  );
};
