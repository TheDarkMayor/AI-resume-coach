'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Input } from '../../../components/ui/input';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { apiClient } from '../../../services/api-client';
import { setAccessToken } from '../../../services/api-client';
import { useAuth } from '../../../context/auth-context';
import styles from '../auth.module.css';

import { GoogleButton } from '../../../components/ui/google-button';

export default function LoginPage() {
  const router = useRouter();
  const { login, refreshUser } = useAuth();
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please fill in all fields');
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      const response = await apiClient.post('/auth/login', { email, password });
      if (response.data?.success) {
        if (response.data.data?.accessToken) {
          setAccessToken(response.data.data.accessToken);
        }
        if (response.data.data?.user) {
          login(response.data.data.user);
        }
        router.push('/dashboard');
      } else {
        setError(response.data?.error?.message || 'Login failed. Please try again.');
      }
    } catch (err: any) {
      console.error(err);
      setError(
        err.message || 'Incorrect email or password'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={styles.authContainer}>
      <Card variant="glass" className={styles.authCard}>
        <div className={styles.authHeader}>
          <h1 className={styles.authTitle}>Welcome Back</h1>
          <p className={styles.authSubtitle}>Optimize your resume, land the interview</p>
        </div>

        <GoogleButton text="Sign in with Google" />

        <div className={styles.divider}>
          <span>or sign in with email</span>
        </div>

        {error && (
          <div className={styles.errorAlert} role="alert">
            <span className={styles.errorIcon}>⚠️</span>
            <p className={styles.errorText}>{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.authForm}>
          <Input
            label="Email Address"
            type="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={isLoading}
          />
          <Input
            label="Password"
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={isLoading}
          />

          <div className={styles.forgotPassword}>
            <Link href="/auth/forgot-password" className={styles.authLink}>
              Forgot password?
            </Link>
          </div>

          <Button type="submit" variant="primary" size="lg" isLoading={isLoading} className={styles.submitBtn}>
            Sign In
          </Button>
        </form>

        <div className={styles.authFooter}>
          <p>
            Don't have an account?{' '}
            <Link href="/auth/signup" className={styles.authLinkHighlighted}>
              Sign up
            </Link>
          </p>
        </div>
      </Card>
    </div>
  );
}
