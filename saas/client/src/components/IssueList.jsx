import React, { useState } from 'react';

const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

function severityBadge(severity) {
  const s = (severity || '').toLowerCase();
  let cls = 'badge-gray';
  if (s === 'critical' || s === 'high') cls = 'badge-red';
  else if (s === 'medium') cls = 'badge-amber';
  else if (s === 'low') cls = 'badge-green';

  return <span className={`badge ${cls}`}>{severity || 'Unknown'}</span>;
}

export default function IssueList({ issues = [] }) {
  const [filter, setFilter] = useState('all');

  const filtered = filter === 'all'
    ? issues
    : issues.filter((i) => (i.severity || '').toLowerCase() === filter);

  const sorted = [...filtered].sort(
    (a, b) =>
      (SEVERITY_ORDER[(a.severity || '').toLowerCase()] ?? 99) -
      (SEVERITY_ORDER[(b.severity || '').toLowerCase()] ?? 99)
  );

  const severities = [...new Set(issues.map((i) => (i.severity || '').toLowerCase()))].filter(Boolean);

  if (issues.length === 0) {
    return (
      <div className="section">
        <h3 className="section-title">Issues</h3>
        <div className="card">
          <p style={{ textAlign: 'center', color: 'var(--gray-600)', padding: '2rem 0' }}>
            No issues found. Run an audit to discover SEO issues.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="section">
      <h3 className="section-title">Issues ({issues.length})</h3>

      <div className="filter-bar">
        <label htmlFor="severity-filter">Filter by severity:</label>
        <select
          id="severity-filter"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All ({issues.length})</option>
          {severities.map((s) => (
            <option key={s} value={s}>
              {s.charAt(0).toUpperCase() + s.slice(1)} (
              {issues.filter((i) => (i.severity || '').toLowerCase() === s).length})
            </option>
          ))}
        </select>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Page</th>
                <th>Issue</th>
                <th>Severity</th>
                <th>Category</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((issue, idx) => (
                <tr key={issue.id || idx}>
                  <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {issue.page_url || issue.page || issue.url || '/'}
                  </td>
                  <td>{issue.title || issue.message || issue.issue || issue.description || 'No description'}</td>
                  <td>{severityBadge(issue.severity)}</td>
                  <td>
                    <span className="badge badge-gray">{issue.category || 'General'}</span>
                  </td>
                </tr>
              ))}
              {sorted.length === 0 && (
                <tr>
                  <td colSpan="4" style={{ textAlign: 'center', color: 'var(--gray-400)', padding: '1.5rem' }}>
                    No issues match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
