'use client';

import React, { useState, useEffect } from 'react';
import { Card } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { Button } from '../../../components/ui/button';
import { apiClient } from '../../../services/api-client';
import { useAuth } from '../../../context/auth-context';
import styles from './settings.module.css';
import { formatDate } from '../../../utils/date';

interface Invoice {
  id: string;
  amountCents: number;
  currency: string;
  status: string;
  stripeInvoiceId: string | null;
  paidAt: string | null;
  createdAt: string;
}

interface Plan {
  id: string;
  name: string;
  priceMonthly: number;
  aiCredits: number;
}

interface Subscription {
  status: string;
  creditsUsed: number;
  currentPeriodEnd: string;
  plan: Plan;
}

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();

  // Profile forms
  const [fullName, setFullName] = useState('');
  const [headline, setHeadline] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [isProfileSaving, setIsProfileSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Password forms
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isPassSaving, setIsPassSaving] = useState(false);
  const [passSuccess, setPassSuccess] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);

  // Billing state
  const [sub, setSub] = useState<Subscription | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isSubLoading, setIsSubLoading] = useState(true);
  const [checkoutLoadingId, setCheckoutLoadingId] = useState<string | null>(null);

  const fetchBillingData = async () => {
    setIsSubLoading(true);
    try {
      // 1. Fetch Subscription details
      const subResponse = await apiClient.get('/subscriptions/me');
      if (subResponse.data?.success) {
        setSub(subResponse.data.data);
      }
      
      // 2. Fetch Billing Plans
      const plansResponse = await apiClient.get('/plans');
      if (plansResponse.data?.success) {
        setPlans(plansResponse.data.data.plans);
      }

      // 3. Fetch Invoices history
      const invoicesResponse = await apiClient.get('/subscriptions/invoices');
      if (invoicesResponse.data?.success) {
        setInvoices(invoicesResponse.data.data.invoices);
      }
    } catch (e) {
      console.error('Failed to load billing structures', e);
    } finally {
      setIsSubLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      setFullName(user.profile?.fullName || '');
      setHeadline(user.profile?.headline || '');
      setLinkedinUrl(user.profile?.linkedinUrl || '');
      fetchBillingData();
    }
  }, [user]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProfileSaving(true);
    setProfileSuccess(false);
    setProfileError(null);

    try {
      const response = await apiClient.patch('/users/me/profile', {
        fullName: fullName.trim(),
        headline: headline.trim() || undefined,
        linkedinUrl: linkedinUrl.trim() || undefined,
      });

      if (response.data?.success) {
        setProfileSuccess(true);
        await refreshUser();
      }
    } catch (err: any) {
      setProfileError(err.message || 'Failed to update profile');
    } finally {
      setIsProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsPassSaving(true);
    setPassSuccess(false);
    setPassError(null);

    if (newPassword.length < 8) {
      setPassError('Password must be at least 8 characters long');
      setIsPassSaving(false);
      return;
    }
    if (!/[A-Z]/.test(newPassword)) {
      setPassError('Password must contain at least one uppercase letter');
      setIsPassSaving(false);
      return;
    }
    if (!/[0-9]/.test(newPassword)) {
      setPassError('Password must contain at least one number');
      setIsPassSaving(false);
      return;
    }
    if (!/[^A-Za-z0-9]/.test(newPassword)) {
      setPassError('Password must contain at least one special character');
      setIsPassSaving(false);
      return;
    }

    try {
      const response = await apiClient.patch('/auth/password', {
        currentPassword,
        newPassword,
      });

      if (response.data?.success) {
        setPassSuccess(true);
        setCurrentPassword('');
        setNewPassword('');
      }
    } catch (err: any) {
      setPassError(err.message || 'Failed to change password');
    } finally {
      setIsPassSaving(false);
    }
  };

  const handleCheckout = async (planId: string) => {
    setCheckoutLoadingId(planId);
    try {
      const response = await apiClient.post('/subscriptions/checkout', {
        planId,
        billingCycle: 'monthly',
      });
      
      if (response.data?.success && response.data.data?.checkoutUrl) {
        // Redirect user to Stripe Checkout page
        window.location.href = response.data.data.checkoutUrl;
      } else {
        alert('Could not start checkout — please try again.');
      }
    } catch (err) {
      console.error(err);
      alert('Failed to initiate checkout session');
    } finally {
      setCheckoutLoadingId(null);
    }
  };

  const handleCancelSub = async () => {
    if (!confirm('Are you sure you want to cancel your subscription? You will lose premium coaching tokens at the end of the period.')) {
      return;
    }

    try {
      const response = await apiClient.post('/subscriptions/cancel');
      if (response.data?.success) {
        alert('Subscription cancelled successfully.');
        fetchBillingData();
      }
    } catch (err) {
      console.error(err);
      alert('Failed to cancel subscription');
    }
  };

  return (
    <div className={styles.settingsGrid}>
      {/* Profile modification forms card */}
      <Card variant="bordered" title="Personal Profile">
        <form onSubmit={handleUpdateProfile} className={styles.formContainer}>
          {profileSuccess && <p className={styles.successText}>✓ Profile updated successfully</p>}
          {profileError && <p className={styles.errorText}>⚠️ {profileError}</p>}
          
          <Input
            label="Full Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            disabled={isProfileSaving}
          />
          <Input
            label="Professional Headline"
            placeholder="e.g. Senior Frontend Architect"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            disabled={isProfileSaving}
          />
          <Input
            label="LinkedIn URL"
            placeholder="e.g. https://www.linkedin.com/in/username"
            value={linkedinUrl}
            onChange={(e) => setLinkedinUrl(e.target.value)}
            disabled={isProfileSaving}
          />

          <Button type="submit" variant="primary" isLoading={isProfileSaving}>
            Save Profile
          </Button>
        </form>
      </Card>

      {/* Password changes card */}
      <Card variant="bordered" title="Change Password">
        <form onSubmit={handleChangePassword} className={styles.formContainer}>
          {passSuccess && <p className={styles.successText}>✓ Password changed successfully</p>}
          {passError && <p className={styles.errorText}>⚠️ {passError}</p>}

          <Input
            label="Current Password"
            type="password"
            placeholder="••••••••"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
            disabled={isPassSaving}
          />
          <Input
            label="New Password"
            type="password"
            placeholder="Min. 8 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            disabled={isPassSaving}
          />

          <Button type="submit" variant="secondary" isLoading={isPassSaving}>
            Update Password
          </Button>
        </form>
      </Card>

      {/* Subscription & pricing card */}
      <Card variant="bordered" title="Subscription Status" className={styles.subCard}>
        {isSubLoading ? (
          <p>Loading subscription details...</p>
        ) : sub ? (
          <div className={styles.subscriptionState}>
            <div className={styles.subInfoRow}>
              <div>
                <h4 className={styles.planNameText}>
                  Plan: <span className={styles.planHighlight}>{sub.plan.name.toUpperCase()}</span>
                </h4>
                <p className={styles.subMetaText}>
                  Status: <span className={styles.statusHighlight}>{sub.status}</span>
                </p>
                {sub.currentPeriodEnd && (
                  <p className={styles.subMetaText}>
                    Renewal Date: {formatDate(sub.currentPeriodEnd)}
                  </p>
                )}
              </div>
              {sub.plan.name !== 'free' && (
                <Button onClick={handleCancelSub} variant="danger" size="sm">
                  Cancel Subscription
                </Button>
              )}
            </div>

            {/* Display plans if user is on Free plan to allow upgrading */}
            {sub.plan.name === 'free' && (
              <div className={styles.upgradeSection}>
                <h5 className={styles.upgradeTitle}>Upgrade to Premium</h5>
                <div className={styles.plansOptionsGrid}>
                  {plans
                    .filter((p) => p.name !== 'free')
                    .map((p) => (
                      <div key={p.id} className={styles.planMiniCard}>
                        <div>
                          <h6>{p.name.toUpperCase()}</h6>
                          <p className={styles.planMiniDesc}>${p.priceMonthly}/mo • {p.aiCredits} AI Tokens</p>
                        </div>
                        <Button 
                          onClick={() => handleCheckout(p.id)} 
                          variant="primary" 
                          size="sm"
                          isLoading={checkoutLoadingId === p.id}
                        >
                          Upgrade
                        </Button>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <p>No active subscription registered.</p>
        )}
      </Card>

      {/* Invoices table card */}
      <Card variant="bordered" title="Invoice Billing History" className={styles.invoicesCard}>
        {isSubLoading ? (
          <p>Loading invoice records...</p>
        ) : invoices.length === 0 ? (
          <p className={styles.emptyInvoices}>No invoice records found.</p>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Reference</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td>{formatDate(inv.createdAt)}</td>
                    <td>${(inv.amountCents / 100).toFixed(2)} {inv.currency.toUpperCase()}</td>
                    <td>
                      <span className={`${styles.statusBadge} ${styles[inv.status.toLowerCase()] || ''}`}>
                        {inv.status}
                      </span>
                    </td>
                    <td>
                      {inv.stripeInvoiceId ? (
                        <span className={styles.referenceText}>{inv.stripeInvoiceId}</span>
                      ) : (
                        '--'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
