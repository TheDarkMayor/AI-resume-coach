'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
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
  const { refreshUser } = useAuth();
  const buttonRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  // Trim to guard against accidental leading/trailing whitespace in env vars
  const clientId = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '').trim();

  // Use a ref so the Google callback always calls the latest version of
  // handleCredentialResponse, avoiding stale-closure issues when the
  // component re-renders after the useEffect that initialises GSI.
  const callbackRef = useRef<(response: { credential?: string }) => void>(() => {});

  const handleCredentialResponse = useCallback(
    async (response: { credential?: string }) => {
      setError(null);

      // Google can invoke the callback without a credential (dismissed popup,
      // FedCM error, expired flow, misconfigured origins). Guard so we never
      // POST an empty body, and surface what Google actually returned.
      if (!response?.credential) {
        console.warn('[GoogleButton] Callback fired without credential:', response);
        const reason =
          (response as Record<string, unknown> | null)?.['error'] ??
          (response as Record<string, unknown> | null)?.['message'];
        setError(
          typeof reason === 'string' && reason
            ? `Google sign-in failed: ${reason}. Check that ${window.location.origin} is listed under Authorized JavaScript origins in Google Cloud Console.`
            : 'Google sign-in failed or was dismissed. Please try again.',
        );
        return;
      }

      try {
        const res = await apiClient.post(
          '/auth/google',
          { credential: response.credential },
          { headers: { 'Content-Type': 'application/json' } },
        );
        if (res.data?.success && res.data.data?.accessToken) {
          setAccessToken(res.data.data.accessToken);
          await refreshUser();
          router.push('/dashboard');
        } else {
          setError('Google sign-in failed. Please try again.');
        }
      } catch (err: any) {
        setError(err.message || 'Google authentication error');
      }
    },
    [refreshUser, router],
  );

  // Keep the ref in sync with the latest callback
  useEffect(() => {
    callbackRef.current = handleCredentialResponse;
  }, [handleCredentialResponse]);

  useEffect(() => {
    if (!clientId) return;

    // Stable wrapper that delegates to the ref — the reference never changes
    // so Google's GSI always invokes the latest handler.
    function onGoogleResponse(response: { credential?: string }) {
      callbackRef.current(response);
    }

    // Render the button after layout so offsetWidth is non-zero
    function renderButton() {
      if (!window.google || !buttonRef.current) return;

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: onGoogleResponse,
        // Surface configuration/consent errors instead of failing silently
        ux_mode: 'popup',
      });

      // Use requestAnimationFrame to ensure the DOM has painted and offsetWidth is correct
      requestAnimationFrame(() => {
        if (!buttonRef.current) return;
        window.google!.accounts.id.renderButton(buttonRef.current, {
          theme: 'outline',
          size: 'large',
          width: buttonRef.current.offsetWidth || 360,
          text: text === 'Sign in with Google' ? 'signin_with' : 'continue_with',
        });
      });
    }

    const scriptId = 'google-gsi-script';
    const existingScript = document.getElementById(scriptId);

    if (existingScript) {
      // Script tag already in DOM — GSI may or may not be ready yet
      if (window.google) {
        // Already fully loaded — render immediately
        renderButton();
      } else {
        // Script is loading; wait for it
        existingScript.addEventListener('load', renderButton);
        return () => {
          existingScript.removeEventListener('load', renderButton);
          // Clean up button div on unmount so re-mount gets a fresh button
          if (buttonRef.current) buttonRef.current.innerHTML = '';
        };
      }
    } else {
      // First mount — inject the GSI script
      const script = document.createElement('script');
      script.id = scriptId;
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = renderButton;
      document.body.appendChild(script);
    }

    return () => {
      // Clean up button div on unmount so re-mount gets a fresh button
      if (buttonRef.current) buttonRef.current.innerHTML = '';
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, text]);

  return (
    <div className={styles.wrapper}>
      {error && <p className={styles.errorText}>{error}</p>}
      <div ref={buttonRef} className={styles.googleBtn} />
    </div>
  );
};
