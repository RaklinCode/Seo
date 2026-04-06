import React, { useState, useEffect } from 'react';
import {
  getCMSPlatforms,
  getCMSConnections,
  connectCMS,
  disconnectCMS,
  testCMSConnection,
  fetchCMSContent,
} from '../api';

const PLATFORM_ICONS = {
  wordpress: (
    <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
      <path d="M12 2C6.486 2 2 6.486 2 12s4.486 10 10 10 10-4.486 10-10S17.514 2 12 2zm-1.508 15.23L6.76 8.354c.538-.025 1.022-.063 1.022-.063.481-.057.425-.764-.057-.738 0 0-1.446.114-2.379.114-.168 0-.365-.004-.574-.012A8.003 8.003 0 0 1 12 4c2.34 0 4.47.895 6.071 2.36-.039-.002-.076-.008-.116-.008-.868 0-1.484.756-1.484 1.567 0 .728.42 1.344.868 2.072.336.588.728 1.344.728 2.435 0 .756-.29 1.633-.672 2.856l-.882 2.946-3.021-8.973zM17.752 19a8.006 8.006 0 0 0 2.248-5.571c0-1.617-.479-3.12-1.296-4.382.14.608.196 1.27.196 2.003 0 1.96-.728 4.117-1.176 5.424L17.752 19zM12 20c-.756 0-1.484-.088-2.187-.253l2.323-6.748 2.38 6.52c.015.038.034.072.052.106A7.936 7.936 0 0 1 12 20z"/>
    </svg>
  ),
  shopify: (
    <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
      <path d="M15.337 3.415c-.025-.164-.163-.246-.275-.254-.112-.008-2.227-.17-2.227-.17s-1.758-1.7-1.96-1.902c-.164-.163-.483-.112-.607-.075l-.828.254C9.107.578 8.68 0 7.932 0 6.418 0 5.644 1.886 5.407 2.85c-.647.2-1.107.342-1.163.362-.362.112-.375.125-.42.466C3.79 3.952 2.8 11.712 2.8 11.712l9.378 1.758L15.337 3.415zM11.16 2.175l-1.686.521c.163-.626.467-1.505 1.024-1.505.237 0 .424.325.662.984zm-1.6-1.586c.075 0 .138.025.2.075-.787.362-1.636 1.277-1.99 3.102L6.12 4.321C6.483 3.04 7.433.589 9.56.589zm.637 6.725s-.712-.375-1.586-.375c-1.286 0-1.35.804-1.35 1.008 0 1.107 2.887 1.532 2.887 4.12 0 2.037-1.294 3.35-3.038 3.35-2.094 0-3.163-1.302-3.163-1.302l.559-1.848s1.099.946 2.025.946c.604 0 .85-.475.85-.823 0-1.448-2.37-1.511-2.37-3.878 0-1.998 1.436-3.928 4.331-3.928.884 0 1.855.287 1.855.287v2.443z"/>
    </svg>
  ),
  webflow: (
    <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
      <path d="M17.802 8.56s-1.946 5.99-2.06 6.348c-.047-.39-.86-6.348-.86-6.348-2.028 0-3.1 1.418-3.664 2.946 0 0-1.333 3.49-1.404 3.676-.016-.258-.414-6.622-.414-6.622C7.477 8.56 5.62 8.56 5.62 8.56l1.264 11.88c2.127-.005 3.27-1.418 3.854-2.96 0 0 1.106-2.82 1.15-2.946.038.117.75 2.946.75 2.946.51 1.522 1.597 2.96 3.832 2.96L17.802 8.56z"/>
    </svg>
  ),
};

export default function CMSConnect({ siteId, onConnectionChange }) {
  const [platforms, setPlatforms] = useState([]);
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPlatform, setSelectedPlatform] = useState(null);
  const [credentials, setCredentials] = useState({});
  const [connecting, setConnecting] = useState(false);
  const [testing, setTesting] = useState(null);
  const [syncing, setSyncing] = useState(null);
  const [syncResult, setSyncResult] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    loadData();
  }, [siteId]);

  async function loadData() {
    try {
      const [platformsData, connectionsData] = await Promise.all([
        getCMSPlatforms(),
        getCMSConnections(siteId),
      ]);
      setPlatforms(platformsData.platforms || []);
      setConnections(connectionsData.connections || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleConnect(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setConnecting(true);

    try {
      const result = await connectCMS(siteId, selectedPlatform.id, credentials);
      setSuccess(result.message || `Connected to ${selectedPlatform.name}!`);
      setSelectedPlatform(null);
      setCredentials({});
      await loadData();
      onConnectionChange?.();
    } catch (err) {
      setError(err.details || err.message || 'Connection failed');
    } finally {
      setConnecting(false);
    }
  }

  async function handleDisconnect(connId) {
    setError('');
    setSuccess('');
    try {
      await disconnectCMS(connId);
      setSuccess('CMS disconnected successfully.');
      await loadData();
      onConnectionChange?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleTest(connId) {
    setTesting(connId);
    setError('');
    try {
      const result = await testCMSConnection(connId);
      if (result.success) {
        setSuccess('Connection test passed!');
      } else {
        setError(`Connection test failed: ${result.error}`);
      }
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setTesting(null);
    }
  }

  async function handleSync(connId) {
    setSyncing(connId);
    setSyncResult(null);
    setError('');
    try {
      const result = await fetchCMSContent(connId);
      setSyncResult({ connId, count: result.count, content: result.content });
      setSuccess(`Fetched ${result.count} items from CMS.`);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncing(null);
    }
  }

  if (loading) {
    return (
      <div className="section">
        <h3 className="section-title">CMS Integration</h3>
        <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
          <div className="spinner" />
        </div>
      </div>
    );
  }

  const connectedPlatforms = connections.map(c => c.platform);

  return (
    <div className="section">
      <h3 className="section-title">CMS Integration</h3>
      <p className="section-subtitle">
        Connect your CMS to push SEO fixes directly from this dashboard.
      </p>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Active Connections */}
      {connections.length > 0 && (
        <div className="cms-connections-list">
          {connections.map(conn => (
            <div key={conn.id} className="card cms-connection-card">
              <div className="cms-connection-header">
                <div className="cms-connection-icon">
                  {PLATFORM_ICONS[conn.platform] || <span>{conn.platform[0].toUpperCase()}</span>}
                </div>
                <div className="cms-connection-info">
                  <div className="cms-connection-name">
                    {platforms.find(p => p.id === conn.platform)?.name || conn.platform}
                  </div>
                  <div className="cms-connection-meta">
                    <span className={`badge ${conn.status === 'connected' ? 'badge-green' : 'badge-red'}`}>
                      {conn.status}
                    </span>
                    {conn.last_sync && (
                      <span className="cms-connection-sync">
                        Last synced: {new Date(conn.last_sync).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </div>
                </div>
                <div className="cms-connection-actions">
                  <button
                    className="btn btn-sm btn-secondary"
                    onClick={() => handleSync(conn.id)}
                    disabled={syncing === conn.id}
                  >
                    {syncing === conn.id ? <span className="spinner" /> : 'Sync Content'}
                  </button>
                  <button
                    className="btn btn-sm btn-outline"
                    onClick={() => handleTest(conn.id)}
                    disabled={testing === conn.id}
                  >
                    {testing === conn.id ? <span className="spinner" /> : 'Test'}
                  </button>
                  <button
                    className="btn btn-sm btn-danger"
                    onClick={() => handleDisconnect(conn.id)}
                  >
                    Disconnect
                  </button>
                </div>
              </div>

              {/* Sync Result Preview */}
              {syncResult && syncResult.connId === conn.id && (
                <div className="cms-sync-result">
                  <h4>CMS Content ({syncResult.count} items)</h4>
                  <div className="cms-content-list">
                    {syncResult.content.slice(0, 10).map((item, idx) => (
                      <div key={item.id || idx} className="cms-content-item">
                        <span className={`badge badge-gray`}>{item.type}</span>
                        <span className="cms-content-title">{item.title || '(untitled)'}</span>
                        {item.meta_description ? (
                          <span className="badge badge-green">Has Meta</span>
                        ) : (
                          <span className="badge badge-red">No Meta</span>
                        )}
                      </div>
                    ))}
                    {syncResult.count > 10 && (
                      <div style={{ fontSize: '0.85rem', color: 'var(--gray-400)', padding: '0.5rem 0' }}>
                        ...and {syncResult.count - 10} more items
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Connect New CMS */}
      {selectedPlatform ? (
        <div className="card cms-connect-form">
          <div className="cms-connect-form-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div className="cms-platform-icon-lg">
                {PLATFORM_ICONS[selectedPlatform.id] || <span>{selectedPlatform.icon}</span>}
              </div>
              <div>
                <h4>Connect {selectedPlatform.name}</h4>
                <p style={{ fontSize: '0.85rem', color: 'var(--gray-600)', margin: 0 }}>
                  {selectedPlatform.description}
                </p>
              </div>
            </div>
            <button className="btn btn-sm btn-secondary" onClick={() => { setSelectedPlatform(null); setCredentials({}); setError(''); }}>
              Cancel
            </button>
          </div>

          <form onSubmit={handleConnect} style={{ marginTop: '1.25rem' }}>
            {selectedPlatform.fields.map(field => (
              <div key={field.key} className="form-group">
                <label htmlFor={`cms-${field.key}`}>
                  {field.label}
                  {field.required && <span style={{ color: 'var(--red)' }}> *</span>}
                </label>
                <input
                  id={`cms-${field.key}`}
                  type={field.type || 'text'}
                  className="form-input"
                  placeholder={field.placeholder || ''}
                  value={credentials[field.key] || ''}
                  onChange={e => setCredentials(prev => ({ ...prev, [field.key]: e.target.value }))}
                  required={field.required}
                />
                {field.help && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--gray-400)', marginTop: '0.3rem' }}>
                    {field.help}
                  </div>
                )}
              </div>
            ))}

            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={connecting}
              >
                {connecting ? (
                  <>
                    <span className="spinner" />
                    Connecting...
                  </>
                ) : (
                  `Connect ${selectedPlatform.name}`
                )}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="cms-platform-grid">
          {platforms
            .filter(p => !connectedPlatforms.includes(p.id))
            .map(platform => (
              <div
                key={platform.id}
                className="card card-clickable cms-platform-card"
                onClick={() => { setSelectedPlatform(platform); setError(''); setSuccess(''); }}
              >
                <div className="cms-platform-icon">
                  {PLATFORM_ICONS[platform.id] || <span style={{ fontSize: '1.5rem', fontWeight: 700 }}>{platform.icon}</span>}
                </div>
                <div className="cms-platform-name">{platform.name}</div>
                <div className="cms-platform-desc">{platform.description}</div>
              </div>
            ))}
          {platforms.filter(p => !connectedPlatforms.includes(p.id)).length === 0 && connections.length > 0 && (
            <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--gray-600)' }}>
              All available CMS platforms are connected.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
