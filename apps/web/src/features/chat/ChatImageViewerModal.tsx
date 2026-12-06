import React, { useEffect, useRef, useState } from 'react';
import { Spin } from 'antd';
import { ChevronLeft, ChevronRight, Download, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/design-system';
import { chatService } from './chat.service';

export interface ViewerImageItem {
  id: string;
  fullKey: string;
  caption?: string;
}

interface ChatImageViewerModalProps {
  open: boolean;
  token: string;
  images: ViewerImageItem[];
  initialIndex: number;
  onClose: () => void;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.25;

export const ChatImageViewerModal: React.FC<ChatImageViewerModalProps> = ({
  open,
  token,
  images,
  initialIndex,
  onClose,
}) => {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [fullUrl, setFullUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const resetTransform = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    if (open) {
      setCurrentIndex(initialIndex);
      resetTransform();
    }
  }, [open, initialIndex]);

  const currentItem = open ? images[currentIndex] ?? null : null;

  useEffect(() => {
    if (!open || !currentItem) {
      setFullUrl(null);
      return;
    }

    let active = true;
    setLoading(true);
    setFullUrl(null);

    chatService
      .fetchAttachmentBlobUrl(token, currentItem.fullKey)
      .then((url) => {
        if (active) {
          setFullUrl(url);
        }
      })
      .catch(() => {
        if (active) setFullUrl(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, currentItem?.id, currentItem?.fullKey, token]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        setCurrentIndex((i) => i - 1);
        resetTransform();
      } else if (e.key === 'ArrowRight' && currentIndex < images.length - 1) {
        setCurrentIndex((i) => i + 1);
        resetTransform();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, currentIndex, images.length, onClose]);

  if (!open || !currentItem) return null;

  const updateZoom = (nextZoom: number) => {
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(nextZoom.toFixed(2))));
    setZoom(clamped);
    if (clamped <= 1) {
      setPan({ x: 0, y: 0 });
    }
  };

  const handleDownload = () => {
    if (!fullUrl) return;
    const a = document.createElement('a');
    a.href = fullUrl;
    a.download = `chat-image-${currentItem.id.slice(0, 8)}.webp`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div
      role="dialog"
      aria-label="Xem ảnh độ phân giải đầy đủ"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        backgroundColor: 'rgba(15, 23, 42, 0.92)',
        display: 'flex',
        flexDirection: 'column',
        userSelect: 'none',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 16px',
          color: '#fff',
          flexShrink: 0,
        }}
      >
        <div style={{ fontSize: 13, opacity: 0.85 }}>
          {images.length > 1 ? `${currentIndex + 1} / ${images.length}` : 'Ảnh gốc'}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Button
            variant="text"
            size="small"
            aria-label="Thu nhỏ"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => updateZoom(zoom - ZOOM_STEP)}
            style={{ color: '#fff' }}
          >
            <ZoomOut size={18} />
          </Button>
          <span style={{ fontSize: 12, minWidth: 42, textAlign: 'center', opacity: 0.9 }}>
            {Math.round(zoom * 100)}%
          </span>
          <Button
            variant="text"
            size="small"
            aria-label="Phóng to"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => updateZoom(zoom + ZOOM_STEP)}
            style={{ color: '#fff' }}
          >
            <ZoomIn size={18} />
          </Button>
          <Button
            variant="text"
            size="small"
            aria-label="Đặt lại kích thước"
            disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
            onClick={resetTransform}
            style={{ color: '#fff' }}
          >
            <RotateCcw size={16} />
          </Button>
          <Button
            variant="text"
            size="small"
            aria-label="Tải ảnh xuống"
            onClick={handleDownload}
            disabled={!fullUrl}
            style={{ color: '#fff' }}
          >
            <Download size={18} />
          </Button>
          <Button
            variant="text"
            size="small"
            aria-label="Đóng trình xem ảnh"
            onClick={onClose}
            style={{ color: '#fff' }}
          >
            <X size={20} />
          </Button>
        </div>
      </div>

      <div
        onWheel={(e) => {
          e.stopPropagation();
          updateZoom(zoom + (e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP));
        }}
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          overflow: 'hidden',
          padding: 16,
        }}
      >
        {images.length > 1 && currentIndex > 0 && (
          <Button
            variant="text"
            aria-label="Ảnh trước"
            onClick={(e) => {
              e.stopPropagation();
              setCurrentIndex((i) => i - 1);
              resetTransform();
            }}
            style={{
              position: 'fixed',
              left: 16,
              top: '50%',
              transform: 'translateY(-50%)',
              zIndex: 2,
              color: '#fff',
              backgroundColor: 'rgba(15, 23, 42, 0.5)',
              width: 40,
              height: 40,
              padding: 0,
            }}
          >
            <ChevronLeft size={22} />
          </Button>
        )}

        {loading ? (
          <Spin size="large" />
        ) : fullUrl ? (
          <img
            src={fullUrl}
            alt={currentItem.caption || 'Ảnh đầy đủ'}
            draggable={false}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (zoom > 1) {
                resetTransform();
              } else {
                updateZoom(2);
              }
            }}
            onPointerDown={(e) => {
              if (zoom <= 1) return;
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setIsDragging(true);
              dragStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                panX: pan.x,
                panY: pan.y,
              };
            }}
            onPointerMove={(e) => {
              if (!isDragging || !dragStartRef.current) return;
              setPan({
                x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
                y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
              });
            }}
            onPointerUp={() => {
              setIsDragging(false);
              dragStartRef.current = null;
            }}
            onPointerCancel={() => {
              setIsDragging(false);
              dragStartRef.current = null;
            }}
            style={{
              maxWidth: '90vw',
              maxHeight: '82vh',
              objectFit: 'contain',
              borderRadius: 8,
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transformOrigin: 'center center',
              transition: isDragging ? 'none' : 'transform 150ms cubic-bezier(0.2, 0, 0, 1)',
              willChange: 'transform',
              cursor: zoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'zoom-in',
            }}
          />
        ) : (
          <div style={{ color: '#cbd5e1', fontSize: 14 }}>Không tải được ảnh gốc</div>
        )}

        {images.length > 1 && currentIndex < images.length - 1 && (
          <Button
            variant="text"
            aria-label="Ảnh tiếp theo"
            onClick={(e) => {
              e.stopPropagation();
              setCurrentIndex((i) => i + 1);
              resetTransform();
            }}
            style={{
              position: 'fixed',
              right: 16,
              top: '50%',
              transform: 'translateY(-50%)',
              zIndex: 2,
              color: '#fff',
              backgroundColor: 'rgba(15, 23, 42, 0.5)',
              width: 40,
              height: 40,
              padding: 0,
            }}
          >
            <ChevronRight size={22} />
          </Button>
        )}
      </div>
    </div>
  );
};
