import React, { useState } from 'react';

const CATEGORY_LABELS = {
  meta_tags: 'Meta Tags',
  structured_data: 'Structured Data',
  images: 'Images',
  technical: 'Technical SEO',
  content: 'Content',
  performance: 'Performance',
  general: 'General',
};

const PRIORITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

function priorityBadge(priority) {
  const p = (priority || '').toLowerCase();
  let cls = 'badge-gray';
  if (p === 'critical' || p === 'high') cls = 'badge-red';
  else if (p === 'medium') cls = 'badge-amber';
  else if (p === 'low') cls = 'badge-green';
  return <span className={`badge ${cls}`}>{priority || 'Medium'}</span>;
}

function languageLabel(lang) {
  const labels = {
    html: 'HTML',
    json: 'JSON-LD',
    text: 'Plain Text',
    css: 'CSS',
    javascript: 'JavaScript',
    htaccess: '.htaccess',
  };
  return labels[lang] || lang || 'HTML';
}

export default function CodeSuggestions({ suggestions = [] }) {
  const [filter, setFilter] = useState('all');
  const [copiedId, setCopiedId] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  if (suggestions.length === 0) {
    return (
      <div className="section">
        <h3 className="section-title">Code Suggestions</h3>
        <div className="card">
          <p style={{ textAlign: 'center', color: 'var(--gray-600)', padding: '2rem 0' }}>
            No code suggestions yet. Run an audit to get copy-paste code fixes.
          </p>
        </div>
      </div>
    );
  }

  const categories = [...new Set(suggestions.map((s) => s.category || 'general'))];

  const filtered = filter === 'all'
    ? suggestions
    : suggestions.filter((s) => (s.category || 'general') === filter);

  const sorted = [...filtered].sort(
    (a, b) =>
      (PRIORITY_ORDER[(a.priority || '').toLowerCase()] ?? 99) -
      (PRIORITY_ORDER[(b.priority || '').toLowerCase()] ?? 99)
  );

  function copyCode(suggestion) {
    const code = suggestion.code || '';
    navigator.clipboard.writeText(code).then(() => {
      setCopiedId(suggestion.id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  }

  function toggleExpand(id) {
    setExpandedId(expandedId === id ? null : id);
  }

  return (
    <div className="section">
      <h3 className="section-title">
        Code Suggestions ({suggestions.length})
      </h3>
      <p className="section-subtitle">
        Copy and paste these code snippets into your website to improve SEO.
      </p>

      <div className="filter-bar">
        <label htmlFor="category-filter">Filter by type:</label>
        <select
          id="category-filter"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All ({suggestions.length})</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {CATEGORY_LABELS[cat] || cat} (
              {suggestions.filter((s) => (s.category || 'general') === cat).length})
            </option>
          ))}
        </select>
      </div>

      <div className="code-suggestions-list">
        {sorted.map((suggestion, idx) => {
          const isExpanded = expandedId === (suggestion.id || idx);
          return (
            <div key={suggestion.id || idx} className="code-suggestion-card card">
              <div
                className="code-suggestion-header"
                onClick={() => toggleExpand(suggestion.id || idx)}
              >
                <div className="code-suggestion-header-left">
                  <span className="code-suggestion-expand">
                    {isExpanded ? '\u25BC' : '\u25B6'}
                  </span>
                  <div>
                    <div className="code-suggestion-title">{suggestion.title}</div>
                    <div className="code-suggestion-meta">
                      {priorityBadge(suggestion.priority)}
                      <span className="badge badge-gray">
                        {languageLabel(suggestion.language)}
                      </span>
                      {suggestion.where_to_add && (
                        <span className="code-suggestion-where">
                          {suggestion.where_to_add}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  className={`btn btn-sm ${copiedId === suggestion.id ? 'btn-primary' : 'btn-outline'}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    copyCode(suggestion);
                  }}
                >
                  {copiedId === suggestion.id ? 'Copied!' : 'Copy Code'}
                </button>
              </div>

              {isExpanded && (
                <div className="code-suggestion-body">
                  {suggestion.description && (
                    <p className="code-suggestion-desc">{suggestion.description}</p>
                  )}
                  {suggestion.page_url && (
                    <div className="code-suggestion-page">
                      Page: <a href={suggestion.page_url} target="_blank" rel="noopener noreferrer">{suggestion.page_url}</a>
                    </div>
                  )}
                  <div className="code-block-wrapper">
                    <div className="code-block-header">
                      <span>{languageLabel(suggestion.language)}</span>
                      <button
                        className={`btn btn-sm ${copiedId === suggestion.id ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => copyCode(suggestion)}
                      >
                        {copiedId === suggestion.id ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                    <pre className="code-block"><code>{suggestion.code}</code></pre>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
