'use client';

import React, { useState } from 'react';
import { Card } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import {
  useJobsQuery,
  useCreateJobMutation,
  useDeleteJobMutation,
} from '../../../hooks/queries/useJobQueries';
import styles from './jobs.module.css';
import { formatDate } from '../../../utils/date';

export default function JobsPage() {
  const [showCreateModal, setShowCreateModal] = useState(false);
  
  // Form fields
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [rawText, setRawText] = useState('');
  const [error, setError] = useState<string | null>(null);

  // React Queries & Mutations
  const { data: jobs = [], isLoading } = useJobsQuery();
  const createMutation = useCreateJobMutation();
  const deleteMutation = useDeleteJobMutation();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !rawText.trim()) return;

    setError(null);
    createMutation.mutate(
      {
        title: title.trim(),
        company: company.trim() || undefined,
        rawText: rawText.trim(),
      },
      {
        onSuccess: () => {
          setTitle('');
          setCompany('');
          setRawText('');
          setShowCreateModal(false);
        },
        onError: (err: any) => {
          setError(err.message || 'Failed to save job requirements');
        },
      }
    );
  };

  const handleDelete = (id: string) => {
    if (!confirm('Are you sure you want to delete this job description?')) {
      return;
    }

    deleteMutation.mutate(id, {
      onError: (err) => {
        console.error(err);
        alert('Failed to delete job description');
      },
    });
  };

  return (
    <div className={styles.container}>
      <div className={styles.headerRow}>
        <div>
          <h2 className={styles.sectionTitle}>Saved Job Requirements</h2>
          <p className={styles.sectionDesc}>Paste and save job postings to run comparative matching scans later.</p>
        </div>
        <Button onClick={() => setShowCreateModal(true)} variant="primary">
          + Add Job Target
        </Button>
      </div>

      {isLoading ? (
        <div className={styles.grid}>
          {[1, 2].map((n) => (
            <Card key={n} className={styles.skeletonCard}>
              <div className={styles.skeletonPulse} style={{ height: '20px', width: '50%', marginBottom: '10px' }}></div>
              <div className={styles.skeletonPulse} style={{ height: '14px', width: '30%', marginBottom: '20px' }}></div>
              <div className={styles.skeletonPulse} style={{ height: '32px', width: '100%' }}></div>
            </Card>
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}>🎯</div>
          <h3>No job targets saved</h3>
          <p className={styles.emptyDesc}>
            Save job postings to compare them against different versions of your resume.
          </p>
          <Button onClick={() => setShowCreateModal(true)} variant="primary">
            Save First Job Description
          </Button>
        </div>
      ) : (
        <div className={styles.grid}>
          {jobs.map((job) => (
            <Card key={job.id} variant="bordered" className={styles.jobCard}>
              <div className={styles.jobInfo}>
                <h3 className={styles.jobTitle}>{job.title}</h3>
                <p className={styles.jobCompany}>{job.company || 'Unknown Company'}</p>
                <p className={styles.jobDate}>Added {formatDate(job.createdAt)}</p>
                
                {job.parsedSkills?.length > 0 && (
                  <div className={styles.skillsPreview}>
                    {job.parsedSkills.slice(0, 3).map((skill, idx) => (
                      <span key={idx} className={styles.skillTag}>{skill}</span>
                    ))}
                    {job.parsedSkills.length > 3 && (
                      <span className={styles.skillMore}>+{job.parsedSkills.length - 3} more</span>
                    )}
                  </div>
                )}
              </div>

              <div className={styles.jobActions}>
                <Button 
                  onClick={() => handleDelete(job.id)} 
                  variant="outline" 
                  size="sm"
                  className={styles.deleteBtn}
                  disabled={deleteMutation.isPending}
                >
                  Delete Target
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add Job Target Modal overlay */}
      {showCreateModal && (
        <div className={styles.modalOverlay}>
          <Card variant="bordered" className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Save Job Description</h3>
              <button onClick={() => setShowCreateModal(false)} className={styles.closeBtn} aria-label="Close modal">×</button>
            </div>

            <form onSubmit={handleCreate} className={styles.modalForm}>
              {error && <p className={styles.modalError}>{error}</p>}
              
              <div className={styles.formRow}>
                <Input
                  label="Job Title"
                  placeholder="e.g. Senior Frontend Architect"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  disabled={createMutation.isPending}
                />
                <Input
                  label="Company Name"
                  placeholder="e.g. Acme Corp"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  disabled={createMutation.isPending}
                />
              </div>

              <div className={styles.textAreaGroup}>
                <label className={styles.textAreaLabel}>Job Posting Details / Copy</label>
                <textarea
                  className={styles.textArea}
                  placeholder="Paste the full job posting requirements here..."
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  required
                  rows={8}
                  disabled={createMutation.isPending}
                />
              </div>

              <div className={styles.modalActions}>
                <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)} disabled={createMutation.isPending}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" isLoading={createMutation.isPending}>
                  Save Job Target
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
