import React, { useEffect, useRef, useState } from 'react';
import {
  Calculator,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  MapPin,
  X,
} from 'lucide-react';
import { Button } from '@/design-system';
import { DateCalculatorTool } from './DateCalculatorTool';
import { MiniCoordMapTool } from './MiniCoordMapTool';
import { SimpleCalculatorTool } from './SimpleCalculatorTool';
import {
  incrementUtilityUsageCount,
  loadCollapsedTools,
  loadUtilityUsageCounts,
  saveCollapsedTools,
  sortToolsByUsage,
  type UtilityToolId,
} from './utilityDrawerHelpers';
import styles from './CoordinatorUtilityDrawer.module.css';

interface CoordinatorUtilityDrawerHandleProps {
  isOpen: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onClose: () => void;
  buttonRef?: React.RefObject<HTMLButtonElement>;
}

const DRAG_THRESHOLD_PX = 24;

/**
 * Full-height edge-docked pull rail on the right edge of the chat pane.
 */
export const CoordinatorUtilityDrawerHandle: React.FC<
  CoordinatorUtilityDrawerHandleProps
> = ({ isOpen, onToggle, onOpen, onClose, buttonRef }) => {
  const dragStartXRef = useRef<number | null>(null);
  const didDragRef = useRef(false);

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    dragStartXRef.current = event.clientX;
    didDragRef.current = false;
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (dragStartXRef.current === null || didDragRef.current) return;
    const deltaX = event.clientX - dragStartXRef.current;
    if (deltaX <= -DRAG_THRESHOLD_PX && !isOpen) {
      didDragRef.current = true;
      onOpen();
    } else if (deltaX >= DRAG_THRESHOLD_PX && isOpen) {
      didDragRef.current = true;
      onClose();
    }
  };

  const handlePointerUpOrCancel = () => {
    dragStartXRef.current = null;
  };

  const handleClick = () => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    onToggle();
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      className={`${styles.pullHandle} ${isOpen ? styles.pullHandleOpen : ''}`.trim()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onClick={handleClick}
      aria-expanded={isOpen}
      aria-controls="coordinator-utility-drawer"
      aria-label={isOpen ? 'Đóng ngăn kéo tiện ích' : 'Mở ngăn kéo tiện ích'}
      title={isOpen ? 'Đóng ngăn kéo tiện ích' : 'Kéo hoặc bấm để mở tiện ích'}
    >
      {isOpen ? (
        <ChevronRight size={14} aria-hidden="true" />
      ) : (
        <ChevronLeft size={14} aria-hidden="true" />
      )}
      <GripVertical size={14} aria-hidden="true" />
    </button>
  );
};

interface CoordinatorUtilityDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  isOffline?: boolean;
  returnFocusRef?: React.RefObject<HTMLButtonElement>;
}

const TOOL_META: Record<
  UtilityToolId,
  { title: string; icon: React.ReactNode }
> = {
  calculator: {
    title: 'Máy tính',
    icon: <Calculator size={14} aria-hidden="true" />,
  },
  calendar: {
    title: 'Lịch & Tính ngày',
    icon: <Calendar size={14} aria-hidden="true" />,
  },
  map: {
    title: 'Tọa độ & Bản đồ',
    icon: <MapPin size={14} aria-hidden="true" />,
  },
};

/**
 * Right-side utility drawer exclusively for coordinator chat workspace.
 * Displays scrollable, self-contained tool containers prioritized by usage frequency.
 */
export const CoordinatorUtilityDrawer: React.FC<CoordinatorUtilityDrawerProps> = ({
  isOpen,
  onClose,
  isOffline = false,
  returnFocusRef,
}) => {
  // Compute display order on mount / drawer open so containers never jump mid-click
  const [toolOrder, setToolOrder] = useState<UtilityToolId[]>(() =>
    sortToolsByUsage(loadUtilityUsageCounts())
  );
  const [collapsed, setCollapsed] = useState<Record<UtilityToolId, boolean>>(() =>
    loadCollapsedTools()
  );
  const [hasMountedMap, setHasMountedMap] = useState(
    () => isOpen && !loadCollapsedTools().map
  );

  useEffect(() => {
    if (isOpen) {
      setToolOrder(sortToolsByUsage(loadUtilityUsageCounts()));
      if (!collapsed.map) {
        setHasMountedMap(true);
      }
    }
  }, [isOpen, collapsed.map]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && window.innerWidth <= 900) {
        onClose();
        returnFocusRef?.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, returnFocusRef]);

  const handleClose = () => {
    onClose();
    returnFocusRef?.current?.focus();
  };

  const toggleSection = (toolId: UtilityToolId) => {
    setCollapsed((prev) => {
      const next = { ...prev, [toolId]: !prev[toolId] };
      saveCollapsedTools(next);
      return next;
    });
  };

  const trackToolUsage = (toolId: UtilityToolId) => {
    incrementUtilityUsageCount(toolId);
  };

  const renderToolContent = (toolId: UtilityToolId) => {
    switch (toolId) {
      case 'calculator':
        return <SimpleCalculatorTool onUse={() => trackToolUsage('calculator')} />;
      case 'calendar':
        return <DateCalculatorTool onUse={() => trackToolUsage('calendar')} />;
      case 'map':
        return hasMountedMap ? (
          <MiniCoordMapTool
            isOffline={isOffline}
            onUse={() => trackToolUsage('map')}
          />
        ) : null;
    }
  };

  return (
    <>
      {isOpen && (
        <div
          className={styles.drawerBackdrop}
          onClick={handleClose}
          aria-hidden="true"
        />
      )}

      <aside
        id="coordinator-utility-drawer"
        className={`${styles.drawerShell} ${!isOpen ? styles.drawerShellClosed : ''}`.trim()}
        aria-label="Ngăn kéo tiện ích"
        aria-hidden={!isOpen}
      >
        <header className={styles.drawerHeader}>
          <div className={styles.drawerTitleGroup}>
            <h3 className={styles.drawerTitle}>Tiện ích</h3>
          </div>
          <Button
            size="small"
            variant="text"
            onClick={handleClose}
            aria-label="Đóng ngăn kéo tiện ích"
          >
            <X size={15} aria-hidden="true" />
          </Button>
        </header>

        <div className={styles.drawerBody}>
          {toolOrder.map((toolId) => {
            const meta = TOOL_META[toolId];
            const isCollapsed = collapsed[toolId];

            return (
              <section key={toolId} className={styles.toolSection}>
                <button
                  type="button"
                  className={styles.toolSectionHeader}
                  onClick={() => toggleSection(toolId)}
                  aria-expanded={!isCollapsed}
                >
                  <span className={styles.toolSectionTitleRow}>
                    {meta.icon}
                    <span>{meta.title}</span>
                  </span>
                  <span className={styles.toolSectionMeta}>
                    {isCollapsed ? (
                      <ChevronRight size={14} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={14} aria-hidden="true" />
                    )}
                  </span>
                </button>

                {!isCollapsed && (
                  <div className={styles.toolSectionBody}>
                    {renderToolContent(toolId)}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </aside>
    </>
  );
};
