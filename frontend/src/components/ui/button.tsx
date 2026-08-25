'use client';

import React from 'react';
import Link from 'next/link';
import styles from './button.module.css';

export interface ButtonProps extends Omit<React.HTMLAttributes<HTMLElement>, 'type'> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  href?: string;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  children,
  className = '',
  disabled,
  href,
  type = 'button',
  ...props
}) => {
  const isButtonDisabled = disabled || isLoading;

  const btnClasses = [
    styles.button,
    styles[variant],
    styles[size],
    isButtonDisabled ? styles.disabled : '',
    className,
  ].filter(Boolean).join(' ');

  const contentElements = (
    <>
      {isLoading && (
        <span className={styles.spinner} aria-hidden="true">
          <svg className={styles.spinnerIcon} viewBox="0 0 24 24" fill="none">
            <circle
              className={styles.spinnerTrack}
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className={styles.spinnerHead}
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        </span>
      )}
      {!isLoading && leftIcon && <span className={styles.icon}>{leftIcon}</span>}
      <span className={styles.content}>{children}</span>
      {!isLoading && rightIcon && <span className={styles.icon}>{rightIcon}</span>}
    </>
  );

  // If href is provided, render as semantic anchor (Next.js Link or raw HTML <a>)
  if (href) {
    const isExternal = href.startsWith('http') || href.startsWith('mailto') || href.startsWith('tel');
    if (isExternal) {
      return (
        <a
          href={isButtonDisabled ? undefined : href}
          className={btnClasses}
          aria-disabled={isButtonDisabled}
          {...(props as React.AnchorHTMLAttributes<HTMLAnchorElement>)}
        >
          {contentElements}
        </a>
      );
    }
    return (
      <Link
        href={isButtonDisabled ? '#' : href}
        className={btnClasses}
        aria-disabled={isButtonDisabled}
        {...(props as React.AnchorHTMLAttributes<HTMLAnchorElement>)}
      >
        {contentElements}
      </Link>
    );
  }

  return (
    <button
      type={type}
      className={btnClasses}
      disabled={isButtonDisabled}
      aria-disabled={isButtonDisabled}
      {...(props as React.ButtonHTMLAttributes<HTMLButtonElement>)}
    >
      {contentElements}
    </button>
  );
};

Button.displayName = 'Button';
