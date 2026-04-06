import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getSite, runAudit, getAudits, deleteSite } from '../api';
import ScoreRing from '../components/ScoreRing';
import IssueList from '../components/IssueList';
import CodeSuggestions from '../components/CodeSuggestions';
import AuditHistory from '../components/AuditHistory';
import CMSConnect from '../components/CMSConnect';
import CMSFixPush from '../components/CMSFixPush';

export default function SiteDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [site, setSite] = useState(null);
  const [audits, setAudits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [auditLoading, setAuditLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [siteData, auditsData] = await Promise.all([
        getSite(id),
        getAudits(id).catch(() => []),
      ]);
      setSite(siteData.site || siteData);
      const auditsList = Array.isArray(auditsData) ? auditsData : auditsData.audits || [];
      setAudits(auditsList);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleRunAudit() {
    setAuditLoading(true);
    setError('');
    setSuccess('');
    try {
      await runAudit(id);
      setSuccess('Audit started successfully! Results will appear shortly.');
      // Reload data after a brief pause to give the server time to process
      setTimeout(() => {
        loadData();
        setSuccess('');
      }, 3000);
    } catch (err) {
      setError(err.message);
    } finally {
      setAuditLoading(false);
    }
  }

  async function handleDelete() {
    setDeleteLoading(true);
    try {
      await deleteSite(id);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
      setShowConfirm(false);
    } finally {
      setDeleteLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="loading-center">
        <div className="spinner spinner-lg" />
      </div>
    );
  }

  if (!site) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
        <h3>Site not found</h3>
        <p style={{ color: 'var(--gray-600)', marginTop: '0.5rem' }}>
          This site may have been deleted or you may not have access.
        </p>
        <button className="btn btn-primary" style={{ marginTop: '1rem' }} onClick={() => navigate('/dashboard')}>
          Back to Dashboard
        </button>
      </div>
    );
  }

  const latestAudit = audits.length > 0 ? audits[0] : null;
  const score = latestAudit?.score ?? site.lastScore ?? site.score ?? 0;
  const issues = latestAudit?.issues || site.issues || [];
  const codeSuggestions = latestAudit?.code_suggestions || [];

  return (
    <div>
      {/* Header */}
      <div className="detail-header">
        <div className="detail-header-left">
          <h1 className="page-title">{site.name}</h1>
          <div className="detail-url">
            <a href={site.url} target="_blank" rel="noopener noreferrer">
              {site.url}
            </a>
          </div>
        </div>
        <div className="detail-header-right">
          <button
            className="btn btn-primary"
            onClick={handleRunAudit}
            disabled={auditLoading}
          >
            {auditLoading ? (
              <>
                <span className="spinner" />
                Running Audit...
              </>
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="23 4 23 10 17 10" />
                  <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                </svg>
                Run Audit
              </>
            )}
          </button>
          <button className="btn btn-secondary" onClick={() => navigate('/dashboard')}>
            Back
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Score + Summary Grid */}
      <div className="detail-grid">
        <div className="card detail-score-card">
          <ScoreRing score={score} size={160} strokeWidth={12} />
          <span className="detail-score-label">SEO Score</span>
        </div>
        <div className="card detail-summary">
          <h3>Summary</h3>
          {latestAudit?.summary ? (
            <p>{latestAudit.summary}</p>
          ) : (
            <p>
              {score > 0
                ? `Your site scored ${score}/100. ${
                    score >= 70
                      ? 'Good job! There are still some optimizations you can make.'
                      : score >= 50
                      ? 'Your site needs some work. Review the issues below to improve your score.'
                      : 'Your site needs significant improvements. Address the critical issues below.'
                  }`
                : 'No audit data available yet. Click "Run Audit" to analyze your site.'}
            </p>
          )}
          {issues.length > 0 && (
            <div style={{ marginTop: '1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              {['critical', 'high', 'medium', 'low'].map((sev) => {
                const count = issues.filter(
                  (i) => (i.severity || '').toLowerCase() === sev
                ).length;
                if (count === 0) return null;
                const cls =
                  sev === 'critical' || sev === 'high'
                    ? 'badge-red'
                    : sev === 'medium'
                    ? 'badge-amber'
                    : 'badge-green';
                return (
                  <span key={sev} className={`badge ${cls}`}>
                    {count} {sev}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Issues */}
      <IssueList issues={issues} />

      {/* Code Suggestions */}
      <CodeSuggestions suggestions={codeSuggestions} />

      {/* CMS Integration */}
      <CMSConnect siteId={id} onConnectionChange={loadData} />

      {/* Push Fixes to CMS */}
      <CMSFixPush siteId={id} issues={issues} codeSuggestions={codeSuggestions} />

      {/* Audit History */}
      <AuditHistory audits={audits} />

      {/* Danger Zone */}
      <div className="danger-zone">
        <h3>Danger Zone</h3>
        <p>
          Permanently delete this site and all its audit data. This action cannot be undone.
        </p>
        <button className="btn btn-danger btn-sm" onClick={() => setShowConfirm(true)}>
          Delete Site
        </button>
      </div>

      {/* Confirm Dialog */}
      {showConfirm && (
        <div className="confirm-overlay" onClick={() => setShowConfirm(false)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <h3>Delete Site?</h3>
            <p>
              Are you sure you want to delete <strong>{site.name}</strong>? All audit
              history and data will be permanently removed.
            </p>
            <div className="confirm-actions">
              <button
                className="btn btn-secondary"
                onClick={() => setShowConfirm(false)}
                disabled={deleteLoading}
              >
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={handleDelete}
                disabled={deleteLoading}
              >
                {deleteLoading ? <span className="spinner" /> : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
