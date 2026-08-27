'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/button';
import { apiClient } from '../../../services/api-client';
import styles from '../billing.module.css';

/**
 * Stripe Checkout success landing page.
 * Stripe redirects here with ?session_id={CHECKOUT_SESSION_ID} after payment.
 * The subscription is actually activated by the checkout.session.completed
 * webhook on the backend — this page just polls briefly for confirmation.
 */
export default function BillingSuccessPage() {
  const [status, setStatus] = useState<'verifying' | 'active' | 'pending'>('verifying');

  useEffect(() => {
    let attempts = 0;
    let cancelled = false;

    async function poll() {
      while (attempts < 10 && !cancelled) {
        try {
          const response = await apiClient.get('/subscriptions/me', {
            headers: { 'X-Skip-Refresh': '1' },
          });
          if (response.data?.success && response.data.data?.status === 'ACTIVE') {
            setStatus('active');
            return;
          }
        } catch {
          // not fatal — webhook may not have arrived yet
        }
        attempts++;
        await new Promise((r) => setTimeout(r, 2000));
      }
      if (!cancelled) setStatus('pending');
    }

    poll();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className={styles.container}>
      <div className={styles.card}>
        {status === 'verifying' && (
          <>
            <div className={styles.spinner} aria-hidden="true" />
            <h1>Confirming your payment…</h1>
            <p>Hang tight while we activate your subscription.</p>
          </>
        )}
        {status === 'active' && (
          <>
            <div className={styles.checkIcon} aria-hidden="true">✓</div>
            <h1>Payment successful! 🎉</h1>
            <p>Your subscription is active and your AI credits have been refreshed.</p>
          </>
        )}
        {status === 'pending' && (
          <>
            <div className={styles.pendingIcon} aria-hidden="true">⏳</div>
            <h1>Payment received</h1>
            <p>
              Your payment went through, but activation is taking longer than expected.
              It usually completes within a minute — try refreshing this page.
            </p>
          </>
        )}

        <div className={styles.actions}>
          <Button href="/dashboard/settings" variant="primary">Go to Settings</Button>
          <Button href="/dashboard" variant="secondary">Back to Dashboard</Button>
        </div>
      </div>
    </main>
  );
}
