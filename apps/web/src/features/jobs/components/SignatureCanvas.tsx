import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Eraser, PenTool } from 'lucide-react';
import { Button, Stack, Text } from '@/design-system';
import { SignaturePadController, SignaturePoint } from './signature-pad';
import styles from '../FieldExecutionPage.module.css';

export interface SignatureCanvasHandle {
  clear: () => void;
  hasStrokes: () => boolean;
  toDataUrl: () => string;
}

export interface SignatureCanvasProps {
  onChange?: (hasStrokes: boolean, dataUrl: string) => void;
  error?: string | null;
  disabled?: boolean;
}

export const SignatureCanvas = React.forwardRef<SignatureCanvasHandle, SignatureCanvasProps>(
  ({ onChange, error, disabled = false }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const controllerRef = useRef<SignaturePadController>(new SignaturePadController());
    const [hasStrokes, setHasStrokes] = useState(false);

    const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): SignaturePoint => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    };

    const exportDataUrl = (): string => {
      const canvas = canvasRef.current;
      if (!canvas || !controllerRef.current.hasStrokes()) return '';
      try {
        return canvas.toDataURL('image/png');
      } catch {
        return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      }
    };

    const clearCanvas = () => {
      controllerRef.current.clear();
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      }
      setHasStrokes(false);
      onChange?.(false, '');
    };

    useImperativeHandle(ref, () => ({
      clear: clearCanvas,
      hasStrokes: () => controllerRef.current.hasStrokes(),
      toDataUrl: exportDataUrl,
    }));

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      const rect = canvas.getBoundingClientRect();
      const cssWidth = Math.max(300, Math.round(rect.width || 320));
      const cssHeight = Math.max(180, Math.round(rect.height || 200));
      canvas.width = cssWidth * dpr;
      canvas.height = cssHeight * dpr;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(dpr, dpr);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 2.5;
        const computedText = window.getComputedStyle(canvas).color;
        ctx.strokeStyle = computedText || 'rgb(15, 23, 42)';
      }
    }, []);

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (disabled) return;
      const point = getCanvasPoint(e);
      controllerRef.current.beginStroke(point);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        ctx.beginPath();
        ctx.moveTo(point.x, point.y);
        ctx.lineTo(point.x + 0.01, point.y + 0.01);
        ctx.stroke();
      }
      setHasStrokes(true);
      onChange?.(true, exportDataUrl());
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (disabled) return;
      const point = getCanvasPoint(e);
      const prev = controllerRef.current.appendPoint(point);
      if (!prev) return;
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(point.x, point.y);
        ctx.stroke();
      }
    };

    const handlePointerUp = () => {
      if (!controllerRef.current.hasStrokes()) return;
      controllerRef.current.endStroke();
      const drawn = controllerRef.current.hasStrokes();
      setHasStrokes(drawn);
      onChange?.(drawn, drawn ? exportDataUrl() : '');
    };

    return (
      <Stack gap="xs">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="body" weight="medium" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <PenTool size={16} aria-hidden="true" />
            <span>Chữ ký xác nhận của sinh viên</span>
          </Text>
          <Button
            htmlType="button"
            variant="default"
            size="small"
            onClick={clearCanvas}
            disabled={disabled || !hasStrokes}
            icon={<Eraser size={14} aria-hidden="true" />}
            style={{ minHeight: 44 }}
          >
            Xóa ký lại
          </Button>
        </div>

        <div className={styles.signatureWrapper}>
          <canvas
            ref={canvasRef}
            aria-label="Vùng ký tên xác nhận"
            className={styles.signatureCanvas}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerUp}
          />
        </div>

        {error && (
          <Text variant="caption" role="alert" style={{ color: 'var(--color-danger)' }}>
            {error}
          </Text>
        )}
      </Stack>
    );
  }
);

SignatureCanvas.displayName = 'SignatureCanvas';
