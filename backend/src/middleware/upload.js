const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const env = require('../config/env');
const { BadRequestError } = require('../utils/errors');

const RESUME_UPLOAD_DIR =
  env.nodeEnv === 'test'
    ? path.join(os.tmpdir(), 'onehash-test-resumes')
    : path.resolve(__dirname, '../../uploads/resumes');

fs.mkdirSync(RESUME_UPLOAD_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.doc', '.docx']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream', // some clients/curl send octet-stream for .pdf/.docx
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(RESUME_UPLOAD_DIR, { recursive: true });
    cb(null, RESUME_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.pdf';
    const safeName = `resume-u${req.user.id}-${crypto.randomUUID()}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new BadRequestError('Only PDF, DOC, and DOCX resume files are allowed'));
    }
    return cb(null, true);
  },
});

function handleResumeUpload(req, res, next) {
  upload.single('resume')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new BadRequestError('Resume file size must not exceed 5MB'));
      }
      return next(new BadRequestError(err.message));
    }
    return next(err);
  });
}

function validateResumeFileSignature(filePath, originalName) {
  const ext = path.extname(originalName || '').toLowerCase();
  const fd = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(8);
    const bytesRead = fs.readSync(fd, header, 0, 8, 0);
    if (bytesRead < 4) {
      return false;
    }
    if (ext === '.pdf') {
      return header.subarray(0, 5).toString('ascii') === '%PDF-';
    }
    if (ext === '.docx') {
      // DOCX is a ZIP archive starting with PK\x03\x04
      return header[0] === 0x50 && header[1] === 0x4b;
    }
    if (ext === '.doc') {
      // Legacy DOC (OLE2 compound file): D0 CF 11 E0
      return (
        header[0] === 0xd0 &&
        header[1] === 0xcf &&
        header[2] === 0x11 &&
        header[3] === 0xe0
      );
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

module.exports = {
  RESUME_UPLOAD_DIR,
  handleResumeUpload,
  validateResumeFileSignature,
};
