import React, { useId, useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { Button } from '../components/Button';
import { LocalSaveBadge } from './LocalSaveBadge';
import styles from './EvidencePhotoPicker.module.css';

export interface EvidencePhotoResult {
  base64?: string;
  uri?: string;
  format: string;
}

export interface EvidenceCameraPort {
  capturePhoto(): Promise<EvidencePhotoResult>;
}

export interface EvidencePhotoItem {
  id: string;
  dataUrl: string;
  format: string;
  createdAt: string;
  source: 'camera' | 'file';
}

export interface EvidencePhotoPickerProps {
  photos: EvidencePhotoItem[];
  onChange: (photos: EvidencePhotoItem[]) => void;
  cameraPort?: EvidenceCameraPort;
  maxPhotos?: number;
  label?: string;
  helperText?: string;
  disabled?: boolean;
  className?: string;
}

interface CapacitorWindowLike {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      Camera?: {
        getPhoto?: (opts: {
          resultType: string;
          source: string;
          quality: number;
          allowEditing: boolean;
        }) => Promise<{ base64String?: string; format?: string }>;
      };
    };
  };
}

export const EvidencePhotoPicker: React.FC<EvidencePhotoPickerProps> = ({
  photos,
  onChange,
  cameraPort,
  maxPhotos = 5,
  label = 'Ảnh bằng chứng hiện trường',
  helperText = 'Chụp trực tiếp bằng camera thiết bị. Ảnh được lưu cục bộ ngay cả khi ngoại tuyến.',
  disabled = false,
  className = '',
}) => {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canAddMore = !disabled && photos.length < maxPhotos;

  const appendPhoto = (dataUrl: string, format: string, source: 'camera' | 'file') => {
    const newItem: EvidencePhotoItem = {
      id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dataUrl,
      format,
      createdAt: new Date().toISOString(),
      source,
    };
    onChange([...photos, newItem]);
  };

  const handleCapture = async () => {
    if (!canAddMore) return;
    setErrorMessage(null);

    if (cameraPort) {
      try {
        setIsCapturing(true);
        const result = await cameraPort.capturePhoto();
        const dataUrl = result.base64
          ? result.base64.startsWith('data:')
            ? result.base64
            : `data:image/${result.format || 'jpeg'};base64,${result.base64}`
          : result.uri;

        if (dataUrl) {
          appendPhoto(dataUrl, result.format || 'jpeg', 'camera');
        }
      } catch {
        setErrorMessage('Không thể mở camera thiết bị. Vui lòng chọn ảnh từ thư viện.');
      } finally {
        setIsCapturing(false);
      }
      return;
    }

    if (typeof window !== 'undefined') {
      const cap = (window as unknown as CapacitorWindowLike).Capacitor;
      if (cap?.isNativePlatform?.() && cap.Plugins?.Camera?.getPhoto) {
        try {
          setIsCapturing(true);
          const photo = await cap.Plugins.Camera.getPhoto({
            resultType: 'base64',
            source: 'CAMERA',
            quality: 85,
            allowEditing: false,
          });
          if (photo.base64String) {
            const fmt = photo.format || 'jpeg';
            appendPhoto(`data:image/${fmt};base64,${photo.base64String}`, fmt, 'camera');
            return;
          }
        } catch {
          setErrorMessage('Không thể chụp ảnh từ Capacitor Camera. Đang mở bộ chọn tệp...');
        } finally {
          setIsCapturing(false);
        }
      }
    }

    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setErrorMessage(null);

    const file = files[0];
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Vui lòng chọn tệp hình ảnh hợp lệ.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const format = file.type.split('/')[1] || 'jpeg';
        appendPhoto(reader.result, format, 'file');
      }
    };
    reader.onerror = () => {
      setErrorMessage('Không thể đọc tệp ảnh đã chọn.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemove = (id: string) => {
    onChange(photos.filter((p) => p.id !== id));
  };

  return (
    <div className={`${styles.wrapper} ${className}`.trim()}>
      <div className={styles.header}>
        <div>
          <label htmlFor={inputId} className={styles.label}>
            {label} ({photos.length}/{maxPhotos})
          </label>
          <p className={styles.helper}>{helperText}</p>
        </div>

        <Button
          variant="secondary"
          touchSize="field"
          onClick={handleCapture}
          disabled={!canAddMore}
          loading={isCapturing}
          icon={cameraPort ? <Camera size={18} aria-hidden="true" /> : <ImagePlus size={18} aria-hidden="true" />}
        >
          Chụp / Chọn ảnh
        </Button>
      </div>

      <input
        id={inputId}
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className={styles.hiddenInput}
        disabled={!canAddMore}
      />

      {errorMessage ? (
        <p className={styles.error} role="alert">
          {errorMessage}
        </p>
      ) : null}

      {photos.length > 0 ? (
        <div className={styles.grid}>
          {photos.map((photo, index) => (
            <div key={photo.id} className={styles.card}>
              <img
                src={photo.dataUrl}
                alt={`Ảnh bằng chứng ${index + 1}`}
                className={styles.preview}
              />
              <div className={styles.cardFooter}>
                <LocalSaveBadge label="Lưu cục bộ" />
                <Button
                  variant="danger"
                  touchSize="field"
                  onClick={() => handleRemove(photo.id)}
                  disabled={disabled}
                  aria-label={`Xóa ảnh bằng chứng ${index + 1}`}
                  icon={<Trash2 size={16} aria-hidden="true" />}
                >
                  Xóa
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
};
