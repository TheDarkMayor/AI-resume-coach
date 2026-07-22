'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Input } from '../../../components/ui/input';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { apiClient } from '../../../services/api-client';
import styles from '../auth.module.css';

function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailParam = searchParams.get('email') || '';

  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setError('Please enter the verification code');
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      const response = await apiClient.post('/auth/verify-email', { token: token.trim() });
      if (response.data?.success) {
        setSuccess(true);
        setTimeout(() => {
          router.push('/auth/login?verified=true');
        }, 3000);
      } else {
        setError(response.data?.error?.message || 'Verification failed. Please check the code.');
      }
    } catch (err: any) {
      console.error(err);
      setError(
        err.message || 'Invalid or expired verification code'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card variant="glass" className={styles.authCard}>
      <div className={styles.authHeader}>
        <h1 className={styles.authTitle}>Verify Email</h1>
        <p className={styles.authSubtitle}>
          We sent a verification code to <span className={styles.emailHighlight}>{emailParam || 'your email'}</span>
        </p>
      </div>

      {error && (
        <div className={styles.errorAlert} role="alert">
          <span className={styles.errorIcon}>⚠️</span>
          <p className={styles.errorText}>{error}</p>
        </div>
      )}

      {success && (
        <div className={styles.successAlert} role="alert">
          <span className={styles.successIcon}>✓</span>
          <p className={styles.successText}>Email verified! Redirecting to login...</p>
        </div>
      )}

      {!success && (
        <form onSubmit={handleSubmit} className={styles.authForm}>
          <Input
            label="Verification Code"
            type="text"
            placeholder="Enter token code"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            required
            disabled={isLoading}
            helperText="Check your spam/junk folder if you didn't receive it."
          />

          <Button type="submit" variant="primary" size="lg" isLoading={isLoading} className={styles.submitBtn}>
            Confirm Code
          </Button>
        </form>
      )}
    </Card>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className={styles.authContainer}>
      <Suspense fallback={
        <Card variant="glass" className={styles.authCard}>
          <div className={styles.authHeader}>
            <h1 className={styles.authTitle}>Loading...</h1>
          </div>
        </Card>
      }>
        <VerifyEmailForm />
      </Suspense>
    </div>
  );
}
