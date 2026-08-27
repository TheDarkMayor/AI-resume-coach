'use client';

import React from 'react';
import { Button } from '../../../components/ui/button';
import styles from '../billing.module.css';

/**
 * Stripe Checkout cancel landing page.
 * Stripe redirects here when the user abandons the Checkout session.
 */
export default function BillingCancelPage() {
  return (
    <main className={styles.container}>
      <div className={styles.card}>
        <div className={styles.pendingIcon} aria-hidden="true">↩</div>
        <h1>Checkout cancelled</h1>
        <p>
          No payment was made and your plan hasn&apos;t changed. You can upgrade
          whenever you&apos;re ready.
        </p>
        <div className={styles.actions}>
          <Button href="/dashboard/settings" variant="primary">Back to Settings</Button>
          <Button href="/dashboard" variant="secondary">Back to Dashboard</Button>
        </div>
      </div>
    </main>
  );
}
