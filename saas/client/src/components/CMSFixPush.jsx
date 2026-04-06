import React, { useState, useEffect } from 'react';
import { getCMSConnections, pushCMSFix, getCMSFixHistory, fetchCMSContent } from '../api';

const FIX_TYPE_LABELS = {
  seo_title: 'SEO Title',
  meta_description: 'Meta Description',
  content: 'Content',
  slug: 'URL Slug',
  title: 'Title',
  featured_image_alt: 'Image Alt Text',
  og_title: 'Open Graph Title',
  og_description: 'Open Graph Description',
};

function statusBadge(status) {
  const cls = status === 'applied' ? 'badge-green' : status === 'failed' ? 'badge-red' : 'badge-amber';
  return <span className={`badge ${cls}`}>{status}</span>;
}

export default function CMSFixPush({ siteId, issues = [], codeSuggestions = [] }) {
  const [connections, setConnections] = useState([]);
  const [fixHistory, setFixHistory] = useState([]);
  // Map: connId → Map<normalizedUrl, {id, type}> for resolving real CMS post/page IDs
  const [cmsContentMaps, setCmsContentMaps] = useState({});
  const [loading, setLoading] = useState(true);
  const [pushing, setPushing] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    loadData();
  }, [siteId]);

  async function loadData() {
    try {
      const [connData, historyData] = await Promise.all([
        getCMSConnections(siteId),
        getCMSFixHistory(siteId).catch(() => ({ fixes: [] })),
      ]);
      const conns = connData.connections || [];
      setConnections(conns);
      setFixHistory(historyData.fixes || []);

      // Fetch CMS content for each connection to build URL → {id, type} lookup maps.
      // This lets us resolve real WordPress post/page IDs from page URLs at push time.
      const maps = {};
      await Promise.all(
        conns.map(async conn => {
          try {
            const data = await fetchCMSContent(conn.id);
            const urlMap = new Map();
            for (const item of data.content || []) {
              if (item.url) {
                // Normalize: strip trailing slash, lowercase
                const key = item.url.replace(/\/+$/, '').toLowerCase();
                urlMap.set(key, { id: String(item.id), type: item.type });
              }
            }
            maps[conn.id] = urlMap;
          } catch {
            maps[conn.id] = new Map();
          }
        })
      );
      setCmsContentMaps(maps);
    } catch (err) {
      // Ignore — CMS might not be connected
    } finally {
      setLoading(false);
    }
  }

  async function handlePushFix(connId, fix, idx) {
    // Resolve the real CMS post/page ID from the URL map
    let resolvedFix = { ...fix };
    const urlMap = cmsContentMaps[connId];
    if (urlMap && fix.target_url) {
      const key = fix.target_url.replace(/\/+$/, '').toLowerCase();
      const entry = urlMap.get(key);
      if (entry) {
        resolvedFix.target_id = entry.id;
        resolvedFix.target_type = entry.type; // 'post' or 'page'
      }
    }

    const fixKey = `${connId}-${idx}`;
    setPushing(fixKey);
    setError('');
    setSuccess('');

    try {
      const result = await pushCMSFix(connId, resolvedFix);
      if (result.success) {
        setSuccess(result.message || 'Fix applied successfully!');
      } else {
        setError(result.message || 'Fix failed to apply.');
      }
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setPushing(null);
    }
  }

  if (loading || connections.length === 0) return null;

  // Build pushable fixes from issues
  const pushableFixes = issues
    .filter(issue => issue.fix_type && issue.fix_value && issue.auto_fixable)
    .map(issue => ({
      fix_type: issue.fix_type,
      // target_id will be resolved at push time via the CMS content URL map
      target_id: null,
      target_type: 'post', // default; overridden by URL map lookup at push time
      target_url: issue.page_url || issue.url || '',
      old_value: issue.description || '',
      new_value: issue.fix_value,
      title: issue.title,
      category: issue.category,
      severity: issue.severity,
    }));

  // Also build pushable fixes from code suggestions that map to CMS operations
  const suggestionFixes = codeSuggestions
    .filter(s => ['meta_tags', 'content', 'images'].includes(s.category))
    .map(s => ({
      fix_type: s.category === 'meta_tags' ? 'meta_description' : s.category === 'images' ? 'featured_image_alt' : 'content',
      target_url: s.page_url || '',
      old_value: '',
      new_value: s.code || '',
      title: s.title,
      category: s.category,
      priority: s.priority,
    }));

  const allFixes = [...pushableFixes, ...suggestionFixes];

  return (
    <div className="section">
      <div className="cms-fix-header">
        <h3 className="section-title" style={{ margin: 0 }}>
          Push Fixes to CMS ({allFixes.length})
        </h3>
        {fixHistory.length > 0 && (
          <button
            className="btn btn-sm btn-secondary"
            onClick={() => setShowHistory(!showHistory)}
          >
            {showHistory ? 'Hide History' : `Fix History (${fixHistory.length})`}
          </button>
        )}
      </div>
      <p className="section-subtitle">
        Apply SEO fixes directly to your CMS via API — no manual copy-paste needed.
      </p>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Fix History */}
      {showHistory && fixHistory.length > 0 && (
        <div className="card cms-fix-history" style={{ marginBottom: '1.25rem' }}>
          <h4 style={{ marginBottom: '0.75rem' }}>Recent Fix History</h4>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Target</th>
                  <th>Status</th>
                  <th>Platform</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {fixHistory.slice(0, 20).map(fix => (
                  <tr key={fix.id}>
                    <td>{FIX_TYPE_LABELS[fix.fix_type] || fix.fix_type}</td>
                    <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {fix.target_url || fix.target_id || '-'}
                    </td>
                    <td>{statusBadge(fix.status)}</td>
                    <td><span className="badge badge-gray">{fix.platform}</span></td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--gray-400)' }}>
                      {fix.applied_at
                        ? new Date(fix.applied_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                        : 'Pending'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pushable Fixes */}
      {allFixes.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--gray-600)' }}>
          No auto-fixable issues found. Run an audit to discover pushable fixes.
        </div>
      ) : (
        <div className="cms-fix-list">
          {allFixes.map((fix, idx) => {
            const fixKey = `fix-${idx}`;
            return (
              <div key={fixKey} className="card cms-fix-card">
                <div className="cms-fix-card-main">
                  <div className="cms-fix-card-info">
                    <div className="cms-fix-card-title">{fix.title || fix.fix_type}</div>
                    <div className="cms-fix-card-meta">
                      <span className={`badge ${
                        fix.severity === 'critical' ? 'badge-red' :
                        fix.severity === 'warning' || fix.severity === 'high' ? 'badge-amber' :
                        fix.priority === 'critical' || fix.priority === 'high' ? 'badge-red' :
                        'badge-gray'
                      }`}>
                        {fix.severity || fix.priority || 'medium'}
                      </span>
                      <span className="badge badge-gray">
                        {FIX_TYPE_LABELS[fix.fix_type] || fix.fix_type}
                      </span>
                      {fix.target_url && (
                        <span style={{ fontSize: '0.8rem', color: 'var(--gray-400)' }}>
                          {fix.target_url}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="cms-fix-card-actions">
                    {connections.map(conn => {
                      const pushingKey = `${conn.id}-${idx}`;
                      return (
                        <button
                          key={conn.id}
                          className="btn btn-sm btn-primary"
                          disabled={pushing === pushingKey}
                          onClick={() => handlePushFix(conn.id, fix, idx)}
                          title={`Push to ${conn.platform}`}
                        >
                          {pushing === pushingKey ? (
                            <span className="spinner" />
                          ) : (
                            <>
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="9 11 12 14 22 4" />
                                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                              </svg>
                              Push to {conn.platform.charAt(0).toUpperCase() + conn.platform.slice(1)}
                            </>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {fix.new_value && (
                  <div className="cms-fix-preview">
                    <div className="cms-fix-preview-label">New value:</div>
                    <code className="cms-fix-preview-value">{fix.new_value.length > 200 ? fix.new_value.slice(0, 200) + '...' : fix.new_value}</code>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
