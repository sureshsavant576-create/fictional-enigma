process.env.NODE_ENV = 'test';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { initDatabase, closeDatabase, getDb } = require('../src/db/connection');
const createApp = require('../src/app');

describe('OneHash Database Schema & REST API', () => {
  let app;
  let employerToken;
  let otherEmployerToken;
  let seekerToken;
  let createdJobId;
  let createdApplicationId;

  before(() => {
    initDatabase(':memory:');
    app = createApp();
  });

  after(() => {
    closeDatabase();
  });

  it('creates all 5 tables, foreign keys, and indexes', () => {
    const db = getDb();
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((r) => r.name)
      .sort();

    assert.deepEqual(tables, [
      'applications',
      'employer_profiles',
      'job_seeker_profiles',
      'jobs',
      'revoked_tokens',
      'users',
    ]);

    const indexes = db
      .prepare("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%'")
      .all()
      .map((r) => r.name);

    assert.ok(indexes.includes('idx_jobs_employer_id'));
    assert.ok(indexes.includes('idx_applications_job_id'));
    assert.ok(indexes.includes('idx_applications_seeker_id'));
  });

  it('registers an Employer and a Job Seeker, and rejects duplicate email', async () => {
    const empRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice HR',
      email: 'hr@acme.io',
      password: 'Password@123',
      role: 'employer',
      companyName: 'Acme Corp',
      location: 'Remote',
    });
    assert.equal(empRes.status, 201);
    assert.equal(empRes.body.data.user.role, 'employer');
    assert.equal(empRes.body.data.profile.companyName, 'Acme Corp');
    employerToken = empRes.body.data.token;

    const emp2Res = await request(app).post('/api/v1/auth/register').send({
      name: 'Bob Recruiter',
      email: 'talent@beta.io',
      password: 'Password@123',
      role: 'employer',
      companyName: 'Beta Labs',
    });
    assert.equal(emp2Res.status, 201);
    otherEmployerToken = emp2Res.body.data.token;

    const seekerRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Charlie Dev',
      email: 'dev@onehash.io',
      password: 'Password@123',
      role: 'job_seeker',
    });
    assert.equal(seekerRes.status, 201);
    assert.equal(seekerRes.body.data.user.role, 'job_seeker');
    seekerToken = seekerRes.body.data.token;

    const dupRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Charlie Dup',
      email: 'dev@onehash.io',
      password: 'Password@123',
      role: 'job_seeker',
    });
    assert.equal(dupRes.status, 409);
  });

  it('logs in and updates Job Seeker profile (skills, education, experience, resumeUrl)', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'dev@onehash.io',
      password: 'Password@123',
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.body.data.token);

    const updateRes = await request(app)
      .patch('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${seekerToken}`)
      .send({
        skills: ['Node.js', 'SQLite'],
        education: 'B.Tech Computer Science',
        experience: '4 years as Backend Engineer',
        resumeUrl: 'https://example.com/charlie.pdf',
      });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.profile.education, 'B.Tech Computer Science');
    assert.equal(updateRes.body.data.profile.experience, '4 years as Backend Engineer');
    assert.deepEqual(updateRes.body.data.profile.skills, ['Node.js', 'SQLite']);
  });

  it('enforces role-based access and ownership on Jobs', async () => {
    const forbiddenCreate = await request(app)
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${seekerToken}`)
      .send({
        jobTitle: 'Unauthorized Job',
        description: 'Should fail for job seeker',
        location: 'Remote',
        jobType: 'full_time',
      });
    assert.equal(forbiddenCreate.status, 403);

    const createRes = await request(app)
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        jobTitle: 'Senior Node.js Engineer',
        description: 'Build scalable REST APIs for OneHash.',
        requiredSkills: ['Node.js', 'Express', 'SQL'],
        location: 'Remote',
        salaryRange: '$90k - $130k',
        jobType: 'remote',
      });
    assert.equal(createRes.status, 201);
    createdJobId = createRes.body.data.jobId;

    const otherUpdate = await request(app)
      .patch(`/api/v1/jobs/${createdJobId}`)
      .set('Authorization', `Bearer ${otherEmployerToken}`)
      .send({ jobTitle: 'Hijacked Title' });
    assert.equal(otherUpdate.status, 403);
  });

  it('lists and filters jobs publicly', async () => {
    const listRes = await request(app).get('/api/v1/jobs?search=Node.js&jobType=remote');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.length, 1);
    assert.equal(listRes.body.data[0].salaryRange, '$90k - $130k');

    const salaryRes = await request(app).get('/api/v1/jobs?minSalary=100000&location=Remote');
    assert.equal(salaryRes.status, 200);
    assert.equal(salaryRes.body.data.length, 1);

    const highSalaryRes = await request(app).get('/api/v1/jobs?minSalary=200000');
    assert.equal(highSalaryRes.status, 200);
    assert.equal(highSalaryRes.body.data.length, 0);

    const typeSearchRes = await request(app).get('/api/v1/jobs?search=remote&location=%20%20');
    assert.equal(typeSearchRes.status, 200);
    assert.equal(typeSearchRes.body.data.length, 1);
  });

  it('allows Job Seeker to apply, requires content, prevents duplicates, and lets Employer update status', async () => {
    const emptyCoverRes = await request(app)
      .post(`/api/v1/applications/jobs/${createdJobId}`)
      .set('Authorization', `Bearer ${seekerToken}`)
      .send({
        resumeUrl: 'https://example.com/resume.pdf',
        coverLetter: '   ',
      });
    assert.equal(emptyCoverRes.status, 422);

    const noResumeSeeker = await request(app).post('/api/v1/auth/register').send({
      name: 'No Resume Seeker',
      email: 'noresume@onehash.io',
      password: 'Password@123',
      role: 'job_seeker',
    });
    const missingResumeRes = await request(app)
      .post(`/api/v1/applications/jobs/${createdJobId}`)
      .set('Authorization', `Bearer ${noResumeSeeker.body.data.token}`)
      .send({
        coverLetter: 'Excited to build OneHash!',
      });
    assert.equal(missingResumeRes.status, 400);

    const applyRes = await request(app)
      .post(`/api/v1/applications/jobs/${createdJobId}`)
      .set('Authorization', `Bearer ${seekerToken}`)
      .send({
        resumeUrl: 'https://example.com/resume.pdf',
        coverLetter: 'Excited to build OneHash!',
      });
    assert.equal(applyRes.status, 201);
    createdApplicationId = applyRes.body.data.applicationId;
    assert.equal(applyRes.body.data.applicationStatus, 'applied');
    assert.ok(applyRes.body.data.appliedAt);
    assert.ok(applyRes.body.data.updatedAt);

    const dupApply = await request(app)
      .post(`/api/v1/applications/jobs/${createdJobId}`)
      .set('Authorization', `Bearer ${seekerToken}`)
      .send({
        resumeUrl: 'https://example.com/resume.pdf',
        coverLetter: 'Re-applying to the same job',
      });
    assert.equal(dupApply.status, 409);

    const statusRes = await request(app)
      .patch(`/api/v1/applications/${createdApplicationId}/status`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ applicationStatus: 'shortlisted' });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.data.applicationStatus, 'shortlisted');
  });

  it('returns 404 for unknown routes and 422 for validation errors', async () => {
    const notFound = await request(app).get('/api/v1/unknown-endpoint');
    assert.equal(notFound.status, 404);
    assert.equal(notFound.body.error.code, 'NOT_FOUND');

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'not-an-email',
      password: '',
    });
    assert.equal(badLogin.status, 422);
    assert.equal(badLogin.body.error.code, 'VALIDATION_ERROR');

    const weakRegister = await request(app).post('/api/v1/auth/register').send({
      name: 'Weak Pw User',
      email: 'weakpw@onehash.io',
      password: 'password123',
      role: 'job_seeker',
    });
    assert.equal(weakRegister.status, 422);
    assert.equal(weakRegister.body.error.code, 'VALIDATION_ERROR');
  });

  it('blocks unauthenticated/invalid tokens and revokes token on logout', async () => {
    const noAuth = await request(app).get('/api/v1/auth/me');
    assert.equal(noAuth.status, 401);

    const badToken = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    assert.equal(badToken.status, 401);

    // Logout revokes the current token
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${seekerToken}`);
    assert.equal(logoutRes.status, 200);

    // Reusing the revoked token is rejected
    const afterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${seekerToken}`);
    assert.equal(afterLogout.status, 401);
    assert.match(afterLogout.body.error.message, /revoked/i);

    // Fresh login issues a new valid token
    const relogin = await request(app).post('/api/v1/auth/login').send({
      email: 'dev@onehash.io',
      password: 'Password@123',
    });
    assert.equal(relogin.status, 200);
    const freshToken = relogin.body.data.token;
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${freshToken}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.email, 'dev@onehash.io');

    // Job Seeker dedicated profile, resume upload/download/delete, and search/filter
    const profileRes = await request(app)
      .get('/api/v1/job-seeker/profile')
      .set('Authorization', `Bearer ${freshToken}`);
    assert.equal(profileRes.status, 200);

    const uploadRes = await request(app)
      .post('/api/v1/job-seeker/resume')
      .set('Authorization', `Bearer ${freshToken}`)
      .attach('resume', Buffer.from('%PDF-1.4 fake resume content'), 'charlie-resume.pdf');
    assert.equal(uploadRes.status, 200);
    assert.match(uploadRes.body.data.resumeUrl, /^\/api\/v1\/job-seeker\/resume\/file\//);

    const downloadRes = await request(app)
      .get('/api/v1/job-seeker/resume')
      .set('Authorization', `Bearer ${freshToken}`);
    assert.equal(downloadRes.status, 200);

    const deleteRes = await request(app)
      .delete('/api/v1/job-seeker/resume')
      .set('Authorization', `Bearer ${freshToken}`);
    assert.equal(deleteRes.status, 200);
    assert.equal(deleteRes.body.data.resumeUrl, '');

    // Search by skill & company, filter by location & salary
    const skillSearch = await request(app).get('/api/v1/jobs?skills=Express,SQL&company=Acme&location=Remote&salary=90k');
    assert.equal(skillSearch.status, 200);
    assert.equal(skillSearch.body.data.length, 1);

    // Track single application by ID
    const appById = await request(app)
      .get(`/api/v1/applications/${createdApplicationId}`)
      .set('Authorization', `Bearer ${freshToken}`);
    assert.equal(appById.status, 200);
    assert.equal(appById.body.data.applicationStatus, 'shortlisted');
  });

  it('supports Employer profile, job status (active/closed), candidate profiles, resumes, and shortlisting', async () => {
    // Update & fetch Employer company profile
    const updateEmp = await request(app)
      .patch('/api/v1/employer/profile')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        companyDescription: 'Building developer tools',
        website: 'https://acme.io',
      });
    assert.equal(updateEmp.status, 200);
    assert.equal(updateEmp.body.data.website, 'https://acme.io');

    // View all posted jobs via /employer/jobs
    const myJobs = await request(app)
      .get('/api/v1/employer/jobs')
      .set('Authorization', `Bearer ${employerToken}`);
    assert.equal(myJobs.status, 200);
    assert.equal(myJobs.body.data.length, 1);

    // Manage job status: close then reopen via 'active'
    const closeRes = await request(app)
      .patch(`/api/v1/jobs/${createdJobId}/status`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ status: 'closed' });
    assert.equal(closeRes.status, 200);
    assert.equal(closeRes.body.data.status, 'closed');

    const reopenRes = await request(app)
      .patch(`/api/v1/jobs/${createdJobId}/status`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ status: 'active' });
    assert.equal(reopenRes.status, 200);
    assert.equal(reopenRes.body.data.status, 'open');

    // View applicants & access candidate profile + resume
    const applicantsRes = await request(app)
      .get(`/api/v1/applications/jobs/${createdJobId}`)
      .set('Authorization', `Bearer ${employerToken}`);
    assert.equal(applicantsRes.status, 200);
    const seekerId = applicantsRes.body.data[0].seekerId;
    assert.deepEqual(applicantsRes.body.data[0].applicant.skills, ['Node.js', 'SQLite']);

    const candProfile = await request(app)
      .get(`/api/v1/employer/candidates/${seekerId}`)
      .set('Authorization', `Bearer ${employerToken}`);
    assert.equal(candProfile.status, 200);
    assert.equal(candProfile.body.data.education, 'B.Tech Computer Science');

    // Other employer who did not receive an application from this candidate is forbidden
    const forbiddenCand = await request(app)
      .get(`/api/v1/employer/candidates/${seekerId}`)
      .set('Authorization', `Bearer ${otherEmployerToken}`);
    assert.equal(forbiddenCand.status, 403);

    // Access candidate resume for own application; other employer is forbidden
    const resumeRes = await request(app)
      .get(`/api/v1/employer/applications/${createdApplicationId}/resume`)
      .set('Authorization', `Bearer ${employerToken}`);
    assert.equal(resumeRes.status, 200);
    assert.equal(resumeRes.body.data.resumeUrl, 'https://example.com/resume.pdf');

    const forbiddenResume = await request(app)
      .get(`/api/v1/employer/applications/${createdApplicationId}/resume`)
      .set('Authorization', `Bearer ${otherEmployerToken}`);
    assert.equal(forbiddenResume.status, 403);

    // Shortlist candidate via dedicated endpoint
    const shortlistRes = await request(app)
      .patch(`/api/v1/applications/${createdApplicationId}/shortlist`)
      .set('Authorization', `Bearer ${employerToken}`);
    assert.equal(shortlistRes.status, 200);
    assert.equal(shortlistRes.body.data.applicationStatus, 'shortlisted');
  });

  it('validates resume file type, magic bytes, size, replacement, and employer download', async () => {
    // Reject disallowed extension
    const badExt = await request(app)
      .post('/api/v1/job-seeker/resume')
      .set('Authorization', `Bearer ${seekerToken}`)
      .attach('resume', Buffer.from('plain text'), 'notes.txt');
    // Note: seekerToken was revoked earlier, so re-login as seeker first
    assert.equal(badExt.status, 401);

    const seekerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'dev@onehash.io',
      password: 'Password@123',
    });
    const activeSeekerToken = seekerLogin.body.data.token;

    const invalidType = await request(app)
      .post('/api/v1/job-seeker/resume')
      .set('Authorization', `Bearer ${activeSeekerToken}`)
      .attach('resume', Buffer.from('plain text'), 'notes.txt');
    assert.equal(invalidType.status, 400);

    // Reject spoofed PDF (wrong magic bytes)
    const spoofedPdf = await request(app)
      .post('/api/v1/job-seeker/resume')
      .set('Authorization', `Bearer ${activeSeekerToken}`)
      .attach('resume', Buffer.from('NOT_A_PDF_HEADER'), 'fake.pdf');
    assert.equal(spoofedPdf.status, 400);

    // Reject oversized file (> 5MB)
    const oversized = Buffer.concat([
      Buffer.from('%PDF-1.4 '),
      Buffer.alloc(5 * 1024 * 1024 + 64, 0x41),
    ]);
    const tooBig = await request(app)
      .post('/api/v1/job-seeker/resume')
      .set('Authorization', `Bearer ${activeSeekerToken}`)
      .attach('resume', oversized, 'huge.pdf');
    assert.equal(tooBig.status, 400);

    // Upload valid PDF, then replace with valid DOCX
    const pdfRes = await request(app)
      .post('/api/v1/job-seeker/resume')
      .set('Authorization', `Bearer ${activeSeekerToken}`)
      .attach('resume', Buffer.from('%PDF-1.4 valid pdf'), 'v1.pdf');
    assert.equal(pdfRes.status, 200);
    const firstUrl = pdfRes.body.data.resumeUrl;

    const docxBuffer = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    const docxRes = await request(app)
      .post('/api/v1/job-seeker/resume')
      .set('Authorization', `Bearer ${activeSeekerToken}`)
      .attach('resume', docxBuffer, 'v2.docx');
    assert.equal(docxRes.status, 200);
    assert.notEqual(docxRes.body.data.resumeUrl, firstUrl);
    assert.match(docxRes.body.data.resumeUrl, /\.docx$/);

    // Create a second job and apply without specifying resumeUrl (auto-uses uploaded DOCX)
    const job2Res = await request(app)
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        jobTitle: 'Staff API Architect',
        description: 'Design resilient backend systems for OneHash.',
        requiredSkills: ['Node.js', 'Architecture'],
        location: 'Hybrid',
        salaryRange: '$140k - $180k',
        jobType: 'full_time',
      });
    assert.equal(job2Res.status, 201);

    const app2Res = await request(app)
      .post(`/api/v1/applications/jobs/${job2Res.body.data.jobId}`)
      .set('Authorization', `Bearer ${activeSeekerToken}`)
      .send({ coverLetter: 'Using my uploaded DOCX resume' });
    assert.equal(app2Res.status, 201);
    assert.equal(app2Res.body.data.resumeUrl, docxRes.body.data.resumeUrl);

    // Authorized employer downloads the uploaded DOCX resume
    const empDownload = await request(app)
      .get(`/api/v1/employer/applications/${app2Res.body.data.applicationId}/resume?download=true`)
      .set('Authorization', `Bearer ${employerToken}`);
    assert.equal(empDownload.status, 200);
    assert.equal(empDownload.headers['x-content-type-options'], 'nosniff');
    assert.match(empDownload.headers['content-disposition'], /^attachment; filename="candidate-resume\.docx"/);

    // Unauthorized job seeker cannot hit employer resume endpoint
    const seekerBlocked = await request(app)
      .get(`/api/v1/employer/applications/${app2Res.body.data.applicationId}/resume`)
      .set('Authorization', `Bearer ${activeSeekerToken}`);
    assert.equal(seekerBlocked.status, 403);
  });

  it('supports title, keyword (q), pagination, latest sorting, and indexed queries', async () => {
    // By default, jobs are sorted latest-first (Staff API Architect before Senior Node.js Engineer)
    const page1 = await request(app).get('/api/v1/jobs?status=open&page=1&limit=1');
    assert.equal(page1.status, 200);
    assert.equal(page1.body.data.length, 1);
    assert.equal(page1.body.data[0].jobTitle, 'Staff API Architect');
    assert.equal(page1.body.pagination.total, 2);
    assert.equal(page1.body.pagination.totalPages, 2);
    assert.equal(page1.body.pagination.hasNextPage, true);

    const page2 = await request(app).get('/api/v1/jobs?status=open&page=2&limit=1');
    assert.equal(page2.status, 200);
    assert.equal(page2.body.data[0].jobTitle, 'Senior Node.js Engineer');
    assert.equal(page2.body.pagination.hasPrevPage, true);

    // Oldest sorting reverses order
    const oldest = await request(app).get('/api/v1/jobs?sort=oldest&limit=1');
    assert.equal(oldest.status, 200);
    assert.equal(oldest.body.data[0].jobTitle, 'Senior Node.js Engineer');

    // Dedicated title & keyword q search
    const byTitle = await request(app).get('/api/v1/jobs?title=Architect');
    assert.equal(byTitle.status, 200);
    assert.equal(byTitle.body.data.length, 1);
    assert.equal(byTitle.body.data[0].jobTitle, 'Staff API Architect');

    const byKeyword = await request(app).get('/api/v1/jobs?q=Express');
    assert.equal(byKeyword.status, 200);
    assert.equal(byKeyword.body.data.length, 1);
    assert.equal(byKeyword.body.data[0].jobTitle, 'Senior Node.js Engineer');

    // Numeric minSalary filter (slider)
    const highSalary = await request(app).get('/api/v1/jobs?minSalary=150000');
    assert.equal(highSalary.status, 200);
    assert.equal(highSalary.body.data.length, 1);
    assert.equal(highSalary.body.data[0].jobTitle, 'Staff API Architect');

    // Verify SQLite uses idx_jobs_status_created_at for status + latest sort
    const db = getDb();
    const plan = db
      .prepare(
        "EXPLAIN QUERY PLAN SELECT * FROM jobs WHERE status = 'open' ORDER BY created_at DESC, job_id DESC LIMIT 10"
      )
      .all()
      .map((r) => r.detail)
      .join(' ');
    assert.match(plan, /idx_jobs_status_created_at/);
  });

  it('executes full application status lifecycle (applied -> under_review -> shortlisted -> selected/rejected) and enforces closed-job rules', async () => {
    const seekerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'dev@onehash.io',
      password: 'Password@123',
    });
    const activeSeekerToken = seekerLogin.body.data.token;

    // Employer transitions application through Under Review -> Shortlisted -> Selected
    const reviewRes = await request(app)
      .patch(`/api/v1/applications/${createdApplicationId}/status`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ applicationStatus: 'Under Review' });
    assert.equal(reviewRes.status, 200);
    assert.equal(reviewRes.body.data.applicationStatus, 'under_review');

    const selectedRes = await request(app)
      .patch(`/api/v1/applications/${createdApplicationId}/status`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ applicationStatus: 'Selected' });
    assert.equal(selectedRes.status, 200);
    assert.equal(selectedRes.body.data.applicationStatus, 'selected');

    // Job Seeker tracks updated status & timestamps
    const trackRes = await request(app)
      .get(`/api/v1/applications/${createdApplicationId}`)
      .set('Authorization', `Bearer ${activeSeekerToken}`);
    assert.equal(trackRes.status, 200);
    assert.equal(trackRes.body.data.applicationStatus, 'selected');
    assert.ok(trackRes.body.data.appliedAt);
    assert.ok(trackRes.body.data.updatedAt);

    // Job Seeker cannot update application status (403 Forbidden)
    const seekerUpdateBlocked = await request(app)
      .patch(`/api/v1/applications/${createdApplicationId}/status`)
      .set('Authorization', `Bearer ${activeSeekerToken}`)
      .send({ applicationStatus: 'rejected' });
    assert.equal(seekerUpdateBlocked.status, 403);

    // Cannot apply to a closed job
    const closedJobRes = await request(app)
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        jobTitle: 'Closed Position',
        description: 'This job will be closed immediately.',
        location: 'Remote',
        jobType: 'remote',
      });
    const closedJobId = closedJobRes.body.data.jobId;
    await request(app)
      .patch(`/api/v1/jobs/${closedJobId}/status`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ status: 'closed' });

    const applyClosed = await request(app)
      .post(`/api/v1/applications/jobs/${closedJobId}`)
      .set('Authorization', `Bearer ${activeSeekerToken}`)
      .send({ coverLetter: 'Trying closed job' });
    assert.equal(applyClosed.status, 400);
  });

  it('edits and deletes jobs and enforces database foreign key cascade relationships', async () => {
    // Reopen closed job, apply, then delete job and verify applications cascade-delete
    const tempJobRes = await request(app)
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        jobTitle: 'Temp QA Engineer',
        description: 'Temporary job to verify edit, delete, and cascade behavior.',
        location: 'Remote',
        jobType: 'contract',
      });
    assert.equal(tempJobRes.status, 201);
    const tempJobId = tempJobRes.body.data.jobId;

    const editRes = await request(app)
      .patch(`/api/v1/jobs/${tempJobId}`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ jobTitle: 'Updated QA Engineer', salaryRange: '$70k - $90k' });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.jobTitle, 'Updated QA Engineer');

    const seekerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'dev@onehash.io',
      password: 'Password@123',
    });
    const activeSeekerToken = seekerLogin.body.data.token;

    // Job Seeker can withdraw their own application, and cannot withdraw another user's
    const tempWithdrawApp = await request(app)
      .post(`/api/v1/applications/jobs/${tempJobId}`)
      .set('Authorization', `Bearer ${activeSeekerToken}`)
      .send({ coverLetter: 'Testing withdraw' });
    assert.equal(tempWithdrawApp.status, 201);
    const withdrawAppId = tempWithdrawApp.body.data.applicationId;

    const empWithdrawBlocked = await request(app)
      .delete(`/api/v1/applications/${withdrawAppId}`)
      .set('Authorization', `Bearer ${employerToken}`);
    assert.equal(empWithdrawBlocked.status, 403);

    const withdrawRes = await request(app)
      .delete(`/api/v1/applications/${withdrawAppId}`)
      .set('Authorization', `Bearer ${activeSeekerToken}`);
    assert.equal(withdrawRes.status, 200);

    // Re-apply cleanly to test cascade delete on job removal
    const appRes = await request(app)
      .post(`/api/v1/applications/jobs/${tempJobId}`)
      .set('Authorization', `Bearer ${activeSeekerToken}`)
      .send({ coverLetter: 'Applying to temp job' });
    assert.equal(appRes.status, 201);
    const tempAppId = appRes.body.data.applicationId;

    // Delete job as owner employer
    const delRes = await request(app)
      .delete(`/api/v1/jobs/${tempJobId}`)
      .set('Authorization', `Bearer ${employerToken}`);
    assert.equal(delRes.status, 200);

    // Application should be cascade-deleted by SQLite ON DELETE CASCADE
    const fetchDeletedApp = await request(app)
      .get(`/api/v1/applications/${tempAppId}`)
      .set('Authorization', `Bearer ${activeSeekerToken}`);
    assert.equal(fetchDeletedApp.status, 404);
  });
});
