const BASE_URL = import.meta.env.VITE_API_URL || '/api';

async function request(endpoint, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error(`Server error (${res.status})`);
  }

  if (!res.ok) {
    throw new Error(data.message || data.error || 'Something went wrong');
  }

  return data;
}

export async function getSites() {
  return request('/sites');
}

export async function getSite(id) {
  return request(`/sites/${id}`);
}

export async function addSite(name, url) {
  return request('/sites', {
    method: 'POST',
    body: JSON.stringify({ name, url }),
  });
}

export async function deleteSite(id) {
  return request(`/sites/${id}`, {
    method: 'DELETE',
  });
}

export async function runAudit(siteId) {
  return request(`/audits/sites/${siteId}/audit`, {
    method: 'POST',
  });
}

export async function getAudits(siteId) {
  return request(`/audits/sites/${siteId}/audits`);
}

// ── CMS Integration ──────────────────────────────────

export async function getCMSPlatforms() {
  return request('/cms/platforms');
}

export async function getCMSConnections(siteId) {
  return request(`/cms/sites/${siteId}/connections`);
}

export async function connectCMS(siteId, platform, credentials) {
  return request(`/cms/sites/${siteId}/connect`, {
    method: 'POST',
    body: JSON.stringify({ platform, credentials }),
  });
}

export async function testCMSConnection(connId) {
  return request(`/cms/connections/${connId}/test`, { method: 'POST' });
}

export async function disconnectCMS(connId) {
  return request(`/cms/connections/${connId}`, { method: 'DELETE' });
}

export async function fetchCMSContent(connId) {
  return request(`/cms/connections/${connId}/content`);
}

export async function pushCMSFix(connId, fix) {
  return request(`/cms/connections/${connId}/push-fix`, {
    method: 'POST',
    body: JSON.stringify(fix),
  });
}

export async function queueCMSFixes(connId, fixes) {
  return request(`/cms/connections/${connId}/fixes`, {
    method: 'POST',
    body: JSON.stringify({ fixes }),
  });
}

export async function applyCMSFixes(connId, fixIds) {
  return request(`/cms/connections/${connId}/apply`, {
    method: 'POST',
    body: JSON.stringify({ fixIds }),
  });
}

export async function getCMSFixHistory(siteId) {
  return request(`/cms/sites/${siteId}/fixes`);
}
