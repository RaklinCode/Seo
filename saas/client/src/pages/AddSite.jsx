import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { addSite } from '../api';

export default function AddSite() {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!url.trim()) {
      setError('Please enter a URL.');
      return;
    }

    // Basic URL validation
    let parsedUrl;
    try {
      parsedUrl = new URL(url.startsWith('http') ? url : `https://${url}`);
    } catch {
      setError('Please enter a valid URL.');
      return;
    }

    // Auto-derive name from hostname
    const name = parsedUrl.hostname.replace(/^www\./, '');

    setLoading(true);
    try {
      const data = await addSite(name, url.trim());
      setResult(data.site || data);
    } catch (err) {
      setError(err.message || 'Failed to add site.');
    } finally {
      setLoading(false);
    }
  }

  // Success state
  if (result) {
    const siteId = result.id || result._id;

    return (
      <div className="card success-card">
        <div className="success-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>

        <h2 style={{ marginBottom: '0.5rem' }}>Site Added Successfully!</h2>
        <p style={{ color: 'var(--gray-600)' }}>
          <strong>{result.name}</strong> has been added to your account.
        </p>

        <div className="instructions">
          <h4>What happens next</h4>
          <ol>
            <li>Go to your site dashboard and click <strong>Run Audit</strong>.</li>
            <li>We'll scan your site and identify SEO issues.</li>
            <li>You'll get a prioritised list of fixes and ready-to-paste code snippets.</li>
            <li>Connect your <strong>CMS</strong> (WordPress, Shopify, or Webflow) to push fixes directly.</li>
            <li>Apply the changes to your website to improve your SEO score.</li>
          </ol>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', marginTop: '1.5rem' }}>
          {siteId && (
            <button
              className="btn btn-primary"
              onClick={() => navigate(`/sites/${siteId}`)}
            >
              Run My First Audit
            </button>
          )}
          <button
            className="btn btn-secondary"
            onClick={() => navigate('/dashboard')}
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  // Form state
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Add New Site</h1>
          <p className="page-description">Connect a website to start monitoring its SEO health.</p>
        </div>
      </div>

      <div className="card" style={{ maxWidth: '560px' }}>
        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="site-url">Site URL</label>
            <input
              id="site-url"
              type="text"
              className="form-input"
              placeholder="https://example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              autoFocus
            />
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.5rem' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="spinner" />
                  Adding...
                </>
              ) : (
                'Add Site'
              )}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate('/dashboard')}
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
