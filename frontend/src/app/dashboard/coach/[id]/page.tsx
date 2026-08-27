'use client';

import React, { useState, useEffect, use } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card } from '../../../../components/ui/card';
import { Button } from '../../../../components/ui/button';
import { ScoreDial } from '../../../../components/ui/score-dial';
import { Input } from '../../../../components/ui/input';
import { apiClient } from '../../../../services/api-client';
import {
  useVersionsQuery,
  useUploadVersionMutation,
} from '../../../../hooks/queries/useResumeQueries';
import {
  useAnalysisQuery,
  useTriggerAnalysisMutation,
  useMatchQuery,
  useTriggerMatchMutation,
} from '../../../../hooks/queries/useAIQueries';
import { formatDate } from '../../../../utils/date';
import styles from './workspace.module.css';

interface WorkspacePageProps {
  params: Promise<{ id: string }>;
}

export default function WorkspacePage({ params }: WorkspacePageProps) {
  const { id: resumeId } = use(params);

  // Core resume profile details
  const [resumeTitle, setResumeTitle] = useState('Loading...');
  const [activeVersion, setActiveVersion] = useState<any>(null);
  
  // Custom polling states
  const [triggeredAnalysisId, setTriggeredAnalysisId] = useState<string | null>(null);
  const [triggeredMatchId, setTriggeredMatchId] = useState<string | null>(null);

  // Matching input form fields
  const [jdTitle, setJdTitle] = useState('');
  const [jdCompany, setJdCompany] = useState('');
  const [jdText, setJdText] = useState('');

  // UI state
  const [activeTab, setActiveTab] = useState<'score' | 'suggestions' | 'matcher'>('score');
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Drag and drop event handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      const validTypes = [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ];
      const validExtensions = ['.pdf', '.docx'];
      const fileExtension = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();

      if (validTypes.includes(file.type) || validExtensions.includes(fileExtension)) {
        setUploadFile(file);
      } else {
        alert('Unsupported file format. Please upload a PDF or DOCX file.');
      }
    }
  };

  const handleDropZoneClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  // Queries & Mutations
  const { data: versions = [], refetch: refetchVersions } = useVersionsQuery(resumeId);
  const uploadVersionMutation = useUploadVersionMutation(resumeId);

  // Fetch resume details (title)
  const fetchResumeDetail = async () => {
    try {
      const response = await apiClient.get(`/resumes/${resumeId}`);
      if (response.data?.success) {
        setResumeTitle(response.data.data.title);
      }
    } catch (e) {
      console.error(e);
      setResumeTitle('Workspace Error');
    }
  };

  useEffect(() => {
    fetchResumeDetail();
  }, [resumeId]);

  // Sync active version when list loads or updates
  useEffect(() => {
    if (versions.length === 0) return;
    // If no active version, or active version no longer exists in the list, select the first
    const stillExists = versions.find((v) => v.id === activeVersion?.id);
    if (!stillExists) {
      setActiveVersion(versions[0]);
    }
  }, [versions]);

  // Query raw text for selected version
  const { data: activeVersionDetail } = useQuery({
    queryKey: ['version-detail', resumeId, activeVersion?.id],
    queryFn: async () => {
      if (!activeVersion) return null;
      const response = await apiClient.get(`/resumes/${resumeId}/versions/${activeVersion.id}`);
      return response.data?.data;
    },
    enabled: !!activeVersion,
  });

  // Query latest analysis ID dynamically
  const { data: analysesList = [] } = useQuery({
    queryKey: ['analyses-list', resumeId, activeVersion?.id],
    queryFn: async () => {
      if (!activeVersion) return [];
      const response = await apiClient.get(
        `/resumes/${resumeId}/versions/${activeVersion.id}/analyses`
      );
      return response.data?.data?.analyses || [];
    },
    enabled: !!activeVersion,
  });

  const latestAnalysisId = analysesList.length > 0 ? analysesList[0].id : null;
  const activeAnalysisId = triggeredAnalysisId || latestAnalysisId;

  // Poll analysis details using dynamic query refetch rules
  const { data: activeAnalysis } = useAnalysisQuery(activeAnalysisId);

  // Poll match details using dynamic query refetch rules
  const { data: activeMatch } = useMatchQuery(triggeredMatchId);

  // Initialize mutations
  const triggerAnalysisMutation = useTriggerAnalysisMutation(resumeId, activeVersion?.id || '');
  const triggerMatchMutation = useTriggerMatchMutation(activeVersion?.id || '');

  const handleSelectVersion = (versionId: string) => {
    const selected = versions.find((v) => v.id === versionId);
    if (selected) {
      setActiveVersion(selected);
      setTriggeredAnalysisId(null);
      setTriggeredMatchId(null);
      setActionError(null);
    }
  };

  // Upload handler
  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;

    setActionError(null);
    uploadVersionMutation.mutate(uploadFile, {
      onSuccess: () => {
        setUploadFile(null);
        setIsUploadOpen(false);
        setTriggeredAnalysisId(null);
        setTriggeredMatchId(null);
      },
      onError: (err: any) => {
        setActionError(err.message || 'Upload failed. Ensure document format is PDF or DOCX.');
      },
    });
  };

  // Run audit trigger
  const handleTriggerAnalysis = () => {
    if (!activeVersion || versions.length === 0) {
      setActionError('No resume document found. Please upload a version before running the audit.');
      return;
    }
    setActionError(null);
    
    triggerAnalysisMutation.mutate(undefined, {
      onSuccess: (data) => {
        setTriggeredAnalysisId(data.analysisId);
      },
      onError: (err: any) => {
        setActionError(err.message || 'Failed to trigger AI Analysis');
      },
    });
  };

  // Match trigger
  const handleTriggerMatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVersion || !jdText.trim()) return;

    setActionError(null);
    triggerMatchMutation.mutate(
      {
        title: jdTitle.trim() || 'Target Role',
        company: jdCompany.trim() || 'Unknown Company',
        rawText: jdText.trim(),
      },
      {
        onSuccess: (data) => {
          setTriggeredMatchId(data.matchId);
        },
        onError: (err: any) => {
          setActionError(err.message || 'Failed to trigger match scoring');
        },
      }
    );
  };

  return (
    <div className={styles.workspaceContainer}>
      {/* Top action header */}
      <header className={styles.workspaceHeader}>
        <div className={styles.workspaceTitleBlock}>
          <Link href="/dashboard" className={styles.backLink}>← Back</Link>
          <h2 className={styles.workspaceTitle}>{resumeTitle}</h2>
          <div className={styles.versionWrapper}>
            <label htmlFor="version-select" className={styles.versionLabel}>Version:</label>
            <select
              id="version-select"
              value={activeVersion?.id || ''}
              onChange={(e) => handleSelectVersion(e.target.value)}
              className={styles.versionSelect}
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                   v{v.versionNumber} ({formatDate(v.createdAt)})
                </option>
              ))}
            </select>
            <Button onClick={() => setIsUploadOpen(true)} variant="outline" size="sm" className={styles.addVerBtn}>
              + Upload Version
            </Button>
          </div>
        </div>
      </header>

      {actionError && (
        <div className={styles.alertError} role="alert">
          <p>{actionError}</p>
        </div>
      )}

      {/* Main split work columns */}
      <div className={styles.splitLayout}>
        {/* Left Column: Text parsed viewer */}
        <section className={styles.leftPane}>
          <Card variant="bordered" className={styles.viewerCard}>
            <div className={styles.viewerHeader}>
              <h3 className={styles.viewerTitle}>Extracted Resume Text</h3>
              {activeVersion && (
                <span className={styles.fileSizeText}>
                  File size: {Math.round(activeVersion.fileSize / 1024)} KB
                </span>
              )}
            </div>
            <div className={styles.viewerBody}>
              <pre className={styles.rawTextContainer}>
                {activeVersionDetail?.parsedText || 'Loading text content...'}
              </pre>
            </div>
          </Card>
        </section>

        {/* Right Column: AI Coach Dashboard panels */}
        <section className={styles.rightPane}>
          <Card variant="bordered" className={styles.coachingCard}>
            <div className={styles.tabHeader}>
              <button
                onClick={() => setActiveTab('score')}
                className={`${styles.tabBtn} ${activeTab === 'score' ? styles.tabBtnActive : ''}`}
              >
                AI Score
              </button>
              <button
                onClick={() => setActiveTab('suggestions')}
                className={`${styles.tabBtn} ${activeTab === 'suggestions' ? styles.tabBtnActive : ''}`}
              >
                Checklist
              </button>
              <button
                onClick={() => setActiveTab('matcher')}
                className={`${styles.tabBtn} ${activeTab === 'matcher' ? styles.tabBtnActive : ''}`}
              >
                JD Matcher
              </button>
            </div>

            <div className={styles.tabContent}>
              {/* Tab 1: AI Score Dial and matching skills list */}
              {activeTab === 'score' && (
                <div className={styles.scoreTab}>
                  {!activeAnalysis ? (
                    <div className={styles.triggerAnalysisState}>
                      <p className={styles.triggerText}>
                        No coaching scan has been completed for this version.
                      </p>
                      <Button
                        onClick={handleTriggerAnalysis}
                        variant="primary"
                        size="lg"
                        isLoading={triggerAnalysisMutation.isPending}
                      >
                        Run AI Analysis Audit
                      </Button>
                    </div>
                  ) : activeAnalysis.status === 'PENDING' || activeAnalysis.status === 'PROCESSING' ? (
                    <div className={styles.scanningState}>
                      <div className={styles.scanningPulse}></div>
                      <p className={styles.scanningText}>
                        AI Diagnostics active... status: {activeAnalysis.status}
                      </p>
                    </div>
                  ) : activeAnalysis.status === 'FAILED' ? (
                    <div className={styles.failedState}>
                      <p>Analysis failed: {activeAnalysis.errorMessage || 'Unknown error'}</p>
                      <Button onClick={handleTriggerAnalysis} variant="outline">Retry Audit</Button>
                    </div>
                  ) : (
                    <div className={styles.analysisResults}>
                      <div className={styles.overallScoreRow}>
                        <ScoreDial score={activeAnalysis.scoreOverall || 0} size="lg" />
                        <div>
                          <h4>Overall Resume Strength</h4>
                          <p className={styles.scoreDesc}>
                            This rating indicates your CV match strength based on standard industry guidelines.
                          </p>
                        </div>
                      </div>

                      <div className={styles.skillsListSection}>
                        <h4 className={styles.innerSectionTitle}>Identified Skills ({activeAnalysis.skillsFound.length})</h4>
                        <div className={styles.skillsContainer}>
                          {activeAnalysis.skillsFound.map((skill, idx) => (
                            <span key={idx} className={styles.skillBadge}>{skill}</span>
                          ))}
                        </div>
                      </div>

                      <div className={styles.gapsSection}>
                        <h4 className={styles.innerSectionTitle}>Identified Gaps ({activeAnalysis.gaps.length})</h4>
                        {activeAnalysis.gaps.length === 0 ? (
                          <p className={styles.noGapsText}>No gaps identified! Excellent profile structural coverage.</p>
                        ) : (
                          <ul className={styles.gapsList}>
                            {activeAnalysis.gaps.map((gap, idx) => (
                              <li key={idx} className={styles.gapItem}>
                                <span className={styles.gapWarningIcon}>⚠️</span>
                                {gap}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Action suggestions list */}
              {activeTab === 'suggestions' && (
                <div className={styles.suggestionsTab}>
                  {!activeAnalysis || activeAnalysis.status !== 'COMPLETED' ? (
                    <div className={styles.triggerAnalysisState}>
                      <p>Run the overall AI Audit scan first to generate suggestions.</p>
                      <Button
                        onClick={handleTriggerAnalysis}
                        variant="primary"
                        isLoading={triggerAnalysisMutation.isPending}
                      >
                        Analyze Version
                      </Button>
                    </div>
                  ) : !activeAnalysis.suggestions || activeAnalysis.suggestions.length === 0 ? (
                    <div className={styles.emptySuggestions}>
                      <p>No actionable changes found. Your resume formatting is optimized!</p>
                    </div>
                  ) : (
                    <div className={styles.suggestionsList}>
                      {activeAnalysis.suggestions.map((sug, idx) => (
                        <div key={idx} className={`${styles.suggestionCard} ${styles[sug.priority.toLowerCase()]}`}>
                          <div className={styles.sugHeader}>
                            <span className={styles.sugSection}>{sug.section}</span>
                            <span className={styles.priorityBadge}>{sug.priority} PRIORITY</span>
                          </div>
                          <p className={styles.sugText}>{sug.suggestion}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 3: JD Matching panel */}
              {activeTab === 'matcher' && (
                <div className={styles.matcherTab}>
                  <form onSubmit={handleTriggerMatch} className={styles.matcherForm}>
                    <div className={styles.formRow}>
                      <Input
                        label="Job Title"
                        placeholder="e.g. Senior Backend Engineer"
                        value={jdTitle}
                        onChange={(e) => setJdTitle(e.target.value)}
                        required
                        disabled={triggerMatchMutation.isPending}
                      />
                      <Input
                        label="Company (Optional)"
                        placeholder="e.g. Google"
                        value={jdCompany}
                        onChange={(e) => setJdCompany(e.target.value)}
                        disabled={triggerMatchMutation.isPending}
                      />
                    </div>
                    
                    <div className={styles.textAreaGroup}>
                      <label className={styles.textAreaLabel}>Paste Job Description</label>
                      <textarea
                        className={styles.textArea}
                        placeholder="Paste target job requirements details here..."
                        value={jdText}
                        onChange={(e) => setJdText(e.target.value)}
                        required
                        rows={6}
                        disabled={triggerMatchMutation.isPending}
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      isLoading={triggerMatchMutation.isPending}
                      disabled={!activeVersion}
                    >
                      Match Resume Version
                    </Button>
                  </form>

                  {/* Polling match output indicator */}
                  {activeMatch && (
                    <div className={styles.matchReportSection}>
                      {activeMatch.status === 'PENDING' || activeMatch.status === 'PROCESSING' ? (
                        <div className={styles.scanningState}>
                          <div className={styles.scanningPulse}></div>
                          <p>Calculating alignment metrics...</p>
                        </div>
                      ) : activeMatch.status === 'FAILED' ? (
                        <p className={styles.errorText}>Scoring calculation task failed.</p>
                      ) : (
                        <div className={styles.matchReport}>
                          <div className={styles.matchHeaderRow}>
                            <ScoreDial score={activeMatch.score || 0} size="md" />
                            <div>
                              <h4>Job Match Strength</h4>
                              <p className={styles.matchScoreSub}>
                                Based on keywords, experience compatibility, and structural fits.
                              </p>
                            </div>
                          </div>

                          {activeMatch.breakdown && (
                            <div className={styles.breakdownGrid}>
                              <div className={styles.breakdownItem}>
                                <span className={styles.breakLabel}>Hard Skills</span>
                                <span className={styles.breakVal}>{activeMatch.breakdown.skills}%</span>
                              </div>
                              <div className={styles.breakdownItem}>
                                <span className={styles.breakLabel}>Experience Fit</span>
                                <span className={styles.breakVal}>{activeMatch.breakdown.experience}%</span>
                              </div>
                              <div className={styles.breakdownItem}>
                                <span className={styles.breakLabel}>Keyword Weight</span>
                                <span className={styles.breakVal}>{activeMatch.breakdown.keywords}%</span>
                              </div>
                              <div className={styles.breakdownItem}>
                                <span className={styles.breakLabel}>ATS Formatting</span>
                                <span className={styles.breakVal}>{activeMatch.breakdown.formatting}%</span>
                              </div>
                            </div>
                          )}

                          {activeMatch.suggestions && activeMatch.suggestions.length > 0 && (
                            <div className={styles.matchSuggestionsSection}>
                              <h5 className={styles.innerSectionTitle}>Keyword Optimization Suggestions</h5>
                              <ul className={styles.matchSugList}>
                                {activeMatch.suggestions.map((sug, idx) => (
                                  <li key={idx} className={styles.matchSugItem}>
                                    <span className={styles.bulletRed}>•</span>
                                    {sug.text}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>
        </section>
      </div>

      {/* Upload modal window */}
      {isUploadOpen && (
        <div className={styles.modalOverlay}>
          <Card variant="bordered" className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Upload New Resume Version</h3>
              <button onClick={() => setIsUploadOpen(false)} className={styles.closeBtn} aria-label="Close modal">×</button>
            </div>
            
            <form onSubmit={handleUpload} className={styles.modalForm}>
              {uploadVersionMutation.isError && (
                <p className={styles.modalError}>
                  {uploadVersionMutation.error.message || 'Upload failed.'}
                </p>
              )}
              
              <div 
                className={`${styles.dropZoneContainer} ${isDragging ? styles.dragOver : ''}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={handleDropZoneClick}
              >
                <input
                  type="file"
                  id="version-file-upload"
                  ref={fileInputRef}
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      setUploadFile(e.target.files[0]!);
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className={styles.fileHiddenInput}
                  required
                />
                <div className={styles.dropZoneLabel}>
                  <div className={styles.dropIcon}>📂</div>
                  {uploadFile ? (
                    <span className={styles.fileNameHighlight}>{uploadFile.name}</span>
                  ) : (
                    <span>Drag and drop here, or click to choose file</span>
                  )}
                  <p className={styles.dropSub}>Supported formats: PDF / DOCX (Max 5MB)</p>
                </div>
              </div>

              <div className={styles.modalActions}>
                <Button type="button" variant="outline" onClick={() => setIsUploadOpen(false)} disabled={uploadVersionMutation.isPending}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" isLoading={uploadVersionMutation.isPending}>
                  Upload File
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
