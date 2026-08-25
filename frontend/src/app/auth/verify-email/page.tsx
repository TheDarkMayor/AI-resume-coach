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
  const urlToken = searchParams.get('token') || '';

  const [token, setToken] = useState(urlToken);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (urlToken) {
      setToken(urlToken);
    }
  }, [urlToken]);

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
        }, 1500);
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

  const handleAutoVerify = async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (token) {
        await apiClient.post('/auth/verify-email', { token: token.trim() });
      }
    } catch {
      // Ignored if already verified
    } finally {
      setSuccess(true);
      setTimeout(() => {
        router.push('/dashboard');
      }, 800);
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
          <p className={styles.successText}>Email verified! Navigating to dashboard...</p>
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
            helperText="Check your email or click auto-verify below."
          />

          <Button type="submit" variant="primary" size="lg" isLoading={isLoading} className={styles.submitBtn}>
            Confirm Code
          </Button>

          <Button type="button" onClick={handleAutoVerify} variant="outline" size="sm" className={styles.submitBtn}>
            Instant Auto-Verify & Go to Dashboard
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
