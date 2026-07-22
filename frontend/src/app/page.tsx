'use client';

import React from 'react';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { ScoreDial } from '../components/ui/score-dial';
import styles from './landing.module.css';

export default function LandingPage() {
  return (
    <div className={styles.landingContainer}>
      {/* Header Navigation */}
      <header className={styles.header}>
        <div className={styles.navContainer}>
          <div className={styles.logo}>
            <span className={styles.logoIcon}>⚡</span>
            <span className={styles.logoText}>ResumeCoach<span className={styles.logoHighlight}>.AI</span></span>
          </div>
          <nav className={styles.navLinks}>
            <a href="#features" className={styles.navLink}>Features</a>
            <a href="#pricing" className={styles.navLink}>Pricing</a>
          </nav>
          <div className={styles.navActions}>
            <Button variant="ghost" href="/auth/login">
              Sign In
            </Button>
            <Button variant="primary" href="/auth/signup">
              Get Started
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className={styles.heroSection}>
        <div className={styles.heroContent}>
          <div className={styles.tagline}>
            <span className={styles.taglineDot}></span>
            Asynchronous AI Coaching Engine
          </div>
          <h1 className={styles.heroTitle}>
            Land Your Dream Interview, <br />
            <span className="text-gradient">Guided By Elite AI</span>
          </h1>
          <p className={styles.heroSubtitle}>
            Stop sending resumes into the black hole. Get instant parsing, structural alignment, and keyword matching for Applicant Tracking Systems (ATS) in seconds.
          </p>
          <div className={styles.heroCtas}>
            <Button variant="primary" size="lg" href="/auth/signup">
              Optimize Your Resume Now
            </Button>
            <Button variant="outline" size="lg" href="#pricing">
              View Pricing
            </Button>
          </div>
        </div>

        {/* Visual Showcase Panel */}
        <div className={styles.showcaseWrapper}>
          <Card variant="glass" className={styles.showcaseCard}>
            <div className={styles.showcaseHeader}>
              <div className={styles.showcaseDocInfo}>
                <span className={styles.docIcon}>📄</span>
                <div>
                  <h4 className={styles.docTitle}>Resume_Senior_SWE.pdf</h4>
                  <p className={styles.docVersion}>Version 3 (Parsed)</p>
                </div>
              </div>
              <ScoreDial score={84} size="md" />
            </div>

            <div className={styles.showcaseGaps}>
              <h5 className={styles.sectionHeading}>Identified Gaps</h5>
              <ul className={styles.showcaseList}>
                <li className={styles.showcaseItem}>
                  <span className={styles.bulletRed}>•</span>
                  Missing quantified impact metrics under "Led migration project"
                </li>
                <li className={styles.showcaseItem}>
                  <span className={styles.bulletRed}>•</span>
                  Lack of Kubernetes/Docker keywords for Senior Infrastructure match
                </li>
              </ul>
            </div>

            <div className={styles.showcaseSkills}>
              <h5 className={styles.sectionHeading}>Matched Skills</h5>
              <div className={styles.skillsContainer}>
                <span className={styles.skillTag}>React</span>
                <span className={styles.skillTag}>TypeScript</span>
                <span className={styles.skillTag}>Node.js</span>
                <span className={styles.skillTag}>PostgreSQL</span>
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className={styles.featuresSection}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Engineered for ATS Compliance</h2>
          <p className={styles.sectionSubtitle}>Everything you need to beat the filters and make a lasting impression.</p>
        </div>

        <div className={styles.featuresGrid}>
          <Card variant="bordered" className={styles.featureCard}>
            <div className={styles.featureIcon}>📂</div>
            <h3 className={styles.featureTitle}>Multi-Version Control</h3>
            <p className={styles.featureDescription}>
              Upload multiple drafts of your resume (PDF or DOCX), and manage changes across iterations as you update your accomplishments.
            </p>
          </Card>

          <Card variant="bordered" className={styles.featureCard}>
            <div className={styles.featureIcon}>🤖</div>
            <h3 className={styles.featureTitle}>Deep AI Diagnostics</h3>
            <p className={styles.featureDescription}>
              Trigger asynchronous OpenAI workers to scan formatting, identify hard/soft skills, highlight critical gaps, and output priority recommendations.
            </p>
          </Card>

          <Card variant="bordered" className={styles.featureCard}>
            <div className={styles.featureIcon}>🎯</div>
            <h3 className={styles.featureTitle}>Job Matching Scans</h3>
            <p className={styles.featureDescription}>
              Paste target job descriptions to run comparisons on experience levels, keywords, formatting, and required skills in real-time.
            </p>
          </Card>
        </div>
      </section>

      {/* Pricing Matrix */}
      <section id="pricing" className={styles.pricingSection}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Simple, Transparent Pricing</h2>
          <p className={styles.sectionSubtitle}>Get started for free or unlock unlimited AI matching scans.</p>
        </div>

        <div className={styles.pricingGrid}>
          <Card variant="bordered" className={styles.pricingCard}>
            <h4 className={styles.priceName}>Free Plan</h4>
            <div className={styles.priceContainer}>
              <span className={styles.priceVal}>$0</span>
              <span className={styles.pricePeriod}>/ forever</span>
            </div>
            <p className={styles.priceDesc}>Ideal for getting a quick health-check on your resume layout.</p>
            <ul className={styles.priceBenefits}>
              <li>✓ Upload 1 Resume</li>
              <li>✓ Basic Layout Diagnostic</li>
              <li>✓ 3 Job Description Matches</li>
              <li>✓ 5 AI Analysis Tokens</li>
            </ul>
            <Button href="/auth/signup" variant="outline" className={`${styles.priceCta} ${styles.wFull}`}>
              Sign Up Free
            </Button>
          </Card>

          <Card variant="bordered" className={`${styles.pricingCard} ${styles.proCard}`}>
            <div className={styles.popBadge}>RECOMMENDED</div>
            <h4 className={styles.priceName}>Pro Plan</h4>
            <div className={styles.priceContainer}>
              <span className={styles.priceVal}>$19</span>
              <span className={styles.pricePeriod}>/ month</span>
            </div>
            <p className={styles.priceDesc}>For active job seekers applying to multiple companies.</p>
            <ul className={styles.priceBenefits}>
              <li>✓ Unlimited Resume Uploads</li>
              <li>✓ Full AI Suggestion Audits</li>
              <li>✓ Unlimited Job Matching Scans</li>
              <li>✓ 50 AI Tokens / month</li>
              <li>✓ Stripe Invoice History</li>
            </ul>
            <Button href="/auth/signup" variant="primary" className={`${styles.priceCta} ${styles.wFull}`}>
              Upgrade to Pro
            </Button>
          </Card>
        </div>
      </section>

      {/* Footer */}
      <footer className={styles.footer}>
        <p className={styles.footerText}>&copy; 2026 ResumeCoach.AI. All rights reserved. Powered by advanced AI parsing.</p>
      </footer>
    </div>
  );
}
