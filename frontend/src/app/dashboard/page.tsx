'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { ScoreDial } from '../../components/ui/score-dial';
import { apiClient } from '../../services/api-client';
import {
  useResumesQuery,
  useCreateResumeMutation,
  useDeleteResumeMutation,
  Resume,
} from '../../hooks/queries/useResumeQueries';
import styles from './dashboard.module.css';

// Encapsulated Card Component that fetches its own latest analysis score in parallel
const ResumeCard: React.FC<{
  resume: Resume;
  onDelete: (id: string, e: React.MouseEvent) => void;
}> = ({ resume, onDelete }) => {
  const latestVersion = resume.latestVersion;

  const { data: analyses } = useQuery({
    queryKey: ['analyses-summary', resume.id, latestVersion?.versionNumber],
    queryFn: async () => {
      if (!latestVersion) return null;
      const response = await apiClient.get(
        `/resumes/${resume.id}/versions/${latestVersion.versionNumber}/analyses`
      );
      return response.data?.data?.analyses || [];
    },
    enabled: !!latestVersion,
    staleTime: 5 * 60 * 1000, // Cache score summaries
  });

  const scoreOverall = analyses && analyses.length > 0 ? analyses[0].scoreOverall : undefined;

  return (
    <Link href={`/dashboard/coach/${resume.id}`} className={styles.cardLink}>
      <Card variant="hoverable" className={styles.resumeCard}>
        <div className={styles.resumeCardHeader}>
          <div>
            <h3 className={styles.resumeCardTitle}>{resume.title}</h3>
            <p className={styles.resumeCardMeta}>
              {resume.versionCount} {resume.versionCount === 1 ? 'version' : 'versions'} uploaded
            </p>
          </div>
          {scoreOverall !== undefined && scoreOverall !== null ? (
            <ScoreDial score={scoreOverall} size="sm" />
          ) : (
            <div className={styles.scorePlaceholder} title="No analysis completed yet">--</div>
          )}
        </div>

        <div className={styles.resumeCardFooter}>
          <span className={styles.createdAtText}>
            Created {new Date(resume.createdAt).toLocaleDateString()}
          </span>
          <button
            onClick={(e) => onDelete(resume.id, e)}
            className={styles.deleteCardBtn}
            aria-label="Delete resume"
          >
            🗑️
          </button>
        </div>
      </Card>
    </Link>
  );
};

export default function DashboardPage() {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  // TanStack Queries & Mutations
  const { data: resumes = [], isLoading } = useResumesQuery();
  const createMutation = useCreateResumeMutation();
  const deleteMutation = useDeleteResumeMutation();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    setError(null);
    createMutation.mutate(newTitle.trim(), {
      onSuccess: () => {
        setNewTitle('');
        setShowCreateModal(false);
      },
      onError: (err: any) => {
        setError(err.message || 'Failed to create resume profile');
      },
    });
  };

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!confirm('Are you sure you want to delete this resume? This will delete all versions and analyses permanently.')) {
      return;
    }

    deleteMutation.mutate(id, {
      onError: (err) => {
        console.error('Delete mutation failed:', err);
        alert('Failed to delete resume');
      },
    });
  };

  return (
    <div className={styles.workspace}>
      <div className={styles.workspaceHeaderRow}>
        <div>
          <h2 className={styles.sectionHeading}>My Resumes</h2>
          <p className={styles.sectionDesc}>Create a profile and upload versions to start coaching checks.</p>
        </div>
        <Button onClick={() => setShowCreateModal(true)} variant="primary">
          + Create New Resume
        </Button>
      </div>

      {isLoading ? (
        <div className={styles.grid}>
          {[1, 2, 3].map((n) => (
            <Card key={n} className={styles.skeletonCard}>
              <div className={styles.skeletonPulse} style={{ height: '24px', width: '60%', marginBottom: '12px' }}></div>
              <div className={styles.skeletonPulse} style={{ height: '14px', width: '40%', marginBottom: '24px' }}></div>
              <div className={styles.skeletonPulse} style={{ height: '40px', width: '100%' }}></div>
            </Card>
          ))}
        </div>
      ) : resumes.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyStateIcon}>📂</div>
          <h3 className={styles.emptyStateTitle}>No resumes found</h3>
          <p className={styles.emptyStateDesc}>
            Create your first resume profile and upload a PDF or DOCX draft to get started.
          </p>
          <Button onClick={() => setShowCreateModal(true)} variant="primary">
            Create First Resume
          </Button>
        </div>
      ) : (
        <div className={styles.grid}>
          {resumes.map((resume) => (
            <ResumeCard key={resume.id} resume={resume} onDelete={handleDelete} />
          ))}
        </div>
      )}

      {/* Create Modal overlay */}
      {showCreateModal && (
        <div className={styles.modalOverlay}>
          <Card variant="bordered" className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>New Resume Profile</h3>
              <button onClick={() => setShowCreateModal(false)} className={styles.closeBtn} aria-label="Close modal">×</button>
            </div>
            
            <form onSubmit={handleCreate} className={styles.modalForm}>
              {error && <p className={styles.modalError}>{error}</p>}
              <Input
                label="Resume Title / Name"
                placeholder="e.g. CV_Senior_Software_Engineer"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                required
                disabled={createMutation.isPending}
                autoFocus
              />
              <div className={styles.modalActions}>
                <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)} disabled={createMutation.isPending}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" isLoading={createMutation.isPending}>
                  Create Profile
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
