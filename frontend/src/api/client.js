const API_BASE = '/api/v1';

export function getToken() {
  return localStorage.getItem('onehash_token');
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('onehash_token', token);
  } else {
    localStorage.removeItem('onehash_token');
  }
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.success === false) {
    const message =
      body?.error?.message || `Request failed with status ${res.status}`;
    const err = new Error(message);
    err.status = res.status;
    err.details = body?.error?.details;
    throw err;
  }
  return body;
}

export const api = {
  register: (payload) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/auth/me'),
  updateProfile: (payload) =>
    request('/auth/profile', { method: 'PATCH', body: JSON.stringify(payload) }),
  uploadResume: async (file) => {
    const formData = new FormData();
    formData.append('resume', file);
    const token = getToken();
    const res = await fetch(`${API_BASE}/job-seeker/resume`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.success === false) {
      throw new Error(body?.error?.message || 'Resume upload failed');
    }
    return body;
  },
  deleteResume: () => request('/job-seeker/resume', { method: 'DELETE' }),

  listJobs: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    const query = qs.toString();
    return request(`/jobs${query ? `?${query}` : ''}`);
  },
  listMyJobs: () => request('/jobs/employer/mine?limit=50'),
  createJob: (payload) =>
    request('/jobs', { method: 'POST', body: JSON.stringify(payload) }),
  updateJob: (id, payload) =>
    request(`/jobs/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteJob: (id) => request(`/jobs/${id}`, { method: 'DELETE' }),

  applyToJob: (jobId, payload) =>
    request(`/applications/jobs/${jobId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listMyApplications: () => request('/applications/mine?limit=50'),
  listJobApplicants: (jobId) => request(`/applications/jobs/${jobId}?limit=50`),
  updateApplicationStatus: (id, applicationStatus) =>
    request(`/applications/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ applicationStatus }),
    }),
  withdrawApplication: (id) => request(`/applications/${id}`, { method: 'DELETE' }),
  downloadCandidateResume: async (applicationId) => {
    const token = getToken();
    const res = await fetch(
      `${API_BASE}/employer/applications/${applicationId}/resume?download=true`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }
    );
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body?.error?.message || 'Failed to access resume');
    }
    if (contentType.includes('application/json')) {
      const body = await res.json();
      if (body?.data?.resumeUrl) {
        window.open(body.data.resumeUrl, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `candidate-resume-${applicationId}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
