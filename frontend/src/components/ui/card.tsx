'use client';

import React, { HTMLAttributes } from 'react';
import styles from './card.module.css';

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  variant?: 'flat' | 'bordered' | 'hoverable' | 'glass';
  title?: React.ReactNode;
  footer?: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({
  variant = 'bordered',
  title,
  footer,
  children,
  className = '',
  ...props
}) => {
  const cardClasses = [
    styles.card,
    styles[variant],
    className,
  ].filter(Boolean).join(' ');

  return (
    <div className={cardClasses} {...props}>
      {title && (
        <div className={styles.header}>
          {typeof title === 'string' ? <h3 className={styles.title}>{title}</h3> : title}
        </div>
      )}
      <div className={styles.body}>{children}</div>
      {footer && <div className={styles.footer}>{footer}</div>}
    </div>
  );
};

Card.displayName = 'Card';
