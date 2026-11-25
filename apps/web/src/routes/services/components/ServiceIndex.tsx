import React from 'react';
import { Button } from '@/design-system';
import { serviceIndexItems } from '../data/services.data';
import styles from '../ServicePage.module.css';

export interface ServiceIndexProps {
  onSelectSection?: (id: string) => void;
}

export const ServiceIndex: React.FC<ServiceIndexProps> = ({ onSelectSection }) => {
  const handleScroll = (id: string) => {
    if (onSelectSection) {
      onSelectSection(id);
      return;
    }
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <nav aria-label="Mục lục dịch vụ" className={styles.indexBar}>
      {serviceIndexItems.map((item) => (
        <Button
          key={item.id}
          variant="ghost"
          className={styles.indexItem}
          onClick={() => handleScroll(item.id)}
        >
          <span className={styles.indexNum}>{item.num}</span>
          <span>{item.label}</span>
        </Button>
      ))}
    </nav>
  );
};
