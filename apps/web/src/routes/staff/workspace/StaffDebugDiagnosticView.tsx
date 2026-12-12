import React, { useEffect, useRef, useState } from 'react';
import { Alert, Segmented, Tag } from 'antd';
import { Camera, LocateFixed, Radio } from 'lucide-react';
import type { LocationCoordinates, PhotoResult } from '@student-moving/android';
import { Button } from '@/design-system';
import { mediaStorageService } from '../../../services/media-storage.service';
import styles from './StaffDebugDiagnosticView.module.css';

interface GpsTestResult {
  mode: 'single' | 'watch';
  coords: LocationCoordinates | null;
  durationMs: number;
  sampleCount: number;
  deviceLocationEnabled: boolean;
}

interface CameraTestResult {
  quality: number;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  durationMs: number;
  previewUrl: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function measureImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = url;
  });
}

async function photoResultToBlob(photo: PhotoResult): Promise<{ blob: Blob; mimeType: string }> {
  const mimeType = `image/${(photo.format || 'jpeg').toLowerCase()}`;
  if (photo.base64) {
    const cleanBase64 = photo.base64.includes(',')
      ? photo.base64.split(',')[1] || ''
      : photo.base64;
    const binary = atob(cleanBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { blob: new Blob([bytes], { type: mimeType }), mimeType };
  }
  if (photo.uri) {
    const res = await fetch(photo.uri);
    const blob = await res.blob();
    return { blob, mimeType: blob.type || mimeType };
  }
  throw new Error('Dữ liệu ảnh trả về rỗng.');
}

export const StaffDebugDiagnosticView: React.FC = () => {
  const [gpsRunning, setGpsRunning] = useState(false);
  const [gpsSamples, setGpsSamples] = useState(0);
  const [latestLiveSample, setLatestLiveSample] = useState<LocationCoordinates | null>(null);
  const [gpsResult, setGpsResult] = useState<GpsTestResult | null>(null);

  const [cameraQuality, setCameraQuality] = useState<number>(80);
  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraResult, setCameraResult] = useState<CameraTestResult | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const runSingleShotGps = async () => {
    if (gpsRunning) return;
    setGpsRunning(true);
    setGpsSamples(0);
    setLatestLiveSample(null);
    const started = performance.now();
    try {
      const enabled = await mediaStorageService.isDeviceLocationEnabled(true);
      const coords = enabled
        ? await mediaStorageService.getCurrentCoordinates({ promptToEnable: true })
        : null;
      setGpsResult({
        mode: 'single',
        coords,
        durationMs: Math.round(performance.now() - started),
        sampleCount: coords ? 1 : 0,
        deviceLocationEnabled: enabled,
      });
    } finally {
      setGpsRunning(false);
    }
  };

  const runConvergedGps = async () => {
    if (gpsRunning) return;
    setGpsRunning(true);
    setGpsSamples(0);
    setLatestLiveSample(null);
    let count = 0;
    const started = performance.now();
    try {
      const enabled = await mediaStorageService.isDeviceLocationEnabled(true);
      const coords = enabled
        ? await mediaStorageService.watchConvergedCoordinates({
            maxDurationMs: 8000,
            targetAccuracyMeters: 5,
            onSample: (sample) => {
              count += 1;
              setGpsSamples(count);
              setLatestLiveSample(sample);
            },
          })
        : null;
      setGpsResult({
        mode: 'watch',
        coords,
        durationMs: Math.round(performance.now() - started),
        sampleCount: count,
        deviceLocationEnabled: enabled,
      });
    } finally {
      setGpsRunning(false);
    }
  };

  const runCameraTest = async () => {
    if (cameraRunning) return;
    setCameraRunning(true);
    setCameraError(null);
    const started = performance.now();
    try {
      const photo = await mediaStorageService.capturePhoto({ quality: cameraQuality });
      const { blob, mimeType } = await photoResultToBlob(photo);
      const nextUrl = URL.createObjectURL(blob);
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      previewUrlRef.current = nextUrl;

      const dims = await measureImageDimensions(nextUrl);
      setCameraResult({
        quality: cameraQuality,
        mimeType,
        sizeBytes: blob.size,
        width: dims.width,
        height: dims.height,
        durationMs: Math.round(performance.now() - started),
        previewUrl: nextUrl,
      });
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Không thể chụp ảnh kiểm thử.');
    } finally {
      setCameraRunning(false);
    }
  };

  return (
    <div className={styles.diagnosticStack}>
      <section className={styles.card} aria-label="Debug Test GPS">
        <div className={styles.cardHeader}>
          <div className={styles.cardTitleRow}>
            <LocateFixed size={18} aria-hidden="true" />
            <h2 className={styles.cardTitle}>Kiểm thử GPS</h2>
          </div>
          <Tag color={gpsResult?.coords ? 'success' : gpsRunning ? 'processing' : 'default'}>
            {gpsRunning ? 'Đang đo' : gpsResult?.coords ? 'Có tọa độ' : 'Sẵn sàng'}
          </Tag>
        </div>
        <p className={styles.cardDesc}>
          So sánh chế độ đo nhanh 1 mẫu (single-shot) và đo hội tụ nhiều mẫu trong tối đa 6 giây.
        </p>
        <div className={styles.actionRow}>
          <Button
            variant="primary"
            touchSize="field"
            loading={gpsRunning}
            onClick={() => void runSingleShotGps()}
            icon={<LocateFixed size={16} aria-hidden="true" />}
          >
            Đo nhanh (Single)
          </Button>
          <Button
            variant="secondary"
            touchSize="field"
            loading={gpsRunning}
            onClick={() => void runConvergedGps()}
            icon={<Radio size={16} aria-hidden="true" />}
          >
            Đo hội tụ (8s)
          </Button>
        </div>

        {gpsRunning && latestLiveSample ? (
          <div className={styles.metricsBox}>
            <div className={styles.metricLine}>
              <span className={styles.metricLabel}>Mẫu đang nhận</span>
              <span className={styles.metricMono}>#{gpsSamples}</span>
            </div>
            <div className={styles.metricLine}>
              <span className={styles.metricLabel}>Sai số hiện tại</span>
              <span className={styles.metricMono}>
                {typeof latestLiveSample.accuracy === 'number'
                  ? `±${Math.round(latestLiveSample.accuracy)} m`
                  : 'N/A'}
              </span>
            </div>
          </div>
        ) : null}

        {gpsResult ? (
          gpsResult.deviceLocationEnabled && gpsResult.coords ? (
            <div className={styles.metricsBox}>
              <div className={styles.metricLine}>
                <span className={styles.metricLabel}>Chế độ</span>
                <span className={styles.metricMono}>
                  {gpsResult.mode === 'watch' ? 'Watch (hội tụ)' : 'Single-shot'}
                </span>
              </div>
              <div className={styles.metricLine}>
                <span className={styles.metricLabel}>Tọa độ</span>
                <span className={styles.metricMono}>
                  {gpsResult.coords.latitude.toFixed(6)}, {gpsResult.coords.longitude.toFixed(6)}
                </span>
              </div>
              <div className={styles.metricLine}>
                <span className={styles.metricLabel}>Độ chính xác</span>
                <span className={styles.metricMono}>
                  {typeof gpsResult.coords.accuracy === 'number'
                    ? `±${Math.round(gpsResult.coords.accuracy)} m`
                    : 'N/A'}
                </span>
              </div>
              <div className={styles.metricLine}>
                <span className={styles.metricLabel}>Số mẫu / Thời gian</span>
                <span className={styles.metricMono}>
                  {gpsResult.sampleCount} mẫu · {gpsResult.durationMs} ms
                </span>
              </div>
            </div>
          ) : (
            <Alert
              type="warning"
              showIcon
              title={
                gpsResult.deviceLocationEnabled
                  ? 'Không lấy được tọa độ GPS trong thời gian chờ'
                  : 'Vị trí (GPS) trên thiết bị đang tắt'
              }
            />
          )
        ) : null}
      </section>

      <section className={styles.card} aria-label="Debug Test Camera Quality">
        <div className={styles.cardHeader}>
          <div className={styles.cardTitleRow}>
            <Camera size={18} aria-hidden="true" />
            <h2 className={styles.cardTitle}>Kiểm thử Camera Quality</h2>
          </div>
          <Tag color={cameraResult ? 'success' : 'default'}>
            {cameraResult ? `Q=${cameraResult.quality}%` : 'Sẵn sàng'}
          </Tag>
        </div>
        <p className={styles.cardDesc}>
          Chọn mức nén quality (%) để kiểm tra độ phân giải, dung lượng tệp và thời gian chụp.
        </p>

        <Segmented
          block
          value={cameraQuality}
          onChange={(val) => setCameraQuality(Number(val))}
          options={[
            { label: '40%', value: 40 },
            { label: '60%', value: 60 },
            { label: '80%', value: 80 },
            { label: '100%', value: 100 },
          ]}
        />

        <div className={styles.actionRow}>
          <Button
            variant="primary"
            touchSize="field"
            loading={cameraRunning}
            onClick={() => void runCameraTest()}
            icon={<Camera size={16} aria-hidden="true" />}
          >
            Chụp test ({cameraQuality}%)
          </Button>
        </div>

        {cameraError ? <Alert type="error" showIcon title={cameraError} /> : null}

        {cameraResult ? (
          <>
            <div className={styles.metricsBox}>
              <div className={styles.metricLine}>
                <span className={styles.metricLabel}>Độ phân giải</span>
                <span className={styles.metricMono}>
                  {cameraResult.width} × {cameraResult.height} px
                </span>
              </div>
              <div className={styles.metricLine}>
                <span className={styles.metricLabel}>Dung lượng / MIME</span>
                <span className={styles.metricMono}>
                  {formatBytes(cameraResult.sizeBytes)} · {cameraResult.mimeType}
                </span>
              </div>
              <div className={styles.metricLine}>
                <span className={styles.metricLabel}>Thời gian chụp</span>
                <span className={styles.metricMono}>{cameraResult.durationMs} ms</span>
              </div>
            </div>
            <img
              src={cameraResult.previewUrl}
              alt="Ảnh kiểm thử camera"
              className={styles.previewImage}
            />
          </>
        ) : null}
      </section>
    </div>
  );
};
