import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { getSites } from '../api';
import ScoreRing from '../components/ScoreRing';

function formatDate(dateStr) {
  if (!dateStr) return 'Never';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function Dashboard() {
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    loadSites();
  }, []);

  async function loadSites() {
    try {
      const data = await getSites();
      setSites(Array.isArray(data) ? data : data.sites || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="loading-center">
        <div className="spinner spinner-lg" />
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-description">Monitor and optimize your sites' SEO performance</p>
        </div>
        <Link to="/sites/add" className="btn btn-primary">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          Add Site
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {sites.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <h3>No sites yet</h3>
            <p>Add your first site to start analyzing and optimizing its SEO.</p>
            <Link to="/sites/add" className="btn btn-primary">
              Add Your First Site
            </Link>
          </div>
        </div>
      ) : (
        <div className="site-grid">
          {sites.map((site) => (
            <div
              key={site.id || site._id}
              className="card card-clickable"
              onClick={() => navigate(`/sites/${site.id || site._id}`)}
            >
              <div className="site-card">
                <ScoreRing
                  score={site.lastScore ?? site.score ?? 0}
                  size={72}
                  strokeWidth={7}
                />
                <div className="site-card-info">
                  <div className="site-card-name">{site.name}</div>
                  <div className="site-card-url">{site.url}</div>
                  <div className="site-card-meta">
                    Last audit: {formatDate(site.lastAuditDate || site.lastAudit)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
