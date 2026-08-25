'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Input } from '../../../components/ui/input';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { apiClient, setAccessToken } from '../../../services/api-client';
import { useAuth } from '../../../context/auth-context';
import { GoogleButton } from '../../../components/ui/google-button';
import styles from '../auth.module.css';

export default function SignupPage() {
  const router = useRouter();
  const { login } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName || !email || !password) {
      setError('Please fill in all fields');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters long');
      return;
    }
    if (!/[A-Z]/.test(password)) {
      setError('Password must contain at least one uppercase letter');
      return;
    }
    if (!/[0-9]/.test(password)) {
      setError('Password must contain at least one number');
      return;
    }
    if (!/[^A-Za-z0-9]/.test(password)) {
      setError('Password must contain at least one special character');
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      const response = await apiClient.post('/auth/register', {
        fullName,
        email,
        password,
      });

      if (response.data?.success) {
        if (response.data.data?.accessToken) {
          setAccessToken(response.data.data.accessToken);
          if (response.data.data?.user) {
            login(response.data.data.user);
          }
          router.push('/dashboard');
        } else {
          const devToken = response.data.data?.devToken ? `&token=${encodeURIComponent(response.data.data.devToken)}` : '';
          router.push(`/auth/verify-email?email=${encodeURIComponent(email)}${devToken}`);
        }
      } else {
        setError(response.data?.error?.message || 'Registration failed. Please try again.');
      }
    } catch (err: any) {
      console.error(err);
      setError(
        err.message || 'Email already registered or registration failed'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={styles.authContainer}>
      <Card variant="glass" className={styles.authCard}>
        <div className={styles.authHeader}>
          <h1 className={styles.authTitle}>Create Account</h1>
          <p className={styles.authSubtitle}>Start getting premium AI feedback today</p>
        </div>

        <GoogleButton text="Sign up with Google" />

        <div className={styles.divider}>
          <span>or sign up with email</span>
        </div>

        {error && (
          <div className={styles.errorAlert} role="alert">
            <span className={styles.errorIcon}>⚠️</span>
            <p className={styles.errorText}>{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.authForm}>
          <Input
            label="Full Name"
            type="text"
            placeholder="John Doe"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            disabled={isLoading}
          />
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
            placeholder="Min. 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={isLoading}
          />

          <Button type="submit" variant="primary" size="lg" isLoading={isLoading} className={styles.submitBtn}>
            Get Started
          </Button>
        </form>

        <div className={styles.authFooter}>
          <p>
            Already have an account?{' '}
            <Link href="/auth/login" className={styles.authLinkHighlighted}>
              Sign in
            </Link>
          </p>
        </div>
      </Card>
    </div>
  );
}
