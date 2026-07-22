'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '../../context/auth-context';
import { useDashboardStatsQuery } from '../../hooks/queries/useDashboardQueries';
import styles from './dashboard.module.css';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  
  // Use React Query for stats and caching
  const { data: stats, isLoading: isStatsLoading } = useDashboardStatsQuery();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/auth/login');
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading || !isAuthenticated) {
    return (
      <div className={styles.loadingOverlay}>
        <div className={styles.spinner}></div>
        <p className={styles.loadingText}>Authenticating session...</p>
      </div>
    );
  }

  const navItems = [
    { label: 'Resumes Overview', href: '/dashboard', icon: '📄' },
    { label: 'Job Descriptions', href: '/dashboard/jobs', icon: '🎯' },
    { label: 'Account & Billing', href: '/dashboard/settings', icon: '⚙️' },
  ];

  return (
    <div className={styles.layoutContainer}>
      {/* Sidebar Navigation */}
      <aside className={styles.sidebar}>
        <div className={styles.sidebarHeader}>
          <span className={styles.logoIcon}>⚡</span>
          <span className={styles.logoText}>ResumeCoach<span className={styles.logoHighlight}>.AI</span></span>
        </div>

        <nav className={styles.sidebarNav}>
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link 
                key={item.href} 
                href={item.href}
                className={`${styles.navItem} ${isActive ? styles.navItemActive : ''}`}
              >
                <span className={styles.navIcon}>{item.icon}</span>
                <span className={styles.navLabel}>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.userProfileMini}>
            <div className={styles.avatar}>
              {user?.profile?.fullName?.charAt(0) || user?.email?.charAt(0) || '?'}
            </div>
            <div className={styles.userInfo}>
              <p className={styles.userFullName}>{user?.profile?.fullName || 'Job Seeker'}</p>
              <p className={styles.userPlan}>{stats?.subscription.plan.toUpperCase() || 'FREE'} PLAN</p>
            </div>
          </div>
          <button onClick={logout} className={styles.logoutBtn}>
            <span className={styles.navIcon}>🚪</span> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Workspace Frame */}
      <div className={styles.mainWrapper}>
        {/* Top Header stats banner */}
        <header className={styles.topHeader}>
          <div className={styles.headerTitleArea}>
            <h1 className={styles.headerTitle}>Welcome, {user?.profile?.fullName || 'User'}</h1>
            <p className={styles.headerSubtitle}>Here is an overview of your optimization metrics.</p>
          </div>

          <div className={styles.statsBanner}>
            <div className={styles.statPill}>
              <span className={styles.statLabel}>Documents</span>
              <span className={styles.statValue}>
                {isStatsLoading ? '...' : stats?.resumes.total ?? 0}
              </span>
            </div>

            <div className={styles.statPill}>
              <span className={styles.statLabel}>Average Score</span>
              <span className={styles.statValue}>
                {isStatsLoading ? '...' : stats?.latestAnalysis?.scoreOverall ? `${stats.latestAnalysis.scoreOverall}%` : '--'}
              </span>
            </div>

            <div className={styles.statPill}>
              <span className={styles.statLabel}>Token Credits</span>
              <span className={styles.statValue}>
                {isStatsLoading ? '...' : stats?.credits.remaining === -1 ? '∞' : `${stats?.credits.remaining} left`}
              </span>
            </div>
          </div>
        </header>

        {/* Dashboard Pages Content */}
        <main className={styles.mainContent}>{children}</main>
      </div>
    </div>
  );
}
