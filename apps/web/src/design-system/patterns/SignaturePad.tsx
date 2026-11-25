import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PenTool, RotateCcw } from 'lucide-react';
import { Button } from '../components/Button';
import { designTokens } from '../tokens/design-tokens';
import styles from './SignaturePad.module.css';

export interface SignaturePadProps {
  value?: string | null;
  onChange?: (dataUrl: string | null) => void;
  height?: number;
  label?: string;
  disabled?: boolean;
  className?: string;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({
  value = null,
  onChange,
  height = 180,
  label = 'Chữ ký xác nhận bàn giao',
  disabled = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState<boolean>(Boolean(value));

  const syncCanvasResolution = useCallback(() => {
    if (typeof window === 'undefined') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const width = Math.max(280, Math.round(rect.width || 480));
    const ratio = window.devicePixelRatio || 1;

    if (canvas.width !== width * ratio || canvas.height !== height * ratio) {
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(ratio, ratio);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = designTokens.colors.text;
      }
    }
  }, [height]);

  useEffect(() => {
    syncCanvasResolution();
    if (typeof window === 'undefined') return;
    window.addEventListener('resize', syncCanvasResolution);
    return () => window.removeEventListener('resize', syncCanvasResolution);
  }, [syncCanvasResolution]);

  useEffect(() => {
    if (!value) {
      setHasStroke(false);
    }
  }, [value]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    syncCanvasResolution();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore environments without pointer capture support
    }

    const { x, y } = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const finishStroke = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    const canvas = canvasRef.current;
    if (e && canvas) {
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }

    if (canvas && onChange) {
      onChange(canvas.toDataURL('image/png'));
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasStroke(false);
    onChange?.(null);
  };

  return (
    <div className={`${styles.wrapper} ${className}`.trim()}>
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <PenTool size={15} className={styles.icon} aria-hidden="true" />
          <span className={styles.label}>{label}</span>
        </div>
        <Button
          variant="secondary"
          touchSize="field"
          onClick={handleClear}
          disabled={disabled || !hasStroke}
          icon={<RotateCcw size={16} aria-hidden="true" />}
          aria-label="Xóa chữ ký"
        >
          Ký lại
        </Button>
      </div>

      <div className={`${styles.canvasContainer} ${disabled ? styles.disabled : ''}`.trim()}>
        <canvas
          ref={canvasRef}
          style={{ height }}
          className={styles.canvas}
          aria-label={label}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
        {!hasStroke ? (
          <div className={styles.placeholder} aria-hidden="true">
            Ký trực tiếp vào khung bằng ngón tay hoặc chuột
          </div>
        ) : null}
      </div>
    </div>
  );
};
