import React from 'react';
import styles from './AppHeader.module.css';

export interface AppHeaderProps {
  /** Left brand/identity slot */
  brand?: React.ReactNode;
  /** Desktop/primary navigation slot */
  nav?: React.ReactNode;
  /** Right-side status, sync, auth, and CTA actions slot */
  actions?: React.ReactNode;
  /** Mobile-only leading slot (shown at <= 768px) */
  mobileLeading?: React.ReactNode;
  /** Mobile-only trailing slot (shown at <= 768px) */
  mobileTrailing?: React.ReactNode;
  /** Hide `brand` on mobile (<= 768px), useful when `mobileLeading` replaces it */
  hideBrandOnMobile?: boolean;
  /** Hide `nav` on mobile (<= 768px) */
  hideNavOnMobile?: boolean;
  /** Hide `actions` on mobile (<= 768px); defaults to true when `mobileTrailing` is provided */
  hideActionsOnMobile?: boolean;
  /** Header height density */
  density?: 'customer' | 'ops';
  /** Optional extra className for the <header> element */
  className?: string;
  /** Optional extra className for the inner container */
  innerClassName?: string;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  brand,
  nav,
  actions,
  mobileLeading,
  mobileTrailing,
  hideBrandOnMobile = false,
  hideNavOnMobile = false,
  hideActionsOnMobile = Boolean(mobileTrailing),
  density = 'customer',
  className,
  innerClassName,
}) => {
  const headerClassName = [
    styles.header,
    density === 'ops' ? styles.densityOps : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const containerClassName = [
    styles.headerInner,
    nav ? styles.headerInnerWithNav : '',
    innerClassName ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const brandClassName = [
    styles.brandSlot,
    !nav ? styles.brandSlotGrow : '',
    hideBrandOnMobile ? styles.hideBrandOnMobile : '',
  ]
    .filter(Boolean)
    .join(' ');

  const navClassName = [
    styles.navSlot,
    hideNavOnMobile ? styles.hideNavOnMobile : '',
  ]
    .filter(Boolean)
    .join(' ');

  const actionsClassName = [
    styles.actionsSlot,
    hideActionsOnMobile ? styles.hideActionsOnMobile : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <header className={headerClassName}>
      <div className={containerClassName}>
        {mobileLeading ? <div className={styles.mobileLeadingSlot}>{mobileLeading}</div> : null}

        {brand ? <div className={brandClassName}>{brand}</div> : null}

        {nav ? <div className={navClassName}>{nav}</div> : null}

        {actions ? <div className={actionsClassName}>{actions}</div> : null}

        {mobileTrailing ? <div className={styles.mobileTrailingSlot}>{mobileTrailing}</div> : null}
      </div>
    </header>
  );
};
