import { useEffect, useRef, useState } from 'react';
import { api, getToken, setToken } from './api/client';

const JOB_TYPES = ['full_time', 'part_time', 'contract', 'internship', 'remote'];
const APP_STATUSES = ['applied', 'under_review', 'shortlisted', 'rejected', 'selected'];
const VALID_TABS = new Set(['jobs', 'applications', 'employer', 'profile', 'auth']);
const INITIAL_AUTH_FORM = {
  email: '',
  password: '',
  name: '',
  role: 'job_seeker',
  companyName: '',
  location: '',
};
const INITIAL_JOB_FORM = {
  jobTitle: '',
  description: '',
  location: '',
  jobType: 'full_time',
  salaryMinK: 50,
  salaryMaxK: 100,
  requiredSkills: '',
};
const INITIAL_FILTERS = {
  search: '',
  location: '',
  minSalary: 0,
  jobType: '',
  status: '',
};

const PASSWORD_RULES = [
  { id: 'length', label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { id: 'lower', label: 'At least 1 lowercase letter (a-z)', test: (p) => /[a-z]/.test(p) },
  { id: 'upper', label: 'At least 1 uppercase letter (A-Z)', test: (p) => /[A-Z]/.test(p) },
  { id: 'number', label: 'At least 1 number (0-9)', test: (p) => /\d/.test(p) },
  {
    id: 'special',
    label: 'At least 1 special character (!@#$...)',
    test: (p) => /[^A-Za-z0-9]/.test(p),
  },
];

function getHashTab() {
  const hash = window.location.hash.replace(/^#/, '');
  return VALID_TABS.has(hash) ? hash : 'jobs';
}

function parseSalaryRange(salaryRange) {
  const matches = [...String(salaryRange || '').matchAll(/(\d[\d,]*)\s*(k)?/gi)].map((m) => {
    const raw = Number(m[1].replace(/,/g, ''));
    const inThousands = m[2] ? raw : raw >= 1000 ? Math.round(raw / 1000) : raw;
    return Math.min(300, Math.max(20, Math.round(inThousands / 5) * 5));
  });
  if (matches.length === 0) return { salaryMinK: 50, salaryMaxK: 100 };
  const minVal = Math.min(...matches);
  const maxVal = Math.max(...matches);
  return { salaryMinK: minVal, salaryMaxK: maxVal };
}

function buildJobPayload(form) {
  return {
    jobTitle: form.jobTitle,
    description: form.description,
    location: form.location,
    jobType: form.jobType,
    salaryRange: `$${form.salaryMinK}k - $${form.salaryMaxK}k`,
    requiredSkills: form.requiredSkills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };
}

function formatDate(iso) {
  if (!iso) return '';
  const normalized = iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleDateString();
}

function JobFormFields({ idPrefix, form, onChange }) {
  return (
    <>
      <div className="grid-2">
        <div className="field">
          <label htmlFor={`${idPrefix}-title`}>Job Title</label>
          <input
            id={`${idPrefix}-title`}
            required
            value={form.jobTitle}
            onChange={(e) => onChange({ ...form, jobTitle: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-location`}>Location</label>
          <input
            id={`${idPrefix}-location`}
            required
            value={form.location}
            onChange={(e) => onChange({ ...form, location: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-type`}>Job Type</label>
          <select
            id={`${idPrefix}-type`}
            value={form.jobType}
            onChange={(e) => onChange({ ...form, jobType: e.target.value })}
          >
            {JOB_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-salary-min`}>
            Salary Range: ${form.salaryMinK}k – ${form.salaryMaxK}k
          </label>
          <div className="row">
            <input
              id={`${idPrefix}-salary-min`}
              type="range"
              min="20"
              max="300"
              step="5"
              value={form.salaryMinK}
              onChange={(e) => {
                const val = Number(e.target.value);
                onChange({
                  ...form,
                  salaryMinK: val,
                  salaryMaxK: Math.max(val, form.salaryMaxK),
                });
              }}
            />
            <input
              id={`${idPrefix}-salary-max`}
              aria-label="Maximum salary"
              type="range"
              min="20"
              max="300"
              step="5"
              value={form.salaryMaxK}
              onChange={(e) => {
                const val = Number(e.target.value);
                onChange({
                  ...form,
                  salaryMaxK: val,
                  salaryMinK: Math.min(val, form.salaryMinK),
                });
              }}
            />
          </div>
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-skills`}>Required Skills (comma-separated)</label>
        <input
          id={`${idPrefix}-skills`}
          placeholder="Node.js, React, SQL"
          value={form.requiredSkills}
          onChange={(e) => onChange({ ...form, requiredSkills: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-desc`}>Description</label>
        <textarea
          id={`${idPrefix}-desc`}
          required
          value={form.description}
          onChange={(e) => onChange({ ...form, description: e.target.value })}
        />
      </div>
    </>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [tab, setTab] = useState(getHashTab);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(Boolean(getToken()));

  const [authMode, setAuthMode] = useState('login');
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [authForm, setAuthForm] = useState(INITIAL_AUTH_FORM);

  const [jobs, setJobs] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const latestFiltersRef = useRef(INITIAL_FILTERS);
  const [applyingJobId, setApplyingJobId] = useState(null);
  const [applyForm, setApplyForm] = useState({ coverLetter: '', resumeUrl: '' });

  const [myApplications, setMyApplications] = useState([]);
  const [myJobs, setMyJobs] = useState([]);
  const [newJob, setNewJob] = useState(INITIAL_JOB_FORM);
  const [editingJobId, setEditingJobId] = useState(null);
  const [editJobForm, setEditJobForm] = useState(INITIAL_JOB_FORM);
  const [selectedJobApplicants, setSelectedJobApplicants] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [statusDrafts, setStatusDrafts] = useState({});
  const [savingStatusId, setSavingStatusId] = useState(null);
  const [profileForm, setProfileForm] = useState({});
  const jobsRequestIdRef = useRef(0);
  const filterDebounceRef = useRef(null);

  function navigateTab(nextTab) {
    setTab(nextTab);
    const targetHash = `#${nextTab}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  }

  function clearMessages() {
    setError('');
    setNotice('');
  }

  async function loadSession() {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.me();
      setUser(res.data.user);
      setProfile(res.data.profile);
      setProfileForm(res.data.profile || {});
    } catch {
      setToken(null);
      setUser(null);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }

  async function loadJobs(activeFilters = filters, page = 1) {
    const requestId = ++jobsRequestIdRef.current;
    try {
      const query = {
        search: activeFilters.search.trim(),
        location: activeFilters.location.trim(),
        jobType: activeFilters.jobType,
        status: activeFilters.status,
        page,
        limit: 10,
      };
      if (Number(activeFilters.minSalary) > 0) {
        query.minSalary = Number(activeFilters.minSalary);
      }
      const res = await api.listJobs(query);
      if (requestId !== jobsRequestIdRef.current) return;
      setJobs(res.data);
      setPagination(res.pagination || null);
    } catch (err) {
      if (requestId !== jobsRequestIdRef.current) return;
      setError(err.message);
    }
  }

  function updateFilters(nextFilters) {
    latestFiltersRef.current = nextFilters;
    setFilters(nextFilters);
  }

  function scheduleFilterLoad(nextFilters, delayMs = 200) {
    latestFiltersRef.current = nextFilters;
    if (filterDebounceRef.current) {
      clearTimeout(filterDebounceRef.current);
      filterDebounceRef.current = null;
    }
    if (delayMs === 0) {
      loadJobs(nextFilters, 1);
      return;
    }
    filterDebounceRef.current = setTimeout(() => {
      filterDebounceRef.current = null;
      loadJobs(latestFiltersRef.current, 1);
    }, delayMs);
  }

  async function loadMyApplications() {
    try {
      const res = await api.listMyApplications();
      setMyApplications(res.data);
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadMyJobs() {
    try {
      const res = await api.listMyJobs();
      setMyJobs(res.data);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadSession();
    loadJobs();
    function handleHashChange() {
      setTab(getHashTab());
    }
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      if (filterDebounceRef.current) {
        clearTimeout(filterDebounceRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      if (tab === 'applications' || tab === 'employer' || tab === 'profile') {
        navigateTab('jobs');
      }
      return;
    }
    if (tab === 'auth') {
      navigateTab(user.role === 'employer' ? 'employer' : 'jobs');
      return;
    }
    if (user.role === 'job_seeker') {
      if (tab === 'employer') navigateTab('jobs');
      loadMyApplications();
    } else if (user.role === 'employer') {
      if (tab === 'applications') navigateTab('employer');
      if (tab === 'employer') loadMyJobs();
    }
  }, [tab, user, loading]);

  async function handleAuthSubmit(e) {
    e.preventDefault();
    clearMessages();
    if (authMode === 'register') {
      const failedRule = PASSWORD_RULES.find((rule) => !rule.test(authForm.password));
      if (failedRule) {
        setError(`Password requirement not met: ${failedRule.label}.`);
        return;
      }
    }
    try {
      const res =
        authMode === 'login'
          ? await api.login({ email: authForm.email, password: authForm.password })
          : await api.register(authForm);
      setToken(res.data.token);
      setUser(res.data.user);
      setProfile(res.data.profile);
      setProfileForm(res.data.profile || {});
      setAuthForm(INITIAL_AUTH_FORM);
      setPasswordFocused(false);
      setShowPassword(false);
      navigateTab(res.data.user.role === 'employer' ? 'employer' : 'jobs');
      setNotice(`Welcome, ${res.data.user.name}!`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // Clear local session even if token already expired
    }
    setToken(null);
    setUser(null);
    setProfile(null);
    setProfileForm({});
    setAuthMode('login');
    setAuthForm(INITIAL_AUTH_FORM);
    setPasswordFocused(false);
    setShowPassword(false);
    setApplyingJobId(null);
    setApplyForm({ coverLetter: '', resumeUrl: '' });
    setMyApplications([]);
    setMyJobs([]);
    setEditingJobId(null);
    setEditJobForm(INITIAL_JOB_FORM);
    setSelectedJobApplicants(null);
    setApplicants([]);
    setStatusDrafts({});
    setSavingStatusId(null);
    navigateTab('jobs');
    clearMessages();
  }

  async function handleApplySubmit(e, jobId) {
    e.preventDefault();
    clearMessages();
    const coverLetter = applyForm.coverLetter.trim();
    const resumeUrl = (applyForm.resumeUrl || profile?.resumeUrl || '').trim();
    if (!coverLetter) {
      setError('Cover letter is required.');
      return;
    }
    if (!resumeUrl) {
      setError('Resume URL or an uploaded profile resume is required.');
      return;
    }
    try {
      await api.applyToJob(jobId, { coverLetter, resumeUrl });
      setNotice('Application submitted!');
      setApplyingJobId(null);
      setApplyForm({ coverLetter: '', resumeUrl: '' });
      loadMyApplications();
      loadJobs();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleWithdrawApplication(applicationId) {
    clearMessages();
    try {
      await api.withdrawApplication(applicationId);
      setNotice('Application withdrawn.');
      loadMyApplications();
      loadJobs();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateJob(e) {
    e.preventDefault();
    clearMessages();
    try {
      await api.createJob(buildJobPayload(newJob));
      setNotice('Job posted!');
      setNewJob(INITIAL_JOB_FORM);
      loadMyJobs();
      loadJobs();
    } catch (err) {
      setError(err.message);
    }
  }

  function handleEditJobStart(job) {
    clearMessages();
    const { salaryMinK, salaryMaxK } = parseSalaryRange(job.salaryRange);
    setEditingJobId(job.jobId);
    setEditJobForm({
      jobTitle: job.jobTitle || '',
      description: job.description || '',
      location: job.location || '',
      jobType: job.jobType || 'full_time',
      salaryMinK,
      salaryMaxK,
      requiredSkills: Array.isArray(job.requiredSkills) ? job.requiredSkills.join(', ') : '',
    });
  }

  async function handleEditJobSave(e, jobId) {
    e.preventDefault();
    clearMessages();
    try {
      await api.updateJob(jobId, buildJobPayload(editJobForm));
      setNotice('Job updated.');
      setEditingJobId(null);
      loadMyJobs();
      loadJobs();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleJobStatus(job) {
    clearMessages();
    try {
      await api.updateJob(job.jobId, { status: job.status === 'open' ? 'closed' : 'open' });
      loadMyJobs();
      loadJobs();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteJob(jobId) {
    clearMessages();
    try {
      await api.deleteJob(jobId);
      setNotice('Job deleted.');
      if (selectedJobApplicants === jobId) {
        setSelectedJobApplicants(null);
        setApplicants([]);
      }
      if (editingJobId === jobId) {
        setEditingJobId(null);
      }
      loadMyJobs();
      loadJobs();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleViewApplicants(jobId) {
    clearMessages();
    try {
      const res = await api.listJobApplicants(jobId);
      setSelectedJobApplicants(jobId);
      setApplicants(res.data);
      setMyJobs((prev) =>
        prev.map((j) => (j.jobId === jobId ? { ...j, applicationCount: res.data.length } : j))
      );
      const drafts = {};
      for (const app of res.data) {
        drafts[app.applicationId] = app.applicationStatus;
      }
      setStatusDrafts(drafts);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleStatusChange(applicationId, applicationStatus) {
    clearMessages();
    setSavingStatusId(applicationId);
    try {
      await api.updateApplicationStatus(applicationId, applicationStatus);
      setApplicants((prev) =>
        prev.map((a) => (a.applicationId === applicationId ? { ...a, applicationStatus } : a))
      );
      setStatusDrafts((prev) => ({ ...prev, [applicationId]: applicationStatus }));
      setNotice('Application status saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingStatusId(null);
    }
  }

  async function handleProfileSave(e) {
    e.preventDefault();
    clearMessages();
    try {
      const payload = { ...profileForm };
      if (typeof payload.skills === 'string') {
        payload.skills = payload.skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
      const res = await api.updateProfile(payload);
      setProfile(res.data.profile);
      setProfileForm(res.data.profile);
      setNotice('Profile updated.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleResumeFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    clearMessages();
    try {
      const res = await api.uploadResume(file);
      setProfile(res.data);
      setProfileForm(res.data);
      setNotice('Resume uploaded.');
    } catch (err) {
      setError(err.message);
    } finally {
      e.target.value = '';
    }
  }

  async function handleResumeDelete() {
    clearMessages();
    try {
      const res = await api.deleteResume();
      setProfile(res.data);
      setProfileForm(res.data);
      setNotice('Resume removed.');
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return <div className="container">Loading OneHash...</div>;
  }

  return (
    <>
      <nav className="navbar">
        <div className="row">
          <span className="brand">OneHash</span>
          {user && <span className="badge">{user.role.replace('_', ' ')}</span>}
        </div>
        <div className="nav-links">
          <button
            className={`secondary ${tab === 'jobs' ? 'active-tab' : ''}`}
            onClick={() => {
              clearMessages();
              navigateTab('jobs');
              loadJobs(latestFiltersRef.current);
            }}
          >
            Browse Jobs
          </button>
          {user?.role === 'job_seeker' && (
            <button
              className={`secondary ${tab === 'applications' ? 'active-tab' : ''}`}
              onClick={() => {
                clearMessages();
                navigateTab('applications');
              }}
            >
              My Applications
            </button>
          )}
          {user?.role === 'employer' && (
            <button
              className={`secondary ${tab === 'employer' ? 'active-tab' : ''}`}
              onClick={() => {
                clearMessages();
                navigateTab('employer');
                loadMyJobs();
              }}
            >
              Employer Dashboard
            </button>
          )}
          {user ? (
            <>
              <button
                className={`secondary ${tab === 'profile' ? 'active-tab' : ''}`}
                onClick={() => {
                  clearMessages();
                  navigateTab('profile');
                }}
              >
                Profile
              </button>
              <button className="secondary" onClick={handleLogout}>
                Logout
              </button>
            </>
          ) : (
            <button
              className={`secondary ${tab === 'auth' ? 'active-tab' : ''}`}
              onClick={() => {
                clearMessages();
                navigateTab('auth');
              }}
            >
              Sign In / Register
            </button>
          )}
        </div>
      </nav>

      <main className="container">
        {error && <div className="alert error">{error}</div>}
        {notice && <div className="alert success">{notice}</div>}

        {tab === 'auth' && !user && (
          <section className="card" style={{ maxWidth: 480, margin: '24px auto' }}>
            <div className="row" style={{ marginBottom: 16 }}>
              <button
                type="button"
                className={authMode === 'login' ? '' : 'secondary'}
                onClick={() => setAuthMode('login')}
              >
                Sign In
              </button>
              <button
                type="button"
                className={authMode === 'register' ? '' : 'secondary'}
                onClick={() => setAuthMode('register')}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleAuthSubmit}>
              {authMode === 'register' && (
                <>
                  <div className="field">
                    <label htmlFor="auth-role">Role</label>
                    <select
                      id="auth-role"
                      value={authForm.role}
                      onChange={(e) => setAuthForm({ ...authForm, role: e.target.value })}
                    >
                      <option value="job_seeker">Job Seeker</option>
                      <option value="employer">Employer</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="auth-name">Name</label>
                    <input
                      id="auth-name"
                      required
                      value={authForm.name}
                      onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    />
                  </div>
                  {authForm.role === 'employer' && (
                    <>
                      <div className="field">
                        <label htmlFor="auth-company">Company Name</label>
                        <input
                          id="auth-company"
                          required
                          value={authForm.companyName}
                          onChange={(e) =>
                            setAuthForm({ ...authForm, companyName: e.target.value })
                          }
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="auth-location">Location</label>
                        <input
                          id="auth-location"
                          value={authForm.location}
                          onChange={(e) =>
                            setAuthForm({ ...authForm, location: e.target.value })
                          }
                        />
                      </div>
                    </>
                  )}
                </>
              )}

              <div className="field">
                <label htmlFor="auth-email">Email</label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                />
              </div>

              <div className="field">
                <label htmlFor="auth-password">Password</label>
                <div className="password-wrap">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={authForm.password}
                    onFocus={() => setPasswordFocused(true)}
                    onBlur={() => setPasswordFocused(false)}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </svg>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
                {authMode === 'register' &&
                  (passwordFocused ||
                    (authForm.password.length > 0 &&
                      PASSWORD_RULES.some((rule) => !rule.test(authForm.password)))) && (
                    <ul className="password-rules" aria-live="polite">
                      {PASSWORD_RULES.map((rule) => {
                        const met = rule.test(authForm.password);
                        return (
                          <li key={rule.id} className={`pw-rule ${met ? 'met' : ''}`}>
                            <span>{met ? '✓' : '○'}</span>
                            <span>{rule.label}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
              </div>

              <button type="submit">
                {authMode === 'login' ? 'Sign In' : 'Register'}
              </button>
            </form>
          </section>
        )}

        {tab === 'jobs' && (
          <section>
            <form
              className="card filter-bar"
              onSubmit={(e) => {
                e.preventDefault();
                clearMessages();
                scheduleFilterLoad(latestFiltersRef.current, 0);
              }}
            >
              <div className="filter-search">
                <label htmlFor="filter-search">Search</label>
                <input
                  id="filter-search"
                  placeholder="Title, skills, or company..."
                  value={filters.search}
                  onChange={(e) => {
                    const next = { ...latestFiltersRef.current, search: e.target.value };
                    updateFilters(next);
                    scheduleFilterLoad(next, 250);
                  }}
                />
              </div>
              <div className="filter-field">
                <label htmlFor="filter-location">Location</label>
                <input
                  id="filter-location"
                  placeholder="Location"
                  value={filters.location}
                  onChange={(e) => {
                    const next = { ...latestFiltersRef.current, location: e.target.value };
                    updateFilters(next);
                    scheduleFilterLoad(next, 250);
                  }}
                />
              </div>
              <div className="filter-salary">
                <label htmlFor="filter-salary" style={{ marginBottom: 2 }}>
                  Min Salary:{' '}
                  {Number(filters.minSalary) > 0
                    ? `$${Number(filters.minSalary) / 1000}k+`
                    : 'Any'}
                </label>
                <input
                  id="filter-salary"
                  type="range"
                  min="0"
                  max="300000"
                  step="10000"
                  value={filters.minSalary}
                  onChange={(e) => {
                    const next = {
                      ...latestFiltersRef.current,
                      minSalary: Number(e.target.value),
                    };
                    updateFilters(next);
                    scheduleFilterLoad(next, 150);
                  }}
                />
              </div>
              <div className="filter-field">
                <label htmlFor="filter-job-type">Job Type</label>
                <select
                  id="filter-job-type"
                  value={filters.jobType}
                  onChange={(e) => {
                    const next = { ...latestFiltersRef.current, jobType: e.target.value };
                    updateFilters(next);
                    scheduleFilterLoad(next, 0);
                  }}
                >
                  <option value="">All types</option>
                  {JOB_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="filter-status">
                <label htmlFor="filter-status">Status</label>
                <select
                  id="filter-status"
                  value={filters.status}
                  onChange={(e) => {
                    const next = { ...latestFiltersRef.current, status: e.target.value };
                    updateFilters(next);
                    scheduleFilterLoad(next, 0);
                  }}
                >
                  <option value="">All</option>
                  <option value="open">Open</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div className="filter-actions">
                <button type="submit">Search</button>
                {(filters.search ||
                  filters.location ||
                  Number(filters.minSalary) > 0 ||
                  filters.jobType ||
                  filters.status) && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      updateFilters(INITIAL_FILTERS);
                      clearMessages();
                      scheduleFilterLoad(INITIAL_FILTERS, 0);
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </form>

            {jobs.length === 0 ? (
              <div className="card muted">No matching jobs found.</div>
            ) : (
              jobs.map((job) => (
                <div className="card" key={job.jobId}>
                  <div className="between">
                    <div>
                      <h3 style={{ margin: '0 0 4px' }}>{job.jobTitle}</h3>
                      <div className="muted">
                        {job.companyName || 'Company'} · {job.location} ·{' '}
                        {job.jobType.replace('_', ' ')}
                      </div>
                    </div>
                    <span className={`badge ${job.status}`}>{job.status}</span>
                  </div>
                  <p style={{ margin: '10px 0' }}>{job.description}</p>
                  {job.requiredSkills?.length > 0 && (
                    <div className="row" style={{ marginBottom: 10 }}>
                      {job.requiredSkills.map((s) => (
                        <span className="badge" key={s}>
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                  {job.salaryRange && (
                    <div className="muted" style={{ marginBottom: 10 }}>
                      Salary Range: {job.salaryRange}
                    </div>
                  )}

                  {user?.role === 'job_seeker' && (() => {
                    const existingApp = myApplications.find((a) => a.jobId === job.jobId);
                    if (existingApp) {
                      return (
                        <span className={`badge ${existingApp.applicationStatus}`}>
                          Applied ({existingApp.applicationStatus.replace('_', ' ')})
                        </span>
                      );
                    }
                    if (job.status !== 'open') {
                      return (
                        <span className="badge closed">Closed (Not accepting applications)</span>
                      );
                    }
                    return applyingJobId === job.jobId ? (
                      <form
                        onSubmit={(e) => handleApplySubmit(e, job.jobId)}
                        style={{ marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 12 }}
                      >
                        <div className="field">
                          <label htmlFor={`apply-cover-${job.jobId}`}>Cover Letter *</label>
                          <textarea
                            id={`apply-cover-${job.jobId}`}
                            required
                            placeholder="Briefly explain why you are a good fit for this role..."
                            value={applyForm.coverLetter}
                            onChange={(e) =>
                              setApplyForm({ ...applyForm, coverLetter: e.target.value })
                            }
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`apply-resume-${job.jobId}`}>Resume URL *</label>
                          <input
                            id={`apply-resume-${job.jobId}`}
                            required
                            placeholder="https://... (or upload a resume in Profile)"
                            value={applyForm.resumeUrl}
                            onChange={(e) =>
                              setApplyForm({ ...applyForm, resumeUrl: e.target.value })
                            }
                          />
                        </div>
                        <div className="row">
                          <button type="submit">Submit Application</button>
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => {
                              setApplyingJobId(null);
                              setApplyForm({ coverLetter: '', resumeUrl: '' });
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <button
                        onClick={() => {
                          setApplyingJobId(job.jobId);
                          setApplyForm({
                            coverLetter: '',
                            resumeUrl: profile?.resumeUrl || '',
                          });
                        }}
                      >
                        Apply Now
                      </button>
                    );
                  })()}
                  {!user && (
                    <button className="secondary" onClick={() => navigateTab('auth')}>
                      Sign in as Job Seeker to apply
                    </button>
                  )}
                </div>
              ))
            )}

            {pagination && pagination.totalPages > 1 && (
              <div className="row" style={{ justifyContent: 'center', marginTop: 16 }}>
                <button
                  className="secondary"
                  disabled={!pagination.hasPrevPage}
                  onClick={() => loadJobs(filters, pagination.page - 1)}
                >
                  Previous
                </button>
                <span className="muted">
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} jobs)
                </span>
                <button
                  className="secondary"
                  disabled={!pagination.hasNextPage}
                  onClick={() => loadJobs(filters, pagination.page + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </section>
        )}

        {tab === 'applications' && user?.role === 'job_seeker' && (
          <section>
            <h2>My Applications</h2>
            {myApplications.length === 0 ? (
              <div className="card muted">You have not applied to any jobs yet.</div>
            ) : (
              myApplications.map((app) => (
                <div className="card" key={app.applicationId}>
                  <div className="between">
                    <div>
                      <h3 style={{ margin: '0 0 4px' }}>{app.job?.jobTitle}</h3>
                      <div className="muted">
                        {app.job?.companyName} · {app.job?.location}
                        {app.job?.jobType ? ` · ${app.job.jobType.replace('_', ' ')}` : ''}
                        {app.appliedAt ? ` · Applied ${formatDate(app.appliedAt)}` : ''}
                      </div>
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                      {app.job?.status && (
                        <span className={`badge ${app.job.status}`}>Job: {app.job.status}</span>
                      )}
                      <span className={`badge ${app.applicationStatus}`}>
                        {app.applicationStatus.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                  {app.coverLetter && <p style={{ marginTop: 8 }}>{app.coverLetter}</p>}
                  <div className="row" style={{ marginTop: 10 }}>
                    {app.resumeUrl && (
                      <a
                        className="muted"
                        href={app.resumeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Submitted Resume
                      </a>
                    )}
                    <button
                      type="button"
                      className="danger"
                      onClick={() => handleWithdrawApplication(app.applicationId)}
                    >
                      Withdraw
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {tab === 'employer' && user?.role === 'employer' && (
          <section>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Post a New Job</h3>
              <form onSubmit={handleCreateJob}>
                <JobFormFields idPrefix="new-job" form={newJob} onChange={setNewJob} />
                <button type="submit">Publish Job</button>
              </form>
            </div>

            <h3>Your Posted Jobs</h3>
            {myJobs.length === 0 ? (
              <div className="card muted">No jobs posted yet.</div>
            ) : (
              myJobs.map((job) => (
                <div className="card" key={job.jobId}>
                  <div className="between">
                    <div>
                      <h4 style={{ margin: '0 0 4px' }}>{job.jobTitle}</h4>
                      <div className="muted">
                        {job.location} · {job.jobType.replace('_', ' ')}
                        {job.salaryRange ? ` · ${job.salaryRange}` : ''} · Applicants:{' '}
                        {job.applicationCount ?? 0}
                      </div>
                    </div>
                    <span className={`badge ${job.status}`}>{job.status}</span>
                  </div>
                  <div className="row" style={{ marginTop: 10 }}>
                    <button
                      className="secondary"
                      onClick={() => handleViewApplicants(job.jobId)}
                    >
                      View Applicants
                    </button>
                    <button
                      className="secondary"
                      onClick={() =>
                        editingJobId === job.jobId
                          ? setEditingJobId(null)
                          : handleEditJobStart(job)
                      }
                    >
                      {editingJobId === job.jobId ? 'Cancel Edit' : 'Edit'}
                    </button>
                    <button className="secondary" onClick={() => handleToggleJobStatus(job)}>
                      {job.status === 'open' ? 'Close Job' : 'Reopen Job'}
                    </button>
                    <button className="danger" onClick={() => handleDeleteJob(job.jobId)}>
                      Delete
                    </button>
                  </div>

                  {editingJobId === job.jobId && (
                    <form
                      onSubmit={(e) => handleEditJobSave(e, job.jobId)}
                      style={{
                        marginTop: 14,
                        borderTop: '1px solid var(--border)',
                        paddingTop: 12,
                      }}
                    >
                      <JobFormFields
                        idPrefix={`edit-job-${job.jobId}`}
                        form={editJobForm}
                        onChange={setEditJobForm}
                      />
                      <div className="row">
                        <button type="submit">Save Changes</button>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => setEditingJobId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {selectedJobApplicants === job.jobId && (
                    <div
                      style={{
                        marginTop: 14,
                        borderTop: '1px solid var(--border)',
                        paddingTop: 12,
                      }}
                    >
                      <strong>Applicants</strong>
                      {applicants.length === 0 ? (
                        <p className="muted">No applicants yet.</p>
                      ) : (
                        applicants.map((app) => (
                          <div key={app.applicationId} className="card" style={{ marginTop: 8 }}>
                            <div className="between">
                              <div>
                                <strong>{app.applicant?.name}</strong>{' '}
                                <span className="muted">({app.applicant?.email})</span>
                                {app.appliedAt && (
                                  <span className="muted"> · Applied {formatDate(app.appliedAt)}</span>
                                )}
                                {app.applicant?.education && (
                                  <div className="muted">
                                    Education: {app.applicant.education}
                                  </div>
                                )}
                                {app.applicant?.experience && (
                                  <div className="muted">
                                    Experience: {app.applicant.experience}
                                  </div>
                                )}
                                {app.applicant?.skills?.length > 0 && (
                                  <div className="row" style={{ marginTop: 6 }}>
                                    {app.applicant.skills.map((skill) => (
                                      <span className="badge" key={skill}>
                                        {skill}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <div className="row" style={{ gap: 8 }}>
                                <select
                                  aria-label={`Application status for ${app.applicant?.name || 'applicant'}`}
                                  style={{ width: 'auto' }}
                                  value={statusDrafts[app.applicationId] ?? app.applicationStatus}
                                  onChange={(e) =>
                                    setStatusDrafts((prev) => ({
                                      ...prev,
                                      [app.applicationId]: e.target.value,
                                    }))
                                  }
                                >
                                  {APP_STATUSES.map((s) => (
                                    <option key={s} value={s}>
                                      {s.replace('_', ' ')}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={
                                    savingStatusId === app.applicationId ||
                                    (statusDrafts[app.applicationId] ?? app.applicationStatus) ===
                                      app.applicationStatus
                                  }
                                  onClick={() =>
                                    handleStatusChange(
                                      app.applicationId,
                                      statusDrafts[app.applicationId] ?? app.applicationStatus
                                    )
                                  }
                                >
                                  {savingStatusId === app.applicationId ? 'Saving...' : 'Save'}
                                </button>
                              </div>
                            </div>
                            {app.coverLetter && (
                              <p style={{ margin: '8px 0 0' }}>{app.coverLetter}</p>
                            )}
                            {(app.resumeUrl || app.applicant?.resumeUrl) && (
                              <div style={{ marginTop: 8 }}>
                                <button
                                  type="button"
                                  className="secondary"
                                  onClick={() =>
                                    api
                                      .downloadCandidateResume(app.applicationId)
                                      .catch((err) => setError(err.message))
                                  }
                                >
                                  View / Download Resume
                                </button>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </section>
        )}

        {tab === 'profile' && user && profile && (
          <section className="card">
            <h2 style={{ marginTop: 0 }}>Profile ({user.role.replace('_', ' ')})</h2>
            <p className="muted" style={{ marginTop: -4, marginBottom: 14 }}>
              Account: <strong>{user.name}</strong> ({user.email})
            </p>
            <form onSubmit={handleProfileSave}>
              {user.role === 'employer' ? (
                <>
                  <div className="field">
                    <label htmlFor="emp-company">Company Name</label>
                    <input
                      id="emp-company"
                      value={profileForm.companyName || ''}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, companyName: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="emp-website">Website</label>
                    <input
                      id="emp-website"
                      value={profileForm.website || ''}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, website: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="emp-desc">Company Description</label>
                    <textarea
                      id="emp-desc"
                      value={profileForm.companyDescription || ''}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          companyDescription: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="emp-location">Location</label>
                    <input
                      id="emp-location"
                      value={profileForm.location || ''}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, location: e.target.value })
                      }
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="field">
                    <label htmlFor="seeker-skills">Skills (comma-separated)</label>
                    <input
                      id="seeker-skills"
                      value={
                        Array.isArray(profileForm.skills)
                          ? profileForm.skills.join(', ')
                          : profileForm.skills || ''
                      }
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, skills: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="seeker-education">Education</label>
                    <input
                      id="seeker-education"
                      value={profileForm.education || ''}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, education: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="seeker-experience">Experience</label>
                    <textarea
                      id="seeker-experience"
                      value={profileForm.experience || ''}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, experience: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="seeker-resume-url">Resume URL</label>
                    <input
                      id="seeker-resume-url"
                      value={profileForm.resumeUrl || ''}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, resumeUrl: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="seeker-resume-file">
                      Upload Resume (PDF, DOC, DOCX — max 5MB)
                    </label>
                    <div className="row">
                      <input
                        id="seeker-resume-file"
                        type="file"
                        accept=".pdf,.doc,.docx"
                        onChange={handleResumeFileChange}
                      />
                      {profile.resumeUrl && (
                        <button
                          type="button"
                          className="danger"
                          onClick={handleResumeDelete}
                        >
                          Remove Resume
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
              <button type="submit">Save Profile</button>
            </form>
          </section>
        )}
      </main>
    </>
  );
}
