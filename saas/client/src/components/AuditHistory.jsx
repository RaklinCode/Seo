import React, { useState } from 'react';

function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function scoreColor(score) {
  if (score == null) return 'var(--gray-400)';
  if (score < 50) return 'var(--red)';
  if (score < 70) return 'var(--amber)';
  return 'var(--primary)';
}

export default function AuditHistory({ audits = [] }) {
  const [expandedId, setExpandedId] = useState(null);

  function toggleRow(id) {
    setExpandedId(expandedId === id ? null : id);
  }

  if (audits.length === 0) {
    return (
      <div className="section">
        <h3 className="section-title">Audit History</h3>
        <div className="card">
          <p style={{ textAlign: 'center', color: 'var(--gray-600)', padding: '2rem 0' }}>
            No audits yet. Run your first audit to see results here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="section">
      <h3 className="section-title">Audit History ({audits.length})</h3>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th style={{ width: '40px' }}></th>
                <th>Date</th>
                <th>Score</th>
                <th>Issues Found</th>
              </tr>
            </thead>
            <tbody>
              {audits.map((audit) => {
                const id = audit.id || audit._id;
                const isExpanded = expandedId === id;

                return (
                  <React.Fragment key={id}>
                    <tr
                      className="expandable"
                      onClick={() => toggleRow(id)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--gray-400)' }}>
                        {isExpanded ? '\u25BC' : '\u25B6'}
                      </td>
                      <td>{formatDate(audit.createdAt || audit.date)}</td>
                      <td>
                        <span
                          style={{
                            fontWeight: 700,
                            color: scoreColor(audit.score),
                          }}
                        >
                          {audit.score != null ? audit.score : 'N/A'}
                        </span>
                      </td>
                      <td>{audit.issueCount ?? audit.issues?.length ?? 'N/A'}</td>
                    </tr>
                    {isExpanded && (
                      <tr className="expand-row">
                        <td colSpan="4">
                          <div className="expand-content">
                            {audit.summary && (
                              <>
                                <h4>Summary</h4>
                                <p>{audit.summary}</p>
                              </>
                            )}
                            {audit.issues && audit.issues.length > 0 && (
                              <>
                                <h4 style={{ marginTop: '0.75rem' }}>
                                  Top Issues
                                </h4>
                                <ul style={{ paddingLeft: '1.25rem' }}>
                                  {audit.issues.slice(0, 5).map((issue, idx) => (
                                    <li key={idx}>
                                      <strong>[{issue.severity}]</strong>{' '}
                                      {issue.message || issue.issue || issue.description}
                                      {issue.page ? ` — ${issue.page}` : ''}
                                    </li>
                                  ))}
                                  {audit.issues.length > 5 && (
                                    <li style={{ color: 'var(--gray-400)' }}>
                                      ...and {audit.issues.length - 5} more
                                    </li>
                                  )}
                                </ul>
                              </>
                            )}
                            {!audit.summary && (!audit.issues || audit.issues.length === 0) && (
                              <p style={{ color: 'var(--gray-400)' }}>No additional details available.</p>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
