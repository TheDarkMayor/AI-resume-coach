'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Script from 'next/script';
import { useRouter } from 'next/navigation';
import { apiClient, setAccessToken } from '../../services/api-client';
import { useAuth } from '../../context/auth-context';
import styles from './google-button.module.css';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: object) => void;
          renderButton: (element: HTMLElement, config: object) => void;
        };
      };
    };
  }
}

interface GoogleButtonProps {
  text?: string;
}

export const GoogleButton: React.FC<GoogleButtonProps> = ({ text = 'Continue with Google' }) => {
  const router = useRouter();
  const { login } = useAuth();
  const buttonRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [scriptLoaded, setScriptLoaded] = useState(false);

  const clientId = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '').trim();

  const handleCredentialResponse = useCallback(
    async (response: { credential?: string }) => {
      setError(null);
      if (!response?.credential) {
        setError('Google sign-in was dismissed. Please try again.');
        return;
      }
      try {
        const res = await apiClient.post('/auth/google', { credential: response.credential });
        if (res.data?.success && res.data.data?.accessToken) {
          setAccessToken(res.data.data.accessToken);
          if (res.data.data?.user) login(res.data.data.user);
          router.push('/dashboard');
        } else {
          setError('Google sign-in failed. Please try again.');
        }
      } catch (err: any) {
        setError(err.message || 'Google authentication error');
      }
    },
    [login, router],
  );

  useEffect(() => {
    if (!scriptLoaded || !clientId || !buttonRef.current || !window.google) return;

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: handleCredentialResponse,
      ux_mode: 'popup',
      auto_select: false,
      cancel_on_tap_outside: true,
    });

    window.google.accounts.id.renderButton(buttonRef.current, {
      theme: 'outline',
      size: 'large',
      width: buttonRef.current.offsetWidth || 360,
      text: text === 'Sign in with Google' ? 'signin_with' : 'continue_with',
    });
  }, [scriptLoaded, clientId, text, handleCredentialResponse]);

  if (!clientId) return null;

  return (
    <>
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onLoad={() => setScriptLoaded(true)}
        onError={() => setError('Failed to load Google sign-in. Check your internet connection.')}
      />
      <div className={styles.wrapper}>
        {error && <p className={styles.errorText}>{error}</p>}
        <div ref={buttonRef} className={styles.googleBtn} />
      </div>
    </>
  );
};
