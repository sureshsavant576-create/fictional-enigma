import { useEffect, useRef, useState } from 'react';
import { api, getToken, setToken } from './api/client';

const JOB_TYPES = ['full_time', 'part_time', 'contract', 'internship', 'remote'];
const APP_STATUSES = ['applied', 'under_review', 'shortlisted', 'rejected', 'selected'];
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

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [tab, setTab] = useState('jobs');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(Boolean(getToken()));

  const [authMode, setAuthMode] = useState('login');
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [authForm, setAuthForm] = useState({
    email: '',
    password: '',
    name: '',
    role: 'job_seeker',
    companyName: '',
    location: '',
  });

  const [jobs, setJobs] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [filters, setFilters] = useState({
    search: '',
    location: '',
    minSalary: 0,
    jobType: '',
    status: '',
  });
  const [applyingJobId, setApplyingJobId] = useState(null);
  const [applyForm, setApplyForm] = useState({ coverLetter: '', resumeUrl: '' });

  const [myApplications, setMyApplications] = useState([]);
  const [myJobs, setMyJobs] = useState([]);
  const [newJob, setNewJob] = useState({
    jobTitle: '',
    description: '',
    location: '',
    jobType: 'full_time',
    salaryMinK: 50,
    salaryMaxK: 100,
    requiredSkills: '',
  });
  const [selectedJobApplicants, setSelectedJobApplicants] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [statusDrafts, setStatusDrafts] = useState({});
  const [savingStatusId, setSavingStatusId] = useState(null);
  const [profileForm, setProfileForm] = useState({});
  const jobsRequestIdRef = useRef(0);
  const filterDebounceRef = useRef(null);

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

  function scheduleFilterLoad(nextFilters, delayMs = 200) {
    if (filterDebounceRef.current) {
      clearTimeout(filterDebounceRef.current);
    }
    if (delayMs === 0) {
      loadJobs(nextFilters, 1);
      return;
    }
    filterDebounceRef.current = setTimeout(() => {
      loadJobs(nextFilters, 1);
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
  }, []);

  useEffect(() => {
    if (!user) return;
    if (user.role === 'job_seeker') {
      loadMyApplications();
    } else if (tab === 'employer' && user.role === 'employer') {
      loadMyJobs();
    }
  }, [tab, user]);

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
      setTab(res.data.user.role === 'employer' ? 'employer' : 'jobs');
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
    setMyApplications([]);
    setTab('jobs');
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

  async function handleCreateJob(e) {
    e.preventDefault();
    clearMessages();
    try {
      const payload = {
        jobTitle: newJob.jobTitle,
        description: newJob.description,
        location: newJob.location,
        jobType: newJob.jobType,
        salaryRange: `$${newJob.salaryMinK}k - $${newJob.salaryMaxK}k`,
        requiredSkills: newJob.requiredSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      await api.createJob(payload);
      setNotice('Job posted!');
      setNewJob({
        jobTitle: '',
        description: '',
        location: '',
        jobType: 'full_time',
        salaryMinK: 50,
        salaryMaxK: 100,
        requiredSkills: '',
      });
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
              setTab('jobs');
              loadJobs();
            }}
          >
            Browse Jobs
          </button>
          {user?.role === 'job_seeker' && (
            <button
              className={`secondary ${tab === 'applications' ? 'active-tab' : ''}`}
              onClick={() => {
                clearMessages();
                setTab('applications');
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
                setTab('employer');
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
                  setTab('profile');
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
                setTab('auth');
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
                    <label>Role</label>
                    <select
                      value={authForm.role}
                      onChange={(e) => setAuthForm({ ...authForm, role: e.target.value })}
                    >
                      <option value="job_seeker">Job Seeker</option>
                      <option value="employer">Employer</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Name</label>
                    <input
                      required
                      value={authForm.name}
                      onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    />
                  </div>
                  {authForm.role === 'employer' && (
                    <>
                      <div className="field">
                        <label>Company Name</label>
                        <input
                          required
                          value={authForm.companyName}
                          onChange={(e) =>
                            setAuthForm({ ...authForm, companyName: e.target.value })
                          }
                        />
                      </div>
                      <div className="field">
                        <label>Location</label>
                        <input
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
                <label>Email</label>
                <input
                  type="email"
                  required
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                />
              </div>

              <div className="field">
                <label>Password</label>
                <input
                  type="password"
                  required
                  value={authForm.password}
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => setPasswordFocused(false)}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                />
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
              className="card row"
              onSubmit={(e) => {
                e.preventDefault();
                clearMessages();
                scheduleFilterLoad(filters, 0);
              }}
            >
              <input
                style={{ flex: 2 }}
                placeholder="Search title, skills, or company..."
                value={filters.search}
                onChange={(e) => {
                  const next = { ...filters, search: e.target.value };
                  setFilters(next);
                  scheduleFilterLoad(next, 250);
                }}
              />
              <input
                style={{ flex: 1 }}
                placeholder="Location"
                value={filters.location}
                onChange={(e) => {
                  const next = { ...filters, location: e.target.value };
                  setFilters(next);
                  scheduleFilterLoad(next, 250);
                }}
              />
              <div style={{ flex: 1, minWidth: 160 }}>
                <label style={{ marginBottom: 2 }}>
                  Min Salary:{' '}
                  {Number(filters.minSalary) > 0
                    ? `$${Number(filters.minSalary) / 1000}k+`
                    : 'Any'}
                </label>
                <input
                  type="range"
                  min="0"
                  max="300000"
                  step="10000"
                  value={filters.minSalary}
                  onChange={(e) => {
                    const next = { ...filters, minSalary: Number(e.target.value) };
                    setFilters(next);
                    scheduleFilterLoad(next, 150);
                  }}
                />
              </div>
              <select
                style={{ flex: 1 }}
                value={filters.jobType}
                onChange={(e) => {
                  const next = { ...filters, jobType: e.target.value };
                  setFilters(next);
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
              <select
                style={{ flex: 1 }}
                value={filters.status}
                onChange={(e) => {
                  const next = { ...filters, status: e.target.value };
                  setFilters(next);
                  scheduleFilterLoad(next, 0);
                }}
              >
                <option value="">All (Open & Closed)</option>
                <option value="open">Open</option>
                <option value="closed">Closed</option>
              </select>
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
                    const reset = {
                      search: '',
                      location: '',
                      minSalary: 0,
                      jobType: '',
                      status: '',
                    };
                    setFilters(reset);
                    clearMessages();
                    scheduleFilterLoad(reset, 0);
                  }}
                >
                  Clear
                </button>
              )}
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
                          <label>Cover Letter *</label>
                          <textarea
                            required
                            placeholder="Briefly explain why you are a good fit for this role..."
                            value={applyForm.coverLetter}
                            onChange={(e) =>
                              setApplyForm({ ...applyForm, coverLetter: e.target.value })
                            }
                          />
                        </div>
                        <div className="field">
                          <label>Resume URL *</label>
                          <input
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
                    <button className="secondary" onClick={() => setTab('auth')}>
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
                      </div>
                    </div>
                    <span className={`badge ${app.applicationStatus}`}>
                      {app.applicationStatus.replace('_', ' ')}
                    </span>
                  </div>
                  {app.coverLetter && <p style={{ marginTop: 8 }}>{app.coverLetter}</p>}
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
                <div className="grid-2">
                  <div className="field">
                    <label>Job Title</label>
                    <input
                      required
                      value={newJob.jobTitle}
                      onChange={(e) => setNewJob({ ...newJob, jobTitle: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Location</label>
                    <input
                      required
                      value={newJob.location}
                      onChange={(e) => setNewJob({ ...newJob, location: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Job Type</label>
                    <select
                      value={newJob.jobType}
                      onChange={(e) => setNewJob({ ...newJob, jobType: e.target.value })}
                    >
                      {JOB_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t.replace('_', ' ')}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>
                      Salary Range: ${newJob.salaryMinK}k – ${newJob.salaryMaxK}k
                    </label>
                    <div className="row">
                      <input
                        type="range"
                        min="20"
                        max="300"
                        step="5"
                        value={newJob.salaryMinK}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setNewJob({
                            ...newJob,
                            salaryMinK: val,
                            salaryMaxK: Math.max(val, newJob.salaryMaxK),
                          });
                        }}
                      />
                      <input
                        type="range"
                        min="20"
                        max="300"
                        step="5"
                        value={newJob.salaryMaxK}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setNewJob({
                            ...newJob,
                            salaryMaxK: val,
                            salaryMinK: Math.min(val, newJob.salaryMinK),
                          });
                        }}
                      />
                    </div>
                  </div>
                </div>
                <div className="field">
                  <label>Required Skills (comma-separated)</label>
                  <input
                    placeholder="Node.js, React, SQL"
                    value={newJob.requiredSkills}
                    onChange={(e) =>
                      setNewJob({ ...newJob, requiredSkills: e.target.value })
                    }
                  />
                </div>
                <div className="field">
                  <label>Description</label>
                  <textarea
                    required
                    value={newJob.description}
                    onChange={(e) => setNewJob({ ...newJob, description: e.target.value })}
                  />
                </div>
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
                        {job.location} · Applicants: {job.applicationCount ?? 0}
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
                    <button className="secondary" onClick={() => handleToggleJobStatus(job)}>
                      {job.status === 'open' ? 'Close Job' : 'Reopen Job'}
                    </button>
                    <button className="danger" onClick={() => handleDeleteJob(job.jobId)}>
                      Delete
                    </button>
                  </div>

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
                                {app.applicant?.experience && (
                                  <div className="muted">{app.applicant.experience}</div>
                                )}
                              </div>
                              <div className="row" style={{ gap: 8 }}>
                                <select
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
            <form onSubmit={handleProfileSave}>
              {user.role === 'employer' ? (
                <>
                  <div className="field">
                    <label>Company Name</label>
                    <input
                      value={profileForm.companyName || ''}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, companyName: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Website</label>
                    <input
                      value={profileForm.website || ''}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, website: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Company Description</label>
                    <textarea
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
                    <label>Location</label>
                    <input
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
                    <label>Skills (comma-separated)</label>
                    <input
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
                    <label>Education</label>
                    <input
                      value={profileForm.education || ''}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, education: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Experience</label>
                    <textarea
                      value={profileForm.experience || ''}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, experience: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Resume URL</label>
                    <input
                      value={profileForm.resumeUrl || ''}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, resumeUrl: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Upload Resume (PDF, DOC, DOCX — max 5MB)</label>
                    <div className="row">
                      <input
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
