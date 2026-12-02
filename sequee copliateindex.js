const express = require('express');
const mysql = require('mysql');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const envFilePath = path.join(__dirname, '.env');
if (fs.existsSync(envFilePath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envFilePath);
}

const PORT = 3011;
const app = express();

app.use(express.json());

app.use(express.urlencoded({ extended: true }));
const trustedOrigins = new Set([
  'https://schoolzenerp.com',
  'http://localhost:5173',
  'http://localhost:5174',
  ...(process.env.CORS_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean)
]);
app.disable('x-powered-by');
app.use(cors({
  origin(origin, callback) {
    if (!origin || trustedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('Origin not allowed'));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
}));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});


const JWT_SECRET = process.env.JWT_SECRET;
const JWT_ISSUER = 'school-erp';
const JWT_AUDIENCE = 'school-erp-api';
const uploadTypes = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/jpg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/gif': ['.gif'],
  'application/pdf': ['.pdf'],
  'image/webp': ['.webp'],
  'video/mp4': ['.mp4']
};

function isAllowedUploadMetadata(file) {
  const extensions = uploadTypes[file.mimetype];
  return Boolean(
    extensions &&
    extensions.includes(path.extname(file.originalname || '').toLowerCase())
  );
}

function matchesUploadSignature(filePath, mimetype) {
  try {
    const header = Buffer.alloc(16);
    const descriptor = fs.openSync(filePath, 'r');
    let bytesRead;
    try {
      bytesRead = fs.readSync(descriptor, header, 0, header.length, 0);
    } finally {
      fs.closeSync(descriptor);
    }

    const bytes = header.subarray(0, bytesRead);
    if (mimetype === 'image/jpeg' || mimetype === 'image/jpg') {
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    }
    if (mimetype === 'image/png') {
      return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    }
    if (mimetype === 'image/gif') {
      return bytes.subarray(0, 6).toString('ascii') === 'GIF87a' || bytes.subarray(0, 6).toString('ascii') === 'GIF89a';
    }
    if (mimetype === 'application/pdf') {
      return bytes.subarray(0, 5).toString('ascii') === '%PDF-';
    }
    if (mimetype === 'image/webp') {
      return bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
    }
    if (mimetype === 'video/mp4') {
      return bytes.subarray(4, 8).toString('ascii') === 'ftyp';
    }
    return false;
  } catch (error) {
    return false;
  }
}

function validateUploadedFiles(req, res, next) {
  const files = [
    ...(Array.isArray(req.files) ? req.files : []),
    ...(req.file ? [req.file] : [])
  ];

  const invalidFile = files.find((file) =>
    !isAllowedUploadMetadata(file) ||
    !matchesUploadSignature(file.path, file.mimetype)
  );

  if (!invalidFile) {
    if (
      req.auth &&
      !req.auth.is_super_admin &&
      req.body &&
      typeof req.body === 'object' &&
      !Array.isArray(req.body)
    ) {
      const requestedSchoolId = req.body.school_id;
      if (requestedSchoolId && String(requestedSchoolId) !== String(req.auth.school_id)) {
        return removeRejectedUploads(files, res, 403, 'Access denied');
      }
      req.body.school_id = req.auth.school_id;
    }
    return next();
  }

  return removeRejectedUploads(files, res, 400, 'Invalid file content or type');
}

function removeRejectedUploads(files, res, status, message) {
  Promise.all(files.map((file) =>
    fs.promises.unlink(file.path).catch((error) => {
      if (error.code !== 'ENOENT') {
        console.error('Rejected upload cleanup failed');
      }
    })
  )).then(() => {
    res.status(status).json({ success: false, message });
  });
}

function setAuthenticationCookie(res, token) {
  res.cookie('school_erp_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 60 * 60 * 1000,
    path: '/'
  });
}

function getUploadPath(req) {
  const requestedPath = req.path.replace(/^\/+/, '');
  if (!requestedPath || requestedPath.split(/[\\/]/).some((part) => part === '..' || part === '.')) {
    return null;
  }

  const normalizedPath = path.posix.normalize(requestedPath);
  const segments = normalizedPath.split('/');
  if (segments[0] === 'uploads') segments.shift();
  if (segments.includes('temp')) return null;
  if (!['.jpg', '.jpeg', '.png', '.gif', '.webp', '.pdf', '.mp4'].includes(path.extname(normalizedPath).toLowerCase())) {
    return null;
  }

  const uploadRoot = path.resolve(__dirname, 'app', 'uploads');
  const filePath = path.resolve(uploadRoot, ...segments);
  if (!filePath.startsWith(`${uploadRoot}${path.sep}`)) return null;
  return { filePath, segments, storedPath: `uploads/${segments.join('/')}` };
}

function authorizeUploadDownload(req, res, next) {
  const upload = getUploadPath(req);
  if (!upload || !req.auth) {
    return res.status(404).json({ success: false, message: 'File not found' });
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");

  const [category, firstId, secondId] = upload.segments;
  if (category === 'staff' && firstId && secondId) {
    if (String(firstId) !== String(req.auth.school_id)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const sql = `SELECT s.id FROM staff s
      WHERE s.school_id = ? AND s.employee_id = ?
      AND (s.profile_photo = ? OR EXISTS (
        SELECT 1 FROM staff_document d
        WHERE d.school_id = s.school_id AND d.employee_id = s.employee_id
        AND d.document_name_url = ?
      ))
      LIMIT 1`;
    return db.query(sql, [req.auth.school_id, secondId, upload.storedPath, upload.storedPath], (error, rows) => {
      if (error) {
        console.error('Staff file authorization lookup failed');
        return res.status(503).json({ success: false, message: 'File service unavailable' });
      }
      if (!rows[0]) return res.status(404).json({ success: false, message: 'File not found' });
      return next();
    });
  }

  if (category === 'students' && firstId) {
    const schoolId = secondId ? firstId : req.auth.school_id;
    const studentId = secondId || firstId;
    if (String(schoolId) !== String(req.auth.school_id)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    return db.query(
      'SELECT id FROM student_registration WHERE school_id = ? AND student_id = ? LIMIT 1',
      [schoolId, studentId],
      (error, rows) => {
        if (error) {
          console.error('Student file authorization lookup failed');
          return res.status(503).json({ success: false, message: 'File service unavailable' });
        }
        if (!rows[0]) return res.status(404).json({ success: false, message: 'File not found' });
        return next();
      }
    );
  }

  if (category === 'gallery') {
    return db.query(
      'SELECT id FROM gallery_master WHERE school_id = ? AND media_url = ? LIMIT 1',
      [req.auth.school_id, `/${upload.storedPath}`],
      (error, rows) => {
        if (error) {
          console.error('Gallery file authorization lookup failed');
          return res.status(503).json({ success: false, message: 'File service unavailable' });
        }
        if (!rows[0]) return res.status(404).json({ success: false, message: 'File not found' });
        return next();
      }
    );
  }

  if (category === 'events') {
    return db.query(
      'SELECT id FROM event_master WHERE school_id = ? AND image_url = ? LIMIT 1',
      [req.auth.school_id, `/app/${upload.storedPath}`],
      (error, rows) => {
        if (error) {
          console.error('Event file authorization lookup failed');
          return res.status(503).json({ success: false, message: 'File service unavailable' });
        }
        if (!rows[0]) return res.status(404).json({ success: false, message: 'File not found' });
        return next();
      }
    );
  }

  if ((category === 'school' || category === 'schools') && req.auth.school_id) {
    return db.query(
      'SELECT id FROM school_registration WHERE school_id = ? AND (school_logo_url = ? OR school_logo_url = ?) LIMIT 1',
      [req.auth.school_id, `/${upload.storedPath}`, `/app/${upload.storedPath}`],
      (error, rows) => {
        if (error) {
          console.error('School logo authorization lookup failed');
          return res.status(503).json({ success: false, message: 'File service unavailable' });
        }
        if (!rows[0]) return res.status(404).json({ success: false, message: 'File not found' });
        return next();
      }
    );
  }

  if (req.auth.is_super_admin) return next();
  return res.status(404).json({ success: false, message: 'File not found' });
}

function withUploadValidation(multerMiddleware) {
  return (req, res, next) => {
    multerMiddleware(req, res, (error) => {
      if (error) {
        const status = error.code === 'LIMIT_FILE_SIZE' || error.code === 'LIMIT_FILE_COUNT' ? 413 : 400;
        return res.status(status).json({
          success: false,
          message: status === 413 ? 'Upload limit exceeded' : 'Invalid upload'
        });
      }
      return validateUploadedFiles(req, res, next);
    });
  };
}

function authenticateERP(req, res, next) {
  if (
    req.method === 'POST' &&
    (req.path === '/login/authenticate' ||
      req.path === '/super-admin/login' ||
      req.path === '/schools/login')
  ) {
    return next();
  }

  if (!JWT_SECRET || Buffer.byteLength(JWT_SECRET) < 32) {
    return res.status(503).json({
      success: false,
      message: 'Authentication is not configured'
    });
  }

  const authorization = req.get('authorization') || '';
  let match = authorization.match(/^Bearer\s+([^\s]+)$/i);
  if (!match && req.baseUrl === '/app/uploads') {
    const cookieHeader = req.get('cookie') || '';
    const tokenCookie = cookieHeader.split(';')
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith('school_erp_token='));
    if (tokenCookie) {
      match = [tokenCookie, decodeURIComponent(tokenCookie.slice('school_erp_token='.length))];
    }
  }
  if (!match) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required'
    });
  }

  let claims;
  try {
    claims = jwt.verify(match[1], JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE
    });
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token'
    });
  }

  if (
    !claims ||
    typeof claims !== 'object' ||
    typeof claims.sub !== 'string' ||
    claims.role_id === undefined ||
    claims.role_id === null ||
    (claims.is_super_admin !== true && (claims.school_id === undefined || claims.school_id === null)) ||
    (claims.is_super_admin === true && claims.role_id !== 'SUPER_ADMIN') ||
    (claims.is_school_admin === true && claims.role_id !== 'SCHOOL_ADMIN')
  ) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token'
    });
  }

  const requestedSchoolIds = [
    req.params && req.params.school_id,
    req.query && req.query.school_id,
    req.body && req.body.school_id
  ].filter((schoolId) => schoolId !== undefined && schoolId !== null && schoolId !== '');

  if (
    claims.is_super_admin !== true &&
    requestedSchoolIds.some((schoolId) => String(schoolId) !== String(claims.school_id))
  ) {
    return res.status(403).json({
      success: false,
      message: 'Access denied'
    });
  }

  if (claims.is_super_admin === true) {
    return db.query(
      "SELECT id FROM super_admin WHERE id = ? AND status = 'Active' LIMIT 1",
      [claims.sub],
      (error, rows) => {
        if (error) {
          console.error('Super administrator lookup failed');
          return res.status(503).json({
            success: false,
            message: 'Authentication service unavailable'
          });
        }
        if (!rows[0]) {
          return res.status(401).json({
            success: false,
            message: 'Invalid or expired token'
          });
        }
        req.auth = {
          id: String(rows[0].id),
          school_id: null,
          role_id: 'SUPER_ADMIN',
          role_name: 'super_admin',
          permissions: ['*'],
          is_super_admin: true
        };
        return next();
      }
    );
  }

  if (claims.is_school_admin === true) {
    return db.query(
      "SELECT id, school_id FROM school_registration WHERE id = ? AND school_id = ? AND status = 'Active' LIMIT 1",
      [claims.sub, claims.school_id],
      (error, rows) => {
        if (error) {
          console.error('School administrator lookup failed');
          return res.status(503).json({
            success: false,
            message: 'Authentication service unavailable'
          });
        }
        if (!rows[0]) {
          return res.status(401).json({
            success: false,
            message: 'Invalid or expired token'
          });
        }
        req.auth = {
          id: String(rows[0].id),
          school_id: rows[0].school_id,
          role_id: 'SCHOOL_ADMIN',
          role_name: 'school',
          permissions: []
        };
        if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
          req.body.school_id = rows[0].school_id;
        }
        return next();
      }
    );
  }

  db.query(
    `SELECT s.id, s.school_id, s.role_id, s.access_permission, r.role AS role_name
     FROM staff s
     LEFT JOIN role_master r ON r.role_id = s.role_id AND r.school_id = s.school_id
     WHERE s.id = ? AND s.school_id = ? AND s.status = 'Active'
     LIMIT 1`,
    [claims.sub, claims.school_id],
    (error, rows) => {
      if (error) {
        console.error('Authentication account lookup failed');
        return res.status(503).json({
          success: false,
          message: 'Authentication service unavailable'
        });
      }

      const currentUser = rows[0];
      if (!currentUser || String(currentUser.role_id) !== String(claims.role_id)) {
        return res.status(401).json({
          success: false,
          message: 'Invalid or expired token'
        });
      }

      let permissions = [];
      if (currentUser.access_permission) {
        try {
          const parsed = JSON.parse(currentUser.access_permission);
          permissions = Array.isArray(parsed) ? parsed : [];
        } catch (parseError) {
          permissions = [];
        }
      }

      req.auth = {
        id: String(currentUser.id),
        school_id: currentUser.school_id,
        role_id: currentUser.role_id,
        role_name: currentUser.role_name,
        permissions
      };

      if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
        req.body.school_id = currentUser.school_id;
      }
      return next();
    }
  );
}

app.use('/erp', authenticateERP);
app.param('school_id', (req, res, next, schoolId) => {
  if (req.auth && !req.auth.is_super_admin && String(schoolId) !== String(req.auth.school_id)) {
    return res.status(403).json({
      success: false,
      message: 'Access denied'
    });
  }
  return next();
});
app.post('/erp/logout', (req, res) => {
  res.clearCookie('school_erp_token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/'
  });
  return res.json({ success: true, message: 'Logged out successfully' });
});
app.use(
  '/app/uploads',
  authenticateERP,
  authorizeUploadDownload,
  express.static(path.join(__dirname, 'app', 'uploads'), { fallthrough: false, index: false })
);

const databaseConfig = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: Number(process.env.DB_PORT || 3306)
};
const missingDatabaseConfig = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME']
  .filter((name) => process.env[name] === undefined);

if (missingDatabaseConfig.length > 0) {
  throw new Error(
    `Missing required database environment variables: ${missingDatabaseConfig.join(', ')}. ` +
    'Create backend/.env from .env.example and set the local database values.'
  );
}

if (!JWT_SECRET || Buffer.byteLength(JWT_SECRET) < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 random bytes in backend/.env or the process environment');
}

if (!Number.isInteger(databaseConfig.port) || databaseConfig.port < 1 || databaseConfig.port > 65535) {
  throw new Error('DB_PORT must be a valid TCP port');
}

if (process.env.DB_SSL === 'true') {
  databaseConfig.ssl = { rejectUnauthorized: true };
}

const db = mysql.createConnection(databaseConfig);

db.connect(function (err) {
  if (err) {
    console.error('Database connection failed');
    return;
  }
  console.log('✅ MySQL Connected');
});

function isBcryptHash(value) {
  return typeof value === 'string' && /^\$2[aby]\$\d{2}\$/.test(value);
}

async function verifyAndUpgradeStaffPassword(userId, submittedPassword, storedPassword) {
  const isHashed = isBcryptHash(storedPassword);
  const valid = isHashed
    ? await bcrypt.compare(submittedPassword, storedPassword)
    : submittedPassword === storedPassword;

  if (!valid) return false;
  if (isHashed) return true;

  const upgradedPassword = await bcrypt.hash(submittedPassword, 12);
  await new Promise((resolve, reject) => {
    db.query(
      'UPDATE staff SET password = ? WHERE id = ? AND password = ?',
      [upgradedPassword, userId, storedPassword],
      (error, result) => {
        if (error) return reject(error);
        if (result.affectedRows !== 1) {
          return reject(new Error('Password migration did not update the expected account'));
        }
        return resolve();
      }
    );
  });
  return true;
}


// =============================================
// ✅ FIXED: MULTER STORAGE WITH app/uploads/
// =============================================



const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const tempPath = path.join(__dirname, 'app', 'uploads', 'temp');
    if (!fs.existsSync(tempPath)) {
      fs.mkdirSync(tempPath, { recursive: true });
    }
    cb(null, tempPath);
  },
  filename: function (req, file, cb) {
    cb(null, `${crypto.randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`);
  }
});

const upload = multer({ 
  storage: storage, 
  limits: { fileSize: 5 * 1024 * 1024, files: 20 },
  fileFilter: (req, file, cb) => {
    if (isAllowedUploadMetadata(file)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'));
    }
  }
});





// =========================
// GENERIC FUNCTION FOR UNIQUE ID
// =========================
const generateMasterId = async (db, tableName, prefix, idColumn) => {
  return new Promise((resolve, reject) => {
    const sql = `SELECT ${idColumn} FROM ${tableName} ORDER BY id DESC LIMIT 1`;
    db.query(sql, function (err, result) {
      if (err) return reject(err);
      
      let newId = `${prefix}0001`;
      if (result.length > 0 && result[0][idColumn]) {
        const lastId = result[0][idColumn];
        const numMatch = lastId.match(/\d+/);
        if (numMatch) {
          const lastNum = parseInt(numMatch[0]);
          const nextNum = lastNum + 1;
          newId = `${prefix}${nextNum.toString().padStart(4, '0')}`;
        }
      }
      resolve(newId);
    });
  });
};



// Function to get next document number for a student
const getNextDocumentNumber = async (db, student_id) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT document_name_url FROM student_documents WHERE student_id = ? ORDER BY id DESC LIMIT 1";
    db.query(sql, [student_id], (err, result) => {
      if (err) return reject(err);
      
      let nextNumber = 1;
      if (result.length > 0) {
        const lastUrl = result[0].document_name_url;
        const match = lastUrl.match(/doc_.*?_(\d+)\./);
        if (match) {
          nextNumber = parseInt(match[1]) + 1;
        }
      }
      const paddedNumber = nextNumber.toString().padStart(9, '0');
      resolve(paddedNumber);
    });
  });
};


// =============================================
// 
// ;


const allMonths = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];


// =============================================
// GENERATE STUDENT ID - SCHOOL WISE
// =============================================
const generateStudentId = async (db, school_id) => {
    return new Promise((resolve, reject) => {
        const sql = `
            SELECT student_id FROM student_registration 
            WHERE school_id = ? 
            ORDER BY id DESC LIMIT 1
        `;
        
        db.query(sql, [school_id], (err, result) => {
            if (err) return reject(err);
            
            let nextNumber = 1;
            if (result.length > 0 && result[0].student_id) {
                // ✅ FIX: Only extract last 5 digits
                const lastId = result[0].student_id;
                const lastFive = lastId.slice(-5);
                const num = parseInt(lastFive, 10);
                if (!isNaN(num)) {
                    nextNumber = num + 1;
                }
            }
            
            const paddedNumber = nextNumber.toString().padStart(5, '0');
            resolve(`STU${paddedNumber}`);
        });
    });
};

// =============================================
// GENERATE REGISTRATION ID - SCHOOL WISE
// =============================================
const generateRegistrationId = async (db, school_id) => {
    return new Promise((resolve, reject) => {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const yearMonth = `${year}${month}`;
        
        const sql = `
            SELECT registration_id FROM student_registration 
            WHERE school_id = ? AND registration_id LIKE ? 
            ORDER BY id DESC LIMIT 1
        `;
        
        db.query(sql, [school_id, `RG${year}%`], (err, result) => {
            if (err) return reject(err);
            
            let nextNumber = 1;
            if (result.length > 0 && result[0].registration_id) {
                // ✅ FIX: Extract only last 5 digits
                const lastId = result[0].registration_id;
                const match = lastId.match(/(\d{5})$/);
                if (match) {
                    nextNumber = parseInt(match[1], 10) + 1;
                }
            }
            
            const paddedNumber = nextNumber.toString().padStart(5, '0');
            resolve(`RG${yearMonth}${paddedNumber}`);
        });
    });
};

// =============================================
// GENERATE ADMISSION NO - SCHOOL WISE
// =============================================
const generateAdmissionNo = async (db, school_id) => {
    return new Promise((resolve, reject) => {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const yearMonth = `${year}${month}`;
        
        const sql = `
            SELECT admission_No FROM student_registration 
            WHERE school_id = ? AND admission_No LIKE ? 
            ORDER BY id DESC LIMIT 1
        `;
        
        db.query(sql, [school_id, `ADM${year}%`], (err, result) => {
            if (err) return reject(err);
            
            let nextNumber = 1;
            if (result.length > 0 && result[0].admission_No) {
                // ✅ FIX: Extract only last 5 digits
                const lastId = result[0].admission_No;
                const match = lastId.match(/(\d{5})$/);
                if (match) {
                    nextNumber = parseInt(match[1], 10) + 1;
                }
            }
            
            const paddedNumber = nextNumber.toString().padStart(5, '0');
            resolve(`ADM${yearMonth}${paddedNumber}`);
        });
    });
};


// =============================================
// GENERATE ROLL NUMBER - STARTS FROM 101 FOR EACH SCHOOL
// =============================================
const generateRollNumber = async (db, school_id, class_id, section_id, session_id) => {
    return new Promise((resolve, reject) => {
        // ✅ Get the maximum roll number for this school, class, section, session
        const sql = `
            SELECT class_roll_number FROM student_details 
            WHERE school_id = ? AND class_id = ? AND section_id = ? AND session_id = ?
            ORDER BY CAST(class_roll_number AS UNSIGNED) DESC 
            LIMIT 1
        `;
        
        db.query(sql, [school_id, class_id, section_id, session_id], (err, result) => {
            if (err) return reject(err);
            
            let nextNumber = 101; // ✅ START FROM 101
            
            if (result.length > 0 && result[0].class_roll_number) {
                const currentMax = parseInt(result[0].class_roll_number);
                if (!isNaN(currentMax) && currentMax >= 101) {
                    nextNumber = currentMax + 1;
                }
            }
            
            resolve(nextNumber.toString());
        });
    });
};



// Get current date time
const getCurrentDateTime = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
};



// =============================================
// GALLERY MANAGEMENT APIS
// =============================================

// Gallery upload configuration
const galleryStorage = multer.diskStorage({
  destination: function (req, file, cb) {
   const galleryDir = path.join(__dirname, 'app', 'uploads', 'gallery');
    if (!fs.existsSync(galleryDir)) {
      fs.mkdirSync(galleryDir, { recursive: true });
    }
    cb(null, galleryDir);
  },
  filename: function (req, file, cb) {
    cb(null, `gallery_${crypto.randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`);
  }
});

const galleryUpload = multer({
  storage: galleryStorage,
  limits: { fileSize: 10 * 1024 * 1024, files: 20 },
  fileFilter: (req, file, cb) => {
    if (isAllowedUploadMetadata(file)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'));
    }
  }
});

// Generate Gallery ID
const generateGalleryId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT gallery_id FROM gallery_master ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'GAL00001';
      if (result.length > 0 && result[0].gallery_id) {
        const match = result[0].gallery_id.match(/\d+/);
        if (match) newId = `GAL${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// =========================
// GENERATE FEE STRUCTURE ID FUNCTION
// =========================
async function generateFeeStructureId(db) {
  return new Promise((resolve, reject) => {
    const sql = "SELECT fee_structure_id FROM master_fee_structure ORDER BY id DESC LIMIT 1";
    
    db.query(sql, (err, result) => {
      if (err) {
        reject(err);
        return;
      }
      
      let nextNumber = 1;
      if (result && result.length > 0 && result[0].fee_structure_id) {
        const lastId = result[0].fee_structure_id;
        const match = lastId.match(/^FS(\d+)$/);
        if (match) {
          nextNumber = parseInt(match[1]) + 1;
        }
      }
      
      const paddedNumber = nextNumber.toString().padStart(4, '0');
      resolve(`FS${paddedNumber}`);
    });
  });
}

// Add this to server.js - Database Migration for Transport Route
app.get('/erp/transport-route-migrate', (req, res) => {
    const { school_id } = req.query;
    
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    // Step 1: Check if school_id column exists
    const checkColumnSql = `
        SELECT COLUMN_NAME 
        FROM INFORMATION_SCHEMA.COLUMNS 
        WHERE TABLE_NAME = 'master_transport_route' 
        AND COLUMN_NAME = 'school_id'
    `;
    
    db.query(checkColumnSql, (err, result) => {
        if (err) {
            console.error('Error checking column:', err);
            return res.status(500).json({
                success: false,
                message: 'Error checking database',
                error: err.message
            });
        }
        
        let columnExists = result.length > 0;
        
        if (!columnExists) {
            // Step 2: Add school_id column if it doesn't exist
            const alterSql = `
                ALTER TABLE master_transport_route 
                ADD COLUMN school_id VARCHAR(50) DEFAULT NULL
            `;
            
            db.query(alterSql, (err) => {
                if (err) {
                    console.error('Error adding column:', err);
                    return res.status(500).json({
                        success: false,
                        message: 'Failed to add school_id column',
                        error: err.message
                    });
                }
                console.log('✅ school_id column added successfully');
                updateSchoolIds(school_id, res);
            });
        } else {
            updateSchoolIds(school_id, res);
        }
    });
});

function updateSchoolIds(school_id, res) {
    // Step 3: Update existing records with the school_id
    const updateSql = `
        UPDATE master_transport_route 
        SET school_id = ? 
        WHERE school_id IS NULL OR school_id = '' OR school_id = '1'
    `;
    
    db.query(updateSql, [school_id], (err, result) => {
        if (err) {
            console.error('Error updating school_ids:', err);
            return res.status(500).json({
                success: false,
                message: 'Failed to update school_ids',
                error: err.message
            });
        }
        
        console.log(`✅ Updated ${result.affectedRows} rows with school_id: ${school_id}`);
        
        res.json({
            success: true,
            message: 'Migration completed successfully',
            data: {
                rows_updated: result.affectedRows,
                school_id: school_id
            }
        });
    });
}

// 1. GET ALL GALLERY ITEMS
app.get('/erp/gallery', (req, res) => {
  const sql = `
    SELECT g.*, et.event_name as category_name
    FROM gallery_master g
    LEFT JOIN master_event_type et ON g.category_id = et.event_type_id
    WHERE g.status = 'Active'
    ORDER BY g.is_featured DESC, g.id DESC
  `;
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// 2. GET SINGLE GALLERY ITEM
app.get('/erp/gallery/:gallery_id', (req, res) => {
  const { gallery_id } = req.params;
  
  const sql = `
    SELECT g.*, et.event_name as category_name
    FROM gallery_master g
    LEFT JOIN master_event_type et ON g.category_id = et.event_type_id
    WHERE g.gallery_id = ? AND g.status = 'Active'
  `;
  
  db.query(sql, [gallery_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    if (result.length === 0) {
      return res.status(404).json({ success: false, message: 'Gallery item not found' });
    }
    // Update views
    db.query("UPDATE gallery_master SET views = views + 1 WHERE gallery_id = ?", [gallery_id]);
    res.json({ success: true, data: result[0] });
  });
});

// 3. CREATE GALLERY ITEM
app.post('/erp/gallery', withUploadValidation(galleryUpload.single('media')), async (req, res) => {
  const {
    title, description, gallery_type, category_id, event_date,
    tags, is_featured, status, created_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  let media_url = null;
  
  if (req.file) {
    media_url = `/uploads/gallery/${req.file.filename}`;
  }
  
  if (!title) {
    return res.status(400).json({ success: false, message: 'Title is required' });
  }
  if (!media_url) {
    return res.status(400).json({ success: false, message: 'Media file is required' });
  }
  
  try {
    const gallery_id = await generateGalleryId(db);
    
    const sql = `
      INSERT INTO gallery_master 
      (gallery_id, school_id, title, description, gallery_type, category_id,
       media_url, event_date, tags, is_featured, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      gallery_id, '1', title, description || '', gallery_type || 'Image',
      category_id || null, media_url, event_date || null, tags || null,
      is_featured || 'No', status || 'Active', currentDateTime, created_by || 'admin'
    ], (err, result) => {
      if (err) return res.status(500).json({ success: false, error: err.message });
      res.json({ success: true, message: 'Gallery item created', data: { id: result.insertId, gallery_id, media_url } });
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 4. UPDATE GALLERY ITEM
app.put('/erp/gallery/:gallery_id', withUploadValidation(galleryUpload.single('media')), (req, res) => {
  const { gallery_id } = req.params;
  const {
    title, description, gallery_type, category_id, event_date,
    tags, is_featured, status, updated_by, existing_media_url
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  let media_url = existing_media_url || null;
  
  if (req.file) {
    media_url = `/uploads/gallery/${req.file.filename}`;
    if (existing_media_url) {
      const oldPath = path.join(__dirname, existing_media_url);
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
  }
  
  const sql = `
    UPDATE gallery_master 
    SET title = ?, description = ?, gallery_type = ?, category_id = ?,
        media_url = ?, event_date = ?, tags = ?, is_featured = ?,
        status = ?, updated_at = ?, updated_by = ?
    WHERE gallery_id = ?
  `;
  
  db.query(sql, [
    title, description, gallery_type, category_id, media_url,
    event_date, tags, is_featured, status || 'Active',
    currentDateTime, updated_by || 'admin', gallery_id
  ], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Gallery item updated' });
  });
});

// 5. DELETE GALLERY ITEM
app.delete('/erp/gallery/:gallery_id', (req, res) => {
  const { gallery_id } = req.params;
  const currentDateTime = getCurrentDateTime();
  
  const getSql = "SELECT media_url FROM gallery_master WHERE gallery_id = ?";
  db.query(getSql, [gallery_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    
    if (result.length > 0 && result[0].media_url) {
      const mediaPath = path.join(__dirname, result[0].media_url);
      if (fs.existsSync(mediaPath)) fs.unlinkSync(mediaPath);
    }
    
    const sql = "UPDATE gallery_master SET status = 'Inactive', updated_at = ? WHERE gallery_id = ?";
    db.query(sql, [currentDateTime, gallery_id], (err) => {
      if (err) return res.status(500).json({ success: false, error: err.message });
      res.json({ success: true, message: 'Gallery item deleted' });
    });
  });
});

// 6. GET GALLERY STATS
app.get('/erp/gallery/stats', (req, res) => {
  const sql = `
    SELECT 
      COUNT(*) as total,
      SUM(CASE WHEN gallery_type = 'Image' THEN 1 ELSE 0 END) as images,
      SUM(CASE WHEN gallery_type = 'Video' THEN 1 ELSE 0 END) as videos,
      SUM(CASE WHEN is_featured = 'Yes' THEN 1 ELSE 0 END) as featured
    FROM gallery_master WHERE status = 'Active'
  `;
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result[0] });
  });
});

// 7. GET FEATURED GALLERY
app.get('/erp/gallery/featured', (req, res) => {
  const sql = `
    SELECT * FROM gallery_master 
    WHERE is_featured = 'Yes' AND status = 'Active'
    ORDER BY id DESC LIMIT 6
  `;
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// 8. GET RECENT GALLERY
app.get('/erp/gallery/recent', (req, res) => {
  const sql = `
    SELECT * FROM gallery_master 
    WHERE status = 'Active'
    ORDER BY id DESC LIMIT 9
  `;
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

console.log('✅ Gallery APIs loaded');

// =========================
// API ENDPOINTS
// =========================

// =============================================
// GET GENERATED IDs - FIXED
// =============================================
app.get('/erp/generate-ids', async (req, res) => {
    const { school_id } = req.query;
    
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    try {
        const student_id = await generateStudentId(db, school_id);
        const registration_id = await generateRegistrationId(db, school_id);
        const admission_no = await generateAdmissionNo(db, school_id);
        
        console.log('📝 Generated IDs for school:', school_id);
        console.log('  Student ID:', student_id);
        console.log('  Registration ID:', registration_id);
        console.log('  Admission No:', admission_no);
        
        res.json({
            success: true,
            data: { 
                student_id, 
                registration_id, 
                admission_no 
            }
        });
    } catch (error) {
        console.error('Error generating IDs:', error);
        res.status(500).json({
            success: false,
            message: 'Error generating IDs',
            error: error.message
        });
    }
});

// =============================================
// STAFF APIs - COMPLETE WITH NORMALIZED TABLES
// =============================================

// =============================================
// GENERATE STAFF IDS - SCHOOL WISE (RECURSIVE - FIXED)
// =============================================
const generateEmployeeId = async (db, school_id, startNum = 1) => {
  return new Promise((resolve, reject) => {
    const candidateId = `EMP${startNum.toString().padStart(5, '0')}`;
    
    const checkSql = "SELECT COUNT(*) as count FROM staff WHERE employee_id = ? AND school_id = ?";
    db.query(checkSql, [candidateId, school_id], (err, countResult) => {
      if (err) return reject(err);
      
      if (countResult[0].count === 0) {
        console.log(`✅ Available Employee ID for school ${school_id}: ${candidateId}`);
        resolve(candidateId);
      } else {
        console.log(`⚠️ ${candidateId} already exists for school ${school_id}, trying ${startNum + 1}...`);
        generateEmployeeId(db, school_id, startNum + 1)
          .then(resolve)
          .catch(reject);
      }
    });
  });
};

const generateStaffRegistrationId = async (db, school_id, startNum = 1) => {
  return new Promise((resolve, reject) => {
    const candidateId = `STAFFREG${startNum.toString().padStart(5, '0')}`;
    
    const checkSql = "SELECT COUNT(*) as count FROM staff WHERE registration_id = ? AND school_id = ?";
    db.query(checkSql, [candidateId, school_id], (err, countResult) => {
      if (err) return reject(err);
      
      if (countResult[0].count === 0) {
        console.log(`✅ Available Registration ID for school ${school_id}: ${candidateId}`);
        resolve(candidateId);
      } else {
        console.log(`⚠️ ${candidateId} already exists for school ${school_id}, trying ${startNum + 1}...`);
        generateStaffRegistrationId(db, school_id, startNum + 1)
          .then(resolve)
          .catch(reject);
      }
    });
  });
};

// =============================================
// GET DISTRICTS BY STATE
// =============================================

app.get('/erp/districts/by-state/:stateId', (req, res) => {
  const stateId = req.params.stateId;
  const sql = "SELECT id, district_id, district_name FROM master_district WHERE state_id = ? ORDER BY district_name ASC";
  
  db.query(sql, [stateId], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result });
  });
});


// =============================================
// GET STAFF - SCHOOL WISE (FIXED - NO DUPLICATES)
// =============================================
app.get('/erp/staff', (req, res) => {
    const { school_id } = req.query;
    
    console.log('📊 Fetching staff for school:', school_id);
    
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    const sql = `
        SELECT DISTINCT
            s.id,
            s.school_id,
            s.employee_id,
            s.registration_id,
            s.first_name,
            s.last_name,
            s.gender,
            s.dob,
            s.blood_group,
            s.mobile,
            s.secondary_mobile,
            s.email,
            s.department_id,
            s.designation_id,
            s.joining_date,
            s.role_id,
            s.subject_id,
            s.access_permission,
            s.basic_salary,
            s.profile_photo,
            s.status,
            s.created_at,
            s.updated_at,
            s.created_by,
            s.updated_by,
            d.department_name,
            des.designation_name,
            r.role as role_name,
            sa.address as current_address,
            sa.city as current_city,
            sa.state_id as current_state_id,
            sa.district_id as current_district_id,
            sa.pincode as current_pincode,
            spa.address as permanent_address,
            spa.city as permanent_city,
            spa.state_id as permanent_state_id,
            spa.district_id as permanent_district_id,
            spa.pincode as permanent_pincode,
            st.state_name as current_state_name,
            dist.district_name as current_district_name,
            pst.state_name as permanent_state_name,
            pdist.district_name as permanent_district_name
        FROM staff s
        LEFT JOIN staff_departments_master d ON s.department_id = d.department_id
        LEFT JOIN staff_designation_master des ON s.designation_id = des.designation_id
        LEFT JOIN role_master r ON s.role_id = r.role_id
        LEFT JOIN (
            SELECT DISTINCT employee_id, school_id, address_type, address, city, state_id, district_id, pincode
            FROM staff_address
            WHERE status = 'Active'
        ) sa ON s.employee_id = sa.employee_id AND sa.address_type = 'current' AND sa.school_id = s.school_id
        LEFT JOIN (
            SELECT DISTINCT employee_id, school_id, address_type, address, city, state_id, district_id, pincode
            FROM staff_address
            WHERE status = 'Active'
        ) spa ON s.employee_id = spa.employee_id AND spa.address_type = 'permanent' AND spa.school_id = s.school_id
        LEFT JOIN master_state st ON sa.state_id = st.state_id
        LEFT JOIN master_district dist ON sa.district_id = dist.district_id
        LEFT JOIN master_state pst ON spa.state_id = pst.state_id
        LEFT JOIN master_district pdist ON spa.district_id = pdist.district_id
        WHERE s.school_id = ?
        ORDER BY s.id DESC
    `;
    
    db.query(sql, [school_id], (err, result) => {
        if (err) {
            console.error('❌ Error fetching staff:', err);
            return res.status(500).json({ 
                success: false, 
                error: err.message 
            });
        }
        
        // Remove passwords from response
        const safeResult = result.map(staff => {
            delete staff.password;
            return staff;
        });
        
        console.log(`✅ Found ${safeResult.length} staff members for school:`, school_id);
        res.json({ success: true, data: safeResult });
    });
});

// =============================================
// GET SINGLE STAFF - COMPLETE FIXED (NO DUPLICATES)
// =============================================
app.get('/erp/staff/:id', async (req, res) => {
  const id = req.params.id;
  const { school_id } = req.query;
  
  console.log('🔍 Fetching staff details for ID:', id, 'School:', school_id);
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  try {
    // ✅ FIXED: Using DISTINCT and subqueries to prevent duplicates
    const staffSql = `
      SELECT DISTINCT
        s.id,
        s.school_id,
        s.employee_id,
        s.registration_id,
        s.first_name,
        s.last_name,
        s.gender,
        s.dob,
        s.blood_group,
        s.mobile,
        s.secondary_mobile,
        s.email,
        s.department_id,
        s.designation_id,
        s.joining_date,
        s.role_id,
        s.subject_id,
        s.access_permission,
        s.basic_salary,
        s.profile_photo,
        s.status,
        s.created_at,
        s.updated_at,
        s.created_by,
        s.updated_by,
        d.department_name,
        des.designation_name,
        r.role as role_name,
        sa.address as current_address,
        sa.city as current_city,
        sa.state_id as current_state_id,
        sa.district_id as current_district_id,
        sa.pincode as current_pincode,
        spa.address as permanent_address,
        spa.city as permanent_city,
        spa.state_id as permanent_state_id,
        spa.district_id as permanent_district_id,
        spa.pincode as permanent_pincode,
        st.state_name as current_state_name,
        dist.district_name as current_district_name,
        pst.state_name as permanent_state_name,
        pdist.district_name as permanent_district_name
      FROM staff s
      LEFT JOIN staff_departments_master d ON s.department_id = d.department_id
      LEFT JOIN staff_designation_master des ON s.designation_id = des.designation_id
      LEFT JOIN role_master r ON s.role_id = r.role_id
      LEFT JOIN (
        SELECT DISTINCT employee_id, school_id, address, city, state_id, district_id, pincode
        FROM staff_address
        WHERE address_type = 'current' AND status = 'Active'
      ) sa ON s.employee_id = sa.employee_id AND sa.school_id = s.school_id
      LEFT JOIN (
        SELECT DISTINCT employee_id, school_id, address, city, state_id, district_id, pincode
        FROM staff_address
        WHERE address_type = 'permanent' AND status = 'Active'
      ) spa ON s.employee_id = spa.employee_id AND spa.school_id = s.school_id
      LEFT JOIN master_state st ON sa.state_id = st.state_id
      LEFT JOIN master_district dist ON sa.district_id = dist.district_id
      LEFT JOIN master_state pst ON spa.state_id = pst.state_id
      LEFT JOIN master_district pdist ON spa.district_id = pdist.district_id
      WHERE s.id = ? AND s.school_id = ?
    `;
    
    const staffResult = await new Promise((resolve, reject) => {
      db.query(staffSql, [id, school_id], (err, result) => {
        if (err) {
          console.error('❌ Staff query error:', err);
          reject(err);
        } else {
          resolve(result);
        }
      });
    });
    
    if (staffResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Staff not found' 
      });
    }
    
    const staff = staffResult[0];
    const employee_id = staff.employee_id;
    
    console.log('✅ Staff found:', employee_id);
    
    // ✅ REMOVE PASSWORD
    delete staff.password;
    
    // ✅ PARSE SUBJECT ID
    let subjects = [];
    if (staff.subject_id) {
      try {
        const subjectIds = JSON.parse(staff.subject_id);
        if (Array.isArray(subjectIds) && subjectIds.length > 0) {
          const placeholders = subjectIds.map(() => '?').join(',');
          const subjectSql = `
            SELECT subject_id, subject_name 
            FROM master_subjects 
            WHERE subject_id IN (${placeholders})
          `;
          const subjectResult = await new Promise((resolve, reject) => {
            db.query(subjectSql, subjectIds, (err, result) => {
              if (err) reject(err);
              else resolve(result);
            });
          });
          subjects = subjectResult;
        }
      } catch(e) {
        console.error('Error parsing subjects:', e);
      }
    }
    
    // ✅ PARSE ACCESS PERMISSION
    let permissions = [];
    if (staff.access_permission) {
      try {
        permissions = JSON.parse(staff.access_permission);
      } catch(e) {
        permissions = [];
      }
    }
    staff.access_permission = permissions;
    
    // =============================================
    // ✅ FETCH EXPERIENCE - FIXED WITH DISTINCT
    // =============================================
    const expSql = `
      SELECT DISTINCT * FROM staff_experience 
      WHERE employee_id = ? AND school_id = ? 
      ORDER BY id DESC
    `;
    const experience = await new Promise((resolve, reject) => {
      db.query(expSql, [employee_id, school_id], (err, result) => {
        if (err) {
          console.error('❌ Experience query error:', err);
          reject(err);
        } else {
          resolve(result);
        }
      });
    });
    console.log('✅ Experience found:', experience.length);
    
    // =============================================
    // ✅ FETCH FAMILY - FIXED WITH DISTINCT
    // =============================================
    const familySql = `
      SELECT DISTINCT * FROM staff_family 
      WHERE employee_id = ? AND school_id = ? 
      ORDER BY id DESC
    `;
    const family = await new Promise((resolve, reject) => {
      db.query(familySql, [employee_id, school_id], (err, result) => {
        if (err) {
          console.error('❌ Family query error:', err);
          reject(err);
        } else {
          resolve(result);
        }
      });
    });
    console.log('✅ Family found:', family.length);
    
    // =============================================
    // ✅ FETCH EMERGENCY CONTACTS - FIXED WITH DISTINCT
    // =============================================
    const emergencySql = `
      SELECT DISTINCT * FROM staff_emergency_contact 
      WHERE employee_id = ? AND school_id = ? 
      ORDER BY id DESC
    `;
    const emergency = await new Promise((resolve, reject) => {
      db.query(emergencySql, [employee_id, school_id], (err, result) => {
        if (err) {
          console.error('❌ Emergency query error:', err);
          reject(err);
        } else {
          resolve(result);
        }
      });
    });
    console.log('✅ Emergency found:', emergency.length);
    
    // =============================================
    // ✅ FETCH EDUCATION - FIXED WITH DISTINCT
    // =============================================
    const eduSql = `
      SELECT DISTINCT * FROM staff_education 
      WHERE employee_id = ? AND school_id = ? 
      ORDER BY id DESC
    `;
    const education = await new Promise((resolve, reject) => {
      db.query(eduSql, [employee_id, school_id], (err, result) => {
        if (err) {
          console.error('❌ Education query error:', err);
          reject(err);
        } else {
          resolve(result);
        }
      });
    });
    console.log('✅ Education found:', education.length);
    
    // =============================================
    // ✅ FETCH DOCUMENTS - FIXED WITH DISTINCT
    // =============================================
    const docSql = `
      SELECT DISTINCT 
        d.id,
        d.employee_id,
        d.document_type_id,
        d.document_name_url,
        d.created_at,
        d.created_by,
        d.school_id,
        dt.document_name as document_type_name
      FROM staff_document d
      LEFT JOIN master_staff_document_type dt 
        ON d.document_type_id = dt.document_type_id
      WHERE d.employee_id = ? AND d.school_id = ? 
      ORDER BY d.id DESC
    `;
    const documents = await new Promise((resolve, reject) => {
      db.query(docSql, [employee_id, school_id], (err, result) => {
        if (err) {
          console.error('❌ Documents query error:', err);
          reject(err);
        } else {
          resolve(result);
        }
      });
    });
    console.log('✅ Documents found:', documents.length);
    
    // =============================================
    // ✅ FETCH BANK DETAILS - FIXED
    // =============================================
    const bankSql = `
      SELECT DISTINCT * FROM staff_bank_details 
      WHERE employee_id = ? AND status = 'Active'
    `;
    let bankDetails = null;
    try {
      const bankResult = await new Promise((resolve, reject) => {
        db.query(bankSql, [employee_id], (err, result) => {
          if (err) {
            console.error('❌ Bank details query error:', err);
            reject(err);
          } else {
            resolve(result);
          }
        });
      });
      bankDetails = bankResult[0] || null;
      console.log('✅ Bank details found:', bankDetails ? 'Yes' : 'No');
    } catch (bankError) {
      console.error('⚠️ Bank details error (table may not exist):', bankError.message);
      bankDetails = null;
    }
    
    // =============================================
    // ✅ FINAL RESPONSE
    // =============================================
    res.json({ 
      success: true, 
      data: staff,
      subjects: subjects,
      experience: experience,
      family: family,
      emergency: emergency,
      education: education,
      documents: documents,
      bank_details: bankDetails
    });
    
    console.log('✅ All data sent successfully');
    
  } catch (error) {
    console.error('❌ Error fetching staff:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message,
      stack: error.stack 
    });
  }
});

// =============================================
// CREATE STAFF - FIXED (Supports both JSON & FormData)
// =============================================
app.post('/erp/staff', withUploadValidation(upload.any()), async (req, res) => {
    console.log('=========================================');
    console.log('📝 STAFF REGISTRATION REQUEST RECEIVED');
    console.log('=========================================');
    
    try {
        let data = {};
        
        if (!req.body || Object.keys(req.body).length === 0) {
            console.log('⚠️ Empty request body received');
            return res.status(400).json({
                success: false,
                message: 'No data received. Please send staff data.'
            });
        }
        
        if (req.body.staff_data) {
            try {
                if (typeof req.body.staff_data === 'string') {
                    data = JSON.parse(req.body.staff_data);
                } else {
                    data = req.body.staff_data;
                }
            } catch (e) {
                console.error('❌ Failed to parse staff_data:', e);
                data = req.body;
            }
        } else {
            data = req.body;
        }
        
        console.log('📝 Parsed data keys:', Object.keys(data));
        console.log('📝 First name:', data.first_name);
        console.log('📝 Mobile:', data.mobile);
        
        if (!data.first_name) {
            return res.status(400).json({
                success: false,
                message: 'First name is required'
            });
        }
        if (!data.mobile) {
            return res.status(400).json({
                success: false,
                message: 'Mobile number is required'
            });
        }
        if (!data.email) {
            return res.status(400).json({
                success: false,
                message: 'Email is required'
            });
        }
        if (!data.password) {
            return res.status(400).json({
                success: false,
                message: 'Password is required'
            });
        }
        
        const school_id = req.auth.school_id;
        const currentDateTime = getCurrentDateTime();
        
        const employee_id = await generateEmployeeId(db, school_id);
        const registration_id = await generateStaffRegistrationId(db, school_id);
        
        console.log('📝 Generated IDs:', { employee_id, registration_id });
        
        let photoPath = null;
        const photoFile = req.files?.find(f => f.fieldname === 'profile_photo');
        
        if (photoFile) {
            const staffDir = path.join(__dirname, 'app', 'uploads', 'staff', school_id, employee_id);
            if (!fs.existsSync(staffDir)) {
                fs.mkdirSync(staffDir, { recursive: true });
            }
            const ext = path.extname(photoFile.originalname);
            const filename = `profile_${employee_id}${ext}`;
            const targetPath = path.join(staffDir, filename);
            
            if (photoFile.path && fs.existsSync(photoFile.path)) {
                fs.renameSync(photoFile.path, targetPath);
                // ✅ ✅ ✅ FIX: REMOVED /app/
                photoPath = `uploads/staff/${school_id}/${employee_id}/${filename}`;
                console.log('✅ Profile photo saved:', photoPath);
            }
        }
        
        const staffData = {
            school_id: school_id,
            employee_id: employee_id,
            registration_id: registration_id,
            first_name: data.first_name,
            last_name: data.last_name || '',
            gender: data.gender || null,
            dob: data.dob || null,
            blood_group: data.blood_group || null,
            mobile: data.mobile,
            secondary_mobile: data.secondary_mobile || null,
            email: data.email,
            password: await bcrypt.hash(data.password, 12),
            department_id: data.department_id || null,
            designation_id: data.designation_id || null,
            joining_date: data.joining_date || null,
            role_id: data.role_id || null,
            subject_id: data.subject_id || null,
            access_permission: data.access_permission || null,
            basic_salary: data.basic_salary || 0,
            profile_photo: photoPath,
            status: data.status || 'Active',
            created_at: currentDateTime,
            created_by: data.created_by || 'admin'
        };
        
        Object.keys(staffData).forEach(key => {
            if (staffData[key] === undefined) delete staffData[key];
        });
        
        console.log('📝 Inserting staff...');
        
        const staffResult = await new Promise((resolve, reject) => {
            db.query("INSERT INTO staff SET ?", staffData, (err, result) => {
                if (err) {
                    console.error('❌ Staff insert error:', err);
                    reject(err);
                } else {
                    console.log('✅ Staff inserted, ID:', result.insertId);
                    resolve(result);
                }
            });
        });
        
        if (data.current_address || data.current_city || data.current_state_id) {
            const currentAddressData = {
                employee_id: employee_id,
                school_id: school_id,
                address_type: 'current',
                address: data.current_address || null,
                city: data.current_city || null,
                state_id: data.current_state_id || null,
                district_id: data.current_district_id || null,
                pincode: data.current_pincode || null,
                country: 'India',
                status: 'Active',
                created_at: currentDateTime,
                created_by: data.created_by || 'admin'
            };
            
            Object.keys(currentAddressData).forEach(key => {
                if (currentAddressData[key] === undefined) delete currentAddressData[key];
            });
            
            await new Promise((resolve, reject) => {
                db.query("INSERT INTO staff_address SET ?", currentAddressData, (err) => {
                    if (err) {
                        console.error('❌ Current address insert error:', err);
                        reject(err);
                    } else {
                        console.log('✅ Current address inserted');
                        resolve();
                    }
                });
            });
        }
        
        if (data.permanent_address || data.permanent_city || data.permanent_state_id) {
            const permanentAddressData = {
                employee_id: employee_id,
                school_id: school_id,
                address_type: 'permanent',
                address: data.permanent_address || null,
                city: data.permanent_city || null,
                state_id: data.permanent_state_id || null,
                district_id: data.permanent_district_id || null,
                pincode: data.permanent_pincode || null,
                country: 'India',
                status: 'Active',
                created_at: currentDateTime,
                created_by: data.created_by || 'admin'
            };
            
            Object.keys(permanentAddressData).forEach(key => {
                if (permanentAddressData[key] === undefined) delete permanentAddressData[key];
            });
            
            await new Promise((resolve, reject) => {
                db.query("INSERT INTO staff_address SET ?", permanentAddressData, (err) => {
                    if (err) {
                        console.error('❌ Permanent address insert error:', err);
                        reject(err);
                    } else {
                        console.log('✅ Permanent address inserted');
                        resolve();
                    }
                });
            });
        }
        
        if (data.experience) {
            let experienceArray = [];
            if (Array.isArray(data.experience)) {
                experienceArray = data.experience;
            } else if (typeof data.experience === 'object' && data.experience !== null) {
                experienceArray = [data.experience];
            }
            
            for (const exp of experienceArray) {
                if (!exp.company_name && !exp.designation) continue;
                
                const expData = {
                    employee_id: employee_id,
                    school_id: school_id,
                    company_name: exp.company_name || '',
                    designation: exp.designation_name || exp.designation || '',
                    designation_id: exp.designation_id || null,
                    start_date: exp.start_date || null,
                    end_date: exp.end_date || null,
                    is_current: exp.is_current || 'No',
                    total_experience_years: exp.total_experience_years || null,
                    remarks: exp.remarks || null,
                    status: 'Active',
                    created_at: currentDateTime,
                    created_by: data.created_by || 'admin'
                };
                
                Object.keys(expData).forEach(key => {
                    if (expData[key] === undefined) delete expData[key];
                });
                
                await new Promise((resolve, reject) => {
                    db.query("INSERT INTO staff_experience SET ?", expData, (err) => {
                        if (err) console.error('❌ Experience insert error:', err);
                        else console.log('✅ Experience inserted');
                        resolve();
                    });
                });
            }
        }
        
        const documentFiles = req.files?.filter(f => f.fieldname !== 'profile_photo') || [];
        console.log('📎 Document files:', documentFiles.length);
        
        for (let i = 0; i < documentFiles.length; i++) {
            const file = documentFiles[i];
            
            let document_type_id = 'SDT001';
            for (const key in req.body) {
                if (key.startsWith('document_type_id_') && req.body[key]) {
                    document_type_id = req.body[key];
                    break;
                }
            }
            
            const staffDir = path.join(__dirname, 'app', 'uploads', 'staff', school_id, employee_id, 'documents');
            if (!fs.existsSync(staffDir)) {
                fs.mkdirSync(staffDir, { recursive: true });
            }
            
            const ext = path.extname(file.originalname);
            const timestamp = Date.now();
            const filename = `doc_${timestamp}_${file.originalname}`;
            const targetPath = path.join(staffDir, filename);
            
            if (file.path && fs.existsSync(file.path)) {
                fs.renameSync(file.path, targetPath);
            }
            
            // ✅ ✅ ✅ FIX: REMOVED /app/
            const docUrl = `uploads/staff/${school_id}/${employee_id}/documents/${filename}`;
            
            await new Promise((resolve, reject) => {
                db.query(
                    `INSERT INTO staff_document 
                    (employee_id, document_type_id, document_name_url, created_at, created_by, school_id) 
                    VALUES (?, ?, ?, ?, ?, ?)`,
                    [employee_id, document_type_id, docUrl, currentDateTime, data.created_by || 'admin', school_id],
                    (err) => {
                        if (err) console.error(`❌ Document ${i+1} insert error:`, err);
                        else console.log(`✅ Document ${i+1} inserted`);
                        resolve();
                    }
                );
            });
        }
        
        console.log('✅ Staff registration complete!');
        
        res.json({
            success: true,
            message: 'Staff registered successfully',
            data: {
                id: staffResult.insertId,
                employee_id: employee_id,
                registration_id: registration_id,
                profile_photo: photoPath
            }
        });
        
    } catch (error) {
        console.error('❌ Error:', error);
        console.error('❌ Stack:', error.stack);
        res.status(500).json({ 
            success: false, 
            message: error.message || 'Staff registration failed',
            error: error.stack 
        });
    }
});

// =============================================
// UPDATE STAFF - COMPLETE WITH ALL TABLES
// =============================================
// =============================================
// UPDATE STAFF - COMPLETE FIXED
// =============================================
app.put('/erp/staff/:id', withUploadValidation(upload.any()), async (req, res) => {
    const staffId = req.params.id;
    const school_id = req.auth.school_id;
    
    console.log('🔵 PUT Request for staff ID:', staffId, 'School:', school_id);
    
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    try {
        let data = {};
        if (req.body.staff_data) {
            try {
                data = JSON.parse(req.body.staff_data);
            } catch (e) {
                data = req.body;
            }
        } else {
            data = req.body;
        }
        
        // ✅ FIX: Format date function - YYYY-MM-DD
        const formatDateForDB = (dateStr) => {
            if (!dateStr) return null;
            // Agar already YYYY-MM-DD hai toh waisa hi rakho
            if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
                return dateStr;
            }
            // ISO string se sirf date part lo
            try {
                const date = new Date(dateStr);
                if (isNaN(date.getTime())) return null;
                return date.toISOString().split('T')[0]; // YYYY-MM-DD
            } catch (e) {
                return null;
            }
        };
        
        const getExistingSql = "SELECT * FROM staff WHERE id = ? AND school_id = ?";
        const existingStaff = await new Promise((resolve, reject) => {
            db.query(getExistingSql, [staffId, school_id], (err, result) => {
                if (err) {
                    console.error('❌ Get existing staff error:', err);
                    reject(err);
                } else {
                    resolve(result[0]);
                }
            });
        });
        
        if (!existingStaff) {
            return res.status(404).json({
                success: false,
                message: 'Staff not found for this school'
            });
        }
        
        const currentDateTime = getCurrentDateTime();
        const employee_id = existingStaff.employee_id;
        
        // ✅ HANDLE PROFILE PHOTO
        let photoPath = existingStaff.profile_photo;
        const photoFile = req.files?.find(f => f.fieldname === 'profile_photo');
        
        if (photoFile) {
            const staffDir = path.join(__dirname, 'app', 'uploads', 'staff', school_id, employee_id);
            if (!fs.existsSync(staffDir)) {
                fs.mkdirSync(staffDir, { recursive: true });
            }
            if (existingStaff.profile_photo) {
                const oldPath = path.join(__dirname, existingStaff.profile_photo);
                if (fs.existsSync(oldPath)) {
                    fs.unlinkSync(oldPath);
                }
            }
            const ext = path.extname(photoFile.originalname);
            const filename = `profile_${employee_id}${ext}`;
            const targetPath = path.join(staffDir, filename);
            
            if (photoFile.path && fs.existsSync(photoFile.path)) {
                fs.renameSync(photoFile.path, targetPath);
                // ✅ FIXED: REMOVED /app/
                photoPath = `uploads/staff/${school_id}/${employee_id}/${filename}`;
                console.log('✅ Profile photo saved:', photoPath);
            }
        }
        
        // ✅ UPDATE DATA - DATES FORMATTED
        const updateData = {
            first_name: data.first_name,
            last_name: data.last_name || '',
            gender: data.gender || null,
            dob: formatDateForDB(data.dob),  // ✅ FIXED
            blood_group: data.blood_group || null,
            mobile: data.mobile,
            secondary_mobile: data.secondary_mobile || null,
            email: data.email,
            department_id: data.department_id || null,
            designation_id: data.designation_id || null,
            joining_date: formatDateForDB(data.joining_date),  // ✅ FIXED
            role_id: data.role_id || null,
            subject_id: data.subject_id || null,
            access_permission: data.access_permission || null,
            basic_salary: data.basic_salary || 0,
            profile_photo: photoPath,
            status: data.status || 'Active',
            updated_at: currentDateTime,
            updated_by: data.updated_by || 'admin'
        };
        
        // ✅ ONLY UPDATE PASSWORD IF PROVIDED
        if (data.password && data.password.trim() !== '') {
            updateData.password = await bcrypt.hash(data.password, 12);
        }
        
        // ✅ REMOVE UNDEFINED VALUES
        Object.keys(updateData).forEach(key => {
            if (updateData[key] === undefined) delete updateData[key];
        });
        
        const safeUpdateData = { ...updateData };
        delete safeUpdateData.password;
        console.log('📝 Update Data:', JSON.stringify(safeUpdateData, null, 2));
        
        // ✅ UPDATE STAFF
        await new Promise((resolve, reject) => {
            db.query(
                "UPDATE staff SET ? WHERE id = ? AND school_id = ?",
                [updateData, staffId, school_id],
                (err) => {
                    if (err) {
                        console.error('❌ Update staff error:', err);
                        reject(err);
                    } else {
                        console.log('✅ Staff updated');
                        resolve();
                    }
                }
            );
        });
        
        // ✅ DELETE EXISTING ADDRESSES
        await new Promise((resolve, reject) => {
            db.query(
                "DELETE FROM staff_address WHERE employee_id = ? AND school_id = ?",
                [employee_id, school_id],
                (err) => {
                    if (err) {
                        console.error('❌ Delete address error:', err);
                        reject(err);
                    } else {
                        resolve();
                    }
                }
            );
        });
        
        // ✅ INSERT CURRENT ADDRESS
        if (data.current_address || data.current_city || data.current_state_id) {
            const currentAddressData = {
                employee_id: employee_id,
                school_id: school_id,
                address_type: 'current',
                address: data.current_address || null,
                city: data.current_city || null,
                state_id: data.current_state_id || null,
                district_id: data.current_district_id || null,
                pincode: data.current_pincode || null,
                country: data.current_country || 'India',
                status: 'Active',
                created_at: currentDateTime,
                created_by: data.updated_by || 'admin'
            };
            
            Object.keys(currentAddressData).forEach(key => {
                if (currentAddressData[key] === undefined) delete currentAddressData[key];
            });
            
            await new Promise((resolve, reject) => {
                db.query("INSERT INTO staff_address SET ?", currentAddressData, (err) => {
                    if (err) {
                        console.error('❌ Insert current address error:', err);
                        reject(err);
                    } else {
                        resolve();
                    }
                });
            });
        }
        
        // ✅ INSERT PERMANENT ADDRESS
        if (data.permanent_address || data.permanent_city || data.permanent_state_id) {
            const permanentAddressData = {
                employee_id: employee_id,
                school_id: school_id,
                address_type: 'permanent',
                address: data.permanent_address || null,
                city: data.permanent_city || null,
                state_id: data.permanent_state_id || null,
                district_id: data.permanent_district_id || null,
                pincode: data.permanent_pincode || null,
                country: data.permanent_country || 'India',
                status: 'Active',
                created_at: currentDateTime,
                created_by: data.updated_by || 'admin'
            };
            
            Object.keys(permanentAddressData).forEach(key => {
                if (permanentAddressData[key] === undefined) delete permanentAddressData[key];
            });
            
            await new Promise((resolve, reject) => {
                db.query("INSERT INTO staff_address SET ?", permanentAddressData, (err) => {
                    if (err) {
                        console.error('❌ Insert permanent address error:', err);
                        reject(err);
                    } else {
                        resolve();
                    }
                });
            });
        }
        
        // ✅ UPDATE EXPERIENCE
        await new Promise((resolve, reject) => {
            db.query(
                "DELETE FROM staff_experience WHERE employee_id = ? AND school_id = ?",
                [employee_id, school_id],
                (err) => {
                    if (err) reject(err);
                    else resolve();
                }
            );
        });
        
        if (data.experience) {
            let experienceArray = [];
            if (Array.isArray(data.experience)) {
                experienceArray = data.experience;
            } else if (typeof data.experience === 'object' && data.experience !== null) {
                experienceArray = [data.experience];
            }
            
            for (const exp of experienceArray) {
                if (!exp.company_name && !exp.designation) continue;
                
                const expData = {
                    employee_id: employee_id,
                    school_id: school_id,
                    company_name: exp.company_name || '',
                    designation: exp.designation_name || exp.designation || '',
                    designation_id: exp.designation_id || null,
                    start_date: formatDateForDB(exp.start_date),
                    end_date: formatDateForDB(exp.end_date),
                    is_current: exp.is_current || 'No',
                    total_experience_years: exp.total_experience_years || null,
                    remarks: exp.remarks || null,
                    status: 'Active',
                    created_at: currentDateTime,
                    created_by: data.updated_by || 'admin'
                };
                
                Object.keys(expData).forEach(key => {
                    if (expData[key] === undefined) delete expData[key];
                });
                
                await new Promise((resolve, reject) => {
                    db.query("INSERT INTO staff_experience SET ?", expData, (err) => {
                        if (err) reject(err);
                        else resolve();
                    });
                });
            }
        }
        
        // ✅ UPDATE FAMILY
        await new Promise((resolve, reject) => {
            db.query(
                "DELETE FROM staff_family WHERE employee_id = ? AND school_id = ?",
                [employee_id, school_id],
                (err) => {
                    if (err) reject(err);
                    else resolve();
                }
            );
        });
        
        if (data.family) {
            let familyArray = [];
            if (Array.isArray(data.family)) {
                familyArray = data.family;
            } else if (typeof data.family === 'object' && data.family !== null) {
                familyArray = [data.family];
            }
            
            for (const member of familyArray) {
                if (!member.member_name) continue;
                
                const familyData = {
                    employee_id: employee_id,
                    school_id: school_id,
                    member_name: member.member_name || '',
                    relation: member.relation || null,
                    dob: formatDateForDB(member.dob),
                    occupation: member.occupation || null,
                    mobile: member.mobile || null,
                    status: 'Active',
                    created_at: currentDateTime,
                    created_by: data.updated_by || 'admin'
                };
                
                Object.keys(familyData).forEach(key => {
                    if (familyData[key] === undefined) delete familyData[key];
                });
                
                await new Promise((resolve, reject) => {
                    db.query("INSERT INTO staff_family SET ?", familyData, (err) => {
                        if (err) reject(err);
                        else resolve();
                    });
                });
            }
        }
        
        // ✅ UPDATE EMERGENCY CONTACT
        await new Promise((resolve, reject) => {
            db.query(
                "DELETE FROM staff_emergency_contact WHERE employee_id = ? AND school_id = ?",
                [employee_id, school_id],
                (err) => {
                    if (err) reject(err);
                    else resolve();
                }
            );
        });
        
        if (data.emergency_contacts) {
            let emergencyArray = [];
            if (Array.isArray(data.emergency_contacts)) {
                emergencyArray = data.emergency_contacts;
            } else if (typeof data.emergency_contacts === 'object' && data.emergency_contacts !== null) {
                emergencyArray = [data.emergency_contacts];
            }
            
            for (const contact of emergencyArray) {
                if (!contact.contact_name || !contact.mobile) continue;
                
                const emergencyData = {
                    employee_id: employee_id,
                    school_id: school_id,
                    contact_name: contact.contact_name || '',
                    relation: contact.relation || null,
                    mobile: contact.mobile || '',
                    alternate_mobile: contact.alternate_mobile || null,
                    email: contact.email || null,
                    address: contact.address || null,
                    status: 'Active',
                    created_at: currentDateTime,
                    created_by: data.updated_by || 'admin'
                };
                
                Object.keys(emergencyData).forEach(key => {
                    if (emergencyData[key] === undefined) delete emergencyData[key];
                });
                
                await new Promise((resolve, reject) => {
                    db.query("INSERT INTO staff_emergency_contact SET ?", emergencyData, (err) => {
                        if (err) reject(err);
                        else resolve();
                    });
                });
            }
        }
        
        // ✅ UPDATE EDUCATION
        await new Promise((resolve, reject) => {
            db.query(
                "DELETE FROM staff_education WHERE employee_id = ? AND school_id = ?",
                [employee_id, school_id],
                (err) => {
                    if (err) reject(err);
                    else resolve();
                }
            );
        });
        
        if (data.education) {
            let educationArray = [];
            if (Array.isArray(data.education)) {
                educationArray = data.education;
            } else if (typeof data.education === 'object' && data.education !== null) {
                educationArray = [data.education];
            }
            
            for (const edu of educationArray) {
                if (!edu.degree && !edu.institution) continue;
                
                const eduData = {
                    employee_id: employee_id,
                    school_id: school_id,
                    degree: edu.degree || '',
                    degree_id: edu.degree_id || null,
                    institution: edu.institution || null,
                    year_of_passing: edu.year_of_passing || null,
                    percentage: edu.percentage || null,
                    grade: edu.grade || null,
                    status: 'Active',
                    created_at: currentDateTime,
                    created_by: data.updated_by || 'admin'
                };
                
                Object.keys(eduData).forEach(key => {
                    if (eduData[key] === undefined) delete eduData[key];
                });
                
                await new Promise((resolve, reject) => {
                    db.query("INSERT INTO staff_education SET ?", eduData, (err) => {
                        if (err) reject(err);
                        else resolve();
                    });
                });
            }
        }
        
        // ✅ HANDLE DOCUMENT UPLOADS
        const documentFiles = req.files?.filter(f => f.fieldname !== 'profile_photo') || [];
        for (let i = 0; i < documentFiles.length; i++) {
            const file = documentFiles[i];
            
            let document_type_id = 'SDT001';
            for (const key in req.body) {
                if (key.startsWith('document_type_id_') && req.body[key]) {
                    document_type_id = req.body[key];
                    break;
                }
            }
            
            const staffDir = path.join(__dirname, 'app', 'uploads', 'staff', school_id, employee_id, 'documents');
            if (!fs.existsSync(staffDir)) {
                fs.mkdirSync(staffDir, { recursive: true });
            }
            
            const ext = path.extname(file.originalname);
            const timestamp = Date.now();
            const filename = `doc_${timestamp}_${file.originalname}`;
            const targetPath = path.join(staffDir, filename);
            
            if (file.path && fs.existsSync(file.path)) {
                fs.renameSync(file.path, targetPath);
            }
            
            // ✅ FIXED: REMOVED /app/
            const docUrl = `uploads/staff/${school_id}/${employee_id}/documents/${filename}`;
            
            await new Promise((resolve, reject) => {
                db.query(
                    `INSERT INTO staff_document 
                    (employee_id, document_type_id, document_name_url, created_at, created_by, school_id) 
                    VALUES (?, ?, ?, ?, ?, ?)`,
                    [employee_id, document_type_id, docUrl, currentDateTime, data.updated_by || 'admin', school_id],
                    (err) => {
                        if (err) reject(err);
                        else resolve();
                    }
                );
            });
        }
        
        // ✅ INSERT STAFF LOG
        const logData = {
            school_id: school_id,
            employee_id: employee_id,
            registration_id: existingStaff.registration_id,
            first_name: data.first_name,
            last_name: data.last_name || '',
            gender: data.gender || null,
            dob: formatDateForDB(data.dob),
            blood_group: data.blood_group || null,
            mobile: data.mobile,
            email: data.email,
            password: undefined,
            department_id: data.department_id || null,
            designation_id: data.designation_id || null,
            joining_date: formatDateForDB(data.joining_date),
            role_id: data.role_id || null,
            subject_id: data.subject_id || null,
            access_permission: data.access_permission || null,
            basic_salary: data.basic_salary || 0,
            profile_photo: photoPath,
            status: data.status || 'Active',
            created_at: existingStaff.created_at,
            updated_at: currentDateTime,
            created_by: existingStaff.created_by,
            updated_by: data.updated_by || 'admin',
            action: 'UPDATE'
        };
        
        Object.keys(logData).forEach(key => {
            if (logData[key] === undefined) delete logData[key];
        });
        
        await new Promise((resolve, reject) => {
            db.query("INSERT INTO staff_log SET ?", logData, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        
        console.log('✅ Staff updated successfully');
        res.json({ 
            success: true, 
            message: 'Staff updated successfully',
            data: {
                id: staffId,
                employee_id: employee_id,
                profile_photo: photoPath
            }
        });
        
    } catch (error) {
        console.error('🔴 Error in PUT:', error);
        console.error('🔴 Stack:', error.stack);
        res.status(500).json({ 
            success: false, 
            error: error.message,
            stack: error.stack
        });
    }
});
// =============================================
// DELETE STAFF - SCHOOL WISE
// =============================================
// =============================================
// DELETE STAFF - SCHOOL WISE
// =============================================
app.delete('/erp/staff/:id', async (req, res) => {
    const staffId = req.params.id;
    const { school_id } = req.query;
    
    console.log('🗑️ Deleting staff ID:', staffId, 'School:', school_id);
    
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    try {
        // Get staff details
        const getSql = "SELECT * FROM staff WHERE id = ? AND school_id = ?";
        const staff = await new Promise((resolve, reject) => {
            db.query(getSql, [staffId, school_id], (err, result) => {
                if (err) reject(err);
                else resolve(result[0]);
            });
        });
        
        if (!staff) {
            return res.status(404).json({
                success: false,
                message: 'Staff not found'
            });
        }
        
        const currentDateTime = getCurrentDateTime();
        const employee_id = staff.employee_id;
        
        // Log before delete
        const logData = {
            ...staff,
            action: 'DELETE',
            created_at: currentDateTime,
            created_by: 'admin'
        };
        delete logData.id;
        
        await new Promise((resolve, reject) => {
            db.query("INSERT INTO staff_log SET ?", logData, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        
        // Delete all related data
        const tables = [
            'staff_address', 
            'staff_experience', 
            'staff_family', 
            'staff_emergency_contact', 
            'staff_education', 
            'staff_document'
        ];
        
        for (const table of tables) {
            await new Promise((resolve, reject) => {
                db.query(
                    `DELETE FROM ${table} WHERE employee_id = ? AND school_id = ?`,
                    [employee_id, school_id],
                    (err) => {
                        if (err) reject(err);
                        else resolve();
                    }
                );
            });
        }
        
        // Delete staff folder
        const staffFolder = path.join(__dirname, 'app', 'uploads', 'staff', school_id, employee_id);
        if (fs.existsSync(staffFolder)) {
            fs.rmSync(staffFolder, { recursive: true, force: true });
            console.log('🗑️ Staff folder deleted:', staffFolder);
        }
        
        // Delete staff
        await new Promise((resolve, reject) => {
            db.query(
                "DELETE FROM staff WHERE id = ? AND school_id = ?",
                [staffId, school_id],
                (err) => {
                    if (err) reject(err);
                    else resolve();
                }
            );
        });
        
        console.log('✅ Staff deleted successfully:', staffId);
        res.json({ success: true, message: 'Staff deleted successfully' });
        
    } catch (error) {
        console.error('❌ Error deleting staff:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

console.log('✅ Staff APIs with Normalized Tables loaded');


// =============================================
// MASTER DEGREE API - SCHOOL WISE
// =============================================

// Generate Degree ID
const generateDegreeId = async (db, school_id) => {
  return new Promise((resolve, reject) => {
    const sql = `
      SELECT degree_id FROM master_degree 
      WHERE school_id = ? 
      ORDER BY id DESC LIMIT 1
    `;
    
    db.query(sql, [school_id], (err, result) => {
      if (err) return reject(err);
      let newId = 'DEG0001';
      if (result.length > 0 && result[0].degree_id) {
        const match = result[0].degree_id.match(/\d+/);
        if (match) newId = `DEG${(parseInt(match[0]) + 1).toString().padStart(4, '0')}`;
      }
      resolve(newId);
    });
  });
};

// =============================================
// GET ALL DEGREES - GLOBAL (No school_id filter)
// =============================================
app.get('/erp/degrees', (req, res) => {
  // ✅ REMOVE school_id filter - Global data
  const sql = `
    SELECT * FROM master_degree 
    WHERE status = 'Active'
    ORDER BY degree_name ASC
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching degrees:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    res.json({ success: true, data: result });
  });
});
// =============================================
// 2. GET SINGLE DEGREE
// =============================================
app.get('/erp/degrees/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = "SELECT * FROM master_degree WHERE id = ? AND school_id = ?";
  
  db.query(sql, [id, school_id], (err, result) => {
    if (err) {
      console.error('Error fetching degree:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Degree not found'
      });
    }
    res.json({ success: true, data: result[0] });
  });
});

// =============================================
// CREATE DEGREE - GLOBAL (No school_id)
// =============================================
app.post('/erp/degrees', async (req, res) => {
  const {
    degree_name,
    status,
    created_by
  } = req.body;
  
  if (!degree_name || !degree_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Degree name is required'
    });
  }
  
  try {
    // ✅ Generate degree_id without school_id
    const degree_id = await generateGlobalDegreeId(db);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_degree 
      (degree_id, degree_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      degree_id,
      degree_name.trim(),
      status || 'Active',
      currentDateTime,
      created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      
      res.json({
        success: true,
        message: 'Degree added successfully',
        data: {
          id: result.insertId,
          degree_id: degree_id,
          degree_name: degree_name
        }
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// ✅ Generate Global Degree ID (No school_id)
const generateGlobalDegreeId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT degree_id FROM master_degree ORDER BY id DESC LIMIT 1";
    
    db.query(sql, (err, result) => {
      if (err) {
        reject(err);
        return;
      }
      
      let nextNumber = 1;
      if (result && result.length > 0 && result[0].degree_id) {
        const lastId = result[0].degree_id;
        const match = lastId.match(/^DEG(\d+)$/);
        if (match) {
          nextNumber = parseInt(match[1]) + 1;
        }
      }
      
      const paddedNumber = nextNumber.toString().padStart(4, '0');
      resolve(`DEG${paddedNumber}`);
    });
  });
};

// =============================================
// 4. UPDATE DEGREE - SCHOOL WISE
// =============================================
app.put('/erp/degrees/:id', (req, res) => {
  const { id } = req.params;
  const {
    school_id,
    degree_name,
    status,
    updated_by
  } = req.body;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!degree_name || !degree_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Degree name is required'
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_degree 
    SET 
      degree_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ? AND school_id = ?
  `;
  
  db.query(sql, [
    degree_name.trim(),
    status || 'Active',
    updated_by || 'admin',
    currentDateTime,
    id,
    school_id
  ], (err, result) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Degree not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Degree updated successfully'
    });
  });
});

// =============================================
// 5. DELETE DEGREE - SCHOOL WISE
// =============================================
app.delete('/erp/degrees/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // Check if degree is used in staff_education
  const checkSql = "SELECT COUNT(*) as count FROM staff_education WHERE degree_id = ?";
  db.query(checkSql, [id], (err, checkResult) => {
    if (err) {
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This degree is used by ${checkResult[0].count} staff member(s)`
      });
    }
    
    const deleteSql = "DELETE FROM master_degree WHERE id = ? AND school_id = ?";
    db.query(deleteSql, [id, school_id], (err, result) => {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Degree not found'
        });
      }
      
      res.json({
        success: true,
        message: 'Degree deleted successfully'
      });
    });
  });
});

// =============================================
// 6. GET DEGREES SUMMARY
// =============================================
app.get('/erp/degrees-summary', (req, res) => {
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      COUNT(*) as total_degrees,
      SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_degrees,
      SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) as inactive_degrees
    FROM master_degree
    WHERE school_id = ?
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('Error fetching degree summary:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    res.json({
      success: true,
      data: result[0] || { total_degrees: 0, active_degrees: 0, inactive_degrees: 0 }
    });
  });
});

console.log('✅ Degree Master APIs loaded successfully');


// =========================
// STUDENT REGISTRATION API (With IDs for route, transport_type, hostel, previous_class)
// =========================
// POST - Create new student (Complete data - Separated for both tables)
// POST - Create new student (Save to BOTH tables)
app.post('/erp/students', withUploadValidation(upload.single('avatar')), async function (req, res) {
  const data = req.body;
  const avatarFile = req.file;
  
  try {
    const finalStudentId = data.student_id;
    const finalRegId = data.registration_id;
    const finalAdmissionNo = data.admission_No;
    const currentDateTime = getCurrentDateTime();
    
    let imagePath = null;
    if (avatarFile) {
      const ext = path.extname(avatarFile.originalname);
      imagePath = `/uploads/students/${finalStudentId}/profile${ext}`;
      
      const studentDir = path.join(__dirname, 'uploads', 'students', finalStudentId);
      if (!fs.existsSync(studentDir)) {
        fs.mkdirSync(studentDir, { recursive: true });
      }
      
      const oldPath = avatarFile.path;
      const newPath = path.join(studentDir, `profile${ext}`);
      if (fs.existsSync(oldPath)) {
        fs.renameSync(oldPath, newPath);
      }
    }
    
    // Get name from IDs
    let genderName = '';
    let bloodGroupName = '';
    
    if (data.gender_id) {
      const genderRes = await new Promise((resolve, reject) => {
        db.query("SELECT gender FROM master_genders WHERE gender_id = ?", [data.gender_id], (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
      genderName = genderRes[0]?.gender || '';
    }
    
    if (data.blood_group_id) {
      const bloodRes = await new Promise((resolve, reject) => {
        db.query("SELECT bloodgroup_name FROM master_blood_groups WHERE bloodgroup_id = ?", [data.blood_group_id], (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
      bloodGroupName = bloodRes[0]?.bloodgroup_name || '';
    }
    
    // Get names for passing year, grade, previous year
    let passingYearName = '';
    let gradeName = '';
    let previousYearName = '';
    
    if (data.passing_year_id) {
      const passingRes = await new Promise((resolve, reject) => {
        db.query("SELECT paasing_year FROM passing_year WHERE passing_year_id = ?", [data.passing_year_id], (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
      passingYearName = passingRes[0]?.paasing_year || '';
    }
    
    if (data.grade_id) {
      const gradeRes = await new Promise((resolve, reject) => {
        db.query("SELECT grade FROM grade_master WHERE grade_id = ?", [data.grade_id], (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
      gradeName = gradeRes[0]?.grade || '';
    }
    
    if (data.previous_year_id) {
      const prevYearRes = await new Promise((resolve, reject) => {
        db.query("SELECT previous_year_name FROM master_previous_years WHERE previous_year_id = ?", [data.previous_year_id], (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
      previousYearName = prevYearRes[0]?.previous_year_name || '';
    }
    
    // Parse fee details
    let feeDetailsJSON = null;
    if (data.fee_details) {
      try {
        const parsedFee = JSON.parse(data.fee_details);
        parsedFee.student_id = finalStudentId;
        parsedFee.student_name = data.student_name;
        feeDetailsJSON = JSON.stringify(parsedFee);
      } catch(e) {
        feeDetailsJSON = data.fee_details;
      }
    }
    
    // INSERT INTO student_registration
    const registrationData = {
      school_id: data.school_id || 1,
      registration_id: finalRegId,
      student_id: finalStudentId,
      student_name: data.student_name,
      email: data.email || null,
      gender_id: data.gender_id || '',
      bloodgroup_id: data.blood_group_id || '',
      dob: data.dob || null,
      mobile_number: data.mobile_number,
      parent_mobile_number: data.parent_mobile_number || '',
      city: data.city || '',
      pincode: data.pincode || '',
      address: data.address || '',
      permanent_address: data.permanent_address || '',
      adhar_number: data.adhar_number || '',
      admission_date: data.joining_date || null,
      passing_year: passingYearName,
      passing_year_id: data.passing_year_id || '',
      grade: gradeName,
      grade_id: data.grade_id || '',
      school_name: data.school_name || '',
      father_name: data.father_name,
      mother_name: data.mother_name || '',
      guardian_name: data.guardian_name || '',
      guardian_phone: data.guardian_phone || '',
      admission_No: finalAdmissionNo,
      joining_date: data.joining_date || new Date().toISOString().split('T')[0],
      previous_class_id: data.previous_class_id || '',
      previous_year_id: data.previous_year_id || '',
      previous_year_name: previousYearName,
      status: data.status || 'Active',
      created_by: data.created_by || '1',
      created_at: currentDateTime,
      studimg_url: imagePath
    };
    
    Object.keys(registrationData).forEach(key => {
      if (registrationData[key] === undefined) delete registrationData[key];
    });
    
    const sqlRegistration = `INSERT INTO student_registration SET ?`;
    
    db.query(sqlRegistration, registrationData, function (err, result) {
      if (err) {
        console.error('Insert into student_registration error:', err);
        return res.status(500).json({
          success: false,
          message: 'Registration failed',
          error: err
        });
      }
      
      // INSERT INTO student_details - UPDATED WITH STATE AND DISTRICT
      const detailsData = {
        school_id: data.school_id || 1,
        student_id: finalStudentId,
        class_id: data.class_id || null,
        class_roll_number: data.class_roll_number || '',
        hostel_required: data.hostel_required === 'Yes' ? 'Yes' : 'No',
        transport_required: data.transport_required === 'Yes' ? 'Yes' : 'No',
        transport_type_id: data.transport_type_id || '',
        route_id: data.route_id || '',
        bus_no: data.bus_no || '',
        hostel_id: data.hostel_id || '',
        session_id: data.session_id || '',
        section_id: data.section_id || '',
        student_image_url: imagePath,
        fee_structure_id: data.fee_structure_id || '',
        fee_details: feeDetailsJSON,
        state_id: data.state_id || null,
        district_id: data.district_id || null,
        status: data.status || 'Active',
        created_at: currentDateTime,
        created_by: data.created_by || '1'
      };
      
      Object.keys(detailsData).forEach(key => {
        if (detailsData[key] === undefined) delete detailsData[key];
      });
      
      const sqlDetails = `INSERT INTO student_details SET ?`;
      
      db.query(sqlDetails, detailsData, function (errDetails) {
        if (errDetails) {
          console.error('Insert into student_details error:', errDetails);
        }
        
        res.json({
          success: true,
          message: 'Student registered successfully',
          data: {
            id: result.insertId,
            student_id: finalStudentId,
            registration_id: finalRegId,
            admission_no: finalAdmissionNo,
            image_url: imagePath
          }
        });
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});


// =============================================
// GET STUDENTS - WITH NEW FIELDS
// =============================================
app.get('/erp/students', (req, res) => {
    const { school_id } = req.query;
    
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    console.log('📊 Fetching students for school:', school_id);
    
    // ✅ Added sr.weight, sr.hight, sr.pen_no, spd.guardian_adhar
    const sql = `
        SELECT 
            sr.id,
            sr.school_id,
            sr.registration_id,
            sr.student_id,
            sr.student_name,
            sr.email,
            sr.gender_id,
            sr.bloodgroup_id,
            sr.dob,
            sr.mobile_number,
            sr.city,
            sr.pincode,
            sr.address,
            sr.permanent_address,
            sr.adhar_number,
            sr.admission_date,
            sr.passing_year,
            sr.school_name,
            sr.admission_No,
            sr.joining_date,
            sr.previous_class_id,
            sr.previous_year_id,
            sr.status,
            sr.created_at,
            sr.updated_at,
            sr.created_by,
            sr.studimg_url,
            sr.updated_by,
            sr.religion_id,
            sr.category_id,
            -- ✅ NEW FIELDS
            sr.weight,
            sr.hight,
            sr.pen_no,
            sd.class_id,
            sd.section_id,
            sd.session_id,
            sd.class_roll_number,
            sd.student_image_url,
            sd.transport_required,      
            sd.transport_type_id,      
            sd.distance_range,          
            sd.route_id,
            sd.bus_no,
            sd.hostel_required,
            sd.hostel_id,
            sd.hostel_room_no,
            cm.class_name,
            sm.section_name,
            g.gender as gender_name,
            bg.bloodgroup_name as blood_group_name,
            py.previous_year_name,
            spd.father_name,
            spd.mother_name,
            spd.parent_mobile_number,
            spd.guardian_name,
            spd.guardian_phone,
            spd.emergency_number,
            -- ✅ NEW FIELD
            spd.guardian_adhar,
            tt.transport_type as transport_type_name,
            tr.route_name as route_name
        FROM student_registration sr
        LEFT JOIN student_details sd ON sr.student_id = sd.student_id AND sr.school_id = sd.school_id
        LEFT JOIN student_parent_details spd ON sr.student_id = spd.student_id AND sr.school_id = spd.school_id
        LEFT JOIN class_master cm ON sd.class_id = cm.class_id
        LEFT JOIN section_master sm ON sd.section_id = sm.section_id
        LEFT JOIN master_genders g ON sr.gender_id = g.gender_id
        LEFT JOIN master_blood_groups bg ON sr.bloodgroup_id = bg.bloodgroup_id
        LEFT JOIN master_previous_years py ON sr.previous_year_id = py.previous_year_id
        LEFT JOIN master_transport_type tt ON sd.transport_type_id = tt.transport_type_id
        LEFT JOIN master_transport_route tr ON sd.route_id = tr.route_id
        WHERE sr.school_id = ?
        ORDER BY sr.id DESC
    `;
    
    db.query(sql, [school_id], (err, result) => {
        if (err) {
            console.error('Error fetching students:', err);
            return res.status(500).json({ 
                success: false, 
                message: 'Error fetching students', 
                error: err.message 
            });
        }
        console.log(`✅ Found ${result.length} students for school:`, school_id);
        res.json({ success: true, data: result });
    });
});

// =============================================
// =============================================
// CREATE STUDENT - COMPLETE FIXED (NO SYNTAX ERROR)
// =============================================
app.post('/erp/students-with-documents', withUploadValidation(upload.any()), async (req, res) => {
    console.log('=========================================');
    console.log('📝 STUDENT REGISTRATION REQUEST RECEIVED');
    console.log('=========================================');

    try {
        let data = {};
        if (req.body.student_data) {
            try {
                data = JSON.parse(req.body.student_data);
            } catch (e) {
                data = req.body;
            }
        } else {
            data = req.body;
        }

        const files = req.files || [];
        const currentDateTime = getCurrentDateTime();
        const school_id = req.auth.school_id;
        
        console.log('📝 School ID:', school_id);

        const student_id = await generateStudentId(db, school_id);
        const registration_id = await generateRegistrationId(db, school_id);
        const admission_no = await generateAdmissionNo(db, school_id);

        console.log('📝 Generated IDs:', { student_id, registration_id, admission_no });

        const studentFolder = path.join(__dirname, 'app', 'uploads', 'students', school_id, student_id);
        if (!fs.existsSync(studentFolder)) {
            fs.mkdirSync(studentFolder, { recursive: true });
        }

        let imagePath = null;
        const profileImageFile = files.find(f => f.fieldname === 'avatar');

        if (profileImageFile) {
            try {
                const ext = path.extname(profileImageFile.originalname);
                const profileImageName = `profile_${student_id}${ext}`;
                const targetPath = path.join(studentFolder, profileImageName);

                if (profileImageFile.path && fs.existsSync(profileImageFile.path)) {
                    fs.renameSync(profileImageFile.path, targetPath);
                    // ✅ ✅ ✅ FIX: REMOVED /app/ 
                    imagePath = `uploads/students/${school_id}/${student_id}/${profileImageName}`;
                    console.log('✅ Profile image saved:', imagePath);
                }
            } catch (err) {
                console.error('❌ Profile image error:', err);
            }
        }

        const registrationData = {
            school_id: school_id,
            registration_id: registration_id,
            student_id: student_id,
            student_name: data.student_name || data.name || '',
            email: data.email || null,
            gender_id: data.gender_id || '',
            bloodgroup_id: data.blood_group_id || '',
            dob: data.dob || null,
            mobile_number: data.mobile_number || data.phone || '',
            city: data.city || '',
            pincode: data.pincode || '',
            address: data.current_address || data.address || '',
            permanent_address: data.permanent_address || '',
            adhar_number: data.adhar_number || '',
            admission_date: data.joining_date || new Date().toISOString().split('T')[0],
            passing_year: data.passing_year || '',
            school_name: data.college_name || data.school_name || '',
            admission_No: admission_no,
            joining_date: data.joining_date || new Date().toISOString().split('T')[0],
            previous_class_id: data.previous_class_id || '',
            previous_year_id: data.previous_year_id || '',
            status: data.status || 'Active',
            created_by: data.created_by || 'admin',
            created_at: currentDateTime,
            studimg_url: imagePath,
            religion_id: data.religion_id || '',
            category_id: data.category_id || '',
            weight: data.weight || '',
            hight: data.hight || '',
            pen_no: data.pen_no || ''
        };

        for (const key in registrationData) {
            if (registrationData[key] === undefined) {
                delete registrationData[key];
            }
        }

        const regResult = await new Promise((resolve, reject) => {
            db.query("INSERT INTO student_registration SET ?", registrationData, (err, result) => {
                if (err) {
                    console.error('❌ Registration insert error:', err);
                    reject(err);
                } else {
                    console.log('✅ Student registration inserted');
                    resolve(result);
                }
            });
        });

        const detailsData = {
            school_id: school_id,
            student_id: student_id,
            class_id: data.class_id || null,
            hostel_required: data.hostel_required === 'Yes' ? 'Yes' : 'No',
            transport_required: data.transport_required === 'Yes' ? 'Yes' : 'No',
            route_id: data.route_id || '',
            transport_type_id: data.transport_type_id || '',
            distance_range: data.distance_range || '',
            bus_no: data.bus_no || '',
            hostel_id: data.hostel_id || '',
            hostel_room_no: data.hostel_room_no || '',
            class_roll_number: data.class_roll_number || '',
            section_id: data.section_id || '',
            session_id: data.session_id || '',
            student_image_url: imagePath,
            state_id: data.state_id || null,
            district_id: data.district_id || null,
            fee_details: data.fee_details || null,
            course_id: data.course_id || null,
            fee_plan_id: data.fee_plan_id || null,
            passing_year_id: data.passing_year_id || null,
            grade_id: data.grade_id || null,
            status: data.status || 'Active',
            created_at: currentDateTime,
            created_by: data.created_by || 'admin'
        };

        for (const key in detailsData) {
            if (detailsData[key] === undefined) {
                delete detailsData[key];
            }
        }

        await new Promise((resolve, reject) => {
            db.query("INSERT INTO student_details SET ?", detailsData, (err, result) => {
                if (err) {
                    console.error('❌ Details insert error:', err);
                    reject(err);
                } else {
                    console.log('✅ Student details inserted');
                    resolve(result);
                }
            });
        });

        const parentDetailsData = {
            school_id: school_id,
            student_id: student_id,
            parent_mobile_number: data.parent_mobile_number || data.parent_phone || '',
            father_name: data.father_name || '',
            mother_name: data.mother_name || '',
            guardian_name: data.guardian_name || '',
            guardian_phone: data.guardian_phone || '',
            mother_qualification: data.mother_qualification || '',
            mother_occupation: data.mother_occupation || '',
            father_qualification: data.father_qualification || '',
            father_occupation: data.father_occupation || '',
            guardian_qualification: data.guardian_qualification || '',
            guardian_occupation: data.guardian_occupation || '',
            guardian_relation: data.guardian_relation || '',
            emergency_number: data.emergency_number || '',
            father_income: data.father_income || '',
            mother_income: data.mother_income || '',
            father_adhar_card: data.father_adhar_card || '',
            mother_adhar_card: data.mother_adhar_card || '',
            mother_email_id: data.mother_email_id || '',
            father_email_id: data.father_email_id || '', 
            guardian_adhar: data.guardian_adhar || '',
            status: 'Active',
            created_at: currentDateTime,
            created_by: data.created_by || 'admin'
        };

        for (const key in parentDetailsData) {
            if (parentDetailsData[key] === undefined) {
                delete parentDetailsData[key];
            }
        }

        await new Promise((resolve, reject) => {
            db.query("INSERT INTO student_parent_details SET ?", parentDetailsData, (err, result) => {
                if (err) {
                    console.error('❌ Parent details insert error:', err);
                    reject(err);
                } else {
                    console.log('✅ Parent details inserted');
                    resolve(result);
                }
            });
        });

        const addressData = {
            school_id: school_id,
            student_id: student_id,
            p_state: data.permanent_state_id || data.state_id || null,
            p_district: data.permanent_district_id || data.district_id || null,
            p_city: data.permanent_city || data.city || '',
            p_pincode: data.permanent_pincode || data.pincode || '',
            country: data.permanent_country || data.country || 'India',
            status: 'Active',
            created_at: currentDateTime,
            created_by: data.created_by || 'admin'
        };

        for (const key in addressData) {
            if (addressData[key] === undefined) {
                delete addressData[key];
            }
        }

        await new Promise((resolve, reject) => {
            db.query("INSERT INTO student_address SET ?", addressData, (err, result) => {
                if (err) {
                    console.error('❌ Address insert error:', err);
                    reject(err);
                } else {
                    console.log('✅ Address inserted');
                    resolve(result);
                }
            });
        });

        const documentFiles = files.filter(f => f.fieldname !== 'avatar');
        console.log('📎 Documents to upload:', documentFiles.length);

        if (documentFiles.length > 0) {
            for (let i = 0; i < documentFiles.length; i++) {
                const file = documentFiles[i];
                console.log(`📎 Processing document ${i+1}:`, file.originalname);

                try {
                    let document_type_id = 'DT0011';
                    let document_type_name = 'Document';
                    
                    const docTypeKey = `document_type_id_${i}`;
                    if (req.body[docTypeKey]) {
                        document_type_id = req.body[docTypeKey];
                    }
                    
                    const docNameKey = `document_type_name_${i}`;
                    if (req.body[docNameKey]) {
                        document_type_name = req.body[docNameKey];
                    }

                    const document_id = `DOC${Date.now()}${i}`;
                    const ext = path.extname(file.originalname);
                    const timestamp = Date.now();
                    const documentFileName = `doc_${student_id}_${timestamp}${ext}`;
                    const targetPath = path.join(studentFolder, documentFileName);

                    if (file.path && fs.existsSync(file.path)) {
                        fs.renameSync(file.path, targetPath);
                    }

                    // ✅ ✅ ✅ FIX: REMOVED /app/
                    const documentUrl = `uploads/students/${school_id}/${student_id}/${documentFileName}`;

                    const docData = {
                        document_id: document_id,
                        student_id: student_id,
                        school_id: school_id,
                        document_type_id: document_type_id,
                        document_type_name: document_type_name,
                        document_name_url: documentUrl,
                        status: 'Active',
                        created_at: currentDateTime,
                        created_by: data.created_by || 'admin'
                    };

                    await new Promise((resolve, reject) => {
                        db.query("INSERT INTO student_documents SET ?", docData, (err, result) => {
                            if (err) {
                                console.error(`❌ Document ${i+1} insert error:`, err);
                                reject(err);
                            } else {
                                console.log(`✅ Document ${i+1} inserted`);
                                resolve(result);
                            }
                        });
                    });

                } catch (docError) {
                    console.error(`❌ Document ${i+1} error:`, docError);
                }
            }
        }

        console.log('✅ Registration complete!');

        res.json({
            success: true,
            message: 'Student registered successfully',
            data: {
                id: regResult.insertId,
                student_id: student_id,
                registration_id: registration_id,
                admission_no: admission_no,
                school_id: school_id,
                profile_image: imagePath
            }
        });

    } catch (error) {
        console.error('❌ Error:', error);
        console.error('❌ Stack:', error.stack);
        res.status(500).json({
            success: false,
            message: error.message || 'Registration failed',
            error: error.stack
        });
    }
});

// DOCUMENT TYPE MASTER API
// =========================

// GET all document types
app.get('/erp/document-types', function (req, res) {
  const sql = "SELECT * FROM document_type_master ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// GET single document type by ID
app.get('/erp/document-types/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM document_type_master WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// POST - Create new document type with unique ID
app.post('/erp/document-types', async function (req, res) {
  const {
    school_id,
    document_type_name,
    created_by
  } = req.body;
  
  try {
    // Generate unique ID for document type (DT0001, DT0002, etc.)
    const document_type_id = await generateMasterId(db, 'document_type_master', 'DT', 'document_type_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO document_type_master
      (school_id, document_type_id, document_type_name, created_at, created_by)
      VALUES (?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, document_type_id, document_type_name, currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Document type added successfully',
          data: {
            id: result.insertId,
            document_type_id: document_type_id,
            document_type_name: document_type_name
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update document type
app.put('/erp/document-types/:id', function (req, res) {
  const id = req.params.id;
  const {
    document_type_name,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE document_type_master
    SET
      document_type_name = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [document_type_name, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Document type updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete document type
app.delete('/erp/document-types/:id', function (req, res) {
  const id = req.params.id;
  
  // First check if this document type is used anywhere
  const checkSql = "SELECT COUNT(*) as count FROM student_documents WHERE document_type_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking document type usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This document type is used by ${checkResult[0].count} student(s)`
      });
    }
    
    const sql = "DELETE FROM document_type_master WHERE id = ?";
    db.query(sql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Document type deleted successfully',
        result
      });
    });
  });
});

// =============================================
// GET STUDENT COMPLETE DETAILS - FIXED WITH PROPER JOINS
// =============================================
app.get('/erp/student-complete-details/:student_id', async (req, res) => {
    const student_id = req.params.student_id;
    const { school_id } = req.query;
    
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    try {
        // ✅ FIXED: Proper joins with all master tables
        const sql = `
            SELECT 
                sr.*,
                sd.*,
                spd.*,
                sa.p_state as permanent_state_id,     
                sa.p_district as permanent_district_id, 
                sa.p_city as permanent_city,            
                sa.p_pincode as permanent_pincode,     
                cm.class_name,
                sm.section_name,
                sess.session_name,
                g.gender as gender_name,
                bg.bloodgroup_name,
                r.religions as religion_name,
                c.categories as category_name,
                py.previous_year_name,
                pc.previous_class_name,
                crs.courses_name as course_name,
                fp.fee_name as fee_plan_name,
                pya.paasing_year as passing_year_name,
                gr.grade as grade_name,
                tt.transport_type as transport_type_name,
                tr.route_name as route_name,
                h.hostel_name as hostel_name,
                st.state_name,
                dist.district_name,
                -- ✅ FIX: Parent details with proper joins
                mq_father.qualification_name as father_qualification_name,
                mo_father.occupation_name as father_occupation_name,
                mq_mother.qualification_name as mother_qualification_name,
                mo_mother.occupation_name as mother_occupation_name,
                mq_guardian.qualification_name as guardian_qualification_name,
                mo_guardian.occupation_name as guardian_occupation_name,
                grl.gardian_relatation_name as guardian_relation_name
            FROM student_registration sr
            LEFT JOIN student_details sd ON sr.student_id = sd.student_id AND sr.school_id = sd.school_id
            LEFT JOIN student_parent_details spd ON sr.student_id = spd.student_id AND sr.school_id = spd.school_id
            LEFT JOIN student_address sa ON sr.student_id = sa.student_id AND sr.school_id = sa.school_id
            LEFT JOIN class_master cm ON sd.class_id = cm.class_id
            LEFT JOIN section_master sm ON sd.section_id = sm.section_id
            LEFT JOIN master_session sess ON sd.session_id = sess.session_id
            LEFT JOIN master_genders g ON sr.gender_id = g.gender_id
            LEFT JOIN master_blood_groups bg ON sr.bloodgroup_id = bg.bloodgroup_id
            LEFT JOIN master_religions r ON sr.religion_id = r.religion_id
            LEFT JOIN master_categories c ON sr.category_id = c.category_id
            LEFT JOIN master_previous_years py ON sr.previous_year_id = py.previous_year_id
            LEFT JOIN previous_class pc ON sr.previous_class_id = pc.previous_class_id
            LEFT JOIN master_courses crs ON sd.course_id = crs.course_id
            LEFT JOIN master_fee_plans fp ON sd.fee_plan_id = fp.fee_plan_id
            LEFT JOIN passing_year pya ON sd.passing_year_id = pya.passing_year_id
            LEFT JOIN grade_master gr ON sd.grade_id = gr.grade_id
            LEFT JOIN master_transport_type tt ON sd.transport_type_id = tt.transport_type_id
            LEFT JOIN master_transport_route tr ON sd.route_id = tr.route_id
            LEFT JOIN master_hostels h ON sd.hostel_id = h.hostel_id
            LEFT JOIN master_state st ON sd.state_id = st.state_id
            LEFT JOIN master_district dist ON sd.district_id = dist.district_id
            -- ✅ FIX: Parent qualification and occupation joins
            LEFT JOIN master_qualification mq_father ON spd.father_qualification = mq_father.master_qualification_id
            LEFT JOIN master_occupation mo_father ON spd.father_occupation = mo_father.master_occupation_id
            LEFT JOIN master_qualification mq_mother ON spd.mother_qualification = mq_mother.master_qualification_id
            LEFT JOIN master_occupation mo_mother ON spd.mother_occupation = mo_mother.master_occupation_id
            LEFT JOIN master_qualification mq_guardian ON spd.guardian_qualification = mq_guardian.master_qualification_id
            LEFT JOIN master_occupation mo_guardian ON spd.guardian_occupation = mo_guardian.master_occupation_id
            LEFT JOIN master_gardian_relatation grl ON spd.guardian_relation = grl.master_gardian_relatation_id
            WHERE sr.student_id = ? AND sr.school_id = ?
        `;
        
        const result = await new Promise((resolve, reject) => {
            db.query(sql, [student_id, school_id], (err, result) => {
                if (err) {
                    console.error('❌ Error fetching student:', err);
                    reject(err);
                } else {
                    resolve(result);
                }
            });
        });
        
        if (result.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Student not found for this school'
            });
        }
        
        // ✅ Get documents
        const docSql = `
            SELECT 
                sd.*,
                dt.document_type_name
            FROM student_documents sd
            LEFT JOIN document_type_master dt ON sd.document_type_id = dt.document_type_id
            WHERE sd.student_id = ? AND sd.school_id = ? AND sd.status = 'Active'
            ORDER BY sd.id DESC
        `;
        
        const documents = await new Promise((resolve, reject) => {
            db.query(docSql, [student_id, school_id], (err, result) => {
                if (err) {
                    console.error('❌ Error fetching documents:', err);
                    reject(err);
                } else {
                    resolve(result);
                }
            });
        });
        
        res.json({
            success: true,
            data: result[0],
            documents: documents
        });
        
    } catch (error) {
        console.error('❌ Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching student details',
            error: error.message
        });
    }
});


// =============================================
// UPDATE STUDENT - COMPLETE FIXED WITH DOCUMENTS
// =============================================
app.put('/erp/students/:student_id', withUploadValidation(upload.any()), async (req, res) => {
    const student_id = req.params.student_id;
    const { school_id } = req.query;
    
    console.log('🔵 ========================================');
    console.log('🔵 UPDATE STUDENT REQUEST:');
    console.log('🔵 student_id:', student_id);
    console.log('🔵 school_id:', school_id);
    console.log('🔵 files count:', req.files?.length || 0);
    console.log('🔵 ========================================');
    
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    // ✅ Parse data
    let data;
    if (req.body.student_data) {
        try {
            if (typeof req.body.student_data === 'string') {
                data = JSON.parse(req.body.student_data);
            } else {
                data = req.body.student_data;
            }
        } catch (e) {
            data = req.body;
        }
    } else {
        data = req.body;
    }
    
    const files = req.files || [];
    const currentDateTime = getCurrentDateTime();
    
    try {
        // ✅ Check if student exists
        const checkSql = "SELECT * FROM student_registration WHERE student_id = ? AND school_id = ?";
        const checkResult = await new Promise((resolve, reject) => {
            db.query(checkSql, [student_id, school_id], (err, result) => {
                if (err) reject(err);
                else resolve(result);
            });
        });
        
        if (checkResult.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Student not found'
            });
        }
        
        // ✅ Handle profile image
        let imagePath = checkResult[0].studimg_url;
        let profileImageFile = files.find(f => f.fieldname === 'avatar');
        
        if (profileImageFile) {
            const studentFolder = path.join(__dirname, 'app', 'uploads', 'students', school_id, student_id);
            if (!fs.existsSync(studentFolder)) {
                fs.mkdirSync(studentFolder, { recursive: true });
            }
            
            // Delete old image
            if (imagePath) {
                const oldPath = path.join(__dirname, imagePath);
                if (fs.existsSync(oldPath)) {
                    fs.unlinkSync(oldPath);
                    console.log('🗑️ Old profile image deleted');
                }
            }
            
            const ext = path.extname(profileImageFile.originalname);
            const profileImageName = `profile_${student_id}${ext}`;
            const targetPath = path.join(studentFolder, profileImageName);
            
            if (profileImageFile.path && fs.existsSync(profileImageFile.path)) {
                fs.renameSync(profileImageFile.path, targetPath);
                imagePath = `uploads/students/${school_id}/${student_id}/${profileImageName}`;
                console.log('✅ Profile image updated:', imagePath);
            }
        }
        
        // ✅ UPDATE student_registration
        const registrationData = {
            student_name: data.student_name || data.name || '',
            email: data.email || null,
            gender_id: data.gender_id || '',
            bloodgroup_id: data.blood_group_id || '',
            dob: data.dob || null,
            mobile_number: data.mobile_number || data.phone || '',
            city: data.city || '',
            pincode: data.pincode || '',
            address: data.address || data.current_address || '',
            permanent_address: data.permanent_address || '',
            adhar_number: data.adhar_number || '',
            admission_date: data.joining_date || new Date().toISOString().split('T')[0],
            passing_year: data.passing_year || '',
            school_name: data.college_name || data.school_name || '',
            joining_date: data.joining_date || new Date().toISOString().split('T')[0],
            previous_class_id: data.previous_class_id || '',
            previous_year_id: data.previous_year_id || '',
            status: data.status || 'Active',
            updated_by: data.updated_by || 'admin',
            updated_at: currentDateTime,
            studimg_url: imagePath,
            religion_id: data.religion_id || '',
            category_id: data.category_id || '',
            weight: data.weight || '',
            hight: data.hight || '',
            pen_no: data.pen_no || ''
        };
        
        Object.keys(registrationData).forEach(key => {
            if (registrationData[key] === undefined) delete registrationData[key];
        });
        
        await new Promise((resolve, reject) => {
            db.query("UPDATE student_registration SET ? WHERE student_id = ? AND school_id = ?", 
                [registrationData, student_id, school_id], 
                (err, result) => {
                    if (err) {
                        console.error('❌ Registration update error:', err);
                        reject(err);
                    } else {
                        console.log('✅ Student registration updated');
                        resolve(result);
                    }
                });
        });
        
        // ✅ UPDATE student_details
        const detailsData = {
            class_id: data.class_id || null,
            hostel_required: data.hostel_required === 'Yes' ? 'Yes' : 'No',
            transport_required: data.transport_required === 'Yes' ? 'Yes' : 'No',
            route_id: data.route_id || '',
            transport_type_id: data.transport_type_id || '',
            distance_range: data.distance_range || '',
            bus_no: data.bus_no || '',
            hostel_id: data.hostel_id || '',
            hostel_room_no: data.hostel_room_no || '',
            class_roll_number: data.class_roll_number || '',
            section_id: data.section_id || '',
            session_id: data.session_id || '',
            student_image_url: imagePath,
            state_id: data.state_id || null,
            district_id: data.district_id || null,
            fee_details: data.fee_details || null,
            course_id: data.course_id || null,
            fee_plan_id: data.fee_plan_id || null,
            passing_year_id: data.passing_year_id || null,
            grade_id: data.grade_id || null,
            status: data.status || 'Active',
            updated_by: data.updated_by || 'admin',
            updated_at: currentDateTime
        };
        
        Object.keys(detailsData).forEach(key => {
            if (detailsData[key] === undefined) delete detailsData[key];
        });
        
        await new Promise((resolve, reject) => {
            db.query("UPDATE student_details SET ? WHERE student_id = ? AND school_id = ?", 
                [detailsData, student_id, school_id], 
                (err, result) => {
                    if (err) {
                        console.error('❌ Details update error:', err);
                        reject(err);
                    } else {
                        console.log('✅ Student details updated');
                        resolve(result);
                    }
                });
        });
        
        // ✅ UPDATE student_parent_details
        const parentDetailsData = {
            parent_mobile_number: data.parent_mobile_number || data.parent_phone || '',
            father_name: data.father_name || '',
            mother_name: data.mother_name || '',
            guardian_name: data.guardian_name || '',
            guardian_phone: data.guardian_phone || '',
            mother_qualification: data.mother_qualification || '',
            mother_occupation: data.mother_occupation || '',
            father_qualification: data.father_qualification || '',
            father_occupation: data.father_occupation || '',
            guardian_qualification: data.guardian_qualification || '',
            guardian_occupation: data.guardian_occupation || '',
            guardian_relation: data.guardian_relation || '',
            emergency_number: data.emergency_number || '',
            father_income: data.father_income || '',
            mother_income: data.mother_income || '',
            father_adhar_card: data.father_adhar_card || '',
            mother_adhar_card: data.mother_adhar_card || '',
            mother_email_id: data.mother_email_id || '',
            father_email_id: data.father_email_id || '',
            guardian_adhar: data.guardian_adhar || '',
            updated_at: currentDateTime,
            updated_by: data.updated_by || 'admin'
        };
        
        Object.keys(parentDetailsData).forEach(key => {
            if (parentDetailsData[key] === undefined) delete parentDetailsData[key];
        });
        
        await new Promise((resolve, reject) => {
            db.query("UPDATE student_parent_details SET ? WHERE student_id = ? AND school_id = ?", 
                [parentDetailsData, student_id, school_id], 
                (err, result) => {
                    if (err) {
                        console.error('❌ Parent details update error:', err);
                        reject(err);
                    } else {
                        console.log('✅ Parent details updated');
                        resolve(result);
                    }
                });
        });
        
        // ✅ UPDATE student_address
        const addressData = {
            p_state: data.permanent_state_id || data.state_id || null,
            p_district: data.permanent_district_id || data.district_id || null,
            p_city: data.permanent_city || data.city || '',
            p_pincode: data.permanent_pincode || data.pincode || '',
            country: data.permanent_country || data.country || 'India',
            updated_at: currentDateTime,
            updated_by: data.updated_by || 'admin'
        };
        
        Object.keys(addressData).forEach(key => {
            if (addressData[key] === undefined) delete addressData[key];
        });
        
        await new Promise((resolve, reject) => {
            db.query("UPDATE student_address SET ? WHERE student_id = ? AND school_id = ?", 
                [addressData, student_id, school_id], 
                (err, result) => {
                    if (err) {
                        console.error('❌ Address update error:', err);
                        reject(err);
                    } else {
                        console.log('✅ Address updated');
                        resolve(result);
                    }
                });
        });
        
        // ✅ ✅ ✅ CRITICAL FIX: HANDLE DOCUMENTS PROPERLY
        console.log('📎 ========================================');
        console.log('📎 DOCUMENTS HANDLING STARTED');
        console.log('📎 ========================================');
        
        // Step 1: Get existing document IDs from request
        let existingDocIds = [];
        if (req.body.existing_document_ids) {
            try {
                if (typeof req.body.existing_document_ids === 'string') {
                    existingDocIds = JSON.parse(req.body.existing_document_ids);
                } else if (Array.isArray(req.body.existing_document_ids)) {
                    existingDocIds = req.body.existing_document_ids;
                }
                console.log('📎 Existing document IDs to keep:', existingDocIds);
            } catch (e) {
                console.error('Error parsing existing_document_ids:', e);
            }
        }
        
        // Step 2: Get new document files
        const documentFiles = files.filter(f => f.fieldname && f.fieldname.startsWith('document_'));
        console.log('📎 New files to upload:', documentFiles.length);
        
        // Step 3: Delete documents that are NOT in existing list
        if (existingDocIds.length > 0) {
            // ✅ Keep existing documents, delete only those not in list
            const placeholders = existingDocIds.map(() => '?').join(',');
            const deleteSql = `DELETE FROM student_documents WHERE student_id = ? AND school_id = ? AND id NOT IN (${placeholders})`;
            const deleteParams = [student_id, school_id, ...existingDocIds];
            
            await new Promise((resolve, reject) => {
                db.query(deleteSql, deleteParams, (err, result) => {
                    if (err) {
                        console.error('❌ Delete error:', err);
                        reject(err);
                    } else {
                        console.log(`✅ Deleted ${result.affectedRows} old documents (not in existing list)`);
                        resolve(result);
                    }
                });
            });
        } else {
            // ✅ If no existing documents, delete ALL (clean slate)
            await new Promise((resolve, reject) => {
                db.query("DELETE FROM student_documents WHERE student_id = ? AND school_id = ?", 
                    [student_id, school_id], 
                    (err, result) => {
                        if (err) {
                            console.error('❌ Delete error:', err);
                            reject(err);
                        } else {
                            console.log(`✅ Deleted ${result.affectedRows} old documents (clean slate)`);
                            resolve(result);
                        }
                    });
            });
        }
        
        // Step 4: Insert new documents
        if (documentFiles.length > 0) {
            const studentFolder = path.join(__dirname, 'app', 'uploads', 'students', school_id, student_id);
            if (!fs.existsSync(studentFolder)) {
                fs.mkdirSync(studentFolder, { recursive: true });
            }
            
            for (let i = 0; i < documentFiles.length; i++) {
                const file = documentFiles[i];
                console.log(`📎 Uploading document ${i+1}:`, file.originalname);
                
                try {
                    // Get document type from form data
                    let document_type_id = 'DT0011';
                    let document_type_name = 'Document';
                    
                    const docTypeKey = `document_type_id_${i}`;
                    if (req.body[docTypeKey]) {
                        document_type_id = req.body[docTypeKey];
                    }
                    
                    const docNameKey = `document_type_name_${i}`;
                    if (req.body[docNameKey]) {
                        document_type_name = req.body[docNameKey];
                    }
                    
                    const document_id = `DOC${Date.now()}${i}`;
                    const ext = path.extname(file.originalname);
                    const timestamp = Date.now();
                    const documentFileName = `doc_${student_id}_${timestamp}${ext}`;
                    const targetPath = path.join(studentFolder, documentFileName);
                    
                    if (file.path && fs.existsSync(file.path)) {
                        fs.renameSync(file.path, targetPath);
                        console.log(`✅ Document ${i+1} saved to:`, targetPath);
                    }
                    
                    // ✅ ✅ ✅ FIX: SIRF "uploads/" se start - "app/" nahi
                    const documentUrl = `uploads/students/${school_id}/${student_id}/${documentFileName}`;
                    
                    const docData = {
                        document_id: document_id,
                        student_id: student_id,
                        school_id: school_id,
                        document_type_id: document_type_id,
                        document_type_name: document_type_name,
                        document_name_url: documentUrl,
                        status: 'Active',
                        created_at: currentDateTime,
                        created_by: data.created_by || 'admin'
                    };
                    
                    await new Promise((resolve, reject) => {
                        db.query("INSERT INTO student_documents SET ?", docData, (err, result) => {
                            if (err) {
                                console.error(`❌ Document ${i+1} insert error:`, err);
                                reject(err);
                            } else {
                                console.log(`✅ Document ${i+1} inserted:`, documentUrl);
                                resolve(result);
                            }
                        });
                    });
                    
                } catch (docError) {
                    console.error(`❌ Document ${i+1} error:`, docError);
                }
            }
        } else {
            console.log('⚠️ No new documents to upload');
        }
        
        console.log('📎 ========================================');
        console.log('📎 DOCUMENTS HANDLING COMPLETED');
        console.log('📎 ========================================');
        
        console.log('✅ Student updated successfully!');
        
        res.json({
            success: true,
            message: 'Student updated successfully',
            data: { 
                student_id: student_id,
                school_id: school_id,
                updated_at: currentDateTime,
                documents_kept: existingDocIds.length,
                documents_uploaded: documentFiles.length
            }
        });
        
    } catch (error) {
        console.error('❌ Error updating student:', error);
        res.status(500).json({
            success: false,
            message: 'Update failed',
            error: error.message
        });
    }
});
// =============================================
// GET DISTRICTS BY STATE ID
// =============================================
app.get('/erp/districts-by-state/:state_id', (req, res) => {
  const { state_id } = req.params;
  
  const sql = "SELECT * FROM master_district WHERE state_id = ? ORDER BY district_name ASC";
  
  db.query(sql, [state_id], (err, result) => {
    if (err) {
      console.error('Error fetching districts by state:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    res.json({ 
      success: true, 
      data: result || [] 
    });
  });
});

// =========================
// DELETE STUDENT (DELETE)
// =========================
// =============================================
// DELETE STUDENT - WITH SCHOOL ID
// =============================================
app.delete('/erp/students/:student_id', async (req, res) => {
    const student_id = req.params.student_id;
    const { school_id } = req.query;
    
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    try {
        // ✅ Check if student exists and belongs to this school
        const checkSql = "SELECT * FROM student_registration WHERE student_id = ? AND school_id = ?";
        const checkResult = await new Promise((resolve, reject) => {
            db.query(checkSql, [student_id, school_id], (err, result) => {
                if (err) reject(err);
                else resolve(result);
            });
        });
        
        if (checkResult.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Student not found or does not belong to this school'
            });
        }
        
        // Delete student folder
        const studentFolder = path.join(__dirname, 'app', 'uploads', 'students', school_id, student_id);
        if (fs.existsSync(studentFolder)) {
            fs.rmSync(studentFolder, { recursive: true, force: true });
        }
        
        // Delete documents
        await new Promise((resolve, reject) => {
            db.query("DELETE FROM student_documents WHERE student_id = ? AND school_id = ?", 
                [student_id, school_id], 
                (err, result) => {
                    if (err) reject(err);
                    else resolve(result);
                });
        });
        
        // Delete parent details
        await new Promise((resolve, reject) => {
            db.query("DELETE FROM student_parent_details WHERE student_id = ? AND school_id = ?", 
                [student_id, school_id], 
                (err, result) => {
                    if (err) reject(err);
                    else resolve(result);
                });
        });
        
        // Delete details
        await new Promise((resolve, reject) => {
            db.query("DELETE FROM student_details WHERE student_id = ? AND school_id = ?", 
                [student_id, school_id], 
                (err, result) => {
                    if (err) reject(err);
                    else resolve(result);
                });
        });
        
        // Delete registration
        await new Promise((resolve, reject) => {
            db.query("DELETE FROM student_registration WHERE student_id = ? AND school_id = ?", 
                [student_id, school_id], 
                (err, result) => {
                    if (err) reject(err);
                    else resolve(result);
                });
        });
        
        res.json({
            success: true,
            message: 'Student deleted successfully'
        });
        
    } catch (error) {
        console.error('Error deleting student:', error);
        res.status(500).json({
            success: false,
            message: 'Delete failed',
            error: error.message
        });
    }
});

console.log('✅ Student Registration APIs with School-wise IDs loaded');


// DELETE student document
app.delete('/erp/student-documents/:doc_id', async function (req, res) {
  const doc_id = req.params.doc_id;
  
  try {
    const getSql = "SELECT document_name_url, student_id FROM student_documents WHERE id = ?";
    const docInfo = await new Promise((resolve, reject) => {
      db.query(getSql, [doc_id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });
    
    if (docInfo) {
      const filePath = path.join(__dirname, docInfo.document_name_url);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      
      const deleteSql = "DELETE FROM student_documents WHERE id = ?";
      await new Promise((resolve, reject) => {
        db.query(deleteSql, [doc_id], (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
    }
    
    res.json({ success: true, message: 'Document deleted successfully' });
  } catch (error) {
    console.error('Error deleting document:', error);
    res.status(500).json({ success: false, message: 'Delete failed', error: error.message });
  }
});

// =============================================
// GET STUDENTS FOR PROMOTION - COMPLETE FIXED
// =============================================
app.get('/erp/promotion/students', function (req, res) {
    const { class_id, section_id, session_id, school_id } = req.query;
    
    console.log('📊 Promotion Students Request:', { class_id, section_id, session_id, school_id });
    
    // ✅ CRITICAL: School ID is required
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    // ✅ SIMPLE SQL - WITHOUT COMPLEX JOINS
    let sql = `
        SELECT 
            sr.student_id,
            sr.student_name,
            sr.admission_No,
            sr.school_id,
            sr.previous_year_id,
            sr.status as student_status,
            spd.father_name,
            spd.mother_name,
            spd.parent_mobile_number,
            sd.class_id,
            sd.section_id,
            sd.session_id,
            sd.class_roll_number,
            sd.course_id,
            sd.passing_year_id,
            sd.grade_id,
            sd.fee_plan_id,
            sd.hostel_required,
            sd.hostel_id,
            sd.hostel_room_no,
            sd.transport_required,
            sd.transport_type_id,
            sd.route_id,
            sd.bus_no,
            sd.status as details_status,
            cm.class_name,
            sm.section_name,
            sess.session_name,
            crs.courses_name,
            gr.grade as grade_name,
            py.paasing_year as passing_year,
            fp.fee_name as fee_plan_name,
            h.hostel_name,
            tt.transport_type,
            tr.route_name
        FROM student_registration sr
        LEFT JOIN student_details sd ON sr.student_id = sd.student_id AND sr.school_id = sd.school_id
        LEFT JOIN student_parent_details spd ON sr.student_id = spd.student_id AND sr.school_id = spd.school_id
        LEFT JOIN class_master cm ON sd.class_id = cm.class_id
        LEFT JOIN section_master sm ON sd.section_id = sm.section_id
        LEFT JOIN master_session sess ON sd.session_id = sess.session_id
        LEFT JOIN master_courses crs ON sd.course_id = crs.course_id
        LEFT JOIN grade_master gr ON sd.grade_id = gr.grade_id
        LEFT JOIN passing_year py ON sd.passing_year_id = py.passing_year_id
        LEFT JOIN master_fee_plans fp ON sd.fee_plan_id = fp.fee_plan_id
        LEFT JOIN master_hostels h ON sd.hostel_id = h.hostel_id
        LEFT JOIN master_transport_type tt ON sd.transport_type_id = tt.transport_type_id
        LEFT JOIN master_transport_route tr ON sd.route_id = tr.route_id
        WHERE sr.school_id = ? 
          AND sr.status = 'Active'
          AND sd.school_id = ? 
          AND sd.status = 'Active'
    `;
    
    const params = [school_id, school_id];
    
    // ✅ Filter by Class (optional)
    if (class_id && class_id !== '') {
        sql += ` AND sd.class_id = ?`;
        params.push(class_id);
    }
    
    // ✅ Filter by Section (optional)
    if (section_id && section_id !== '') {
        sql += ` AND sd.section_id = ?`;
        params.push(section_id);
    }
    
    // ✅ Filter by Session (optional)
    if (session_id && session_id !== '') {
        sql += ` AND sd.session_id = ?`;
        params.push(session_id);
    }
    
    sql += ` ORDER BY sd.class_roll_number ASC, sr.student_name ASC`;
    
    console.log('📝 SQL:', sql);
    console.log('📝 Params:', params);
    
    db.query(sql, params, function(err, result) {
        if (err) {
            console.error('❌ Error:', err);
            return res.status(500).json({ 
                success: false, 
                message: 'Error fetching students', 
                error: err.message 
            });
        }
        
        console.log(`✅ Found ${result.length} students for school ${school_id}`);
        
        // ✅ Format data for frontend
        const formattedData = result.map(row => ({
            student_id: row.student_id || '',
            student_name: row.student_name || '',
            admission_No: row.admission_No || '',
            school_id: row.school_id || school_id,
            previous_year_id: row.previous_year_id || '',
            student_status: row.student_status || 'Active',
            father_name: row.father_name || '',
            mother_name: row.mother_name || '',
            parent_mobile_number: row.parent_mobile_number || '',
            class_id: row.class_id || '',
            section_id: row.section_id || '',
            session_id: row.session_id || '',
            class_roll_number: row.class_roll_number || '',
            course_id: row.course_id || '',
            passing_year_id: row.passing_year_id || '',
            grade_id: row.grade_id || '',
            fee_plan_id: row.fee_plan_id || '',
            hostel_required: row.hostel_required || 'No',
            hostel_id: row.hostel_id || '',
            hostel_room_no: row.hostel_room_no || '',
            transport_required: row.transport_required || 'No',
            transport_type_id: row.transport_type_id || '',
            route_id: row.route_id || '',
            bus_no: row.bus_no || '',
            details_status: row.details_status || 'Active',
            // Names from joins
            class_name: row.class_name || '',
            section_name: row.section_name || '',
            session_name: row.session_name || '',
            courses_name: row.courses_name || '',
            grade_name: row.grade_name || '',
            passing_year: row.passing_year || '',
            fee_plan_name: row.fee_plan_name || '',
            hostel_name: row.hostel_name || '',
            transport_type: row.transport_type || '',
            route_name: row.route_name || ''
        }));
        
        res.json({ 
            success: true, 
            data: formattedData,
            count: formattedData.length,
            school_id: school_id
        });
    });
});


// PROMOTE STUDENTS (UPDATE student_details AND LOG)
// =========================
app.post('/erp/promotion/promote', async function (req, res) {
  const { promoted_students, promotion_note, created_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const creator = created_by || 'admin';
  
  if (!promoted_students || promoted_students.length === 0) {
    return res.status(400).json({ success: false, message: 'No students selected' });
  }
  
  try {
    for (const student of promoted_students) {
      const student_id = student.student_id;
      
      // Get current student_details
      const getCurrentSql = "SELECT * FROM student_details WHERE student_id = ?";
      const currentDetails = await new Promise((resolve, reject) => {
        db.query(getCurrentSql, [student_id], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });
      
      if (currentDetails) {
        // Insert into student_details_log with ALL fields
        const logData = {
          student_id: currentDetails.student_id,
          school_id: currentDetails.school_id,
          class_id: currentDetails.class_id,
          section_id: currentDetails.section_id,
          session_id: currentDetails.session_id,
          class_roll_number: currentDetails.class_roll_number,
          hostel_required: currentDetails.hostel_required,
          transport_required: currentDetails.transport_required,
          route_id: currentDetails.route_id,
          transport_type_id: currentDetails.transport_type_id,
          bus_no: currentDetails.bus_no,
          hostel_id: currentDetails.hostel_id,
          hostel_room_no: currentDetails.hostel_room_no,
          student_image_url: currentDetails.student_image_url,
          fee_details: currentDetails.fee_details,
          course_id: currentDetails.course_id,
          fee_plan_id: currentDetails.fee_plan_id,
          passing_year_id: currentDetails.passing_year_id,
          grade_id: currentDetails.grade_id,
          status: currentDetails.status,
          // NEW PROMOTION FIELDS
          promote_to_class_id: student.promote_to_class_id,
          promote_to_section_id: student.promote_to_section_id,
          new_session_id: student.new_session_id,
          new_roll_number: student.new_class_roll_number,
          promotion_note: promotion_note || `Promoted from class ${student.promote_from_class} to ${student.promote_to_class_id}`,
          promotion_date: currentDateTime,
          created_at: currentDateTime,
          created_by: creator
        };
        
        await new Promise((resolve, reject) => {
          db.query("INSERT INTO student_details_log SET ?", logData, (err, result) => {
            if (err) reject(err);
            else resolve(result);
          });
        });
        
        // UPDATE student_details with new values
        const updateData = {};
        if (student.promote_to_class_id) updateData.class_id = student.promote_to_class_id;
        if (student.promote_to_section_id) updateData.section_id = student.promote_to_section_id;
        if (student.new_session_id) updateData.session_id = student.new_session_id;
        if (student.new_class_roll_number) updateData.class_roll_number = student.new_class_roll_number;
        if (student.new_course_id) updateData.course_id = student.new_course_id;
        if (student.new_passing_year_id) updateData.passing_year_id = student.new_passing_year_id;
        if (student.new_grade_id) updateData.grade_id = student.new_grade_id;
        if (student.new_fee_plan_id) updateData.fee_plan_id = student.new_fee_plan_id;
        if (student.new_hostel_required) updateData.hostel_required = student.new_hostel_required;
        if (student.new_hostel_id) updateData.hostel_id = student.new_hostel_id;
        if (student.new_hostel_room_no) updateData.hostel_room_no = student.new_hostel_room_no;
        if (student.new_transport_required) updateData.transport_required = student.new_transport_required;
        if (student.new_transport_type_id) updateData.transport_type_id = student.new_transport_type_id;
        if (student.new_route_id) updateData.route_id = student.new_route_id;
        if (student.new_bus_no) updateData.bus_no = student.new_bus_no;
        if (student.new_status) updateData.status = student.new_status;
        
        updateData.updated_by = creator;
        updateData.updated_at = currentDateTime;
        
        if (Object.keys(updateData).length > 2) {
          await new Promise((resolve, reject) => {
            db.query("UPDATE student_details SET ? WHERE student_id = ?", [updateData, student_id], (err, result) => {
              if (err) reject(err);
              else resolve(result);
            });
          });
        }
      }
    }
    
    res.json({
      success: true,
      message: `${promoted_students.length} students promoted successfully`
    });
    
  } catch (error) {
    console.error('Error promoting students:', error);
    res.status(500).json({
      success: false,
      message: 'Promotion failed',
      error: error.message
    });
  }
});


// =============================================
// GET NEXT ROLL NUMBER FOR PROMOTION
// =============================================
// Add these to your server.js file

app.get('/erp/get-next-roll-number', (req, res) => {
  const { class_id, section_id, session_id } = req.query;
  
  const sql = `
    SELECT class_roll_number 
    FROM student_details 
    WHERE class_id = ? AND section_id = ? AND session_id = ?
    ORDER BY CAST(class_roll_number AS UNSIGNED) DESC
    LIMIT 1
  `;
  
  db.query(sql, [class_id, section_id, session_id], (err, result) => {
    if (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
    
    let nextNumber = 1;
    if (result.length > 0 && result[0].class_roll_number) {
      const currentMax = parseInt(result[0].class_roll_number);
      if (!isNaN(currentMax)) {
        nextNumber = currentMax + 1;
      }
    }
    
    const nextRollNumber = nextNumber.toString().padStart(3, '0');
    res.json({ success: true, next_roll_number: nextRollNumber });
  });
});
// =============================================
// CHECK IF ROLL NUMBER EXISTS
// =============================================
app.get('/erp/check-roll-number-exists', (req, res) => {
  const { class_id, section_id, session_id, roll_number } = req.query;
  
  const sql = `
    SELECT COUNT(*) as count 
    FROM student_details 
    WHERE class_id = ? AND section_id = ? AND session_id = ? AND class_roll_number = ?
  `;
  
  db.query(sql, [class_id, section_id, session_id, roll_number], (err, result) => {
    if (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, exists: result[0].count > 0 });
  });
});

// =============================================
// VALIDATE PROMOTION ROLL NUMBERS
// =============================================
app.post('/erp/validate-promotion-roll-numbers', (req, res) => {
  const { promotions } = req.body;
  
  if (!promotions || !Array.isArray(promotions)) {
    return res.status(400).json({ success: false, message: 'Invalid data' });
  }
  
  const errors = [];
  const rollNumbersMap = new Map();
  
  for (const p of promotions) {
    if (p.class_id && p.section_id && p.session_id && p.roll_number) {
      const key = `${p.class_id}|${p.section_id}|${p.session_id}|${p.roll_number}`;
      if (rollNumbersMap.has(key)) {
        errors.push({
          student_id: p.student_id,
          student_name: p.student_name,
          error: `Roll number ${p.roll_number} is duplicate in class-section-session`
        });
      } else {
        rollNumbersMap.set(key, p.student_id);
      }
    }
  }
  
  res.json({ success: true, errors: errors });
});


// =============================================
// GET PROMOTION HISTORY WITH PROPER JOINS
// =============================================

// server.js - promotion-history-data endpoint mein session name bhi fetch karo
app.get('/erp/promotion-history-data', (req, res) => {
  const sql = `
    SELECT 
      l.id,
      l.student_id,
      l.class_id,
      l.promote_to_class_id,
      l.section_id,
      l.promote_to_section_id,
      l.session_id,
      l.new_session_id,
      l.class_roll_number,
      l.new_roll_number,
      l.promotion_note,
      l.created_at,
      l.school_id,
      sr.student_name,
      cm.class_name as from_class_name,
      sm.section_name as from_section_name,
      pcm.class_name as to_class_name,
      psm.section_name as to_section_name,
      -- ✅ SESSION NAME - JOIN WITH master_session
      ses.session_name as session_name,
      new_ses.session_name as new_session_name
    FROM student_details_log l
    LEFT JOIN student_registration sr ON l.student_id = sr.student_id
    LEFT JOIN class_master cm ON l.class_id = cm.class_id
    LEFT JOIN section_master sm ON l.section_id = sm.section_id
    LEFT JOIN class_master pcm ON l.promote_to_class_id = pcm.class_id
    LEFT JOIN section_master psm ON l.promote_to_section_id = psm.section_id
    LEFT JOIN master_session ses ON l.session_id = ses.session_id
    LEFT JOIN master_session new_ses ON l.new_session_id = new_ses.session_id
    WHERE l.promotion_note IS NOT NULL
    ORDER BY l.created_at DESC
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching promotion history:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    res.json({ success: true, data: result });
  });
});

// =========================
// MASTER DATA APIS (All with Unique ID generation)
// =========================

// 1. GENDERS MASTER
app.get('/erp/genders', function (req, res) {
  const sql = "SELECT * FROM master_genders ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/erp/genders', async function (req, res) {
  const { school_id, gender, status, created_by } = req.body;
  try {
    const gender_id = await generateMasterId(db, 'master_genders', 'GEN', 'gender_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO master_genders (school_id, gender_id, gender, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?)`;
    db.query(sql, [school_id, gender_id, gender, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Gender added successfully', data: { id: result.insertId, gender_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/erp/genders/:id', function (req, res) {
  const id = req.params.id;
  const { gender, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_genders SET gender = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [gender, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Gender updated successfully' });
  });
});

app.delete('/erp/genders/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_genders WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Gender deleted successfully' });
  });
});

// 2. BLOOD GROUPS MASTER
app.get('/erp/blood-groups', function (req, res) {
  const sql = "SELECT * FROM master_blood_groups ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching blood groups', error: err });
    res.json(result);
  });
});

app.post('/erp/blood-groups', async function (req, res) {
  const { school_id, bloodgroup_name, status, created_by } = req.body;
  try {
    const bloodgroup_id = await generateMasterId(db, 'master_blood_groups', 'BG', 'bloodgroup_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO master_blood_groups (school_id, bloodgroup_id, bloodgroup_name, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?)`;
    db.query(sql, [school_id, bloodgroup_id, bloodgroup_name, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Blood group added successfully', data: { id: result.insertId, bloodgroup_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/erp/blood-groups/:id', function (req, res) {
  const id = req.params.id;
  const { bloodgroup_name, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_blood_groups SET bloodgroup_name = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [bloodgroup_name, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Blood group updated successfully' });
  });
});

app.delete('/erp/blood-groups/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_blood_groups WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Blood group deleted successfully' });
  });
});

// 3. CLASS MASTER
app.get('/erp/class-master', function (req, res) {
  const sql = "SELECT * FROM class_master ORDER BY id ASC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json({ success: true, data: result });
  });
});

app.post('/erp/class-master', async function (req, res) {
  const { school_id, class_name, status, created_by } = req.body;
  try {
    const class_id = await generateMasterId(db, 'class_master', 'CLS', 'class_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO class_master (school_id, class_id, class_name, status, create_at, created_by) VALUES (?, ?, ?, ?, ?, ?)`;
    db.query(sql, [school_id, class_id, class_name, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Class created successfully', data: { id: result.insertId, class_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/erp/class-master/:id', function (req, res) {
  const id = req.params.id;
  const { class_name, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE class_master SET class_name = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [class_name, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Class updated successfully' });
  });
});

app.delete('/erp/class-master/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM class_master WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Class deleted successfully' });
  });
});

// 4. SECTIONS MASTER
app.get('/erp/sections', function (req, res) {
  const sql = "SELECT * FROM section_master ORDER BY id ASC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/erp/sections', async function (req, res) {
  const { school_id, section_name, status, created_by } = req.body;
  try {
    const section_id = await generateMasterId(db, 'section_master', 'SEC', 'section_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO section_master (school_id, section_id, section_name, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?)`;
    db.query(sql, [school_id, section_id, section_name, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Section added successfully', data: { id: result.insertId, section_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/erp/sections/:id', function (req, res) {
  const id = req.params.id;
  const { section_name, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE section_master SET section_name = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [section_name, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Section updated successfully' });
  });
});

app.delete('/erp/sections/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM section_master WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Section deleted successfully' });
  });
});

// 5. SESSIONS MASTER
app.get('/erp/session', function (req, res) {
  const sql = "SELECT * FROM master_session ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Fetch failed', error: err });
    res.json({ message: 'Data fetched successfully', data: result });
  });
});

app.post('/erp/session', async function (req, res) {
  const { session_name, status, created_by } = req.body;
  try {
    const session_id = await generateMasterId(db, 'master_session', 'SES', 'session_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO master_session (session_id, session_name, status, created_at, created_by) VALUES (?, ?, ?, ?, ?)`;
    db.query(sql, [session_id, session_name, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Session added successfully', data: { id: result.insertId, session_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/erp/session/:id', function (req, res) {
  const id = req.params.id;
  const { session_name, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_session SET session_name = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [session_name, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Session updated successfully' });
  });
});

app.delete('/erp/session/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_session WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Session deleted successfully' });
  });
});

app.get('/erp/fee-plans', (req, res) => {
  const sql = "SELECT * FROM master_fee_plans WHERE status = 'Active' ORDER BY fee_name";
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching fee plans:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});


app.post('/erp/fee-plans', async function (req, res) {
  const { school_id, fee_name, status, created_by } = req.body;
  try {
    const fee_plan_id = await generateMasterId(db, 'master_fee_plans', 'FP', 'fee_plan_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO master_fee_plans (school_id, fee_plan_id, fee_name, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?)`;
    db.query(sql, [school_id, fee_plan_id, fee_name, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Fee plan added successfully', data: { id: result.insertId, fee_plan_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/erp/fee-plans/:id', function (req, res) {
  const id = req.params.id;
  const { fee_name, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_fee_plans SET fee_name = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [fee_name, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Fee plan updated successfully' });
  });
});

app.delete('/erp/fee-plans/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_fee_plans WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Fee plan deleted successfully' });
  });
});

// 7. RELIGIONS MASTER
app.get('/erp/religions', function (req, res) {
  const sql = "SELECT * FROM master_religions ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/erp/religions', async function (req, res) {
  const { school_id, religions, status, created_by } = req.body;
  try {
    const religion_id = await generateMasterId(db, 'master_religions', 'REL', 'religion_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO master_religions (school_id, religion_id, religions, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?)`;
    db.query(sql, [school_id, religion_id, religions, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Religion added successfully', data: { id: result.insertId, religion_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/erp/religions/:id', function (req, res) {
  const id = req.params.id;
  const { religions, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_religions SET religions = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [religions, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Religion updated successfully' });
  });
});

app.delete('/erp/religions/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_religions WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Religion deleted successfully' });
  });
});

// 8. CATEGORIES MASTER
app.get('/erp/master_categories', function (req, res) {
  const sql = "SELECT * FROM master_categories ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ success: false, message: 'GET Error', error: err });
    res.json({ success: true, data: result });
  });
});

app.post('/erp/master_categories', async function (req, res) {
  const { categories, status, created_by } = req.body;
  try {
    const category_id = await generateMasterId(db, 'master_categories', 'CAT', 'category_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO master_categories (category_id, categories, status, created_at, created_by) VALUES (?, ?, ?, ?, ?)`;
    db.query(sql, [category_id, categories, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ success: false, message: 'POST Error', error: err });
      res.json({ success: true, message: 'Category added successfully', data: { id: result.insertId, category_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/erp/master_categories/:id', function (req, res) {
  const id = req.params.id;
  const { categories, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_categories SET categories = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [categories, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ success: false, message: 'PUT Error', error: err });
    res.json({ success: true, message: 'Category updated successfully' });
  });
});

app.delete('/erp/master_categories/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_categories WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ success: false, message: 'DELETE Error', error: err });
    res.json({ success: true, message: 'Category deleted successfully' });
  });
});

// 9. COURSES MASTER
app.get('/erp/courses', function (req, res) {
  const sql = "SELECT * FROM master_courses ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/erp/courses', async function (req, res) {
  const { school_id, courses_name, duration, status, created_by } = req.body;
  try {
    const course_id = await generateMasterId(db, 'master_courses', 'CRS', 'course_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO master_courses (school_id, course_id, courses_name, duration, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    db.query(sql, [school_id, course_id, courses_name, duration, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Course added successfully', data: { id: result.insertId, course_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/erp/courses/:id', function (req, res) {
  const id = req.params.id;
  const { courses_name, duration, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_courses SET courses_name = ?, duration = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [courses_name, duration, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Course updated successfully' });
  });
});

app.delete('/erp/courses/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_courses WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Course deleted successfully' });
  });
});

// 10. GRADES MASTER
app.get('/erp/grades', function (req, res) {
  const sql = "SELECT * FROM grade_master ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/erp/grades', async function (req, res) {
  const { min_marks, max_marks, grade, status, created_by } = req.body;
  try {
    const grade_id = await generateMasterId(db, 'grade_master', 'GRD', 'grade_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO grade_master (grade_id, min_marks, max_marks, grade, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    db.query(sql, [grade_id, min_marks, max_marks, grade, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Grade added successfully', data: { id: result.insertId, grade_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/erp/grades/:id', function (req, res) {
  const id = req.params.id;
  const { min_marks, max_marks, grade, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE grade_master SET min_marks = ?, max_marks = ?, grade = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [min_marks, max_marks, grade, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Grade updated successfully' });
  });
});

app.delete('/erp/grades/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM grade_master WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Grade deleted successfully' });
  });
});

// 11. PASSING YEARS MASTER
app.get('/erp/passing-years', function (req, res) {
  const sql = "SELECT * FROM passing_year ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/erp/passing-years', async function (req, res) {
  const { paasing_year, status, created_by } = req.body;
  try {
    const passing_year_id = await generateMasterId(db, 'passing_year', 'PY', 'passing_year_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO passing_year (passing_year_id, paasing_year, status, created_at, created_by) VALUES (?, ?, ?, ?, ?)`;
    db.query(sql, [passing_year_id, paasing_year, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Passing year added successfully', data: { id: result.insertId, passing_year_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/erp/passing-years/:id', function (req, res) {
  const id = req.params.id;
  const { paasing_year, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE passing_year SET paasing_year = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [paasing_year, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Passing year updated successfully' });
  });
});

app.delete('/erp/passing-years/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM passing_year WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Passing year deleted successfully' });
  });
});

// 12. HOSTELS MASTER
// =============================================
// GET HOSTELS - WITH SCHOOL ID FILTER
// =============================================
app.get('/erp/hostels', function (req, res) {
  const { school_id } = req.query;
  
  console.log('📊 Fetching hostels for school:', school_id);
  
  if (!school_id || school_id === 'undefined' || school_id === 'null') {
    return res.json([]);
  }
  
  const sql = "SELECT * FROM master_hostels WHERE school_id = ? ORDER BY id DESC";
  db.query(sql, [school_id], function (err, result) {
    if (err) {
      console.error('❌ Error fetching hostels:', err);
      return res.status(500).json({ message: 'Error fetching hostels', error: err });
    }
    console.log(`Found ${result.length} hostels for school:`, school_id);
    res.json(result);  
  });
});
// =============================================
// 13. HOSTELS MASTER (WITH HOSTEL FEE)
// =============================================
app.post('/erp/hostels', async function (req, res) {
  const { school_id, hostel_name, capacity, hostel_fee, status, created_by } = req.body;
  try {
    const hostel_id = await generateMasterId(db, 'master_hostels', 'HOS', 'hostel_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO master_hostels (school_id, hostel_id, hostel_name, capacity, hostel_fee, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
    db.query(sql, [school_id, hostel_id, hostel_name, capacity, hostel_fee || 0, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Hostel added successfully', data: { id: result.insertId, hostel_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/erp/hostels/:id', function (req, res) {
  const id = req.params.id;
  const { hostel_name, capacity, hostel_fee, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_hostels SET hostel_name = ?, capacity = ?, hostel_fee = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [hostel_name, capacity, hostel_fee || 0, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Hostel updated successfully' });
  });
});

// =============================================
// GET STUDENT HOSTEL FEE - For FeeCollection
// ✅ INNER JOIN with master_hostels
// =============================================
app.get('/erp/student-hostel-fee/:student_id', (req, res) => {
  const { student_id } = req.params;
  const { school_id } = req.query;

  console.log('📊 Fetching hostel fee for student:', { student_id, school_id });

  if (!school_id) {
    return res.status(400).json({ success: false, message: 'School ID required' });
  }

  // ✅ INNER JOIN - Only returns data if student has valid hostel assigned
  const sql = `
    SELECT 
      sd.hostel_required,
      sd.hostel_id,
      sd.hostel_room_no,
      h.hostel_name,
      h.hostel_fee,
      h.capacity
    FROM student_details sd
    INNER JOIN master_hostels h ON sd.hostel_id = h.hostel_id 
      AND h.school_id = sd.school_id 
      AND h.status = 'Active'
    WHERE sd.student_id = ? 
      AND sd.school_id = ?
      AND sd.hostel_required = 'Yes'
    LIMIT 1
  `;

  db.query(sql, [student_id, school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching hostel fee:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    console.log(`✅ Hostel fee data:`, result[0] || 'No hostel assigned');
    
    res.json({ 
      success: true, 
      data: result[0] || null 
    });
  });
});

app.delete('/erp/hostels/:id', function (req, res) {
  const { id } = req.params;
  const { school_id } = req.query;
  const currentDateTime = getCurrentDateTime();

  console.log('🗑️ Deleting hostel:', { id, school_id });

  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }

  // ✅ Check if hostel exists and belongs to this school
  const checkSql = "SELECT id, hostel_id FROM master_hostels WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking hostel',
        error: err.message
      });
    }

    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Hostel not found for this school'
      });
    }

    const hostelId = checkResult[0].hostel_id;

    // ✅ Check if hostel is assigned to any student
    const usageSql = "SELECT COUNT(*) as count FROM student_details WHERE hostel_id = ? AND school_id = ?";
    db.query(usageSql, [hostelId, school_id], (err, usageResult) => {
      if (err) {
        console.error('❌ Usage check error:', err);
        return res.status(500).json({
          success: false,
          message: 'Error checking hostel usage',
          error: err.message
        });
      }

      if (usageResult[0].count > 0) {
        return res.status(400).json({
          success: false,
          message: `Cannot delete: This hostel is assigned to ${usageResult[0].count} student(s)`
        });
      }

      // ✅ Delete with school_id in WHERE
      const deleteSql = "DELETE FROM master_hostels WHERE id = ? AND school_id = ?";
      db.query(deleteSql, [id, school_id], (err) => {
        if (err) {
          console.error('❌ Delete error:', err);
          return res.status(500).json({
            success: false,
            message: 'Failed to delete hostel',
            error: err.message
          });
        }
        console.log('✅ Hostel deleted successfully, ID:', id);
        res.json({
          success: true,
          message: 'Hostel deleted successfully'
        });
      });
    });
  });
});


// =============================================
// TRANSPORT ROUTE MASTER API - WITH SCHOOL ID
// =============================================

// =============================================
// 1. GET ALL TRANSPORT ROUTES - SCHOOL WISE
// =============================================
app.get('/erp/transport-route', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching transport routes for school:', school_id);
  
  // ✅ Build query with school_id filter
  let sql = "SELECT * FROM master_transport_route WHERE 1=1";
  const params = [];
  
  if (school_id && school_id !== 'undefined' && school_id !== 'null') {
    sql += " AND school_id = ?";
    params.push(school_id);
  } else {
    // If no school_id, return empty (security)
    return res.json({ 
      success: true, 
      data: [],
      message: 'School ID is required' 
    });
  }
  
  sql += " ORDER BY id DESC";
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('❌ Error fetching transport routes:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err.message
      });
    }
    
    console.log(`✅ Found ${result.length} routes for school:`, school_id);
    res.json({
      success: true,
      data: result
    });
  });
});

// =============================================
// 2. GET SINGLE TRANSPORT ROUTE - SCHOOL WISE
// =============================================
app.get('/erp/transport-route/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  console.log('🔍 Fetching route:', { id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = "SELECT * FROM master_transport_route WHERE id = ? AND school_id = ?";
  
  db.query(sql, [id, school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching route:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err.message
      });
    }
    
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Route not found for this school'
      });
    }
    
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// =============================================
// 3. CREATE TRANSPORT ROUTE - WITH SCHOOL ID
// =============================================
app.post('/erp/transport-route', async (req, res) => {
  const {
    school_id,
    route_name,
    bus_no,
    pickup_point,
    monthly_fee,
    status,
    created_by
  } = req.body;
  
  console.log('📝 Creating transport route:', { school_id, route_name, bus_no });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ VALIDATE required fields
  if (!route_name || !route_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Route name is required'
    });
  }
  
  if (!bus_no || !bus_no.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Bus number is required'
    });
  }
  
  try {
    // ✅ Generate unique route_id (RT0001, RT0002, etc.)
    const route_id = await generateMasterId(db, 'master_transport_route', 'RT', 'route_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_transport_route 
      (route_id, school_id, route_name, bus_no, pickup_point, monthly_fee, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      route_id,
      school_id,  // ✅ CRITICAL: Add school_id
      route_name.trim(),
      bus_no.trim(),
      pickup_point ? pickup_point.trim() : '',
      monthly_fee || '0',
      status || 'Active',
      currentDateTime,
      created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('❌ Insert error:', err);
        return res.status(500).json({
          success: false,
          message: 'Insert failed',
          error: err.message
        });
      }
      
      console.log('✅ Route created successfully, ID:', result.insertId);
      res.json({
        success: true,
        message: 'Route added successfully',
        data: {
          id: result.insertId,
          route_id: route_id,
          school_id: school_id,
          route_name: route_name,
          bus_no: bus_no
        }
      });
    });
  } catch (error) {
    console.error('❌ Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// =============================================
// 4. UPDATE TRANSPORT ROUTE - WITH SCHOOL ID
// =============================================
app.put('/erp/transport-route/:id', (req, res) => {
  const { id } = req.params;
  const {
    school_id,
    route_name,
    bus_no,
    pickup_point,
    monthly_fee,
    status,
    updated_by
  } = req.body;
  
  console.log('📝 Updating transport route:', { id, school_id, route_name });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ VALIDATE required fields
  if (!route_name || !route_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Route name is required'
    });
  }
  
  if (!bus_no || !bus_no.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Bus number is required'
    });
  }
  
  // ✅ Check if route exists and belongs to this school
  const checkSql = "SELECT id FROM master_transport_route WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking route',
        error: err.message
      });
    }
    
    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Route not found for this school'
      });
    }
    
    const currentDateTime = getCurrentDateTime();
    
    // ✅ UPDATE with school_id in WHERE clause
    const sql = `
      UPDATE master_transport_route 
      SET 
        route_name = ?,
        bus_no = ?,
        pickup_point = ?,
        monthly_fee = ?,
        status = ?,
        updated_by = ?,
        updated_at = ?
      WHERE id = ? AND school_id = ?
    `;
    
    db.query(sql, [
      route_name.trim(),
      bus_no.trim(),
      pickup_point ? pickup_point.trim() : '',
      monthly_fee || '0',
      status || 'Active',
      updated_by || 'admin',
      currentDateTime,
      id,
      school_id  // ✅ CRITICAL: school_id in WHERE
    ], (err, result) => {
      if (err) {
        console.error('❌ Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err.message
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Route not found or no changes made'
        });
      }
      
      console.log('✅ Route updated successfully, ID:', id);
      res.json({
        success: true,
        message: 'Route updated successfully'
      });
    });
  });
});

// =============================================
// 5. DELETE TRANSPORT ROUTE - WITH SCHOOL ID
// =============================================
app.delete('/erp/transport-route/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  console.log('🗑️ Deleting transport route:', { id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if route exists and belongs to this school
  const checkSql = "SELECT id FROM master_transport_route WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking route',
        error: err.message
      });
    }
    
    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Route not found for this school'
      });
    }
    
    // ✅ Check if route is used in student_details
    const checkUsageSql = "SELECT COUNT(*) as count FROM student_details WHERE route_id = ? AND school_id = ?";
    db.query(checkUsageSql, [id, school_id], (err, usageResult) => {
      if (err) {
        console.error('❌ Usage check error:', err);
        return res.status(500).json({
          success: false,
          message: 'Error checking route usage',
          error: err.message
        });
      }
      
      if (usageResult[0].count > 0) {
        return res.status(400).json({
          success: false,
          message: `Cannot delete: This route is used by ${usageResult[0].count} student(s)`
        });
      }
      
      // ✅ DELETE with school_id in WHERE
      const deleteSql = "DELETE FROM master_transport_route WHERE id = ? AND school_id = ?";
      db.query(deleteSql, [id, school_id], (err, result) => {
        if (err) {
          console.error('❌ Delete error:', err);
          return res.status(500).json({
            success: false,
            message: 'Delete failed',
            error: err.message
          });
        }
        
        console.log('✅ Route deleted successfully, ID:', id);
        res.json({
          success: true,
          message: 'Route deleted successfully'
        });
      });
    });
  });
});

// =============================================
// 6. GET TRANSPORT ROUTE SUMMARY - SCHOOL WISE
// =============================================
app.get('/erp/transport-route-summary', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching transport route summary for school:', school_id);
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      COUNT(*) as total_routes,
      SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_routes,
      SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) as inactive_routes,
      SUM(CAST(monthly_fee AS DECIMAL(10,2))) as total_fee
    FROM master_transport_route
    WHERE school_id = ?
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching summary:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching summary',
        error: err.message
      });
    }
    
    res.json({
      success: true,
      data: result[0] || { 
        total_routes: 0, 
        active_routes: 0, 
        inactive_routes: 0,
        total_fee: 0
      }
    });
  });
});

// =============================================
// 7. CHECK ROUTE DUPLICATE - SCHOOL WISE
// =============================================
app.get('/erp/transport-route-check-duplicate', (req, res) => {
  const { school_id, route_name, bus_no, exclude_id } = req.query;
  
  console.log('🔍 Checking duplicate route:', { school_id, route_name, bus_no });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  let sql = "SELECT id FROM master_transport_route WHERE school_id = ? AND (";
  const params = [school_id];
  const conditions = [];
  
  if (route_name && route_name.trim() !== '') {
    conditions.push("route_name = ?");
    params.push(route_name.trim());
  }
  
  if (bus_no && bus_no.trim() !== '') {
    conditions.push("bus_no = ?");
    params.push(bus_no.trim());
  }
  
  if (conditions.length === 0) {
    return res.json({
      success: true,
      data: { exists: false }
    });
  }
  
  sql += conditions.join(' OR ');
  sql += ")";
  
  if (exclude_id && exclude_id !== 'undefined' && exclude_id !== 'null') {
    sql += " AND id != ?";
    params.push(exclude_id);
  }
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('❌ Error checking duplicate:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking duplicate',
        error: err.message
      });
    }
    
    res.json({
      success: true,
      data: {
        exists: result.length > 0,
        count: result.length,
        duplicates: result
      }
    });
  });
});

// =============================================
// 8. BULK DELETE TRANSPORT ROUTES - SCHOOL WISE
// =============================================
app.post('/erp/transport-route/bulk-delete', (req, res) => {
  const { ids, school_id } = req.body;
  
  console.log('🗑️ Bulk deleting transport routes:', { ids, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'No routes selected for deletion'
    });
  }
  
  // ✅ Check if all routes belong to this school
  const placeholders = ids.map(() => '?').join(',');
  const checkSql = `SELECT id FROM master_transport_route WHERE id IN (${placeholders}) AND school_id = ?`;
  const checkParams = [...ids, school_id];
  
  db.query(checkSql, checkParams, (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking routes',
        error: err.message
      });
    }
    
    if (checkResult.length !== ids.length) {
      return res.status(400).json({
        success: false,
        message: 'Some routes do not belong to this school'
      });
    }
    
    // ✅ Check if any route is used
    const usageSql = `SELECT COUNT(*) as count FROM student_details WHERE route_id IN (${placeholders}) AND school_id = ?`;
    db.query(usageSql, [...ids, school_id], (err, usageResult) => {
      if (err) {
        console.error('❌ Usage check error:', err);
        return res.status(500).json({
          success: false,
          message: 'Error checking route usage',
          error: err.message
        });
      }
      
      if (usageResult[0].count > 0) {
        return res.status(400).json({
          success: false,
          message: `Cannot delete: ${usageResult[0].count} route(s) are used by students`
        });
      }
      
      // ✅ Delete all routes
      const deleteSql = `DELETE FROM master_transport_route WHERE id IN (${placeholders}) AND school_id = ?`;
      db.query(deleteSql, [...ids, school_id], (err, result) => {
        if (err) {
          console.error('❌ Delete error:', err);
          return res.status(500).json({
            success: false,
            message: 'Delete failed',
            error: err.message
          });
        }
        
        console.log(`✅ ${result.affectedRows} routes deleted successfully`);
        res.json({
          success: true,
          message: `${result.affectedRows} routes deleted successfully`,
          data: {
            deleted_count: result.affectedRows
          }
        });
      });
    });
  });
});

console.log('✅ Transport Route Master APIs with School ID loaded');
  


// 14. TRANSPORT TYPES MASTER (Saves transport_type_id)
app.get('/erp/transport-types', function (req, res) {
  const sql = "SELECT * FROM master_transport_type ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/erp/transport-types', async function (req, res) {
  const { transport_type, status, created_by } = req.body;
  try {
    const transport_type_id = await generateMasterId(db, 'master_transport_type', 'TT', 'transport_type_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO master_transport_type (transport_type_id, transport_type, status, created_at, created_by) VALUES (?, ?, ?, ?, ?)`;
    db.query(sql, [transport_type_id, transport_type, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Transport type added successfully', data: { id: result.insertId, transport_type_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/erp/transport-types/:id', function (req, res) {
  const id = req.params.id;
  const { transport_type, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_transport_type SET transport_type = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [transport_type, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Transport type updated successfully' });
  });
});

app.delete('/erp/transport-types/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_transport_type WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Transport type deleted successfully' });
  });
});


// =============================================
// server.js - ✅ FIXED GET FEE STRUCTURE BY CLASS

// =============================================
// GET FEE STRUCTURE BY CLASS - FIXED
// =============================================
app.get('/erp/fee-structure/class/:class_id', function (req, res) {
  const class_id = req.params.class_id;
  const { school_id } = req.query;
  
  console.log('🔍 Fetching fee structure for class:', class_id, 'school:', school_id);
  
  // ✅ CRITICAL: School ID is required
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      fs.*,
      fn.fee_name
    FROM master_fee_structure fs
    LEFT JOIN master_fee_name fn ON fs.fee_name_id = fn.fee_name_id
    WHERE fs.class_id = ? 
      AND fs.school_id = ?
      AND fs.status = 'Active'
    ORDER BY fs.id ASC
  `;
  
  db.query(sql, [class_id, school_id], function (err, result) {
    if (err) {
      console.error('Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err.message
      });
    }
    
    console.log('✅ Fee structure found:', result.length);
    res.json({
      success: true,
      data: result || []
    });
  });
});

// POST - Create new fee structure (WITH DUPLICATE CHECK)


app.put('/erp/fee-structure/:id', function (req, res) {
  const id = req.params.id;
  const {
    class_id,
    fee_name,
    fee_type,
    amount,
    description,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_fee_structure
    SET
      class_id = ?,
      fee_name = ?,
      fee_type = ?,
      amount = ?,
      description = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [class_id, fee_name, fee_type, amount, description, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Fee structure updated successfully',
        result
      });
    }
  );
});

app.delete('/erp/fee-structure/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_fee_structure WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({
        success: false,
        message: 'Delete failed',
        error: err
      });
    }
    
    res.json({
      success: true,
      message: 'Fee structure deleted successfully',
      result
    });
  });
});

// 16. PREVIOUS CLASS MASTER (Saves previous_class_id)
app.get('/erp/previous-class', function (req, res) {
  const sql = "SELECT * FROM previous_class ORDER BY id ASC";
  
  db.query(sql, function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

app.get('/erp/previous-class/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM previous_class WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

app.post('/erp/previous-class', async function (req, res) {
  const {
    previous_class_name,
    created_by
  } = req.body;
  
  try {
    const previous_class_id = await generateMasterId(db, 'previous_class', 'PC', 'previous_class_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO previous_class
      (previous_class_id, previous_class_name, created_at, created_by)
      VALUES (?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [previous_class_id, previous_class_name, currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Previous class added successfully',
          data: {
            id: result.insertId,
            previous_class_id: previous_class_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

app.put('/erp/previous-class/:id', function (req, res) {
  const id = req.params.id;
  const {
    previous_class_name,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE previous_class
    SET
      previous_class_name = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [previous_class_name, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Previous class updated successfully',
        result
      });
    }
  );
});

app.delete('/erp/previous-class/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM previous_class WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({
        success: false,
        message: 'Delete failed',
        error: err
      });
    }
    
    res.json({
      success: true,
      message: 'Previous class deleted successfully',
      result
    });
  });
});

// =============================================
// FIXED: PREVIOUS YEARS MASTER API
// =============================================

// Helper function to generate Previous Year ID (PY2025, PY2026 format)
const generatePreviousYearId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT previous_year_id FROM master_previous_years ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      
      let newId = 'PY2024';
      if (result.length > 0 && result[0].previous_year_id) {
        const lastId = result[0].previous_year_id;
        const match = lastId.match(/PY(\d+)/);
        if (match) {
          const year = parseInt(match[1]);
          newId = `PY${year + 1}`;
        } else {
          // If format doesn't match, start from current year
          const currentYear = new Date().getFullYear();
          newId = `PY${currentYear}`;
        }
      } else {
        // If no records, start from current year
        const currentYear = new Date().getFullYear();
        newId = `PY${currentYear}`;
      }
      resolve(newId);
    });
  });
};

// GET all previous years
app.get('/erp/previous-years', function (req, res) {
  const sql = "SELECT * FROM master_previous_years ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching previous years:', err);
      return res.status(500).json({ 
        success: false,
        message: 'Error fetching data', 
        error: err 
      });
    }
    res.json({ 
      success: true, 
      data: result 
    });
  });
});

// GET single previous year by ID
app.get('/erp/previous-years/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM master_previous_years WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// POST - Create new previous year
app.post('/erp/previous-years', async function (req, res) {
  const {
    previous_year_name,
    status,
    created_by
  } = req.body;
  
  // Validate input
  if (!previous_year_name) {
    return res.status(400).json({
      success: false,
      message: 'Previous year name is required'
    });
  }
  
  try {
    const previous_year_id = await generatePreviousYearId(db);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_previous_years
      (previous_year_id, previous_year_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [previous_year_id, previous_year_name, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Previous year added successfully',
          data: {
            id: result.insertId,
            previous_year_id: previous_year_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update previous year
app.put('/erp/previous-years/:id', function (req, res) {
  const id = req.params.id;
  const {
    previous_year_name,
    status,
    updated_by
  } = req.body;
  
  // Validate input
  if (!previous_year_name) {
    return res.status(400).json({
      success: false,
      message: 'Previous year name is required'
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_previous_years
    SET
      previous_year_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [previous_year_name, status || 'Active', updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Previous year not found'
        });
      }
      
      res.json({
        success: true,
        message: 'Previous year updated successfully',
        data: result
      });
    }
  );
});

// DELETE - Delete previous year
app.delete('/erp/previous-years/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_previous_years WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({
        success: false,
        message: 'Delete failed',
        error: err
      });
    }
    
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Previous year not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Previous year deleted successfully',
      data: result
    });
  });
});

console.log('✅ Previous Years API loaded successfully');

// =========================
// SCHOOL TYPE MASTER API
// =========================

// GET all school types
app.get('/erp/school-types', function (req, res) {
  const sql = "SELECT * FROM master_school_type ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// POST - Create new school type
app.post('/erp/school-types', async function (req, res) {
  const {
    school_id,
    school_type_name,
    status,
    created_by
  } = req.body;
  
  try {
    const school_type_id = await generateMasterId(db, 'master_school_type', 'ST', 'school_type_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_school_type
      (school_id, school_type_id, school_type_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, school_type_id, school_type_name, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'School type added successfully',
          data: {
            id: result.insertId,
            school_type_id: school_type_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update school type
app.put('/erp/school-types/:id', function (req, res) {
  const id = req.params.id;
  const {
    school_type_name,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_school_type
    SET
      school_type_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [school_type_name, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'School type updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete school type
app.delete('/erp/school-types/:id', function (req, res) {
  const id = req.params.id;
  
  const sql = "DELETE FROM master_school_type WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({
        success: false,
        message: 'Delete failed',
        error: err
      });
    }
    
    res.json({
      success: true,
      message: 'School type deleted successfully',
      result
    });
  });
});

// =========================
// BOARDS MASTER API
// =========================

// GET all boards
app.get('/erp/boards', function (req, res) {
  const sql = "SELECT * FROM master_boards ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// POST - Create new board
app.post('/erp/boards', function (req, res) {
  const {
    school_id,
    boards_type,
    boards_name,
    created_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    INSERT INTO master_boards
    (school_id, boards_type, boards_name, created_at, created_by)
    VALUES (?, ?, ?, ?, ?)
  `;
  
  db.query(
    sql,
    [school_id || 1, boards_type, boards_name, currentDateTime, created_by || '1'],
    function (err, result) {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({
          success: false,
          message: 'Insert failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Board added successfully',
        data: {
          id: result.insertId
        }
      });
    }
  );
});

// PUT - Update board
app.put('/erp/boards/:id', function (req, res) {
  const id = req.params.id;
  const {
    boards_type,
    boards_name,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_boards
    SET
      boards_type = ?,
      boards_name = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [boards_type, boards_name, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Board updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete board
app.delete('/erp/boards/:id', function (req, res) {
  const id = req.params.id;
  
  const sql = "DELETE FROM master_boards WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({
        success: false,
        message: 'Delete failed',
        error: err
      });
    }
    
    res.json({
      success: true,
      message: 'Board deleted successfully',
      result
    });
  });
});
// =========================
// MEDIUMS MASTER API
// =========================

// GET all mediums
app.get('/erp/mediums', function (req, res) {
  const sql = "SELECT * FROM master_mediums ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// POST - Create new medium
app.post('/erp/mediums', async function (req, res) {
  const {
    school_id,
    mediums_name,
    status,
    created_by
  } = req.body;
  
  try {
    const mediums_id = await generateMasterId(db, 'master_mediums', 'MD', 'mediums_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_mediums
      (school_id, mediums_id, mediums_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, mediums_id, mediums_name, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Medium added successfully',
          data: {
            id: result.insertId,
            mediums_id: mediums_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update medium
app.put('/erp/mediums/:id', function (req, res) {
  const id = req.params.id;
  const {
    mediums_name,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_mediums
    SET
      mediums_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [mediums_name, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Medium updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete medium
app.delete('/erp/mediums/:id', function (req, res) {
  const id = req.params.id;
  
  const sql = "DELETE FROM master_mediums WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({
        success: false,
        message: 'Delete failed',
        error: err
      });
    }
    
    res.json({
      success: true,
      message: 'Medium deleted successfully',
      result
    });
  });
});

// =========================
// STATE MASTER API
// =========================

// GET all states
app.get('/erp/states', function (req, res) {
  const sql = "SELECT * FROM master_state ORDER BY state_name ASC";
  
  db.query(sql, function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// GET single state by ID
app.get('/erp/states/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM master_state WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// POST - Create new state
app.post('/erp/states', function (req, res) {
  const {
    school_id,
    state_name,
    country_code,
    created_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    INSERT INTO master_state
    (school_id, state_name, country_code, created_at, created_by)
    VALUES (?, ?, ?, ?, ?)
  `;
  
  db.query(
    sql,
    [school_id || 1, state_name, country_code || 'IN', currentDateTime, created_by || '1'],
    function (err, result) {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({
          success: false,
          message: 'Insert failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'State added successfully',
        data: {
          id: result.insertId
        }
      });
    }
  );
});

// PUT - Update state
app.put('/erp/states/:id', function (req, res) {
  const id = req.params.id;
  const {
    state_name,
    country_code,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_state
    SET
      state_name = ?,
      country_code = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [state_name, country_code, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'State updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete state
app.delete('/erp/states/:id', function (req, res) {
  const id = req.params.id;
  
  const sql = "DELETE FROM master_state WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({
        success: false,
        message: 'Delete failed',
        error: err
      });
    }
    
    res.json({
      success: true,
      message: 'State deleted successfully',
      result
    });
  });
});

// =========================
// DISTRICT MASTER API
// =========================

// GET all districts
app.get('/erp/districts', function (req, res) {
  const sql = "SELECT * FROM master_district ORDER BY district_name ASC";
  
  db.query(sql, function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// POST - Create new district
app.post('/erp/districts', function (req, res) {
  const {
    school_id,
    district_name,
    state_id,
    country_code,
    created_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    INSERT INTO master_district
    (school_id, district_name, state_id, country_code, created_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `;
  
  db.query(
    sql,
    [school_id || 1, district_name, state_id, country_code || 'IN', currentDateTime, created_by || '1'],
    function (err, result) {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({
          success: false,
          message: 'Insert failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'District added successfully',
        data: {
          id: result.insertId
        }
      });
    }
  );
});

// PUT - Update district
app.put('/erp/districts/:id', function (req, res) {
  const id = req.params.id;
  const {
    district_name,
    state_id,
    country_code,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_district
    SET
      district_name = ?,
      state_id = ?,
      country_code = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [district_name, state_id, country_code, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'District updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete district
app.delete('/erp/districts/:id', function (req, res) {
  const id = req.params.id;
  
  const sql = "DELETE FROM master_district WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({
        success: false,
        message: 'Delete failed',
        error: err
      });
    }
    
    res.json({
      success: true,
      message: 'District deleted successfully',
      result
    });
  });
});

// =========================
// SCHOOL PROFILE API - WORKING VERSION
// =========================

// GET school profile

app.get('/erp/school-profile', function (req, res) {
  const sql = "SELECT * FROM school_registration LIMIT 1";
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching school profile:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching school profile',
        error: err
      });
    }
    
    if (result.length === 0) {
      return res.json({
        success: true,
        data: null,
        message: 'No school profile found'
      });
    }
    
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// Function to generate next School Code
const getNextSchoolCode = (lastCode) => {
  if (!lastCode) return 'SCH0001';
  const numMatch = lastCode.match(/\d+/);
  if (numMatch) {
    const lastNum = parseInt(numMatch[0]);
    const nextNum = lastNum + 1;
    return `SCH${nextNum.toString().padStart(4, '0')}`;
  }
  return 'SCH0001';
};

// Function to generate next Registration ID
const getNextRegId = (lastId) => {
  if (!lastId) return 'REGSCH0001';
  const numMatch = lastId.match(/\d+/);
  if (numMatch) {
    const lastNum = parseInt(numMatch[0]);
    const nextNum = lastNum + 1;
    return `REGSCH${nextNum.toString().padStart(4, '0')}`;
  }
  return 'REGSCH0001';
};

// POST - Create/Update school profile
app.post('/erp/school-profile', withUploadValidation(upload.single('school_logo')), async function (req, res) {
  const data = req.body;
  const currentDateTime = getCurrentDateTime();
  let logoPath = null;
  
  try {
    // Check if record exists
    const checkSql = "SELECT id, school_code, registration_id, school_logo_url FROM school_registration LIMIT 1";
    
    db.query(checkSql, async function (err, checkResult) {
      if (err) {
        console.error('Check error:', err);
        return res.status(500).json({
          success: false,
          message: 'Error checking school profile',
          error: err
        });
      }
      
      let school_code, registration_id;
      let existingLogoPath = null;
      
      if (checkResult.length > 0) {
        existingLogoPath = checkResult[0].school_logo_url;
      }
      
      // Handle logo upload - REPLACE existing logo
      if (req.file) {
        const uploadDir = path.join(__dirname, 'uploads', 'school');
        if (!fs.existsSync(uploadDir)) {
          fs.mkdirSync(uploadDir, { recursive: true });
        }
        
        // Delete old logo file if exists
        if (existingLogoPath) {
          const oldFilePath = path.join(__dirname, existingLogoPath);
          if (fs.existsSync(oldFilePath)) {
            fs.unlinkSync(oldFilePath);
            console.log('Old logo deleted:', oldFilePath);
          }
        }
        
        // Save new logo with fixed name (overwrite concept)
        const filename = `school_logo.png`; // Fixed name to always replace
        const targetPath = path.join(uploadDir, filename);
        
        if (req.file.path && fs.existsSync(req.file.path)) {
          fs.renameSync(req.file.path, targetPath);
          logoPath = `/uploads/school/${filename}`;
          console.log('New logo saved:', logoPath);
        }
      }
      
      if (checkResult.length === 0) {
        // No record - generate new IDs
        school_code = 'SCH0001';
        registration_id = 'REGSCH0001';
        
        const insertData = {
          school_id: data.school_id || 1,
          school_code: school_code,
          registration_id: registration_id,
          school_name: data.school_name,
          short_name: data.short_name || null,
          school_logo_url: logoPath,
          school_type: data.school_type || null,
          board: data.board || null,
          medium: data.medium || null,
          established_year: data.established_year || null,
          established_date: data.established_date || null,
          principal_name: data.principal_name || null,
          principal_mobile: data.principal_mobile || null,
          vice_principal_name: data.vice_principal_name || null,
          management_name: data.management_name || null,
          management_mobile: data.management_mobile || null,
          director_name: data.director_name || null,
          email: data.email || null,
          alternate_email: data.alternate_email || null,
          mobile: data.mobile || null,
          alternate_mobile: data.alternate_mobile || null,
          website: data.website || null,
          address: data.address || null,
          city: data.city || null,
          district: data.district || null,
          state: data.state || null,
          country: data.country || 'India',
          status: data.status || 'Active',
          created_at: currentDateTime,
          created_by: data.created_by || 'admin'
        };
        
        // Remove undefined values
        Object.keys(insertData).forEach(key => {
          if (insertData[key] === undefined) delete insertData[key];
        });
        
        db.query("INSERT INTO school_registration SET ?", insertData, function (err, result) {
          if (err) {
            console.error('Insert error:', err);
            return res.status(500).json({
              success: false,
              message: 'Failed to create school profile',
              error: err
            });
          }
          
          res.json({
            success: true,
            message: 'School profile created successfully',
            data: {
              id: result.insertId,
              school_code: school_code,
              registration_id: registration_id,
              logo_url: logoPath
            }
          });
        });
      } else {
        // Record exists - UPDATE
        school_code = checkResult[0].school_code;
        registration_id = checkResult[0].registration_id;
        
        // If existing IDs are null or empty, generate them
        if (!school_code || school_code === '') {
          school_code = 'SCH0001';
        }
        if (!registration_id || registration_id === '') {
          registration_id = 'REGSCH0001';
        }
        
        const updateData = {
          school_id: data.school_id || 1,
          school_code: school_code,
          registration_id: registration_id,
          school_name: data.school_name,
          short_name: data.short_name || null,
          school_type: data.school_type || null,
          board: data.board || null,
          medium: data.medium || null,
          established_year: data.established_year || null,
          established_date: data.established_date || null,
          principal_name: data.principal_name || null,
          principal_mobile: data.principal_mobile || null,
          vice_principal_name: data.vice_principal_name || null,
          management_name: data.management_name || null,
          management_mobile: data.management_mobile || null,
          director_name: data.director_name || null,
          email: data.email || null,
          alternate_email: data.alternate_email || null,
          mobile: data.mobile || null,
          alternate_mobile: data.alternate_mobile || null,
          website: data.website || null,
          address: data.address || null,
          city: data.city || null,
          district: data.district || null,
          state: data.state || null,
          country: data.country || 'India',
          status: data.status || 'Active',
          updated_at: currentDateTime,
          updated_by: data.updated_by || 'admin'
        };
        
        // Only update logo if a new file was uploaded
        if (logoPath) {
          updateData.school_logo_url = logoPath;
        }
        
        // Remove undefined values
        Object.keys(updateData).forEach(key => {
          if (updateData[key] === undefined) delete updateData[key];
        });
        
        db.query("UPDATE school_registration SET ? WHERE id = ?", [updateData, checkResult[0].id], function (err, result) {
          if (err) {
            console.error('Update error:', err);
            return res.status(500).json({
              success: false,
              message: 'Update failed',
              error: err
            });
          }
          
          // Get updated data
          db.query("SELECT * FROM school_registration WHERE id = ?", [checkResult[0].id], function (err, selectResult) {
            res.json({
              success: true,
              message: 'School profile updated successfully',
              data: {
                id: selectResult[0].id,
                school_code: school_code,
                registration_id: registration_id,
                logo_url: selectResult[0].school_logo_url
              }
            });
          });
        });
      }
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// =========================
// ROLE MASTER API
// =========================

// GET all roles
app.get('/erp/roles', function (req, res) {
  const sql = "SELECT * FROM role_master WHERE school_id = ? ORDER BY id DESC";
  
  db.query(sql, [req.auth.school_id], function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// POST - Create new role
app.post('/erp/roles', async function (req, res) {
  const {
    role,
    status,
    created_by
  } = req.body;
  
  try {
    const role_id = await generateMasterId(db, 'role_master', 'ROL', 'role_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO role_master
      (school_id, role_id, role, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [req.auth.school_id, role_id, role, status || 'Active', currentDateTime, created_by || 'admin'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Role added successfully',
          data: {
            id: result.insertId,
            role_id: role_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update role
app.put('/erp/roles/:id', function (req, res) {
  const id = req.params.id;
  const {
    role,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE role_master
    SET
      role = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ? AND school_id = ?
  `;
  
  db.query(
    sql,
    [role, status, updated_by || 'admin', currentDateTime, id, req.auth.school_id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Role updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete role
app.delete('/erp/roles/:id', function (req, res) {
  const id = req.params.id;
  
  // Check if role is being used
  const checkSql = "SELECT COUNT(*) as count FROM login WHERE role_id = ? AND school_id = ?";
  db.query(checkSql, [id, req.auth.school_id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking role usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This role is used by ${checkResult[0].count} user(s)`
      });
    }
    
    const sql = "DELETE FROM role_master WHERE id = ? AND school_id = ?";
    db.query(sql, [id, req.auth.school_id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Role deleted successfully',
        result
      });
    });
  });
});


// =========================
// LOGIN / ADMIN USER MANAGEMENT API
// =========================

// GET all users
app.get('/erp/login', function (req, res) {
  const sql = `SELECT id, school_id, login_id, email, role_id, status, created_at, created_by, updated_at, updated_by
               FROM login WHERE school_id = ? ORDER BY id DESC`;
  
  db.query(sql, [req.auth.school_id], function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// POST - Create new user
app.post('/erp/login', async function (req, res) {
  const {
    email,
    password,
    role_id,
    status,
    created_by
  } = req.body;
  
  try {
    const login_id = await generateMasterId(db, 'login', 'LOG', 'login_id');
    const currentDateTime = getCurrentDateTime();
    const hashedPassword = await bcrypt.hash(password, 12);
    
    const sql = `
      INSERT INTO login
      (school_id, login_id, email, password, role_id, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [req.auth.school_id, login_id, email, hashedPassword, role_id, status || 'Active', currentDateTime, created_by || 'admin'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'User added successfully',
          data: {
            id: result.insertId,
            login_id: login_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update user
app.put('/erp/login/:id', async function (req, res) {
  const id = req.params.id;
  const {
    email,
    password,
    role_id,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  let sql = `
    UPDATE login
    SET
      email = ?,
      role_id = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
  `;
  
  let params = [email, role_id, status, updated_by || 'admin', currentDateTime];
  
  // Only update password if provided
  if (password && password.trim() !== '') {
    sql += `, password = ?`;
    try {
      params.push(await bcrypt.hash(password, 12));
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: 'Invalid password'
      });
    }
  }
  
  sql += ` WHERE id = ? AND school_id = ?`;
  params.push(id, req.auth.school_id);
  
  db.query(sql, params, function (err, result) {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({
        success: false,
        message: 'Update failed',
        error: err
      });
    }
    
    res.json({
      success: true,
      message: 'User updated successfully',
      result
    });
  });
});

// DELETE - Delete user
app.delete('/erp/login/:id', function (req, res) {
  const id = req.params.id;
  
  const sql = "DELETE FROM login WHERE id = ? AND school_id = ?";
  db.query(sql, [id, req.auth.school_id], function (err, result) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({
        success: false,
        message: 'Delete failed',
        error: err
      });
    }
    
    res.json({
      success: true,
      message: 'User deleted successfully',
      result
    });
  });
});

//2026-22-06
// staff 

// =========================
// STAFF DEPARTMENTS MASTER API
// =========================

// GET all departments
app.get('/erp/staff-departments', function (req, res) {
  const sql = "SELECT * FROM staff_departments_master ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// GET single department
app.get('/erp/staff-departments/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM staff_departments_master WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// POST - Create new department with unique ID
app.post('/erp/staff-departments', async function (req, res) {
  const {
    school_id,
    department_name,
    created_by
  } = req.body;
  
  try {
    // Generate unique ID for department (DEPT001, DEPT002, etc.)
    const department_id = await generateDepartmentId(db, 'staff_departments_master', 'DEPT', 'department_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO staff_departments_master
      (school_id, department_id, department_name, created_at, created_by)
      VALUES (?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, department_id, department_name, currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Department added successfully',
          data: {
            id: result.insertId,
            department_id: department_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// Helper function to generate department ID
async function generateDepartmentId(db, tableName, prefix, idColumn) {
  return new Promise((resolve, reject) => {
    const sql = `SELECT ${idColumn} FROM ${tableName} ORDER BY id DESC LIMIT 1`;
    
    db.query(sql, (err, result) => {
      if (err) {
        reject(err);
        return;
      }
      
      let nextNumber = 1;
      if (result && result.length > 0 && result[0][idColumn]) {
        const lastId = result[0][idColumn];
        const match = lastId.match(new RegExp(`^${prefix}(\\d+)$`));
        if (match) {
          nextNumber = parseInt(match[1]) + 1;
        }
      }
      
      const paddedNumber = nextNumber.toString().padStart(3, '0');
      resolve(`${prefix}${paddedNumber}`);
    });
  });
}

// PUT - Update department
app.put('/erp/staff-departments/:id', function (req, res) {
  const id = req.params.id;
  const {
    department_name,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE staff_departments_master
    SET
      department_name = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [department_name, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Department updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete department
app.delete('/erp/staff-departments/:id', function (req, res) {
  const id = req.params.id;
  
  // First check if this department is used by any staff
  const checkSql = "SELECT COUNT(*) as count FROM staff WHERE department_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking department usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This department is used by ${checkResult[0].count} staff member(s)`
      });
    }
    
    const sql = "DELETE FROM staff_departments_master WHERE id = ?";
    db.query(sql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Department deleted successfully',
        result
      });
    });
  });
});


// =========================
// STAFF DESIGNATION MASTER API
// =========================

// GET all designations
app.get('/erp/staff-designations', function (req, res) {
  const sql = "SELECT * FROM staff_designation_master ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// GET single designation
app.get('/erp/staff-designations/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM staff_designation_master WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// POST - Create new designation with unique ID
app.post('/erp/staff-designations', async function (req, res) {
  const {
    school_id,
    designation_name,
    created_by
  } = req.body;
  
  try {
    const designation_id = await generateDesignationId(db, 'staff_designation_master', 'DESIG', 'designation_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO staff_designation_master
      (school_id, designation_id, designation_name, created_at, created_by)
      VALUES (?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, designation_id, designation_name, currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Designation added successfully',
          data: {
            id: result.insertId,
            designation_id: designation_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// Helper function to generate designation ID
async function generateDesignationId(db, tableName, prefix, idColumn) {
  return new Promise((resolve, reject) => {
    const sql = `SELECT ${idColumn} FROM ${tableName} ORDER BY id DESC LIMIT 1`;
    
    db.query(sql, (err, result) => {
      if (err) {
        reject(err);
        return;
      }
      
      let nextNumber = 1;
      if (result && result.length > 0 && result[0][idColumn]) {
        const lastId = result[0][idColumn];
        const match = lastId.match(new RegExp(`^${prefix}(\\d+)$`));
        if (match) {
          nextNumber = parseInt(match[1]) + 1;
        }
      }
      
      const paddedNumber = nextNumber.toString().padStart(3, '0');
      resolve(`${prefix}${paddedNumber}`);
    });
  });
}

// PUT - Update designation
app.put('/erp/staff-designations/:id', function (req, res) {
  const id = req.params.id;
  const {
    designation_name,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE staff_designation_master
    SET
      designation_name = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [designation_name, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Designation updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete designation
app.delete('/erp/staff-designations/:id', function (req, res) {
  const id = req.params.id;
  
  // First check if this designation is used by any staff
  const checkSql = "SELECT COUNT(*) as count FROM staff WHERE designation_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking designation usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This designation is used by ${checkResult[0].count} staff member(s)`
      });
    }
    
    const sql = "DELETE FROM staff_designation_master WHERE id = ?";
    db.query(sql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Designation deleted successfully',
        result
      });
    });
  });
});

// =========================
// STAFF DOCUMENT TYPE MASTER API
// =========================

// GET all staff document types
app.get('/erp/staff-document-types', function (req, res) {
  const sql = "SELECT * FROM master_staff_document_type ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// GET single document type
app.get('/erp/staff-document-types/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM master_staff_document_type WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// POST - Create new staff document type
app.post('/erp/staff-document-types', async function (req, res) {
  const {
    school_id,
    document_name,
    status,
    created_by
  } = req.body;
  
  try {
    const document_type_id = await generateStaffDocTypeId(db, 'master_staff_document_type', 'SDT', 'document_type_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_staff_document_type
      (school_id, document_type_id, document_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, document_type_id, document_name, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Document type added successfully',
          data: {
            id: result.insertId,
            document_type_id: document_type_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// Helper function to generate staff document type ID
async function generateStaffDocTypeId(db, tableName, prefix, idColumn) {
  return new Promise((resolve, reject) => {
    const sql = `SELECT ${idColumn} FROM ${tableName} ORDER BY id DESC LIMIT 1`;
    
    db.query(sql, (err, result) => {
      if (err) {
        reject(err);
        return;
      }
      
      let nextNumber = 1;
      if (result && result.length > 0 && result[0][idColumn]) {
        const lastId = result[0][idColumn];
        const match = lastId.match(new RegExp(`^${prefix}(\\d+)$`));
        if (match) {
          nextNumber = parseInt(match[1]) + 1;
        }
      }
      
      const paddedNumber = nextNumber.toString().padStart(3, '0');
      resolve(`${prefix}${paddedNumber}`);
    });
  });
}

// PUT - Update staff document type
app.put('/erp/staff-document-types/:id', function (req, res) {
  const id = req.params.id;
  const {
    document_name,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_staff_document_type
    SET
      document_name = ?,
      status = ?,
      updated_by = ?,
      update_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [document_name, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Document type updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete staff document type
app.delete('/erp/staff-document-types/:id', function (req, res) {
  const id = req.params.id;
  
  // First check if this document type is used by any staff certificate
  const checkSql = "SELECT COUNT(*) as count FROM staff_certificate WHERE document_type_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking document type usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This document type is used by ${checkResult[0].count} staff member(s)`
      });
    }
    
    const sql = "DELETE FROM master_staff_document_type WHERE id = ?";
    db.query(sql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Document type deleted successfully',
        result
      });
    });
  });
});


// 23-05-2026

// =========================
// DISTRICTS BY STATE API
// =========================
app.get('/erp/districts/by-state/:stateId', (req, res) => {
  const stateId = req.params.stateId;
  const sql = "SELECT id, district_id, district_name FROM master_district WHERE state_id = ? ORDER BY district_name ASC";
  
  db.query(sql, [stateId], (err, result) => {
    if (err) {
      return res.status(500).json({ success: false, error: err });
    }
    res.json({ success: true, data: result });
  });
});

// =========================
// STAFF CRUD OPERATIONS

// =========================
// LOGIN AUTHENTICATION API - Using Staff Table
// =========================
app.post('/erp/login/authenticate', (req, res) => {
  const { email, password } = req.body || {};

  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    return res.status(400).json({
      success: false,
      message: 'Email and password are required'
    });
  }

  if (!JWT_SECRET || Buffer.byteLength(JWT_SECRET) < 32) {
    return res.status(503).json({
      success: false,
      message: 'Authentication is not configured'
    });
  }
  
  const sql = `
    SELECT 
      s.id,
      s.school_id,
      s.employee_id,
      s.email,
      s.password,
      s.first_name,
      s.last_name,
      s.role_id,
      s.access_permission,
      s.status,
      s.profile_photo,
      r.role as role_name
    FROM staff s
    LEFT JOIN role_master r ON s.role_id = r.role_id
    WHERE s.email = ? AND s.status = 'Active'
  `;
  
  db.query(sql, [email], async (err, result) => {
    if (err) {
      console.error('Login database operation failed');
      return res.status(500).json({
        success: false,
        message: 'Login failed',
        error: 'Internal server error'
      });
    }
    
    let user;
    try {
      for (const candidate of result) {
        if (await verifyAndUpgradeStaffPassword(candidate.id, password, candidate.password)) {
          user = candidate;
          break;
        }
      }
    } catch (error) {
      console.error('Login password verification or migration failed');
      return res.status(500).json({
        success: false,
        message: 'Login failed',
        error: 'Internal server error'
      });
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    if (user.school_id === undefined || user.school_id === null || user.role_id === undefined || user.role_id === null) {
      return res.status(403).json({
        success: false,
        message: 'This account is not assigned to a school and role'
      });
    }
    
    // Parse permissions
    let permissions = [];
    if (user.access_permission) {
      try {
        permissions = JSON.parse(user.access_permission);
      } catch(e) {
        permissions = [];
      }
    }
    
    // Remove password from response
    delete user.password;
    delete user.access_permission;
    
    const token = jwt.sign({
      school_id: user.school_id,
      role_id: user.role_id,
      role_name: user.role_name || 'staff',
      permissions
    }, JWT_SECRET, {
      algorithm: 'HS256',
      subject: String(user.id),
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: '1h'
    });
    setAuthenticationCookie(res, token);
    
    res.json({
      success: true,
      message: 'Login successful',
      token: token,
      user: {
        id: user.id,
        employee_id: user.employee_id,
        email: user.email,
        name: `${user.first_name} ${user.last_name}`,
        role_id: user.role_id,
        role_name: user.role_name || 'staff',
        status: user.status,
        profile_photo: user.profile_photo,
        permissions: permissions
      }
    });
  });
});

// =============================================
// 4. GET SINGLE STAFF (WITH SUBJECTS)
// ============================================
// =============================================
// GENERATE STAFF IDS - FIXED
// =============================================
app.get('/erp/generate-staff-ids', async (req, res) => {
    const { school_id } = req.query;
    
    console.log('📝 Generating staff IDs for school:', school_id);
    
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    try {
        const employee_id = await generateEmployeeId(db, school_id);
        const registration_id = await generateStaffRegistrationId(db, school_id);
        
        console.log('✅ Generated IDs:', { employee_id, registration_id });
        
        res.json({ 
            success: true, 
            data: { 
                employee_id, 
                registration_id 
            } 
        });
    } catch (error) {
        console.error('❌ Error generating staff IDs:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});



// =============================================
// GET SINGLE STAFF (With Access Permission)
// =============================================

// =============================================
// DELETE STAFF DOCUMENT - FIXED ROUTE
// =============================================
app.delete('/erp/staff-document/:id', async (req, res) => {
    const { id } = req.params;
    const { school_id } = req.query;
    
    console.log('🗑️ Deleting staff document:', { id, school_id });
    
    // ✅ VALIDATE school_id
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    // ✅ VALIDATE document id
    if (!id) {
        return res.status(400).json({
            success: false,
            message: 'Document ID is required'
        });
    }
    
    try {
        // ✅ Check if document exists and belongs to this school
        const checkSql = "SELECT id, employee_id, document_name_url FROM staff_document WHERE id = ? AND school_id = ?";
        const checkResult = await new Promise((resolve, reject) => {
            db.query(checkSql, [id, school_id], (err, result) => {
                if (err) {
                    console.error('❌ Check error:', err);
                    reject(err);
                } else {
                    resolve(result);
                }
            });
        });
        
        if (checkResult.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Document not found for this school'
            });
        }
        
        const document = checkResult[0];
        
        // ✅ Delete physical file from server
        if (document.document_name_url) {
            const filePath = path.join(__dirname, document.document_name_url);
            console.log('📂 File path:', filePath);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
                console.log('🗑️ File deleted from server');
            } else {
                console.log('⚠️ File not found on server:', filePath);
            }
        }
        
        // ✅ Delete from database
        const deleteSql = "DELETE FROM staff_document WHERE id = ? AND school_id = ?";
        const deleteResult = await new Promise((resolve, reject) => {
            db.query(deleteSql, [id, school_id], (err, result) => {
                if (err) {
                    console.error('❌ Delete error:', err);
                    reject(err);
                } else {
                    resolve(result);
                }
            });
        });
        
        console.log('✅ Document deleted successfully, ID:', id);
        res.json({
            success: true,
            message: 'Document deleted successfully'
        });
        
    } catch (error) {
        console.error('❌ Error deleting document:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete document',
            error: error.message
        });
    }
});

// =============================================
// 1. GET STAFF ATTENDANCE - SCHOOL WISE
// =============================================
app.get('/erp/staff-attendance', (req, res) => {
  const { date, school_id } = req.query;
  
  console.log('📊 Fetching staff attendance:', { date, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  let sql = "SELECT * FROM employee_attendance WHERE school_id = ?";
  let params = [school_id];
  
  if (date) {
    sql += " AND date = ?";
    params.push(date);
  }
  
  sql += " ORDER BY id DESC";
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching attendance:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    res.json({ success: true, data: result });
  });
});

// =============================================
// 2. SAVE STAFF ATTENDANCE - SCHOOL WISE
// =============================================
app.post('/erp/staff-attendance/save', async (req, res) => {
  const { attendance_list, date, school_id } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  console.log('📝 Saving staff attendance:', { date, school_id, count: attendance_list?.length });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!attendance_list || attendance_list.length === 0) {
    return res.status(400).json({ 
      success: false, 
      message: 'No attendance data provided' 
    });
  }
  
  try {
    let insertedCount = 0;
    let updatedCount = 0;
    
    for (const record of attendance_list) {
      if (!record.employee_id) {
        console.error('Skipping record with null employee_id:', record);
        continue;
      }
      
      // ✅ Check if attendance already exists
      const checkSql = `
        SELECT id, attendance_status, check_in_time 
        FROM employee_attendance 
        WHERE employee_id = ? AND date = ? AND school_id = ?
      `;
      
      const existingRecord = await new Promise((resolve, reject) => {
        db.query(checkSql, [record.employee_id, date, school_id], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });
      
      if (existingRecord) {
        // ✅ UPDATE existing
        let check_in_time = existingRecord.check_in_time;
        let attendance_status = existingRecord.attendance_status;
        
        if (existingRecord.check_in_time && existingRecord.check_in_time !== '') {
          check_in_time = existingRecord.check_in_time;
          attendance_status = existingRecord.attendance_status;
        } else {
          check_in_time = record.check_in_time || null;
          attendance_status = record.attendance_status;
        }
        
        const updateData = {
          attendance_status: attendance_status,
          check_in_time: check_in_time,
          check_out_time: record.check_out_time || null,
          month: record.month || null,
          year: record.year || null,
          status: record.status || 'Active',
          updated_at: currentDateTime,
          updated_by: 'admin'
        };
        
        await new Promise((resolve, reject) => {
          db.query(
            "UPDATE employee_attendance SET ? WHERE employee_id = ? AND date = ? AND school_id = ?", 
            [updateData, record.employee_id, date, school_id], 
            (err, result) => {
              if (err) reject(err);
              else {
                updatedCount++;
                resolve(result);
              }
            }
          );
        });
        console.log(`✅ Updated attendance for ${record.employee_id}`);
      } else {
        // ✅ INSERT new record
        const attendance_id = await generateMasterId(db, 'employee_attendance', 'ATT', 'attendance_id');
        
        const insertData = {
          attendance_id: attendance_id,
          employee_id: record.employee_id,
          attendance_status: record.attendance_status || 'present',
          date: record.date || date,
          month: record.month || null,
          year: record.year || null,
          check_in_time: record.check_in_time || null,
          check_out_time: record.check_out_time || null,
          school_id: school_id,  // ✅ ADD SCHOOL ID
          status: record.status || 'Active',
          created_at: currentDateTime,
          created_by: 'admin'
        };
        
        await new Promise((resolve, reject) => {
          db.query("INSERT INTO employee_attendance SET ?", insertData, (err, result) => {
            if (err) reject(err);
            else {
              insertedCount++;
              resolve(result);
            }
          });
        });
        console.log(`✅ Inserted new attendance for ${record.employee_id}`);
      }
    }
    
    console.log(`📊 Summary: ${insertedCount} inserted, ${updatedCount} updated`);
    res.json({ 
      success: true, 
      message: 'Attendance saved successfully', 
      inserted: insertedCount, 
      updated: updatedCount 
    });
  } catch (error) {
    console.error('❌ Error saving attendance:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// =============================================
// 3. STAFF ATTENDANCE REPORT - SCHOOL WISE
// =============================================
app.get('/erp/staff-attendance-report', (req, res) => {
  const { month, year, school_id } = req.query;
  
  console.log('📊 Generating staff attendance report:', { month, year, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!month || !year) {
    return res.status(400).json({ 
      success: false, 
      message: 'Month and year are required' 
    });
  }
  
  const sql = `
    SELECT 
      s.employee_id,
      CONCAT(s.first_name, ' ', s.last_name) as employee_name,
      sd.department_name as department,
      sdes.designation_name as designation,
      COUNT(DISTINCT ea.date) as total_days,
      SUM(CASE WHEN ea.attendance_status = 'present' THEN 1 ELSE 0 END) as present,
      SUM(CASE WHEN ea.attendance_status = 'absent' THEN 1 ELSE 0 END) as absent,
      SUM(CASE WHEN ea.attendance_status = 'late' THEN 1 ELSE 0 END) as late,
      SUM(CASE WHEN ea.attendance_status = 'half-day' THEN 1 ELSE 0 END) as half_day,
      ROUND((SUM(CASE WHEN ea.attendance_status = 'present' THEN 1 ELSE 0 END) / NULLIF(COUNT(DISTINCT ea.date), 0)) * 100, 2) as percentage
    FROM staff s
    LEFT JOIN employee_attendance ea ON s.employee_id = ea.employee_id 
      AND MONTH(ea.date) = ? 
      AND YEAR(ea.date) = ?
      AND ea.school_id = ?
    LEFT JOIN staff_departments_master sd ON s.department_id = sd.department_id
    LEFT JOIN staff_designation_master sdes ON s.designation_id = sdes.designation_id
    WHERE s.school_id = ? AND s.status = 'Active'
    GROUP BY s.employee_id, s.first_name, s.last_name, sd.department_name, sdes.designation_name
    ORDER BY s.employee_id
  `;
  
  db.query(sql, [month, year, school_id, school_id], (err, result) => {
    if (err) {
      console.error('Error generating report:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    res.json({ success: true, data: result });
  });
});


// =============================================
// STAFF ATTENDANCE SUMMARY - WITH HOLIDAY CONDITION
// =============================================
app.get('/erp/staff-attendance-summary', (req, res) => {
  const { employee_id, year, month, school_id } = req.query;

  console.log('📊 ========================================');
  console.log('📊 ATTENDANCE SUMMARY REQUEST:');
  console.log('📊 employee_id:', employee_id);
  console.log('📊 year:', year);
  console.log('📊 month:', month);
  console.log('📊 school_id:', school_id);
  console.log('📊 ========================================');

  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }

  if (!employee_id || !year || !month) {
    return res.status(400).json({
      success: false,
      message: 'Employee ID, Year and Month are required'
    });
  }

  // ✅ STEP 1: Get attendance from employee_attendance table
  const attendanceSql = `
    SELECT 
      COUNT(CASE WHEN attendance_status = 'present' THEN 1 END) as present,
      COUNT(CASE WHEN attendance_status = 'absent' THEN 1 END) as absent,
      COUNT(CASE WHEN attendance_status = 'late' THEN 1 END) as late,
      COUNT(CASE WHEN attendance_status = 'half-day' THEN 1 END) as half_day,
      COUNT(*) as total_days
    FROM employee_attendance
    WHERE employee_id = ? 
      AND YEAR(date) = ? 
      AND MONTH(date) = ?
      AND school_id = ?
  `;

  db.query(attendanceSql, [employee_id, year, month, school_id], (err, attendanceResult) => {
    if (err) {
      console.error('❌ Error fetching attendance:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }

    const attendance = attendanceResult[0] || { 
      present: 0, 
      absent: 0, 
      late: 0, 
      half_day: 0, 
      total_days: 0 
    };

    console.log('📊 Attendance from employee_attendance:', attendance);

    // ✅ STEP 2: Get holiday data from holiday table
    const holidaySql = `
      SELECT 
        holiday,
        extra_holiday,
        working_day,
        total_day
      FROM holiday 
      WHERE employee_id = ? 
        AND year = ? 
        AND month = ?
        AND school_id = ?
    `;

    db.query(holidaySql, [employee_id, year, month, school_id], (err, holidayResult) => {
      if (err) {
        console.error('❌ Error fetching holiday:', err);
        return res.json({
          success: true,
          data: {
            present: parseInt(attendance.present) || 0,
            absent: parseInt(attendance.absent) || 0,
            late: parseInt(attendance.late) || 0,
            half_day: parseInt(attendance.half_day) || 0,
            holiday: 0,
            extra_holiday: 0,
            total_holiday: 0,
            total_days: parseInt(attendance.total_days) || 0,
            present_including_holiday: parseInt(attendance.present) || 0,
            holiday_working_days: 30,
            holiday_total_days: 0,
            holiday_applied: false,
            threshold_days: 15
          }
        });
      }

      const holidayData = holidayResult[0] || { 
        holiday: 0, 
        extra_holiday: 0, 
        working_day: 30,
        total_day: 0 
      };

      // ✅ Holiday count = Official Holiday + Extra Holiday
      const officialHoliday = parseInt(holidayData.holiday) || 0;
      const extraHoliday = parseInt(holidayData.extra_holiday) || 0;
      const totalHoliday = officialHoliday + extraHoliday;
      
      // ✅ Actual Present Days (from attendance)
      const actualPresent = parseInt(attendance.present) || 0;
      
      // ✅ ✅ ✅ CRITICAL: Working Days from holiday table (NOT hardcoded)
      const workingDays = parseInt(holidayData.working_day) || 30;
      
      // ✅ Threshold = Working Days / 2
      const thresholdDays = Math.ceil(workingDays / 2);
      
      // ✅ Holiday apply hoga only if Present Days >= (Working Days / 2)
      let finalHolidayCount = 0;
      let holidayApplied = false;
      
      if (actualPresent >= thresholdDays) {
        finalHolidayCount = totalHoliday;
        holidayApplied = true;
        console.log(`✅ Holiday Applied: Present (${actualPresent}) >= Threshold (${thresholdDays})`);
      } else {
        finalHolidayCount = 0;
        holidayApplied = false;
        console.log(`❌ Holiday NOT Applied: Present (${actualPresent}) < Threshold (${thresholdDays})`);
      }
      
      // ✅ Present including holiday (for salary calculation)
      const presentIncludingHoliday = actualPresent + finalHolidayCount;

      console.log('📊 ========================================');
      console.log('📊 HOLIDAY TABLE DATA:');
      console.log('📊 Official Holiday:', officialHoliday);
      console.log('📊 Extra Holiday:', extraHoliday);
      console.log('📊 Total Holiday:', totalHoliday);
      console.log('📊 Working Days (from holiday table):', workingDays);
      console.log('📊 Total Days:', holidayData.total_day);
      console.log('📊 ========================================');
      console.log('📊 CONDITION CHECK:');
      console.log('📊 Working Days:', workingDays);
      console.log('📊 Threshold (Working Days / 2):', thresholdDays);
      console.log('📊 Actual Present:', actualPresent);
      console.log('📊 Present >= Threshold ?', actualPresent >= thresholdDays ? '✅ YES' : '❌ NO');
      console.log('📊 ========================================');
      console.log('📊 FINAL RESULT:');
      console.log('📊 Holiday Applied:', holidayApplied ? '✅ YES' : '❌ NO');
      console.log('📊 Final Holiday Count:', finalHolidayCount);
      console.log('📊 Present + Holiday:', presentIncludingHoliday);
      console.log('📊 ========================================');

      res.json({
        success: true,
        data: {
          // ✅ Actual attendance data (for display)
          present: actualPresent,
          absent: parseInt(attendance.absent) || 0,
          late: parseInt(attendance.late) || 0,
          half_day: parseInt(attendance.half_day) || 0,
          
          // ✅ Holiday data
          holiday: officialHoliday,
          extra_holiday: extraHoliday,
          total_holiday: finalHolidayCount,
          holiday_applied: holidayApplied,
          
          // ✅ Total days
          total_days: parseInt(attendance.total_days) || 0,
          
          // ✅ For salary calculation (Present + Holiday)
          present_including_holiday: presentIncludingHoliday,
          
          // ✅ From holiday table (NOT hardcoded)
          holiday_working_days: workingDays,
          holiday_total_days: parseInt(holidayData.total_day) || 0,
          threshold_days: thresholdDays
        }
      });
    });
  });
});



console.log('✅ Staff Attendance APIs with School ID loaded');



// =============================================
// GET ALL HOLIDAYS - SCHOOL WISE (FIXED - NO DUPLICATE)
// =============================================
app.get('/erp/staff-holidays', (req, res) => {
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Use DISTINCT to prevent duplicates
  const sql = `
    SELECT DISTINCT 
      h.id,
      h.employee_id,
      h.school_id,
      h.year,
      h.month,
      h.working_day,
      h.holiday,
      h.extra_holiday,
      h.total_day,
      h.status,
      h.created_at,
      h.updated_at,
      h.working_day_name,
      h.update_by,
      h.created_by,
      CONCAT(s.first_name, ' ', s.last_name) as employee_name
    FROM holiday h
    LEFT JOIN staff s ON h.employee_id = s.employee_id AND h.school_id = s.school_id
    WHERE h.school_id = ?
    ORDER BY h.year DESC, h.month DESC, h.id DESC
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('Error fetching holidays:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    const parsedResult = result.map(record => {
      let workingDayNames = [];
      if (record.working_day_name) {
        try {
          workingDayNames = JSON.parse(record.working_day_name);
        } catch(e) {
          workingDayNames = [];
        }
      }
      return {
        ...record,
        working_day_names: workingDayNames
      };
    });
    
    res.json({ success: true, data: parsedResult });
  });
});
// GET holiday data by employee, year, month
// =============================================
// GET SINGLE HOLIDAY - SCHOOL WISE
// =============================================
app.get('/erp/staff-holiday', (req, res) => {
  const { employee_id, year, month, school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  let sql = "SELECT * FROM holiday WHERE school_id = ?";
  let params = [school_id];
  
  if (employee_id) {
    sql += " AND employee_id = ?";
    params.push(employee_id);
  }
  if (year) {
    sql += " AND year = ?";
    params.push(year);
  }
  if (month) {
    sql += " AND month = ?";
    params.push(month);
  }
  
  sql += " ORDER BY id DESC LIMIT 1";
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching holiday:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    if (result[0] && result[0].working_day_name) {
      try {
        result[0].working_day_names = JSON.parse(result[0].working_day_name);
      } catch(e) {
        result[0].working_day_names = result[0].working_day_name;
      }
    }
    
    res.json({ success: true, data: result[0] });
  });
});

// SAVE HOLIDAY - FIXED (Removed updated_by)
// =============================================
app.post('/erp/staff-holiday/save', async (req, res) => {
  const {
    id,
    employee_id,
    year,
    month,
    working_day,
    holiday,
    extra_holiday,
    total_day,
    working_day_names,
    school_id
  } = req.body;

  const currentDateTime = getCurrentDateTime();

  console.log('📝 Saving holiday data:', { employee_id, year, month, school_id, id });

  if (!employee_id) {
    return res.status(400).json({
      success: false,
      message: 'Employee ID required'
    });
  }

  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }

  try {
    // ✅ CONVERT working_day_names to JSON string
    let workingDayNameJSON = null;
    if (working_day_names && Array.isArray(working_day_names)) {
      workingDayNameJSON = JSON.stringify(working_day_names);
    } else if (working_day_names && typeof working_day_names === 'string') {
      workingDayNameJSON = working_day_names;
    } else {
      workingDayNameJSON = JSON.stringify([]);
    }

    // ✅ Ensure all values are proper numbers
    const finalWorkingDay = parseInt(working_day) || 0;
    const finalHoliday = parseInt(holiday) || 0;
    const finalExtraHoliday = parseInt(extra_holiday) || 0;
    const finalTotalDay = parseInt(total_day) || 0;

    console.log('📊 Cleaned Data:', { finalWorkingDay, finalHoliday, finalExtraHoliday, finalTotalDay });

    // ✅ CHECK IF RECORD EXISTS BY ID
    if (id) {
      const checkSql = "SELECT id FROM holiday WHERE id = ? AND school_id = ?";
      const existing = await new Promise((resolve, reject) => {
        db.query(checkSql, [id, school_id], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });

      if (existing) {
        // ✅ ✅ ✅ FIXED: Removed updated_by (use update_by if needed)
        const updateData = {
          employee_id: employee_id,
          year: year,
          month: month,
          working_day: finalWorkingDay,
          holiday: finalHoliday,
          extra_holiday: finalExtraHoliday,
          total_day: finalTotalDay,
          working_day_name: workingDayNameJSON,
          school_id: school_id,
          updated_at: currentDateTime,
          update_by: 'admin'  // ✅ Database mein column name 'update_by' hai
        };

        await new Promise((resolve, reject) => {
          db.query(
            "UPDATE holiday SET ? WHERE id = ? AND school_id = ?",
            [updateData, id, school_id],
            (err, result) => {
              if (err) {
                console.error('❌ Update error:', err);
                reject(err);
              } else {
                console.log('✅ Holiday updated, ID:', id);
                resolve(result);
              }
            }
          );
        });

        return res.json({
          success: true,
          message: 'Holiday settings updated successfully',
          data: { id: id, action: 'updated' }
        });
      }
    }

    // ✅ CHECK BY employee_id, year, month
    const checkSql2 = "SELECT id FROM holiday WHERE employee_id = ? AND year = ? AND month = ? AND school_id = ?";
    const existing2 = await new Promise((resolve, reject) => {
      db.query(checkSql2, [employee_id, year, month, school_id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });

    if (existing2) {
      const updateData = {
        employee_id: employee_id,
        year: year,
        month: month,
        working_day: finalWorkingDay,
        holiday: finalHoliday,
        extra_holiday: finalExtraHoliday,
        total_day: finalTotalDay,
        working_day_name: workingDayNameJSON,
        school_id: school_id,
        updated_at: currentDateTime,
        update_by: 'admin'  // ✅ Database mein column name 'update_by' hai
      };

      await new Promise((resolve, reject) => {
        db.query(
          "UPDATE holiday SET ? WHERE id = ? AND school_id = ?",
          [updateData, existing2.id, school_id],
          (err, result) => {
            if (err) {
              console.error('❌ Update error:', err);
              reject(err);
            } else {
              console.log('✅ Holiday updated, ID:', existing2.id);
              resolve(result);
            }
          }
        );
      });

      return res.json({
        success: true,
        message: 'Holiday settings updated successfully',
        data: { id: existing2.id, action: 'updated' }
      });
    }

    // ✅ INSERT NEW RECORD
    const insertData = {
      employee_id: employee_id,
      year: year,
      month: month,
      working_day: finalWorkingDay,
      holiday: finalHoliday,
      extra_holiday: finalExtraHoliday,
      total_day: finalTotalDay,
      working_day_name: workingDayNameJSON,
      school_id: school_id,
      created_at: currentDateTime,
      created_by: 'admin'
    };

    const insertResult = await new Promise((resolve, reject) => {
      db.query("INSERT INTO holiday SET ?", insertData, (err, result) => {
        if (err) {
          console.error('❌ Insert error:', err);
          reject(err);
        } else {
          console.log('✅ New holiday inserted, ID:', result.insertId);
          resolve(result);
        }
      });
    });

    res.json({
      success: true,
      message: 'Holiday settings saved successfully',
      data: { id: insertResult.insertId, action: 'inserted' }
    });

  } catch (error) {
    console.error('❌ Error saving holiday:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      stack: error.stack
    });
  }
});
// DELETE holiday record
// =============================================
// DELETE HOLIDAY - SCHOOL WISE
// =============================================
app.delete('/erp/staff-holiday/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ CHECK IF EXISTS WITH SCHOOL ID
  const checkSql = "SELECT id FROM holiday WHERE id = ? AND school_id = ?";
  
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Error checking holiday:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Holiday record not found for this school' 
      });
    }
    
    // ✅ DELETE WITH SCHOOL ID
    const deleteSql = "DELETE FROM holiday WHERE id = ? AND school_id = ?";
    
    db.query(deleteSql, [id, school_id], (err, result) => {
      if (err) {
        console.error('Error deleting holiday:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      
      res.json({ 
        success: true, 
        message: 'Holiday record deleted successfully' 
      });
    });
  });
});

// =========================
// STAFF ATTENDANCE SUMMARY API
// =========================


// =========================
// STAFF SALARY CRUD API
// =========================

// GET all salary records
// =========================
// STAFF SALARY CRUD API - UPDATED WITH ADVANCE DEDUCTION
// =========================

// =============================================
// STAFF SALARY APIs - WITH SCHOOL ID
// =============================================

// GET all salaries - SCHOOL WISE
app.get('/erp/staff-salaries', (req, res) => {
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT s.*, 
           CONCAT(st.first_name, ' ', st.last_name) as employee_name
    FROM employee_salary s
    LEFT JOIN staff st ON s.employee_id = st.employee_id
    WHERE s.school_id = ?
    ORDER BY s.year DESC, s.month DESC, s.id DESC
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('Error fetching salaries:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    res.json({ success: true, data: result });
  });
});

// GET single salary - SCHOOL WISE
app.get('/erp/staff-salary', (req, res) => {
  const { employee_id, year, month, school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = "SELECT * FROM employee_salary WHERE employee_id = ? AND year = ? AND month = ? AND school_id = ?";
  
  db.query(sql, [employee_id, year, month, school_id], (err, result) => {
    if (err) {
      console.error('Error fetching salary:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    res.json({ success: true, data: result[0] });
  });
});

// POST - Save salary - SCHOOL WISE
app.post('/erp/staff-salary/save', async (req, res) => {
  const {
    id,
    employee_id,
    year,
    month,
    basic_salary,
    incentive,
    overtime,
    hra,
    ca,
    mda,
    total_days,
    working_days,
    present_days,
    absent_days,
    half_days,
    official_holidays,
    extra_holidays,
    per_day_salary,
    total_salary,
    remarks,
    school_id  // ✅ ADD THIS
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  if (!employee_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Employee ID required' 
    });
  }
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  try {
    // Check if exists
    const checkSql = "SELECT id FROM employee_salary WHERE employee_id = ? AND year = ? AND month = ? AND school_id = ?";
    const existing = await new Promise((resolve, reject) => {
      db.query(checkSql, [employee_id, year, month, school_id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });
    
    if (id || existing) {
      const updateId = id || existing.id;
      
      const updateData = {
        basic_salary: basic_salary || 0,
        incentive: incentive || 0,
        overtime: overtime || 0,
        hra: hra || 0,
        ca: ca || 0,
        mda: mda || 0,
        total_days: total_days || 0,
        working_days: working_days || 30,
        present_days: present_days || 0,
        absent_days: absent_days || 0,
        half_days: half_days || 0,
        official_holidays: official_holidays || 0,
        extra_holidays: extra_holidays || 0,
        per_day_salary: per_day_salary || 0,
        total_salary: total_salary || 0,
        remarks: remarks || null,
        updated_at: currentDateTime,
        updated_by: 'admin'
      };
      
      await new Promise((resolve, reject) => {
        db.query("UPDATE employee_salary SET ? WHERE id = ? AND school_id = ?", 
          [updateData, updateId, school_id], 
          (err, result) => {
            if (err) reject(err);
            else resolve(result);
          });
      });
      
      res.json({ 
        success: true, 
        message: 'Salary updated successfully' 
      });
    } else {
      // Insert new
      const salary_id = await generateMasterId(db, 'employee_salary', 'SAL', 'salary_id');
      
      const insertData = {
        salary_id: salary_id,
        employee_id: employee_id,
        year: year,
        month: month,
        basic_salary: basic_salary || 0,
        incentive: incentive || 0,
        overtime: overtime || 0,
        hra: hra || 0,
        ca: ca || 0,
        mda: mda || 0,
        total_days: total_days || 0,
        working_days: working_days || 30,
        present_days: present_days || 0,
        absent_days: absent_days || 0,
        half_days: half_days || 0,
        official_holidays: official_holidays || 0,
        extra_holidays: extra_holidays || 0,
        per_day_salary: per_day_salary || 0,
        total_salary: total_salary || 0,
        remarks: remarks || null,
        school_id: school_id,  // ✅ ADD SCHOOL ID
        status: 'Active',
        created_at: currentDateTime,
        created_by: 'admin'
      };
      
      await new Promise((resolve, reject) => {
        db.query("INSERT INTO employee_salary SET ?", insertData, (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
      
      res.json({ 
        success: true, 
        message: 'Salary saved successfully' 
      });
    }
  } catch (error) {
    console.error('Error saving salary:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// DELETE salary - SCHOOL WISE
app.delete('/erp/staff-salary/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const checkSql = "SELECT id FROM employee_salary WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Error checking salary:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Salary record not found for this school' 
      });
    }
    
    const deleteSql = "DELETE FROM employee_salary WHERE id = ? AND school_id = ?";
    db.query(deleteSql, [id, school_id], (err) => {
      if (err) {
        console.error('Error deleting salary:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      res.json({ 
        success: true, 
        message: 'Salary record deleted successfully' 
      });
    });
  });
});


// =========================
// STAFF PAYMENTS API - COMPLETE
// =========================

// =============================================
// STAFF PAYMENT APIs - WITH SCHOOL ID
// =============================================

// GET all payments - SCHOOL WISE
app.get('/erp/staff-payments', (req, res) => {
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT DISTINCT
      sp.*,
      CONCAT(s.first_name, ' ', s.last_name) as employee_name
    FROM staff_payment sp
    LEFT JOIN staff s ON sp.employee_id = s.employee_id AND sp.school_id = s.school_id
    WHERE sp.school_id = ?
    ORDER BY sp.id DESC
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('Error fetching payments:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    res.json({ success: true, data: result });
  });
});

// POST - Create payment - SCHOOL WISE
app.post('/erp/staff-payments', async (req, res) => {
  const { 
    payment_id, employee_id, amount, advance, mode_of_payment, 
    remarks, payment_date, transaction_id, created_by, status,
    school_id
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!employee_id || !amount || !mode_of_payment) {
    return res.status(400).json({ 
      success: false, 
      message: 'Employee ID, amount and mode of payment are required' 
    });
  }
  
  const query = `
    INSERT INTO staff_payment 
    (payment_id, employee_id, amount, advance, mode_of_payment, remarks, 
     payment_date, transaction_id, created_by, created_at, status, school_id) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?, ?)
  `;
  
  db.query(query, [
    payment_id, employee_id, amount, advance || 0, mode_of_payment, 
    remarks || null, payment_date || currentDateTime.split(' ')[0], 
    transaction_id || null, created_by || 'admin', status || 'active',
    school_id
  ], (err, result) => {
    if (err) {
      console.error('Error creating payment:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    res.json({ 
      success: true, 
      message: 'Payment created successfully', 
      data: { id: result.insertId, payment_id } 
    });
  });
});

// PUT - Update payment - SCHOOL WISE
app.put('/erp/staff-payments/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const {
    payment_id, employee_id, amount, advance, mode_of_payment,
    remarks, payment_date, transaction_id, updated_by, status
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  // Check if payment exists
  const checkSql = "SELECT id FROM staff_payment WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Error checking payment:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Payment not found for this school' 
      });
    }
    
    const query = `
      UPDATE staff_payment SET 
        payment_id = ?, 
        employee_id = ?, 
        amount = ?, 
        advance = ?, 
        mode_of_payment = ?, 
        remarks = ?, 
        payment_date = ?, 
        transaction_id = ?, 
        updated_by = ?, 
        updated_at = NOW(), 
        status = ?
      WHERE id = ? AND school_id = ?
    `;
    
    db.query(query, [
      payment_id, employee_id, amount, advance || 0, mode_of_payment, 
      remarks || null, payment_date, transaction_id || null, 
      updated_by || 'admin', status || 'active', id, school_id
    ], (err, result) => {
      if (err) {
        console.error('Error updating payment:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      res.json({ 
        success: true, 
        message: 'Payment updated successfully' 
      });
    });
  });
});

// DELETE - Delete payment - SCHOOL WISE
app.delete('/erp/staff-payments/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const checkSql = "SELECT id FROM staff_payment WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Error checking payment:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Payment not found for this school' 
      });
    }
    
    const query = "DELETE FROM staff_payment WHERE id = ? AND school_id = ?";
    db.query(query, [id, school_id], (err, result) => {
      if (err) {
        console.error('Error deleting payment:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      res.json({ 
        success: true, 
        message: 'Payment deleted successfully' 
      });
    });
  });
});

// =============================================
// SAVE BULK MONTHS PAYMENT - WITH PARTIAL PAYMENT SUPPORT
// =============================================
app.post('/erp/save-bulk-months-payment', async (req, res) => {
  const { 
    student_id, class_id, section_id, session_id, school_id,
    months, total_amount, total_original_amount,
    discount_amount, discount_type, discount_percentage,
    late_fine_amount, advance_from_previous,
    advance_amount, due_amount,
    payment_date, payment_method,
    receipt_number, transaction_id, remarks, created_by,
    selected_fees
  } = req.body;

  const currentDateTime = getCurrentDateTime();
  const year = new Date().getFullYear();
  const finalReceiptNumber = receipt_number || `RCPT${Date.now()}`;

  console.log('📊 Bulk Months Payment Request:');
  console.log('  Student:', student_id);
  console.log('  Months:', months);
  console.log('  Total Amount:', total_amount);
  console.log('  Total Original Amount:', total_original_amount);
  console.log('  Advance From Previous:', advance_from_previous);
  console.log('  Due Amount:', due_amount);
  console.log('  Receipt Number:', finalReceiptNumber);
  console.log('  School:', school_id);

  if (!student_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Student ID is required' 
    });
  }

  if (!months || months.length === 0) {
    return res.status(400).json({ 
      success: false, 
      message: 'At least one month is required' 
    });
  }

  if (!payment_method) {
    return res.status(400).json({ 
      success: false, 
      message: 'Payment method is required' 
    });
  }

  if (!total_amount || total_amount <= 0) {
    return res.status(400).json({ 
      success: false, 
      message: 'Valid payment amount is required' 
    });
  }

  try {
    let totalFee = 0;
    let paymentsRecorded = [];

    const feeSql = `
      SELECT COALESCE(SUM(CAST(amount AS DECIMAL(10,2))), 0) as total 
      FROM master_fee_structure 
      WHERE class_id = ? AND school_id = ? AND status = 'Active'
    `;

    const feeResult = await new Promise((resolve, reject) => {
      db.query(feeSql, [class_id, school_id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });

    const regularFee = parseFloat(feeResult?.total || 0);
    console.log('💰 Regular Fee per month:', regularFee);

    for (let i = 0; i < months.length; i++) {
      const month = months[i];
      
      const addOnSql = `
        SELECT COALESCE(SUM(CAST(amount AS DECIMAL(10,2))), 0) as total 
        FROM master_add_on_fee 
        WHERE class_id = ? AND month = ? AND school_id = ? AND status = 'Active'
      `;

      const addOnResult = await new Promise((resolve, reject) => {
        db.query(addOnSql, [class_id, month, school_id], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });

      const addOnFee = parseFloat(addOnResult?.total || 0);

      let transportFee = 0;
      const transportSql = `
        SELECT sd.distance_range, tf.amount 
        FROM student_details sd
        LEFT JOIN transport_fee_master tf ON sd.distance_range = tf.distance_range 
          AND tf.school_id = sd.school_id AND tf.status = 'Active'
        WHERE sd.student_id = ? AND sd.school_id = ? AND sd.transport_required = 'Yes'
      `;

      const transportResult = await new Promise((resolve, reject) => {
        db.query(transportSql, [student_id, school_id], (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });

      if (transportResult.length > 0) {
        transportFee = parseFloat(transportResult[0].amount) || 0;
      }

      const monthTotal = regularFee + addOnFee + transportFee;
      totalFee += monthTotal;
    }

    console.log('💰 Total Fee for all months:', totalFee);

    let discount = parseFloat(discount_amount) || 0;
    if (discount_type === 'percentage' && discount_percentage > 0) {
      discount = (totalFee * discount_percentage) / 100;
    }

    const lateFine = parseFloat(late_fine_amount) || 0;
    const advanceFromPrev = parseFloat(advance_from_previous) || 0;

    const netPayable = totalFee - discount + lateFine - advanceFromPrev;
    const finalNetPayable = netPayable > 0 ? netPayable : 0;

    console.log('📊 Net Payable:', finalNetPayable);
    console.log('💰 Pay Amount:', total_amount);

    let finalAdvance = 0;
    if (total_amount > finalNetPayable) {
      finalAdvance = total_amount - finalNetPayable;
    }

    console.log('📈 Final Advance:', finalAdvance);

    const perMonthAmount = months.length > 0 ? Math.round((total_amount / months.length) * 100) / 100 : 0;
    const perMonthDiscount = months.length > 0 ? Math.round((discount / months.length) * 100) / 100 : 0;
    const perMonthLateFine = months.length > 0 ? Math.round((lateFine / months.length) * 100) / 100 : 0;
    const perMonthAdvance = months.length > 0 ? Math.round((finalAdvance / months.length) * 100) / 100 : 0;

    console.log('📊 Per Month Amount:', perMonthAmount);
    console.log('📊 Per Month Advance:', perMonthAdvance);

    const feeNameIds = selected_fees && selected_fees.length > 0 
      ? selected_fees.map(f => f.fee_name_id).filter(id => id) 
      : [];

    const feeDetailsJSON = JSON.stringify(selected_fees || []);

    for (let i = 0; i < months.length; i++) {
      const month = months[i];
      const isLastMonth = (i === months.length - 1);
      
      let monthTotal = 0;
      
      const addOnSql = `
        SELECT COALESCE(SUM(CAST(amount AS DECIMAL(10,2))), 0) as total 
        FROM master_add_on_fee 
        WHERE class_id = ? AND month = ? AND school_id = ? AND status = 'Active'
      `;

      const addOnResult = await new Promise((resolve, reject) => {
        db.query(addOnSql, [class_id, month, school_id], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });

      const addOnFee = parseFloat(addOnResult?.total || 0);

      let transportFee = 0;
      const transportSql = `
        SELECT sd.distance_range, tf.amount 
        FROM student_details sd
        LEFT JOIN transport_fee_master tf ON sd.distance_range = tf.distance_range 
          AND tf.school_id = sd.school_id AND tf.status = 'Active'
        WHERE sd.student_id = ? AND sd.school_id = ? AND sd.transport_required = 'Yes'
      `;

      const transportResult = await new Promise((resolve, reject) => {
        db.query(transportSql, [student_id, school_id], (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });

      if (transportResult.length > 0) {
        transportFee = parseFloat(transportResult[0].amount) || 0;
      }

      monthTotal = regularFee + addOnFee + transportFee;

      const monthPaidAmount = perMonthAmount;
      const monthDiscount = perMonthDiscount;
      const monthLateFine = perMonthLateFine;
      
      let monthAdvance = 0;
      if (isLastMonth) {
        const totalAdvanceSoFar = perMonthAdvance * (months.length - 1);
        monthAdvance = finalAdvance - totalAdvanceSoFar;
        if (monthAdvance < 0) monthAdvance = 0;
      } else {
        monthAdvance = perMonthAdvance;
      }

      console.log(`📊 Month ${month}: Advance = ${monthAdvance}`);

      const payment_id = `PAY${Date.now()}${i}`;
      const firstFeeNameId = feeNameIds.length > 0 ? feeNameIds[0] : null;

      await new Promise((resolve, reject) => {
        const insertSql = `
          INSERT INTO fee_payments 
          (payment_id, student_id, class_id, section_id, session_id, school_id, month, year,
           paid_amount, discount_amount, advance_amount, late_fine_amount, transport_fee,
           payment_date, payment_method, receipt_number, 
           transaction_id, remarks, status, created_at, created_by,
           fee_name_id, fee_details, total_original_amount, advance_from_previous, due_amount)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        const values = [
          payment_id, student_id, class_id, section_id, session_id, school_id,
          month, year, 
          monthPaidAmount,
          monthDiscount,
          monthAdvance,
          monthLateFine,
          transportFee,
          payment_date, payment_method, 
          finalReceiptNumber,
          transaction_id || null, remarks || null, 'Active',
          currentDateTime, created_by || 'admin',
          firstFeeNameId,
          feeDetailsJSON,
          monthTotal,
          advanceFromPrev,
          due_amount
        ];

        console.log(`📝 Month ${month}: advance_from_previous =`, advanceFromPrev);
        console.log(`📝 Month ${month}: due_amount =`, due_amount);

        db.query(insertSql, values, (err, result) => {
          if (err) {
            console.error('❌ Payment insert error:', err);
            reject(err);
          } else {
            paymentsRecorded.push({ month, payment_id, amount: monthPaidAmount, advance: monthAdvance });
            resolve();
          }
        });
      });

      const checkDueSql = `
        SELECT id FROM fee_due 
        WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? AND month = ? AND school_id = ?
      `;

      const existingDue = await new Promise((resolve, reject) => {
        db.query(checkDueSql, [student_id, class_id, section_id, session_id, month, school_id], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });

      const totalPaidForMonth = monthPaidAmount;
      const dueAmount = monthTotal - totalPaidForMonth - monthDiscount + monthLateFine;
      const finalDueAmount = dueAmount > 0 ? dueAmount : 0;
      
      const status = finalDueAmount <= 0 && totalPaidForMonth > 0 ? 'Paid' : 
                     totalPaidForMonth > 0 ? 'Partial' : 'Not Paid';

      if (existingDue) {
        await new Promise((resolve, reject) => {
          db.query(
            `UPDATE fee_due 
             SET total_fee = ?,
                 paid_fee = paid_fee + ?,
                 due_fee = ?,
                 status = ?,
                 discount_applied = discount_applied + ?,
                 advance_applied = advance_applied + ?,
                 late_fine_applied = late_fine_applied + ?,
                 transport_fee_applied = transport_fee_applied + ?,
                 updated_at = ?,
                 updated_by = ?
             WHERE id = ?`,
            [
              monthTotal,
              totalPaidForMonth,
              finalDueAmount,
              status,
              monthDiscount,
              monthAdvance,
              monthLateFine,
              transportFee,
              currentDateTime,
              created_by || 'admin',
              existingDue.id
            ],
            (err) => {
              if (err) {
                console.error('❌ fee_due update error:', err);
                reject(err);
              } else {
                resolve();
              }
            }
          );
        });
      } else {
        const dueId = `DUE${Date.now()}${i}`;
        await new Promise((resolve, reject) => {
          db.query(
            `INSERT INTO fee_due 
            (due_id, student_id, class_id, section_id, session_id, month, year, school_id,
             total_fee, paid_fee, due_fee, status, 
             discount_applied, advance_applied, late_fine_applied, transport_fee_applied,
             created_at, created_by, updated_at, updated_by) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              dueId, student_id, class_id, section_id, session_id,
              month, year, school_id,
              monthTotal, totalPaidForMonth, finalDueAmount, status,
              monthDiscount, monthAdvance, monthLateFine, transportFee,
              currentDateTime, created_by || 'admin',
              currentDateTime, created_by || 'admin'
            ],
            (err) => {
              if (err) {
                console.error('❌ fee_due insert error:', err);
                reject(err);
              } else {
                resolve();
              }
            }
          );
        });
      }
    }

    res.json({
      success: true,
      message: `Payment for ${months.length} months recorded successfully!`,
      data: {
        months: months,
        total_fee: totalFee,
        total_paid: total_amount,
        total_advance: finalAdvance,
        total_discount: discount,
        total_late_fine: lateFine,
        new_advance: finalAdvance,
        due_amount: due_amount || 0,
        payments: paymentsRecorded,
        receipt_number: finalReceiptNumber,
        school_id: school_id
      }
    });

  } catch (error) {
    console.error('❌ Bulk months payment error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process bulk payment',
      error: error.message,
      stack: error.stack
    });
  }
});

// =============================================
// GET STUDENT ADVANCE - WITH DUE AMOUNT
// =============================================
app.get('/erp/student-advance-check/:student_id', (req, res) => {
  const { student_id } = req.params;
  const { school_id, current_month } = req.query;

  console.log('📊 Student Advance Check:', { student_id, school_id, current_month });

  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }

  // ✅ Get total advance and due from all payments
  const sql = `
    SELECT 
      COALESCE(SUM(advance_amount), 0) as total_advance,
      COALESCE(SUM(due_amount), 0) as total_due,
      MAX(payment_date) as last_payment_date,
      receipt_number
    FROM fee_payments
    WHERE student_id = ? 
      AND school_id = ?
      AND status = 'Active'
  `;

  db.query(sql, [student_id, school_id], (err, result) => {
    if (err) {
      console.error('Error checking advance:', err);
      return res.status(500).json({
        success: false,
        error: err.message
      });
    }

    const totalAdvance = parseFloat(result[0]?.total_advance || 0);
    const totalDue = parseFloat(result[0]?.total_due || 0);
    const lastPaymentDate = result[0]?.last_payment_date || null;
    const receiptNumber = result[0]?.receipt_number || null;

    console.log(`📈 Total Advance: ${totalAdvance}, Total Due: ${totalDue}`);

    res.json({
      success: true,
      advance_amount: totalAdvance,
      due_amount: totalDue,
      last_payment_date: lastPaymentDate,
      receipt_number: receiptNumber
    });
  });
});

// =============================================
// STAFF SALARY VS PAYMENT REPORT - WITH SCHOOL ID
// =============================================
app.get('/erp/staff-salary-payment-report', (req, res) => {
  const { year, month, employee_id, school_id } = req.query;
  
  console.log('📊 Generating salary report:', { year, month, employee_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const reportYear = year || new Date().getFullYear();
  const reportMonth = month || new Date().getMonth() + 1;
  
  let salarySql = `
    SELECT 
      s.employee_id,
      s.first_name,
      s.last_name,
      s.department_id,
      s.basic_salary as staff_basic_salary,
      sd.department_name,
      sdes.designation_name,
      es.id as salary_id,
      es.basic_salary as salary_basic,
      es.total_salary as salary_amount,
      es.advance_deducted as salary_advance_deducted,
      es.net_payable as net_salary,
      es.year as salary_year,
      es.month as salary_month,
      es.present_days,
      es.absent_days,
      es.working_days
    FROM staff s
    LEFT JOIN staff_departments_master sd ON s.department_id = sd.department_id
    LEFT JOIN staff_designation_master sdes ON s.designation_id = sdes.designation_id
    LEFT JOIN employee_salary es ON s.employee_id = es.employee_id 
      AND es.year = ? 
      AND es.month = ?
      AND es.school_id = ?
    WHERE s.status = 'Active' AND s.school_id = ?
  `;
  
  let salaryParams = [reportYear, reportMonth, school_id, school_id];
  
  if (employee_id && employee_id !== '') {
    salarySql += ` AND s.employee_id = ?`;
    salaryParams.push(employee_id);
  }
  
  db.query(salarySql, salaryParams, async (err, salaryResult) => {
    if (err) {
      console.error('Error fetching salary:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    console.log('Salary result count:', salaryResult.length);
    
    const processedData = [];
    
    for (const staff of salaryResult) {
      // Get all payments for this staff
      const paymentSql = `
        SELECT 
          COALESCE(SUM(CAST(amount AS DECIMAL(10,2))), 0) as total_paid,
          COALESCE(SUM(CAST(advance AS DECIMAL(10,2))), 0) as total_advance_paid,
          COUNT(id) as payment_count
        FROM staff_payment 
        WHERE employee_id = ? AND school_id = ? AND (status = 'active' OR status IS NULL)
      `;
      
      const paymentResult = await new Promise((resolve, reject) => {
        db.query(paymentSql, [staff.employee_id, school_id], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });
      
      let grossSalary = parseFloat(staff.salary_amount) || 0;
      if (grossSalary === 0 && staff.staff_basic_salary > 0) {
        grossSalary = parseFloat(staff.staff_basic_salary) || 0;
      }
      
      const totalPaid = parseFloat(paymentResult.total_paid) || 0;
      const totalAdvancePaid = parseFloat(paymentResult.total_advance_paid) || 0;
      const salaryAdvanceDeducted = parseFloat(staff.salary_advance_deducted) || 0;
      
      let pendingSalary = 0;
      let advanceGiven = 0;
      let status = '';
      
      if (totalPaid <= grossSalary) {
        pendingSalary = grossSalary - totalPaid;
        advanceGiven = 0;
        if (totalPaid === 0) status = 'No Payment';
        else if (pendingSalary === 0) status = 'Fully Paid';
        else status = 'Partial Payment';
      } else {
        pendingSalary = 0;
        advanceGiven = totalPaid - grossSalary;
        status = 'Advance Given';
      }
      
      processedData.push({
        employee_id: staff.employee_id,
        first_name: staff.first_name,
        last_name: staff.last_name,
        department_name: staff.department_name || '-',
        designation_name: staff.designation_name || '-',
        gross_salary: grossSalary,
        salary_advance_deducted: salaryAdvanceDeducted,
        net_salary: parseFloat(staff.net_salary) || grossSalary,
        total_paid: totalPaid,
        total_advance_paid: totalAdvancePaid,
        pending_salary: pendingSalary,
        advance_given: advanceGiven,
        status: status,
        has_salary: staff.salary_id !== null,
        present_days: staff.present_days || 0,
        working_days: staff.working_days || 30,
        payment_count: paymentResult.payment_count || 0
      });
    }
    
    // Calculate summary
    const summary = {
      total_staff: processedData.length,
      total_salary: processedData.reduce((sum, r) => sum + r.gross_salary, 0),
      total_paid: processedData.reduce((sum, r) => sum + r.total_paid, 0),
      total_advance: processedData.reduce((sum, r) => sum + r.total_advance_paid, 0),
      total_pending: processedData.reduce((sum, r) => sum + r.pending_salary, 0),
      total_advance_given: processedData.reduce((sum, r) => sum + r.advance_given, 0),
      fully_paid: processedData.filter(r => r.status === 'Fully Paid').length,
      partial_payment: processedData.filter(r => r.status === 'Partial Payment').length,
      no_payment: processedData.filter(r => r.status === 'No Payment').length,
      advance_given_staff: processedData.filter(r => r.status === 'Advance Given').length
    };
    
    res.json({
      success: true,
      data: processedData,
      summary: summary,
      filters: { year: reportYear, month: reportMonth, employee_id: employee_id || null }
    });
  });
});
// staff end

// =========================
// SUBJECTS MASTER API
// =========================

// =========================
// COMPLETE SUBJECTS MASTER API WITH CRUD
// =========================

// Helper function to generate Subject ID
async function generateSubjectId(db, tableName, prefix, idColumn) {
  return new Promise((resolve, reject) => {
    const sql = `SELECT ${idColumn} FROM ${tableName} ORDER BY id DESC LIMIT 1`;
    db.query(sql, (err, result) => {
      if (err) {
        reject(err);
        return;
      }
      
      let nextNumber = 1;
      if (result && result.length > 0 && result[0][idColumn]) {
        const lastId = result[0][idColumn];
        const match = lastId.match(new RegExp(`^${prefix}(\\d+)$`));
        if (match) {
          nextNumber = parseInt(match[1]) + 1;
        }
      }
      
      const paddedNumber = nextNumber.toString().padStart(3, '0');
      resolve(`${prefix}${paddedNumber}`);
    });
  });
}

// =============================================
// 1. GET ALL SUBJECTS
// =============================================
app.get('/erp/subjects', (req, res) => {
  const sql = `
    SELECT s.*, d.department_name 
    FROM master_subjects s
    LEFT JOIN staff_departments_master d ON s.department_id = d.department_id
    ORDER BY s.id DESC
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching subjects:', err);
      return res.status(500).json({ 
        success: false, 
        message: 'Error fetching subjects', 
        error: err 
      });
    }
    res.json({ success: true, data: result });
  });
});

// =============================================
// 2. GET SINGLE SUBJECT BY ID
// =============================================
app.get('/erp/subjects/:id', (req, res) => {
  const { id } = req.params;
  
  const sql = `
    SELECT s.*, d.department_name 
    FROM master_subjects s
    LEFT JOIN staff_departments_master d ON s.department_id = d.department_id
    WHERE s.id = ?
  `;
  
  db.query(sql, [id], (err, result) => {
    if (err) {
      console.error('Error fetching subject:', err);
      return res.status(500).json({ 
        success: false, 
        message: 'Error fetching subject', 
        error: err 
      });
    }
    
    if (result.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Subject not found' 
      });
    }
    
    res.json({ success: true, data: result[0] });
  });
});

// =============================================
// 3. GET SUBJECTS BY DEPARTMENT
// =============================================
app.get('/erp/subjects/by-department/:department_id', (req, res) => {
  const { department_id } = req.params;
  
  const sql = "SELECT * FROM master_subjects WHERE department_id = ? AND status = 'Active' ORDER BY subject_name";
  
  db.query(sql, [department_id], (err, result) => {
    if (err) {
      console.error('Error fetching subjects by department:', err);
      return res.status(500).json({ 
        success: false, 
        message: 'Error fetching subjects', 
        error: err 
      });
    }
    res.json({ success: true, data: result });
  });
});

// =============================================
// 4. CREATE NEW SUBJECT - POST
// =============================================
app.post('/erp/subjects', async (req, res) => {
  const {
    school_id,
    subject_name,
    department_id,
    status,
    created_by
  } = req.body;
  
  // Validation
  if (!subject_name || !subject_name.trim()) {
    return res.status(400).json({ 
      success: false, 
      message: 'Subject name is required' 
    });
  }
  
  if (!department_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Department is required' 
    });
  }
  
  try {
    const subject_id = await generateSubjectId(db, 'master_subjects', 'SUB', 'subject_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_subjects 
      (school_id, subject_id, subject_name, department_id, status, create_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, subject_id, subject_name.trim(), department_id, status || 'Active', currentDateTime, created_by || 'admin'],
      (err, result) => {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({ 
            success: false, 
            message: 'Failed to add subject', 
            error: err 
          });
        }
        
        res.json({
          success: true,
          message: 'Subject added successfully',
          data: {
            id: result.insertId,
            subject_id: subject_id,
            subject_name: subject_name,
            department_id: department_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error', 
      error: error.message 
    });
  }
});

// =============================================
// 5. UPDATE SUBJECT - PUT
// =============================================
app.put('/erp/subjects/:id', (req, res) => {
  const { id } = req.params;
  const {
    subject_name,
    department_id,
    status,
    updated_by
  } = req.body;
  
  // Validation
  if (!subject_name || !subject_name.trim()) {
    return res.status(400).json({ 
      success: false, 
      message: 'Subject name is required' 
    });
  }
  
  if (!department_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Department is required' 
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_subjects 
    SET 
      subject_name = ?,
      department_id = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [subject_name.trim(), department_id, status || 'Active', updated_by || 'admin', currentDateTime, id],
    (err, result) => {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({ 
          success: false, 
          message: 'Failed to update subject', 
          error: err 
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ 
          success: false, 
          message: 'Subject not found' 
        });
      }
      
      res.json({
        success: true,
        message: 'Subject updated successfully'
      });
    }
  );
});

// =============================================
// 6. DELETE SUBJECT - DELETE
// =============================================
app.delete('/erp/subjects/:id', (req, res) => {
  const { id } = req.params;
  
  // First check if subject is used in any staff assignment
  const checkStaffSql = "SELECT COUNT(*) as count FROM staff WHERE subject_id LIKE ?";
  const searchPattern = `%"${id}"%`;
  
  db.query(checkStaffSql, [searchPattern], (err, checkResult) => {
    if (err) {
      console.error('Error checking subject usage:', err);
      return res.status(500).json({ 
        success: false, 
        message: 'Error checking subject usage', 
        error: err 
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({ 
        success: false, 
        message: `Cannot delete: This subject is assigned to ${checkResult[0].count} staff member(s)` 
      });
    }
    
    // Check if subject is used in any exam
    const checkExamSql = "SELECT COUNT(*) as count FROM exam_subjects WHERE subject_id = ?";
    db.query(checkExamSql, [id], (err, examResult) => {
      if (err) {
        console.error('Error checking exam usage:', err);
        return res.status(500).json({ 
          success: false, 
          message: 'Error checking exam usage', 
          error: err 
        });
      }
      
      if (examResult[0].count > 0) {
        return res.status(400).json({ 
          success: false, 
          message: `Cannot delete: This subject is used in ${examResult[0].count} exam(s)` 
        });
      }
      
      // Proceed with deletion
      const deleteSql = "DELETE FROM master_subjects WHERE id = ?";
      db.query(deleteSql, [id], (err, result) => {
        if (err) {
          console.error('Delete error:', err);
          return res.status(500).json({ 
            success: false, 
            message: 'Failed to delete subject', 
            error: err 
          });
        }
        
        if (result.affectedRows === 0) {
          return res.status(404).json({ 
            success: false, 
            message: 'Subject not found' 
          });
        }
        
        res.json({
          success: true,
          message: 'Subject deleted successfully'
        });
      });
    });
  });
});

// =============================================
// 7. GET SUBJECTS SUMMARY WITH COUNTS
// =============================================
app.get('/erp/subjects-summary', (req, res) => {
  const sql = `
    SELECT 
      d.department_name,
      d.department_id,
      COUNT(s.id) as total_subjects,
      SUM(CASE WHEN s.status = 'Active' THEN 1 ELSE 0 END) as active_subjects
    FROM staff_departments_master d
    LEFT JOIN master_subjects s ON d.department_id = s.department_id
    GROUP BY d.id, d.department_name, d.department_id
    ORDER BY d.department_name
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching subjects summary:', err);
      return res.status(500).json({ 
        success: false, 
        message: 'Error fetching summary', 
        error: err 
      });
    }
    res.json({ success: true, data: result });
  });
});


// 5-27-2026

// =============================================
// TEACHER CLASS ASSIGNMENT API
// =============================================
// =============================================
// TEACHER CLASS ASSIGNMENT API - WITH SCHOOL ID
// =============================================

// =============================================
// TEACHER CLASS ASSIGNMENT API - COMPLETE FIXED
// =============================================

// Generate teacher assignment ID
const generateTeacherAssignId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT teacher_assign_id FROM teacher_class_assign ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'TCA00001';
      if (result.length > 0 && result[0].teacher_assign_id) {
        const match = result[0].teacher_assign_id.match(/\d+/);
        if (match) newId = `TCA${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// ✅ GET all teacher class assignments - WITH SCHOOL ID
// ✅ FIXED: teacher-class-assignments - INNER JOIN + DISTINCT
app.get('/erp/teacher-class-assignments', (req, res) => {
    const { school_id } = req.query;
    
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    // ✅ INNER JOIN use karo - sirf wahi records jinka staff exist karta hai
    const sql = `
        SELECT DISTINCT
            tca.id,
            tca.school_id,
            tca.class_id,
            tca.department_id,
            tca.section_id,
            tca.session_id,
            tca.subject_id,
            tca.employee_id,
            tca.role_id,
            tca.teacher_assign_id,
            tca.created_at,
            tca.updated_at,
            tca.created_by,
            tca.updated_by,
            CONCAT(s.first_name, ' ', s.last_name) as teacher_name
        FROM teacher_class_assign tca
        INNER JOIN staff s ON tca.employee_id = s.employee_id 
            AND tca.school_id = s.school_id
            AND s.status = 'Active'
        WHERE tca.school_id = ?
        GROUP BY 
            tca.id,
            tca.school_id,
            tca.class_id,
            tca.department_id,
            tca.section_id,
            tca.session_id,
            tca.subject_id,
            tca.employee_id,
            tca.role_id,
            tca.teacher_assign_id,
            tca.created_at,
            tca.updated_at,
            tca.created_by,
            tca.updated_by,
            s.first_name,
            s.last_name
        ORDER BY tca.id DESC
    `;
    
    db.query(sql, [school_id], (err, result) => {
        if (err) {
            console.error('❌ Error fetching assignments:', err);
            return res.status(500).json({ 
                success: false, 
                error: err.message 
            });
        }
        console.log(`✅ Found ${result.length} assignments for school:`, school_id);
        res.json({ success: true, data: result });
    });
});

// ✅ POST - Save teacher class assignment (CREATE or UPDATE)
app.post('/erp/teacher-class-assign/save', async (req, res) => {
  const { 
    teacher_assign_id, 
    class_id, 
    department_id, 
    section_id, 
    session_id, 
    subject_ids, 
    employee_id, 
    role_id, 
    school_id 
  } = req.body;
  
  console.log('📝 Saving assignment:', { 
    teacher_assign_id, 
    class_id, 
    department_id, 
    employee_id, 
    school_id,
    subject_ids: subject_ids?.length || 0
  });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ VALIDATE required fields
  if (!class_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Class is required' 
    });
  }
  if (!department_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Department is required' 
    });
  }
  if (!employee_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Teacher is required' 
    });
  }
  if (!subject_ids || subject_ids.length === 0) {
    return res.status(400).json({ 
      success: false, 
      message: 'At least one subject is required' 
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  try {
    const subjectIdsJSON = JSON.stringify(subject_ids || []);
    
    // ✅ CHECK IF EXISTS (UPDATE) or NEW (INSERT)
    if (teacher_assign_id) {
      // ============================================
      // ✅ UPDATE EXISTING - school_id NOT in SET
      // ============================================
      const updateData = {
        class_id: class_id,
        department_id: department_id,
        section_id: section_id || null,
        session_id: session_id || null,
        subject_id: subjectIdsJSON,
        employee_id: employee_id,
        role_id: role_id || 'ROL0002',
        updated_at: currentDateTime,
        updated_by: 'admin'
        // ✅ status REMOVED - column doesn't exist
      };
      
      // ✅ CRITICAL: school_id ONLY in WHERE clause
      const sql = "UPDATE teacher_class_assign SET ? WHERE teacher_assign_id = ? AND school_id = ?";
      
      db.query(sql, [updateData, teacher_assign_id, school_id], (err, result) => {
        if (err) {
          console.error('❌ Update error:', err);
          return res.status(500).json({ 
            success: false, 
            error: err.message,
            query: sql,
            data: updateData
          });
        }
        
        if (result.affectedRows === 0) {
          return res.status(404).json({ 
            success: false, 
            message: 'Assignment not found or belongs to different school' 
          });
        }
        
        console.log('✅ Assignment updated successfully, ID:', teacher_assign_id);
        res.json({ 
          success: true, 
          message: 'Assignment updated successfully',
          data: { teacher_assign_id, affected: result.affectedRows }
        });
      });
    } else {
      // ============================================
      // ✅ INSERT NEW - WITHOUT status column
      // ============================================
      const newId = await generateTeacherAssignId(db);
      
      const insertData = {
        teacher_assign_id: newId,
        school_id: school_id,
        class_id: class_id,
        department_id: department_id,
        section_id: section_id || null,
        session_id: session_id || null,
        subject_id: subjectIdsJSON,
        employee_id: employee_id,
        role_id: role_id || 'ROL0002',
        // ✅ status REMOVED - column doesn't exist
        created_at: currentDateTime,
        created_by: 'admin'
      };
      
      console.log('📝 Inserting new assignment:', { 
        teacher_assign_id: newId, 
        school_id, 
        class_id, 
        employee_id 
      });
      
      db.query("INSERT INTO teacher_class_assign SET ?", insertData, (err, result) => {
        if (err) {
          console.error('❌ Insert error:', err);
          return res.status(500).json({ 
            success: false, 
            error: err.message,
            query: "INSERT INTO teacher_class_assign SET ?",
            data: insertData
          });
        }
        
        console.log('✅ Assignment saved successfully, ID:', result.insertId);
        res.json({ 
          success: true, 
          message: 'Assignment saved successfully', 
          data: { 
            id: result.insertId, 
            teacher_assign_id: newId 
          } 
        });
      });
    }
  } catch (error) {
    console.error('❌ Server error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message,
      stack: error.stack 
    });
  }
});

// ✅ DELETE teacher class assignment - WITH SCHOOL ID
app.delete('/erp/teacher-class-assign/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if belongs to this school
  const checkSql = "SELECT id FROM teacher_class_assign WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Assignment not found or belongs to different school' 
      });
    }
    
    // ✅ Delete with school_id
    const deleteSql = "DELETE FROM teacher_class_assign WHERE id = ? AND school_id = ?";
    db.query(deleteSql, [id, school_id], (err, result) => {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      console.log('✅ Assignment deleted successfully, ID:', id);
      res.json({ 
        success: true, 
        message: 'Assignment deleted successfully',
        data: { affected: result.affectedRows }
      });
    });
  });
});

console.log('✅ Teacher Class Assign APIs loaded with school_id filter');


// =============================================
// CLASS ROOM MASTER API - WITH SCHOOL ID
// =============================================

// Helper function to generate Class Room ID (RM0001, RM0002, etc.)
const generateClassRoomId = async (db, school_id) => {
  return new Promise((resolve, reject) => {
    const sql = `
      SELECT class_room_id FROM master_class_room 
      WHERE school_id = ? 
      ORDER BY id DESC LIMIT 1
    `;
    
    db.query(sql, [school_id], (err, result) => {
      if (err) return reject(err);
      let newId = 'RM0001';
      if (result.length > 0 && result[0].class_room_id) {
        const match = result[0].class_room_id.match(/\d+/);
        if (match) {
          const lastNum = parseInt(match[0]);
          newId = `RM${(lastNum + 1).toString().padStart(4, '0')}`;
        }
      }
      resolve(newId);
    });
  });
};

// =============================================
// 1. GET ALL CLASS ROOMS - SCHOOL WISE
// =============================================
app.get('/erp/class-rooms', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching class rooms for school:', school_id);
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      id,
      school_id,
      class_room_id,
      room_name,
      capacity,
      status,
      created_at,
      updated_at,
      created_by,
      updated_by
    FROM master_class_room 
    WHERE school_id = ? 
    ORDER BY id DESC
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching class rooms:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching class rooms',
        error: err.message
      });
    }
    
    console.log(`✅ Found ${result.length} class rooms for school:`, school_id);
    res.json({
      success: true,
      data: result
    });
  });
});

// =============================================
// 2. GET SINGLE CLASS ROOM - SCHOOL WISE
// =============================================
app.get('/erp/class-rooms/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  console.log('🔍 Fetching class room:', { id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      id,
      school_id,
      class_room_id,
      room_name,
      capacity,
      status,
      created_at,
      updated_at,
      created_by,
      updated_by
    FROM master_class_room 
    WHERE id = ? AND school_id = ?
  `;
  
  db.query(sql, [id, school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching class room:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching class room',
        error: err.message
      });
    }
    
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Class room not found for this school'
      });
    }
    
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// =============================================
// 3. CREATE CLASS ROOM - SCHOOL WISE
// =============================================
app.post('/erp/class-rooms', async (req, res) => {
  console.log('📥 POST Request Body:', req.body);
  
  const {
    school_id,
    room_name,
    capacity,
    status,
    created_by
  } = req.body;
  
  // ✅ VALIDATION
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!room_name || !room_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Room name is required'
    });
  }
  
  if (!capacity || parseInt(capacity) <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Valid capacity is required'
    });
  }
  
  try {
    const class_room_id = await generateClassRoomId(db, school_id);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_class_room 
      (school_id, class_room_id, room_name, capacity, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      school_id,
      class_room_id,
      room_name.trim(),
      parseInt(capacity),
      status || 'Active',
      currentDateTime,
      created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('❌ Insert error:', err);
        return res.status(500).json({
          success: false,
          message: 'Failed to create class room',
          error: err.message
        });
      }
      
      console.log('✅ Class room created successfully, ID:', result.insertId);
      res.json({
        success: true,
        message: 'Class room added successfully',
        data: {
          id: result.insertId,
          class_room_id: class_room_id,
          room_name: room_name,
          capacity: capacity,
          school_id: school_id
        }
      });
    });
  } catch (error) {
    console.error('❌ Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// =============================================
// 4. UPDATE CLASS ROOM - SCHOOL WISE
// =============================================
app.put('/erp/class-rooms/:id', (req, res) => {
  const { id } = req.params;
  console.log('🔵 PUT Request - ID:', id);
  console.log('📥 PUT Request Body:', req.body);
  
  const {
    school_id,
    room_name,
    capacity,
    status,
    updated_by
  } = req.body;
  
  // ✅ VALIDATION
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!room_name || !room_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Room name is required'
    });
  }
  
  if (!capacity || parseInt(capacity) <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Valid capacity is required'
    });
  }
  
  // ✅ Check if class room exists and belongs to this school
  const checkSql = "SELECT id FROM master_class_room WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking class room',
        error: err.message
      });
    }
    
    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Class room not found for this school'
      });
    }
    
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      UPDATE master_class_room 
      SET 
        room_name = ?,
        capacity = ?,
        status = ?,
        updated_by = ?,
        updated_at = ?
      WHERE id = ? AND school_id = ?
    `;
    
    db.query(sql, [
      room_name.trim(),
      parseInt(capacity),
      status || 'Active',
      updated_by || 'admin',
      currentDateTime,
      id,
      school_id
    ], (err, result) => {
      if (err) {
        console.error('❌ Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Failed to update class room',
          error: err.message
        });
      }
      
      console.log('✅ Class room updated successfully, ID:', id);
      res.json({
        success: true,
        message: 'Class room updated successfully'
      });
    });
  });
});

// =============================================
// 5. DELETE CLASS ROOM - SCHOOL WISE
// =============================================
app.delete('/erp/class-rooms/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  console.log('🗑️ Deleting class room:', { id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if class room exists and belongs to this school
  const checkSql = "SELECT id FROM master_class_room WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking class room',
        error: err.message
      });
    }
    
    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Class room not found for this school'
      });
    }
    
    // ✅ Check if class room is used in any timetable
    const checkUsageSql = "SELECT COUNT(*) as count FROM class_timetable WHERE class_room_id = ?";
    db.query(checkUsageSql, [id], (err, usageResult) => {
      if (err) {
        console.error('❌ Usage check error:', err);
        // Allow deletion even if check fails
      } else if (usageResult && usageResult[0] && usageResult[0].count > 0) {
        return res.status(400).json({
          success: false,
          message: `Cannot delete: This class room is used in ${usageResult[0].count} timetable entries`
        });
      }
      
      // ✅ DELETE with school_id
      const deleteSql = "DELETE FROM master_class_room WHERE id = ? AND school_id = ?";
      db.query(deleteSql, [id, school_id], (err, result) => {
        if (err) {
          console.error('❌ Delete error:', err);
          return res.status(500).json({
            success: false,
            message: 'Failed to delete class room',
            error: err.message
          });
        }
        
        console.log('✅ Class room deleted successfully, ID:', id);
        res.json({
          success: true,
          message: 'Class room deleted successfully'
        });
      });
    });
  });
});

// =============================================
// 6. GET CLASS ROOM SUMMARY - SCHOOL WISE
// =============================================
app.get('/erp/class-rooms-summary', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching class room summary for school:', school_id);
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      COUNT(*) as total_rooms,
      SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_rooms,
      SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) as inactive_rooms,
      SUM(CAST(capacity AS UNSIGNED)) as total_capacity
    FROM master_class_room
    WHERE school_id = ?
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching summary:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching summary',
        error: err.message
      });
    }
    
    res.json({
      success: true,
      data: result[0] || {
        total_rooms: 0,
        active_rooms: 0,
        inactive_rooms: 0,
        total_capacity: 0
      }
    });
  });
});

console.log('✅ Class Room Master APIs with School ID loaded');

// =========================
// PERIOD MASTER API
// =========================

// GET all periods
app.get('/erp/periods', function (req, res) {
  const sql = "SELECT * FROM master_period ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      return res.status(500).json({
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// POST - Create new period
app.post('/erp/periods', async function (req, res) {
  const {
    school_id,
    period_name,
    status,
    created_by
  } = req.body;
  
  try {
    const period_id = await generateMasterId(db, 'master_period', 'PR', 'period_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_period
      (school_id, period_id, period_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, period_id, period_name, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Period added successfully',
          data: {
            id: result.insertId,
            period_id: period_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update period
app.put('/erp/periods/:id', function (req, res) {
  const id = req.params.id;
  const {
    period_name,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_period
    SET
      period_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [period_name, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Period updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete period
app.delete('/erp/periods/:id', function (req, res) {
  const id = req.params.id;
  
  const sql = "DELETE FROM master_period WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({
        success: false,
        message: 'Delete failed',
        error: err
      });
    }
    
    res.json({
      success: true,
      message: 'Period deleted successfully',
      result
    });
  });
});


// =============================================
// CLASS TIMETABLE API - COMPLETE
// =============================================

// Generate timetable ID
// =============================================
// COMPLETE CLASS TIMETABLE API - FIXED
// =============================================

// =============================================
// CLASS TIMETABLE API - WITH SCHOOL ID
// =============================================

// Generate timetable ID
const generateTimetableId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT timetable_id FROM class_timetable ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'TT00001';
      if (result.length > 0 && result[0].timetable_id) {
        const match = result[0].timetable_id.match(/\d+/);
        if (match) newId = `TT${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// ✅ GET all timetable entries - WITH SCHOOL ID
app.get('/erp/class-timetable', (req, res) => {
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = "SELECT * FROM class_timetable WHERE school_id = ? ORDER BY id DESC";
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('Error fetching timetable:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// ✅ GET single timetable entry by ID - WITH SCHOOL ID
app.get('/erp/class-timetable/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = "SELECT * FROM class_timetable WHERE id = ? AND school_id = ?";
  db.query(sql, [id, school_id], (err, result) => {
    if (err) {
      console.error('Error fetching timetable entry:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result[0] });
  });
});

// ✅ POST - Save timetable entry (Create or Update) - WITH SCHOOL ID
app.post('/erp/class-timetable/save', async (req, res) => {
  console.log('🔵 Received save request body:', req.body);
  
  const { 
    id, 
    session_id, 
    class_id, 
    department_id, 
    section_id, 
    subject_id, 
    employee_id, 
    class_room_id, 
    day_name, 
    period_id,
    start_time, 
    end_time, 
    from_date, 
    to_date, 
    break_type, 
    is_break, 
    timetable_type, 
    remarks, 
    role_id,
    school_id  // ✅ ADDED school_id
  } = req.body;
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  // Validation
  if (!class_id) {
    return res.status(400).json({ success: false, message: 'Class is required' });
  }
  if (!day_name) {
    return res.status(400).json({ success: false, message: 'Day is required' });
  }
  if (!start_time || !end_time) {
    return res.status(400).json({ success: false, message: 'Start time and end time are required' });
  }
  
  try {
    if (id) {
      // ✅ UPDATE existing entry - school_id in WHERE
      console.log('🟡 Updating existing entry with ID:', id);
      
      const updateData = { 
        session_id: session_id || null,
        class_id: class_id,
        department_id: department_id || null,
        section_id: section_id || null,
        subject_id: subject_id || null,
        employee_id: employee_id || null,
        class_room_id: class_room_id || null,
        day_name: day_name,
        period_id: period_id || null,
        start_time: start_time,
        end_time: end_time,
        from_date: from_date || null,
        to_date: to_date || null,
        break_type: break_type || null,
        is_break: is_break || 'No',
        timetable_type: timetable_type || 'Regular',
        remarks: remarks || null,
        role_id: role_id || 'ROL0002',
        updated_at: currentDateTime,
        updated_by: 'admin'
        // ✅ school_id NOT included in SET
      };
      
      db.query("UPDATE class_timetable SET ? WHERE id = ? AND school_id = ?", 
        [updateData, id, school_id], 
        (err, result) => {
          if (err) {
            console.error('🔴 Update error:', err);
            return res.status(500).json({ success: false, error: err.message });
          }
          if (result.affectedRows === 0) {
            return res.status(404).json({ 
              success: false, 
              message: 'Entry not found or belongs to different school' 
            });
          }
          console.log('🟢 Update successful');
          res.json({ success: true, message: 'Timetable updated successfully' });
        }
      );
    } else {
      // ✅ INSERT new entry - WITH school_id
      console.log('🟡 Creating new entry');
      
      const timetable_id = await generateTimetableId(db);
      
      const insertData = { 
        timetable_id: timetable_id,
        school_id: school_id,  // ✅ ADD school_id
        session_id: session_id || null,
        class_id: class_id,
        department_id: department_id || null,
        section_id: section_id || null,
        subject_id: subject_id || null,
        employee_id: employee_id || null,
        class_room_id: class_room_id || null,
        day_name: day_name,
        period_id: period_id || null,
        start_time: start_time,
        end_time: end_time,
        from_date: from_date || null,
        to_date: to_date || null,
        break_type: break_type || null,
        is_break: is_break || 'No',
        timetable_type: timetable_type || 'Regular',
        remarks: remarks || null,
        role_id: role_id || 'ROL0002',
        status: 'Active',
        created_at: currentDateTime,
        created_by: 'admin'
      };
      
      console.log('📝 Insert data:', insertData);
      
      db.query("INSERT INTO class_timetable SET ?", insertData, (err, result) => {
        if (err) {
          console.error('🔴 Insert error:', err);
          return res.status(500).json({ success: false, error: err.message });
        }
        console.log('🟢 Insert successful, ID:', result.insertId);
        res.json({ 
          success: true, 
          message: 'Timetable saved successfully', 
          data: { id: result.insertId, timetable_id: timetable_id } 
        });
      });
    }
  } catch (error) {
    console.error('🔴 Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ✅ DELETE timetable entry - WITH SCHOOL ID
app.delete('/erp/class-timetable/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  console.log('🔵 Deleting entry with ID:', id, 'School:', school_id);
  
  db.query("DELETE FROM class_timetable WHERE id = ? AND school_id = ?", [id, school_id], (err, result) => {
    if (err) {
      console.error('🔴 Delete error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Entry not found or belongs to different school' 
      });
    }
    console.log('🟢 Delete successful');
    res.json({ success: true, message: 'Timetable entry deleted successfully' });
  });
});

// ✅ GET timetable entries by class - WITH SCHOOL ID
app.get('/erp/class-timetable/by-class/:class_id', (req, res) => {
  const { class_id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  const sql = `
    SELECT * FROM class_timetable 
    WHERE class_id = ? AND school_id = ? 
    ORDER BY FIELD(day_name, 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'), start_time
  `;
  
  db.query(sql, [class_id, school_id], (err, result) => {
    if (err) {
      console.error('Error fetching timetable by class:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// ✅ GET timetable entries by teacher - WITH SCHOOL ID
app.get('/erp/class-timetable/by-teacher/:employee_id', (req, res) => {
  const { employee_id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  const sql = `
    SELECT * FROM class_timetable 
    WHERE employee_id = ? AND school_id = ? 
    ORDER BY day_name, start_time
  `;
  
  db.query(sql, [employee_id, school_id], (err, result) => {
    if (err) {
      console.error('Error fetching timetable by teacher:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// ✅ GET timetable entries by day - WITH SCHOOL ID
app.get('/erp/class-timetable/by-day/:day_name', (req, res) => {
  const { day_name } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  const sql = `
    SELECT * FROM class_timetable 
    WHERE day_name = ? AND school_id = ? 
    ORDER BY start_time
  `;
  
  db.query(sql, [day_name, school_id], (err, result) => {
    if (err) {
      console.error('Error fetching timetable by day:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

console.log('✅ Class Timetable APIs with School ID loaded');

//attandanced

// =============================================
// STUDENT ATTENDANCE API
// =============================================

// GET students by class, section, session, subject
app.get('/erp/students-for-attendance', (req, res) => {
  const { class_id, section_id, session_id, subject_id } = req.query;
  
  if (!class_id || !section_id || !session_id) {
    return res.status(400).json({ success: false, message: 'Class, Section and Session are required' });
  }
  
  const sql = `
    SELECT 
      sr.student_id,
      sr.student_name,
      sr.father_name,
      sd.class_roll_number,
      sr.admission_No
    FROM student_registration sr
    LEFT JOIN student_details sd ON sr.student_id = sd.student_id
    WHERE sd.class_id = ? 
      AND sd.section_id = ? 
      AND sd.session_id = ?
    ORDER BY sd.class_roll_number ASC
  `;
  
  db.query(sql, [class_id, section_id, session_id], (err, result) => {
    if (err) {
      console.error('Error fetching students:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// GET attendance for a specific date
app.get('/erp/student-attendance-by-date', (req, res) => {
  const { class_id, section_id, session_id, date, period_id, subject_id } = req.query;
  
  let sql = `
    SELECT student_id, attendance_status, period_id, subject_id
    FROM student_attendance 
    WHERE class_id = ? AND section_id = ? AND session_id = ? AND date = ?
  `;
  let params = [class_id, section_id, session_id, date];
  
  if (period_id) {
    sql += ` AND period_id = ?`;
    params.push(period_id);
  }
  if (subject_id) {
    sql += ` AND subject_id = ?`;
    params.push(subject_id);
  }
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching attendance:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    const attendanceMap = {};
    result.forEach(row => {
      const key = `${row.student_id}|${row.period_id || ''}|${row.subject_id || ''}`;
      attendanceMap[key] = row.attendance_status;
    });
    
    res.json({ success: true, data: attendanceMap });
  });
});

// POST - Save student attendance (with period and subject)
app.post('/erp/student-attendance/save', async (req, res) => {
  const { 
    attendance_list, 
    class_id, 
    section_id, 
    session_id, 
    date,
    period_id,
    subject_id,
    session_type 
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  if (!attendance_list || attendance_list.length === 0) {
    return res.status(400).json({ success: false, message: 'No attendance data provided' });
  }
  
  try {
    let insertedCount = 0;
    let updatedCount = 0;
    
    for (const record of attendance_list) {
      if (!record.student_id) continue;
      
      // Check if attendance already exists
      const checkSql = `
        SELECT id FROM student_attendance 
        WHERE student_id = ? AND date = ? AND class_id = ? 
        AND section_id = ? AND session_id = ?
        AND (period_id = ? OR (period_id IS NULL AND ? IS NULL))
        AND (subject_id = ? OR (subject_id IS NULL AND ? IS NULL))
      `;
      const existing = await new Promise((resolve, reject) => {
        db.query(checkSql, [
          record.student_id, date, class_id, section_id, session_id,
          period_id || null, period_id || null,
          subject_id || null, subject_id || null
        ], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });
      
      if (existing) {
        // Update existing
        await new Promise((resolve, reject) => {
          db.query(
            `UPDATE student_attendance 
             SET attendance_status = ?, updated_by = ?, update_at = ? 
             WHERE id = ?`,
            [record.status, 'teacher', currentDateTime, existing.id],
            (err) => {
              if (err) reject(err);
              else resolve();
            }
          );
        });
        updatedCount++;
      } else {
        // Insert new
        const attendance_id = await generateMasterId(db, 'student_attendance', 'ATT', 'attendance_id');
        const month = new Date(date).getMonth() + 1;
        const year = new Date(date).getFullYear();
        
        await new Promise((resolve, reject) => {
          db.query(
            `INSERT INTO student_attendance 
            (attendance_id, student_id, class_id, section_id, session_id, 
             period_id, subject_id, attendance_status, date, month, year, 
             session_type, created_at, created_by) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              attendance_id, record.student_id, class_id, section_id, session_id,
              period_id || null, subject_id || null, record.status, date, month, year,
              session_type || 'morning', currentDateTime, 'teacher'
            ],
            (err) => {
              if (err) reject(err);
              else resolve();
            }
          );
        });
        insertedCount++;
      }
    }
    
    res.json({ 
      success: true, 
      message: 'Attendance saved successfully', 
      inserted: insertedCount, 
      updated: updatedCount 
    });
  } catch (error) {
    console.error('Error saving attendance:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET teacher assigned classes with timetable
app.get('/erp/teacher-attendance-classes', (req, res) => {
  const { employee_id } = req.query;
  
  if (!employee_id) {
    return res.status(400).json({ success: false, message: 'Employee ID required' });
  }
  
  const sql = `
    SELECT DISTINCT
      tca.class_id,
      tca.section_id,
      tca.session_id,
      tca.subject_id,
      tca.department_id,
      cm.class_name,
      sm.section_name,
      sess.session_name,
      sub.subject_name,
      ct.day_name,
      ct.period_id,
      ct.start_time,
      ct.end_time,
      p.period_name
    FROM teacher_class_assign tca
    LEFT JOIN class_master cm ON tca.class_id = cm.class_id
    LEFT JOIN section_master sm ON tca.section_id = sm.section_id
    LEFT JOIN master_session sess ON tca.session_id = sess.session_id
    LEFT JOIN master_subjects sub ON JSON_CONTAINS(tca.subject_id, JSON_QUOTE(sub.subject_id))
    LEFT JOIN class_timetable ct ON ct.class_id = tca.class_id 
      AND ct.section_id = tca.section_id
      AND ct.department_id = tca.department_id
      AND ct.subject_id = sub.subject_id
    LEFT JOIN master_period p ON ct.period_id = p.period_id
    WHERE tca.employee_id = ?
    ORDER BY ct.day_name, ct.start_time
  `;
  
  db.query(sql, [employee_id], (err, result) => {
    if (err) {
      console.error('Error fetching teacher classes:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    // Group by class, section, session
    const grouped = {};
    result.forEach(row => {
      if (!row.class_id) return;
      const key = `${row.class_id}|${row.section_id}|${row.session_id}`;
      if (!grouped[key]) {
        grouped[key] = {
          class_id: row.class_id,
          class_name: row.class_name,
          section_id: row.section_id,
          section_name: row.section_name,
          session_id: row.session_id,
          session_name: row.session_name,
          subjects: [],
          timetable: []
        };
      }
      
      if (row.subject_id && !grouped[key].subjects.find(s => s.subject_id === row.subject_id)) {
        grouped[key].subjects.push({
          subject_id: row.subject_id,
          subject_name: row.subject_name,
          department_id: row.department_id
        });
      }
      
      if (row.day_name && row.period_id) {
        grouped[key].timetable.push({
          day_name: row.day_name,
          period_id: row.period_id,
          period_name: row.period_name,
          subject_id: row.subject_id,
          subject_name: row.subject_name,
          start_time: row.start_time,
          end_time: row.end_time
        });
      }
    });
    
    res.json({ success: true, data: Object.values(grouped) });
  });
});

// GET attendance summary by date range
app.get('/erp/attendance-summary', (req, res) => {
  const { class_id, section_id, from_date, to_date } = req.query;
  
  let sql = `
    SELECT 
      s.student_id,
      s.student_name,
      s.father_name,
      COUNT(CASE WHEN a.attendance_status = 'present' THEN 1 END) as present,
      COUNT(CASE WHEN a.attendance_status = 'absent' THEN 1 END) as absent,
      COUNT(CASE WHEN a.attendance_status = 'late' THEN 1 END) as late,
      COUNT(CASE WHEN a.attendance_status = 'half-day' THEN 1 END) as half_day,
      COUNT(a.id) as total_days,
      ROUND((COUNT(CASE WHEN a.attendance_status = 'present' THEN 1 END) / NULLIF(COUNT(a.id), 0)) * 100, 2) as percentage
    FROM student_registration s
    LEFT JOIN student_details sd ON s.student_id = sd.student_id
    LEFT JOIN student_attendance a ON s.student_id = a.student_id 
      AND a.date BETWEEN ? AND ?
      AND a.class_id = ?
      AND a.section_id = ?
    WHERE sd.class_id = ? AND sd.section_id = ?
    GROUP BY s.student_id, s.student_name, s.father_name
    ORDER BY sd.class_roll_number
  `;
  
  db.query(sql, [from_date, to_date, class_id, section_id, class_id, section_id], (err, result) => {
    if (err) {
      console.error('Error fetching attendance summary:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// =============================================
// STUDENT ATTENDANCE API - COMPLETE
// =============================================

// GET teacher assigned classes (for dropdown)
app.get('/erp/teacher-assigned-classes', (req, res) => {
  const { employee_id } = req.query;
  
  if (!employee_id) {
    return res.status(400).json({ success: false, message: 'Employee ID required' });
  }
  
  const sql = `
    SELECT DISTINCT
      tca.class_id,
      tca.section_id,
      tca.session_id,
      cm.class_name,
      sm.section_name,
      sess.session_name
    FROM teacher_class_assign tca
    LEFT JOIN class_master cm ON tca.class_id = cm.class_id
    LEFT JOIN section_master sm ON tca.section_id = sm.section_id
    LEFT JOIN master_session sess ON tca.session_id = sess.session_id
    WHERE tca.employee_id = ?
    ORDER BY cm.class_name
  `;
  
  db.query(sql, [employee_id], (err, result) => {
    if (err) {
      console.error('Error fetching teacher classes:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// GET students by class, section, session
// GET students by class, section, session - FIXED with proper JOIN
app.get('/erp/attendance-students', (req, res) => {
  const { class_id, section_id, session_id } = req.query;
  
  if (!class_id || !section_id || !session_id) {
    return res.status(400).json({ success: false, message: 'Class, Section and Session are required' });
  }
  
  const sql = `
    SELECT 
      sr.student_id,
      sr.student_name,
      sr.father_name,
      sd.class_roll_number,
      sr.admission_No,
      sr.mobile_number,
      sr.email
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id
    WHERE sd.class_id = ? 
      AND sd.section_id = ? 
      AND sd.session_id = ?
      AND sr.status = 'Active'
    ORDER BY sd.class_roll_number ASC
  `;
  
  db.query(sql, [class_id, section_id, session_id], (err, result) => {
    if (err) {
      console.error('Error fetching students:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    console.log('Students fetched:', result.length);
    res.json({ success: true, data: result });
  });
});

// GET attendance for a specific date
app.get('/erp/attendance-by-date', (req, res) => {
  const { class_id, section_id, session_id, date } = req.query;
  
  const sql = `
    SELECT student_id, attendance_status
    FROM student_attendance 
    WHERE class_id = ? AND section_id = ? AND session_id = ? AND date = ?
  `;
  
  db.query(sql, [class_id, section_id, session_id, date], (err, result) => {
    if (err) {
      console.error('Error fetching attendance:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    const attendanceMap = {};
    result.forEach(row => {
      attendanceMap[row.student_id] = row.attendance_status;
    });
    
    res.json({ success: true, data: attendanceMap });
  });
});

// POST - Save student attendance
app.post('/erp/save-attendance', async (req, res) => {
  const { 
    attendance_list, 
    class_id, 
    section_id, 
    session_id, 
    date 
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  if (!attendance_list || attendance_list.length === 0) {
    return res.status(400).json({ success: false, message: 'No attendance data provided' });
  }
  
  try {
    let insertedCount = 0;
    let updatedCount = 0;
    
    for (const record of attendance_list) {
      if (!record.student_id) continue;
      
      // Check if attendance already exists
      const checkSql = `
        SELECT id FROM student_attendance 
        WHERE student_id = ? AND date = ? AND class_id = ? 
        AND section_id = ? AND session_id = ?
      `;
      const existing = await new Promise((resolve, reject) => {
        db.query(checkSql, [
          record.student_id, date, class_id, section_id, session_id
        ], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });
      
      if (existing) {
        // Update existing
        await new Promise((resolve, reject) => {
          db.query(
            `UPDATE student_attendance 
             SET attendance_status = ?, updated_by = ?, update_at = ? 
             WHERE id = ?`,
            [record.status, 'teacher', currentDateTime, existing.id],
            (err) => {
              if (err) reject(err);
              else resolve();
            }
          );
        });
        updatedCount++;
      } else {
        // Insert new
        const attendance_id = await generateMasterId(db, 'student_attendance', 'ATT', 'attendance_id');
        const month = new Date(date).getMonth() + 1;
        const year = new Date(date).getFullYear();
        
        await new Promise((resolve, reject) => {
          db.query(
            `INSERT INTO student_attendance 
            (attendance_id, student_id, class_id, section_id, session_id, 
             attendance_status, date, month, year, created_at, created_by) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              attendance_id, record.student_id, class_id, section_id, session_id,
              record.status, date, month, year, currentDateTime, 'teacher'
            ],
            (err) => {
              if (err) reject(err);
              else resolve();
            }
          );
        });
        insertedCount++;
      }
    }
    
    res.json({ 
      success: true, 
      message: 'Attendance saved successfully', 
      inserted: insertedCount, 
      updated: updatedCount 
    });
  } catch (error) {
    console.error('Error saving attendance:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});


app.get('/erp/all-classes', (req, res) => {
  const sql = `
    SELECT DISTINCT 
      cm.class_id,
      cm.class_name,
      sm.section_id,
      sm.section_name,
      sess.session_id,
      sess.session_name
    FROM class_master cm
    CROSS JOIN section_master sm
    CROSS JOIN master_session sess
    WHERE cm.status = 'Active' AND sm.status = 'Active' AND sess.status = 'Active'
    ORDER BY cm.class_name, sm.section_name
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching classes:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});


// =============================================
app.get('/erp/attendance-by-date-session', (req, res) => {
  const { class_id, section_id, session_id, date, session_type } = req.query;
  
  console.log('Fetching attendance for:', { class_id, section_id, session_id, date, session_type });
  
  const sql = `
    SELECT student_id, attendance_status
    FROM student_attendance 
    WHERE class_id = ? 
      AND section_id = ? 
      AND session_id = ? 
      AND date = ? 
      AND session_type = ?
  `;
  
  db.query(sql, [class_id, section_id, session_id, date, session_type || 'morning'], (err, result) => {
    if (err) {
      console.error('Error fetching attendance:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    const attendanceMap = {};
    result.forEach(row => {
      attendanceMap[row.student_id] = row.attendance_status;
    });
    
    console.log(`Found ${result.length} attendance records for ${session_type}`);
    res.json({ success: true, data: attendanceMap });
  });
});






// POST - Save attendance with session type
// =============================================
// =============================================
// SAVE ATTENDANCE SESSION - WITH SCHOOL ID
// =============================================
app.post('/erp/save-attendance-session', async (req, res) => {
    const { 
        attendance_list, 
        class_id, 
        section_id, 
        session_id, 
        date,
        session_type,
        school_id 
    } = req.body;
    
    // ✅ CRITICAL: Require school_id
    if (!school_id) {
        return res.status(400).json({ 
            success: false, 
            message: 'School ID is required' 
        });
    }
    
    const currentDateTime = getCurrentDateTime();
    
    if (!attendance_list || attendance_list.length === 0) {
        return res.status(400).json({ 
            success: false, 
            message: 'No attendance data provided' 
        });
    }
    
    console.log(`📊 Saving ${session_type} attendance for school:`, school_id);
    
    try {
        let insertedCount = 0;
        let updatedCount = 0;
        
        for (const record of attendance_list) {
            if (!record.student_id) continue;
            
            // ✅ Check existing attendance with school_id
            const checkSql = `
                SELECT id FROM student_attendance 
                WHERE student_id = ? 
                  AND date = ? 
                  AND class_id = ? 
                  AND section_id = ? 
                  AND session_id = ? 
                  AND session_type = ?
                  AND school_id = ?
            `;
            
            const existing = await new Promise((resolve, reject) => {
                db.query(checkSql, [
                    record.student_id, date, class_id, section_id, session_id, 
                    session_type || 'morning', school_id
                ], (err, result) => {
                    if (err) reject(err);
                    else resolve(result[0]);
                });
            });
            
            if (existing) {
                await new Promise((resolve, reject) => {
                    db.query(
                        `UPDATE student_attendance 
                         SET attendance_status = ?, updated_by = ?, update_at = ? 
                         WHERE id = ?`,
                        [record.status, 'admin', currentDateTime, existing.id],
                        (err) => {
                            if (err) reject(err);
                            else resolve();
                        }
                    );
                });
                updatedCount++;
            } else {
                const attendance_id = await generateMasterId(db, 'student_attendance', 'ATT', 'attendance_id');
                const month = new Date(date).getMonth() + 1;
                const year = new Date(date).getFullYear();
                
                await new Promise((resolve, reject) => {
                    db.query(
                        `INSERT INTO student_attendance 
                        (attendance_id, student_id, class_id, section_id, session_id, 
                         attendance_status, date, month, year, session_type, school_id, 
                         created_at, created_by) 
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            attendance_id, record.student_id, class_id, section_id, session_id,
                            record.status, date, month, year, session_type || 'morning', school_id,
                            currentDateTime, 'admin'
                        ],
                        (err) => {
                            if (err) reject(err);
                            else resolve();
                        }
                    );
                });
                insertedCount++;
            }
        }
        
        console.log(`✅ Saved: ${insertedCount} new, ${updatedCount} updated for ${session_type}`);
        res.json({ 
            success: true, 
            message: `${session_type || 'Morning'} attendance saved successfully!`, 
            inserted: insertedCount, 
            updated: updatedCount 
        });
    } catch (error) {
        console.error('Error saving attendance:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});
// woking 


// 29/05/2026

// =============================================
// GET STUDENTS FOR ATTENDANCE - FIXED WITH SCHOOL ID
// =============================================
// =============================================
// GET STUDENTS FOR ATTENDANCE - COMPLETE FIXED
// =============================================
app.get('/erp/admin-attendance-students', (req, res) => {
    const { class_id, section_id, session_id, school_id } = req.query;
    
    // ✅ REQUIRED: school_id
    if (!school_id) {
        return res.status(400).json({ 
            success: false, 
            message: 'School ID is required' 
        });
    }
    
    if (!class_id || !section_id || !session_id) {
        return res.status(400).json({ 
            success: false, 
            message: 'Class, Section and Session are required' 
        });
    }
    
    console.log('📊 Fetching attendance students for school:', school_id);
    console.log('📊 Class:', class_id, 'Section:', section_id, 'Session:', session_id);
    
    // ✅ FIXED: Added AND sr.school_id = sd.school_id to prevent cartesian product
    const sql = `
        SELECT 
            sr.student_id,
            sr.student_name,
            sd.class_roll_number,
            sr.admission_No,
            sr.mobile_number,
            sr.email,
            spd.father_name,
            spd.mother_name
        FROM student_registration sr
        INNER JOIN student_details sd ON sr.student_id = sd.student_id AND sr.school_id = sd.school_id
        LEFT JOIN student_parent_details spd ON sr.student_id = spd.student_id AND sr.school_id = spd.school_id
        WHERE sd.class_id = ? 
          AND sd.section_id = ? 
          AND sd.session_id = ?
          AND sr.school_id = ?
          AND sr.status = 'Active'
        ORDER BY sd.class_roll_number ASC
    `;
    
    db.query(sql, [class_id, section_id, session_id, school_id], (err, result) => {
        if (err) {
            console.error('Error fetching students:', err);
            return res.status(500).json({ 
                success: false, 
                error: err.message 
            });
        }
        console.log(`✅ Found ${result.length} students for school:`, school_id);
        res.json({ success: true, data: result });
    });
});
// =============================================
// ATTENDANCE REPORT API - COMPLETE
// =============================================

// 1. DAY WISE ATTENDANCE REPORT
app.get('/erp/attendance-report-day', (req, res) => {
  const { class_id, section_id, session_id, date, session_type, school_id } = req.query;
  
  // ✅ ADD SCHOOL ID VALIDATION
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!class_id || !section_id || !session_id || !date) {
    return res.status(400).json({ 
      success: false, 
      message: 'Missing required parameters' 
    });
  }
  
  // ✅ FIXED: Join with student_parent_details for father_name
  const sql = `
    SELECT 
      sr.student_id,
      sr.student_name,
      spd.father_name,
      spd.mother_name,
      sd.class_roll_number,
      a.attendance_status,
      a.session_type,
      a.date
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id AND sr.school_id = sd.school_id
    LEFT JOIN student_parent_details spd ON sr.student_id = spd.student_id AND sr.school_id = spd.school_id
    LEFT JOIN student_attendance a ON sr.student_id = a.student_id 
      AND a.date = ?
      AND a.class_id = ?
      AND a.section_id = ?
      AND a.session_id = ?
      AND a.session_type = ?
      AND a.school_id = ?
    WHERE sd.class_id = ? 
      AND sd.section_id = ? 
      AND sd.session_id = ?
      AND sr.school_id = ?
      AND sr.status = 'Active'
    ORDER BY sd.class_roll_number ASC
  `;
  
  db.query(sql, [
    date, class_id, section_id, session_id, session_type || 'morning', school_id,
    class_id, section_id, session_id, school_id
  ], (err, result) => {
    if (err) {
      console.error('❌ Error:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    const stats = {
      total: result.length,
      present: result.filter(r => r.attendance_status === 'present').length,
      absent: result.filter(r => r.attendance_status === 'absent').length,
      late: result.filter(r => r.attendance_status === 'late').length,
      half_day: result.filter(r => r.attendance_status === 'half-day').length,
      not_marked: result.filter(r => !r.attendance_status).length
    };
    
    res.json({ 
      success: true, 
      data: result, 
      stats 
    });
  });
});

// 2. MONTH WISE ATTENDANCE REPORT
app.get('/erp/attendance-report-month', (req, res) => {
  const { class_id, section_id, session_id, month, year, session_type } = req.query;
  
  if (!class_id || !section_id || !session_id || !month || !year) {
    return res.status(400).json({ success: false, message: 'Missing required parameters' });
  }
  
  const sql = `
    SELECT 
      sr.student_id,
      sr.student_name,
      sr.father_name,
      sd.class_roll_number,
      COUNT(CASE WHEN a.attendance_status = 'present' THEN 1 END) as present,
      COUNT(CASE WHEN a.attendance_status = 'absent' THEN 1 END) as absent,
      COUNT(CASE WHEN a.attendance_status = 'late' THEN 1 END) as late,
      COUNT(CASE WHEN a.attendance_status = 'half-day' THEN 1 END) as half_day,
      COUNT(a.id) as total_marked,
      ROUND((COUNT(CASE WHEN a.attendance_status = 'present' THEN 1 END) / NULLIF(COUNT(a.id), 0)) * 100, 2) as percentage
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id
    LEFT JOIN student_attendance a ON sr.student_id = a.student_id 
      AND MONTH(a.date) = ?
      AND YEAR(a.date) = ?
      AND a.class_id = ?
      AND a.section_id = ?
      AND a.session_id = ?
      AND a.session_type = ?
    WHERE sd.class_id = ? 
      AND sd.section_id = ? 
      AND sd.session_id = ?
      AND sr.status = 'Active'
    GROUP BY sr.student_id, sr.student_name, sr.father_name, sd.class_roll_number
    ORDER BY sd.class_roll_number ASC
  `;
  
  db.query(sql, [
    month, year, class_id, section_id, session_id, session_type || 'morning',
    class_id, section_id, session_id
  ], (err, result) => {
    if (err) {
      console.error('Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    const stats = {
      total_students: result.length,
      total_present: result.reduce((sum, s) => sum + (s.present || 0), 0),
      total_absent: result.reduce((sum, s) => sum + (s.absent || 0), 0),
      total_late: result.reduce((sum, s) => sum + (s.late || 0), 0),
      total_half_day: result.reduce((sum, s) => sum + (s.half_day || 0), 0),
      avg_percentage: (result.reduce((sum, s) => sum + (s.percentage || 0), 0) / result.length).toFixed(2)
    };
    
    res.json({ success: true, data: result, stats });
  });
});

// 3. YEAR WISE ATTENDANCE REPORT
app.get('/erp/attendance-report-year', (req, res) => {
  const { class_id, section_id, session_id, year, session_type } = req.query;
  
  if (!class_id || !section_id || !session_id || !year) {
    return res.status(400).json({ success: false, message: 'Missing required parameters' });
  }
  
  const sql = `
    SELECT 
      sr.student_id,
      sr.student_name,
      sr.father_name,
      sd.class_roll_number,
      MONTH(a.date) as month,
      COUNT(CASE WHEN a.attendance_status = 'present' THEN 1 END) as present,
      COUNT(CASE WHEN a.attendance_status = 'absent' THEN 1 END) as absent,
      COUNT(CASE WHEN a.attendance_status = 'late' THEN 1 END) as late,
      COUNT(CASE WHEN a.attendance_status = 'half-day' THEN 1 END) as half_day,
      COUNT(a.id) as total_days
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id
    LEFT JOIN student_attendance a ON sr.student_id = a.student_id 
      AND YEAR(a.date) = ?
      AND a.class_id = ?
      AND a.section_id = ?
      AND a.session_id = ?
      AND a.session_type = ?
    WHERE sd.class_id = ? 
      AND sd.section_id = ? 
      AND sd.session_id = ?
      AND sr.status = 'Active'
    GROUP BY sr.student_id, sr.student_name, sr.father_name, sd.class_roll_number, MONTH(a.date)
    ORDER BY sd.class_roll_number ASC, month ASC
  `;
  
  db.query(sql, [
    year, class_id, section_id, session_id, session_type || 'morning',
    class_id, section_id, session_id
  ], (err, result) => {
    if (err) {
      console.error('Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    // Group by student
    const studentsMap = {};
    result.forEach(row => {
      if (!studentsMap[row.student_id]) {
        studentsMap[row.student_id] = {
          student_id: row.student_id,
          student_name: row.student_name,
          father_name: row.father_name,
          class_roll_number: row.class_roll_number,
          months: {}
        };
      }
      if (row.month) {
        studentsMap[row.student_id].months[row.month] = {
          present: row.present || 0,
          absent: row.absent || 0,
          late: row.late || 0,
          half_day: row.half_day || 0,
          total: row.total_days || 0
        };
      }
    });
    
    res.json({ success: true, data: Object.values(studentsMap) });
  });
});

// 4. GET AVAILABLE YEARS FOR DROPDOWN
app.get('/erp/attendance-years', (req, res) => {
  const sql = "SELECT DISTINCT YEAR(date) as year FROM student_attendance ORDER BY year DESC";
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// 5. GET AVAILABLE MONTHS FOR DROPDOWN
app.get('/erp/attendance-months', (req, res) => {
  const months = [
    { value: 1, name: 'January' }, { value: 2, name: 'February' }, { value: 3, name: 'March' },
    { value: 4, name: 'April' }, { value: 5, name: 'May' }, { value: 6, name: 'June' },
    { value: 7, name: 'July' }, { value: 8, name: 'August' }, { value: 9, name: 'September' },
    { value: 10, name: 'October' }, { value: 11, name: 'November' }, { value: 12, name: 'December' }
  ];
  res.json({ success: true, data: months });
});

// =============================================
// FEE STRUCTURE API - COMPLETE
// =============================================

// GET all fee structures
// =============================================
// FEE STRUCTURE API - COMPLETE WITH FEE PLAN IDS
// =============================================

// GET all fee structures with class name and plan name
// =============================================
// GET FEE STRUCTURE BY CLASS
// =============================================
// GET fee structure by class

// =============================================
// GET ALL FEE STRUCTURES (For list view)
// =============================================
// GET all fee structures with class name, filtered by school_id
// ✅ FIXED: GET fee structures with proper school_id filter
app.get('/erp/fee-structures', function (req, res) {
  const { school_id } = req.query;
  
  console.log('📊 API CALL - school_id:', school_id);
  
  if (!school_id) {
    console.log('⚠️ No school_id provided');
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      fs.*,
      cm.class_name,
      fn.fee_name
    FROM master_fee_structure fs
    LEFT JOIN class_master cm ON fs.class_id = cm.class_id
    LEFT JOIN master_fee_name fn ON fs.fee_name_id = fn.fee_name_id
    WHERE fs.school_id = ?
    ORDER BY fs.id DESC
  `;
  
  db.query(sql, [school_id], function (err, result) {
    if (err) {
      console.error('Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching fee structures',
        error: err.message
      });
    }
    
    console.log(`✅ Found records: ${result.length}`);
    res.json({
      success: true,
      data: result || []
    });
  });
});



// GET fee structure by class
// =============================================
// GET FEE STRUCTURE BY CLASS
// =============================================
// GET fee structure by class
// GET fee structure by class
app.get('/erp/fee-structures/by-class/:class_id', function (req, res) {
  const class_id = req.params.class_id;
  const { school_id } = req.query;

  console.log(`🔍 Fetching fee structure for class: ${class_id}, school: ${school_id}`);

  let sql = `
    SELECT 
      fs.*,
      fn.fee_name
    FROM master_fee_structure fs
    LEFT JOIN master_fee_name fn ON fs.fee_name_id = fn.fee_name_id
    WHERE fs.class_id = ? AND fs.status = 'Active'
  `;
  const params = [class_id];

  if (school_id) {
    sql += ` AND fs.school_id = ?`;
    params.push(school_id);
  }

  sql += ` ORDER BY fn.fee_name ASC`;

  db.query(sql, params, function (err, result) {
    if (err) {
      console.error('❌ Error fetching fee structure by class:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching fee structure',
        error: err.message
      });
    }

    res.json({
      success: true,
      data: result || []
    });
  });
});

// GET single fee structure
// GET single fee structure
app.get('/erp/fee-structures/:id', function (req, res) {
  const id = req.params.id;
  const sql = `
    SELECT 
      fs.*,
      cm.class_name,
      fn.fee_name
    FROM master_fee_structure fs
    LEFT JOIN class_master cm ON fs.class_id = cm.class_id
    LEFT JOIN master_fee_name fn ON fs.fee_name_id = fn.fee_name_id
    WHERE fs.id = ?
  `;
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error fetching fee structure',
        error: err.message
      });
    }
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Fee structure not found'
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});


// POST - Create new fee structure
// POST - Create new fee structure
// POST - Create new fee structure - FIXED
// server.js - ✅ FIXED FEE STRUCTURE CREATE ENDPOINT

// POST - Create new fee structure
app.post('/erp/fee-structures', async function (req, res) {
  const {
    school_id,
    class_id,
    fee_name_id,
    fee_plan_id,
    amount,
    description,
    status,
    created_by
  } = req.body;
  
  console.log('📝 Creating fee structure:', { school_id, class_id, fee_name_id, amount });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!class_id || !fee_name_id || !fee_plan_id || !amount) {
    return res.status(400).json({
      success: false,
      message: 'Class, Fee Name, Fee Plan and Amount are required'
    });
  }
  
  try {
    // Check duplicate
    const checkDuplicateSql = `
      SELECT id FROM master_fee_structure 
      WHERE class_id = ? AND fee_name_id = ? AND school_id = ? AND status = 'Active'
    `;
    
    const duplicateCheck = await new Promise((resolve, reject) => {
      db.query(checkDuplicateSql, [class_id, fee_name_id, school_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    if (duplicateCheck.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'This fee name is already added for this class',
        duplicate: true
      });
    }
    
    const fee_structure_id = await generateFeeStructureId(db);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_fee_structure
      (fee_structure_id, school_id, class_id, fee_name_id, fee_plan_id, 
       amount, description, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      fee_structure_id, school_id, class_id, fee_name_id, fee_plan_id,
      amount, description || '', status || 'Active', currentDateTime, created_by || 'admin'
    ], function (err, result) {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({
          success: false,
          message: 'Insert failed',
          error: err.message
        });
      }
      
      res.json({
        success: true,
        message: 'Fee structure added successfully',
        data: {
          id: result.insertId,
          fee_structure_id: fee_structure_id
        }
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// PUT - Update fee structure
app.put('/erp/fee-structures/:id', function (req, res) {
  const id = req.params.id;
  const {
    school_id,
    class_id,
    fee_name_id,
    fee_plan_id,
    amount,
    description,
    status,
    updated_by
  } = req.body;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_fee_structure
    SET
      class_id = ?,
      fee_name_id = ?,
      fee_plan_id = ?,
      amount = ?,
      description = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ? AND school_id = ?
  `;
  
  db.query(sql, [
    class_id, fee_name_id, fee_plan_id, amount, description,
    status || 'Active', updated_by || 'admin', currentDateTime,
    id, school_id
  ], function (err, result) {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({
        success: false,
        message: 'Update failed',
        error: err.message
      });
    }
    
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Fee structure not found or you do not have permission'
      });
    }
    
    res.json({
      success: true,
      message: 'Fee structure updated successfully'
    });
  });
});



// DELETE - Delete fee structure

// DELETE - Delete fee structure

app.delete('/erp/fee-structures/:id', function (req, res) {
  const id = req.params.id;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = "DELETE FROM master_fee_structure WHERE id = ? AND school_id = ?";
  
  db.query(sql, [id, school_id], function (err, result) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({
        success: false,
        message: 'Delete failed',
        error: err.message
      });
    }
    
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Fee structure not found or you do not have permission'
      });
    }
    
    res.json({
      success: true,
      message: 'Fee structure deleted successfully'
    });
  });
});


console.log('✅ Fee Structure Master APIs loaded successfully');


// GET fee structure summary with counts
// GET fee structure summary with counts (optional)
app.get('/erp/fee-structures-summary', function (req, res) {
  const { school_id } = req.query;
  const sql = `
    SELECT 
      COUNT(*) as total_fee_structures,
      SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_fee_structures,
      SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) as inactive_fee_structures,
      COUNT(DISTINCT class_id) as total_classes
    FROM master_fee_structure
    WHERE school_id = ?
  `;

  db.query(sql, [school_id], function (err, result) {
    if (err) {
      console.error('Error fetching fee structure summary:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching summary',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result[0] || { total_fee_structures: 0, active_fee_structures: 0, inactive_fee_structures: 0, total_classes: 0 }
    });
  });
});

console.log('✅ Fee Structure Master APIs loaded successfully');


// =============================================
// FEE COLLECTION API ENDPOINTS
// =============================================

// GET payment methods
app.get('/erp/payment-methods', (req, res) => {
  const sql = "SELECT * FROM payment_methods WHERE status = 'Active'";
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result });
  });
});

// GET student payments history
app.get('/erp/student-payments/:student_id', (req, res) => {
  const { student_id } = req.params;
  const sql = "SELECT * FROM fee_payments WHERE student_id = ? ORDER BY payment_date DESC";
  db.query(sql, [student_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result });
  });
});

// GET student due details
app.get('/erp/student-due/:student_id', (req, res) => {
  const { student_id } = req.params;
  const sql = "SELECT * FROM fee_due WHERE student_id = ?";
  db.query(sql, [student_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result[0] });
  });
});

// POST - Collect fee payment
app.post('/erp/collect-fee', async (req, res) => {
  const {
    student_id, class_id, section_id, session_id, amount, paid_amount,
    payment_method, transaction_id, fee_structure_id, fee_name,
    fee_plan_id, month, year, remarks, created_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const payment_id = await generateMasterId(db, 'fee_payments', 'PAY', 'payment_id');
  const receipt_number = `RCP${Date.now()}`;
  
  try {
    // Insert into fee_payments
    const paymentSql = `
      INSERT INTO fee_payments 
      (payment_id, student_id, class_id, section_id, session_id, amount, paid_amount,
       payment_date, payment_method, receipt_number, transaction_id, fee_structure_id,
       fee_name, fee_plan_id, month, year, remarks, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    await new Promise((resolve, reject) => {
      db.query(paymentSql, [
        payment_id, student_id, class_id, section_id, session_id, amount, paid_amount,
        currentDateTime, payment_method, receipt_number, transaction_id || null,
        fee_structure_id, fee_name, fee_plan_id, month, year, remarks || null,
        'Active', currentDateTime, created_by
      ], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    
    // Update or insert into fee_due
    const checkDueSql = "SELECT * FROM fee_due WHERE student_id = ?";
    const existingDue = await new Promise((resolve, reject) => {
      db.query(checkDueSql, [student_id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });
    
    if (existingDue) {
      const newPaidFee = parseFloat(existingDue.paid_fee) + parseFloat(paid_amount);
      const newDueFee = parseFloat(existingDue.total_fee) - newPaidFee;
      await new Promise((resolve, reject) => {
        db.query(
          "UPDATE fee_due SET paid_fee = ?, due_fee = ?, last_payment_date = ?, updated_at = ? WHERE student_id = ?",
          [newPaidFee, newDueFee, currentDateTime, currentDateTime, student_id],
          (err) => reject(err) || resolve()
        );
      });
    } else {
      const due_id = await generateMasterId(db, 'fee_due', 'DUE', 'due_id');
      await new Promise((resolve, reject) => {
        db.query(
          "INSERT INTO fee_due (due_id, student_id, class_id, section_id, session_id, total_fee, paid_fee, due_fee, last_payment_date, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [due_id, student_id, class_id, section_id, session_id, amount, paid_amount, amount - paid_amount, currentDateTime, 'Active', currentDateTime, created_by],
          (err) => reject(err) || resolve()
        );
      });
    }
    
    res.json({ success: true, message: 'Payment collected successfully', data: { receipt_number, payment_id } });
  } catch (error) {
    console.error('Error collecting payment:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});



// =========================
// ADD-ON FEE MASTER API
// =========================

// =========================
// ADD-ON FEE MASTER API (UPDATED WITH CLASS_ID)
// =========================

// GET all add-on fees (WITH CLASS NAME JOIN)
// GET all add-on fees with class name and fee name
app.get('/erp/add-on-fees', function (req, res) {
  const sql = `
    SELECT 
      af.*,
      cm.class_name,
      fn.fee_name
    FROM master_add_on_fee af
    LEFT JOIN class_master cm ON af.class_id = cm.class_id
    LEFT JOIN master_fee_name fn ON af.fee_name_id = fn.fee_name_id
    ORDER BY af.id DESC
  `;
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching add-on fees:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// GET add-on fees by class
// GET add-on fees by class
app.get('/erp/add-on-fees/by-class/:class_id', function (req, res) {
  const { class_id } = req.params;
  
  const sql = `
    SELECT 
      af.*,
      cm.class_name,
      fn.fee_name
    FROM master_add_on_fee af
    LEFT JOIN class_master cm ON af.class_id = cm.class_id
    LEFT JOIN master_fee_name fn ON af.fee_name_id = fn.fee_name_id
    WHERE af.class_id = ? AND af.status = 'Active'
    ORDER BY af.id DESC
  `;
  
  db.query(sql, [class_id], function (err, result) {
    if (err) {
      console.error('Error fetching add-on fees by class:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// GET single add-on fee by ID
app.get('/erp/add-on-fees/:id', function (req, res) {
  const { id } = req.params;
  
  const sql = `
    SELECT af.*, cm.class_name
    FROM master_add_on_fee af
    LEFT JOIN class_master cm ON af.class_id = cm.class_id
    WHERE af.id = ?
  `;
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      console.error('Error fetching add-on fee:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// POST - Create new add-on fee (WITH CLASS_ID)
// POST - Create new add-on fee (WITH fee_name_id)
app.post('/erp/add-on-fees', async function (req, res) {
  const {
    school_id,
    class_id,
    month,
    fee_name_id, // ✅ CHANGED: fee_name → fee_name_id
    amount,
    status,
    created_by
  } = req.body;
  
  // Validation
  if (!class_id) {
    return res.status(400).json({
      success: false,
      message: 'Class ID is required'
    });
  }
  if (!month) {
    return res.status(400).json({
      success: false,
      message: 'Month is required'
    });
  }
  if (!fee_name_id) { // ✅ CHANGED: fee_name → fee_name_id
    return res.status(400).json({
      success: false,
      message: 'Fee name is required'
    });
  }
  if (!amount) {
    return res.status(400).json({
      success: false,
      message: 'Amount is required'
    });
  }
  
  try {
    const add_on_fee_id = await generateMasterId(db, 'master_add_on_fee', 'AF', 'add_on_fee_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_add_on_fee
      (school_id, add_on_fee_id, class_id, month, fee_name_id, amount, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, add_on_fee_id, class_id, month, fee_name_id, amount, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err.message
          });
        }
        
        res.json({
          success: true,
          message: 'Add-on fee added successfully',
          data: {
            id: result.insertId,
            add_on_fee_id: add_on_fee_id,
            class_id: class_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// PUT - Update add-on fee (WITH CLASS_ID)
// PUT - Update add-on fee (WITH fee_name_id)
app.put('/erp/add-on-fees/:id', function (req, res) {
  const { id } = req.params;
  const {
    class_id,
    month,
    fee_name_id, // ✅ CHANGED: fee_name → fee_name_id
    amount,
    status,
    updated_by
  } = req.body;
  
  // Validation
  if (!class_id) {
    return res.status(400).json({
      success: false,
      message: 'Class ID is required'
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_add_on_fee
    SET
      class_id = ?,
      month = ?,
      fee_name_id = ?,
      amount = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [class_id, month, fee_name_id, amount, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err.message
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Add-on fee not found'
        });
      }
      
      res.json({
        success: true,
        message: 'Add-on fee updated successfully',
        data: {
          id: id,
          class_id: class_id
        }
      });
    }
  );
});

// DELETE - Delete add-on fee
app.delete('/erp/add-on-fees/:id', function (req, res) {
  const { id } = req.params;
  
  const sql = "DELETE FROM master_add_on_fee WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({
        success: false,
        message: 'Delete failed',
        error: err.message
      });
    }
    
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Add-on fee not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Add-on fee deleted successfully',
      data: result
    });
  });
});

// GET add-on fees by month
app.get('/erp/add-on-fees/by-month/:month', function (req, res) {
  const { month } = req.params;
  
  const sql = `
    SELECT af.*, cm.class_name
    FROM master_add_on_fee af
    LEFT JOIN class_master cm ON af.class_id = cm.class_id
    WHERE af.month = ? AND af.status = 'Active'
    ORDER BY af.id DESC
  `;
  
  db.query(sql, [month], function (err, result) {
    if (err) {
      console.error('Error fetching add-on fees by month:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

console.log('✅ Add-On Fee APIs loaded successfully with class_id support');


// =============================================
// MONTHLY PAYMENT API
// =============================================

// GET student payment by month
app.get('/erp/student-payment-by-month', (req, res) => {
  const { student_id, class_id, section_id, session_id, month } = req.query;
  
  const sql = `
    SELECT SUM(CAST(paid_amount AS DECIMAL(10,2))) as total_paid
    FROM fee_payments
    WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? 
    AND month = ? AND status = 'Active'
  `;
  
  db.query(sql, [student_id, class_id, section_id, session_id, month], (err, result) => {
    if (err) {
      console.error('Error fetching payment:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result[0] });
  });
});

// POST - Save monthly payment
app.post('/erp/save-monthly-payment', async (req, res) => {
  const { 
    student_id, class_id, section_id, session_id, month,
    fee_type, fee_name, amount, paid_amount, payment_date,
    payment_method, receipt_number, transaction_id, remarks,
    add_on_fee_id, created_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const year = new Date().getFullYear();
  
  if (!student_id || !class_id || !section_id || !session_id) {
    return res.status(400).json({ success: false, message: 'Missing required fields' });
  }
  
  try {
    const payment_id = await generateMasterId(db, 'fee_payments', 'PAY', 'payment_id');
    const receiptNumber = receipt_number || `RCPT${Date.now()}`;
    
    const sql = `
      INSERT INTO fee_payments 
      (payment_id, student_id, class_id, section_id, session_id, month, year,
       fee_type, fee_name, amount, paid_amount, payment_date, 
       payment_method, receipt_number, transaction_id, remarks, 
       add_on_fee_id, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      payment_id, student_id, class_id, section_id, session_id, month, year,
      fee_type || 'Monthly Fee', fee_name || 'Fee Payment', amount || paid_amount, paid_amount,
      payment_date || new Date().toISOString().split('T')[0],
      payment_method, receiptNumber, transaction_id || null, remarks || null,
      add_on_fee_id || null, 'Active', currentDateTime, created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      // Update fee_due table
      updateMonthlyFeeDue(student_id, class_id, section_id, session_id, month, currentDateTime);
      
      res.json({ 
        success: true, 
        message: 'Payment recorded successfully', 
        data: { id: result.insertId, payment_id, receipt_number: receiptNumber }
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Helper function to update monthly fee due
async function updateMonthlyFeeDue(student_id, class_id, section_id, session_id, month, currentDateTime) {
  // Get regular monthly fee
  const regularSql = "SELECT SUM(CAST(amount AS DECIMAL(10,2))) as total FROM master_fee_structure WHERE class_id = ? AND status = 'Active' AND fee_plan_id = 'FP0001'";
  
  db.query(regularSql, [class_id], (err, regularResult) => {
    const regularFee = parseFloat(regularResult[0]?.total || 0);
    
    // Get add-on fee for month
    const addOnSql = "SELECT SUM(CAST(amount AS DECIMAL(10,2))) as total FROM master_add_on_fee WHERE month = ? AND status = 'Active'";
    
    db.query(addOnSql, [month], (err, addOnResult) => {
      const addOnFee = parseFloat(addOnResult[0]?.total || 0);
      const totalFee = regularFee + addOnFee;
      
      // Get paid amount
      const paidSql = "SELECT SUM(CAST(paid_amount AS DECIMAL(10,2))) as paid FROM fee_payments WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? AND month = ? AND status = 'Active'";
      
      db.query(paidSql, [student_id, class_id, section_id, session_id, month], (err, paidResult) => {
        const paidAmount = parseFloat(paidResult[0]?.paid || 0);
        const dueAmount = totalFee - paidAmount;
        const status = dueAmount <= 0 ? 'Paid' : dueAmount === totalFee ? 'Not Paid' : 'Partial';
        
        const checkSql = "SELECT id FROM fee_due WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? AND month = ?";
        
        db.query(checkSql, [student_id, class_id, section_id, session_id, month], (err, checkResult) => {
          if (checkResult && checkResult.length > 0) {
            const updateSql = "UPDATE fee_due SET regular_fee = ?, add_on_fee = ?, total_fee = ?, paid_fee = ?, due_fee = ?, status = ?, updated_at = ? WHERE id = ?";
            db.query(updateSql, [regularFee, addOnFee, totalFee, paidAmount, dueAmount, status, currentDateTime, checkResult[0].id]);
          } else {
            const due_id = `DUE${Date.now()}`;
            const insertSql = "INSERT INTO fee_due (due_id, student_id, class_id, section_id, session_id, month, regular_fee, add_on_fee, total_fee, paid_fee, due_fee, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
            db.query(insertSql, [due_id, student_id, class_id, section_id, session_id, month, regularFee, addOnFee, totalFee, paidAmount, dueAmount, status, currentDateTime, 'admin']);
          }
        });
      });
    });
  });
}

// GET fee due report with month
// GET fee due report - FIXED
app.get('/erp/students-with-fee', (req, res) => {
    const { class_id, section_id, session_id, school_id } = req.query;

    console.log('📊 Students with Fee Request:', { class_id, section_id, session_id, school_id });

    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }

    if (!class_id || !section_id || !session_id) {
        return res.status(400).json({
            success: false,
            message: 'Class, Section and Session are required'
        });
    }

    // ✅ FIXED: Use INNER JOIN for main tables
    const sql = `
        SELECT 
            sr.student_id,
            sr.student_name,
            sr.joining_date,
            sr.admission_No,
            sr.registration_id,
            sr.mobile_number,
            sr.email,
            sr.address,
            spd.father_name,
            spd.mother_name,
            spd.guardian_name,
            spd.parent_mobile_number,
            sd.class_roll_number,
            sd.class_id,
            sd.section_id,
            sd.session_id,
            sd.transport_required,
            sd.distance_range,
            sd.transport_type_id,
            sd.hostel_required,
            cm.class_name,
            sm.section_name,
            sess.session_name
        FROM student_registration sr
        INNER JOIN student_details sd ON sr.student_id = sd.student_id AND sr.school_id = sd.school_id
        LEFT JOIN student_parent_details spd ON sr.student_id = spd.student_id AND sr.school_id = spd.school_id
        LEFT JOIN class_master cm ON sd.class_id = cm.class_id
        LEFT JOIN section_master sm ON sd.section_id = sm.section_id
        LEFT JOIN master_session sess ON sd.session_id = sess.session_id
        WHERE sr.school_id = ? 
            AND sd.class_id = ? 
            AND sd.section_id = ? 
            AND sd.session_id = ?
            AND sr.status = 'Active'
            AND sd.status = 'Active'
        ORDER BY sd.class_roll_number ASC
    `;

    db.query(sql, [school_id, class_id, section_id, session_id], (err, result) => {
        if (err) {
            console.error('❌ Error fetching students:', err);
            return res.status(500).json({ 
                success: false, 
                message: 'Error fetching students',
                error: err.message 
            });
        }
        
        console.log(`✅ Found ${result.length} students for school ${school_id}`);
        res.json({ 
            success: true, 
            data: result 
        });
    });
});

// =============================================
// CLASS FEE STRUCTURE API (For Fee Collection)
// =============================================

// GET fee structure for a class
// GET fee structure for a class - FIXED
app.get('/erp/class-fee-structure', (req, res) => {
  const { class_id } = req.query;

  const sql = `
    SELECT 
      fs.*,
      fn.fee_name,
      fp.fee_name as plan_name
    FROM master_fee_structure fs
    LEFT JOIN master_fee_name fn ON fs.fee_name_id = fn.fee_name_id
    LEFT JOIN master_fee_plans fp ON fs.fee_plan_id = fp.fee_plan_id
    WHERE fs.class_id = ? AND fs.status = 'Active'
    ORDER BY fn.fee_name
  `;

  db.query(sql, [class_id], (err, result) => {
    if (err) {
      console.error('Error fetching fee structure:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// =============================================
// ✅ GET STUDENT ALL MONTHS FEE DATA
// =============================================
app.get('/erp/student-all-months-fee/:student_id', (req, res) => {
  const { student_id } = req.params;
  const { class_id, section_id, session_id } = req.query;

  // Get joining date
  const studentSql = "SELECT joining_date FROM student_registration WHERE student_id = ?";
  
  db.query(studentSql, [student_id], (err, studentResult) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    
    const joiningDate = studentResult[0]?.joining_date || new Date().toISOString().split('T')[0];
    const joiningMonth = new Date(joiningDate).getMonth();
    const currentMonth = new Date().getMonth();
    
    const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    const months = [];
    for (let m = joiningMonth; m <= currentMonth; m++) {
      months.push(monthNames[m]);
    }

    const allMonthsData = [];
    let totalAmount = 0;
    let totalPaid = 0;

    // Process each month
    months.forEach(month => {
      // Get regular fees
      const regularSql = `
        SELECT fs.fee_structure_id, fs.fee_name_id, fn.fee_name, fs.amount
        FROM master_fee_structure fs
        LEFT JOIN master_fee_name fn ON fs.fee_name_id = fn.fee_name_id
        WHERE fs.class_id = ? AND fs.status = 'Active'
      `;
      
      db.query(regularSql, [class_id], (err, regularFees) => {
        if (err) return;
        
        // Get add-on fees for this month
        const addOnSql = `
          SELECT af.add_on_fee_id, af.fee_name_id, fn.fee_name, af.amount
          FROM master_add_on_fee af
          LEFT JOIN master_fee_name fn ON af.fee_name_id = fn.fee_name_id
          WHERE af.class_id = ? AND af.month = ? AND af.status = 'Active'
        `;
        
        db.query(addOnSql, [class_id, month], (err, addOnFees) => {
          if (err) return;
          
          // Get paid amounts
          const paidSql = `
            SELECT fee_name_id, fee_type, SUM(CAST(paid_amount AS DECIMAL(10,2))) as total_paid
            FROM fee_payments
            WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? AND month = ?
            GROUP BY fee_name_id, fee_type
          `;
          
          db.query(paidSql, [student_id, class_id, section_id, session_id, month], (err, paidResults) => {
            if (err) return;
            
            const paidMap = {};
            paidResults.forEach(p => {
              paidMap[`${p.fee_type}|${p.fee_name_id}`] = parseFloat(p.total_paid) || 0;
            });
            
            const fees = [];
            let monthTotal = 0;
            let monthPaid = 0;
            
            regularFees.forEach(fee => {
              const paidAmount = paidMap[`regular|${fee.fee_name_id}`] || 0;
              const amount = parseFloat(fee.amount) || 0;
              fees.push({
                fee_name: fee.fee_name,
                fee_type: 'regular',
                amount: amount,
                paid_amount: paidAmount,
                due_amount: amount - paidAmount,
                is_paid: paidAmount >= amount
              });
              monthTotal += amount;
              monthPaid += paidAmount;
            });
            
            addOnFees.forEach(fee => {
              const paidAmount = paidMap[`add_on|${fee.fee_name_id}`] || 0;
              const amount = parseFloat(fee.amount) || 0;
              fees.push({
                fee_name: fee.fee_name,
                fee_type: 'add_on',
                amount: amount,
                paid_amount: paidAmount,
                due_amount: amount - paidAmount,
                is_paid: paidAmount >= amount
              });
              monthTotal += amount;
              monthPaid += paidAmount;
            });
            
            allMonthsData.push({
              month: month,
              fees: fees,
              summary: {
                total_amount: monthTotal,
                total_paid: monthPaid,
                total_due: monthTotal - monthPaid,
                payment_status: monthTotal - monthPaid <= 0 ? 'Paid' : monthPaid > 0 ? 'Partial' : 'Not Paid'
              }
            });
            
            totalAmount += monthTotal;
            totalPaid += monthPaid;
            
            // If all months processed, send response
            if (allMonthsData.length === months.length) {
              res.json({
                success: true,
                data: {
                  student_id: student_id,
                  all_months: allMonthsData,
                  summary: {
                    total_amount: totalAmount,
                    total_paid: totalPaid,
                    total_due: totalAmount - totalPaid,
                    payment_status: totalAmount - totalPaid <= 0 ? 'Paid' : totalPaid > 0 ? 'Partial' : 'Not Paid'
                  }
                }
              });
            }
          });
        });
      });
    });
  });
});

// =============================================
// ✅ GET STUDENT FULL PAYMENT HISTORY
// =============================================
app.get('/erp/student-full-payment-history/:student_id', (req, res) => {
  const { student_id } = req.params;
  const { class_id, section_id, session_id } = req.query;
  
  const sql = `
    SELECT * FROM fee_payments
    WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ?
    AND status = 'Active'
    ORDER BY payment_date ASC
  `;
  
  db.query(sql, [student_id, class_id, section_id, session_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// =============================================
// ✅ GET STUDENT PAYMENT SUMMARY
// =============================================
app.get('/erp/student-payment-summary/:student_id', (req, res) => {
  const { student_id } = req.params;
  const { class_id, section_id, session_id } = req.query;
  
  const sql = `
    SELECT 
      COUNT(DISTINCT CONCAT(month, year)) as total_months,
      COUNT(*) as total_payments,
      SUM(CAST(paid_amount AS DECIMAL(10,2))) as total_amount
    FROM fee_payments
    WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ?
    AND status = 'Active'
  `;
  
  db.query(sql, [student_id, class_id, section_id, session_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result[0] || { total_months: 0, total_payments: 0, total_amount: 0 } });
  });
});



// =============================================
// STUDENT FEE SUMMARY API (For Fee Collection)
// =============================================

// GET student fee summary (Regular + Add-On)
app.get('/erp/student-fee-summary/:student_id', (req, res) => {
  const { student_id } = req.params;
  const { class_id, section_id, session_id, month } = req.query;
  
  // 1. Get regular monthly fee from fee_structure
  const regularFeeSql = `
    SELECT SUM(CAST(amount AS DECIMAL(10,2))) as total
    FROM master_fee_structure 
    WHERE class_id = ? AND status = 'Active' AND fee_plan_id = 'FP0001'
  `;
  
  db.query(regularFeeSql, [class_id], (err, regularResult) => {
    if (err) {
      console.error('Error fetching regular fee:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    const regularFee = parseFloat(regularResult[0]?.total || 0);
    
    // 2. Get add-on fee for the month
    let addOnFeeSql = "SELECT SUM(CAST(amount AS DECIMAL(10,2))) as total FROM master_add_on_fee WHERE status = 'Active'";
    const addOnParams = [];
    
    if (month) {
      addOnFeeSql += " AND month = ?";
      addOnParams.push(month);
    }
    
    db.query(addOnFeeSql, addOnParams, (err, addOnResult) => {
      if (err) {
        console.error('Error fetching add-on fee:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      const addOnFee = parseFloat(addOnResult[0]?.total || 0);
      const totalFee = regularFee + addOnFee;
      
      // 3. Get paid amount for this month
      const paidSql = `
        SELECT SUM(CAST(paid_amount AS DECIMAL(10,2))) as total_paid
        FROM fee_payments
        WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ?
        AND month = ? AND status = 'Active'
      `;
      
      db.query(paidSql, [student_id, class_id, section_id, session_id, month], (err, paidResult) => {
        if (err) {
          console.error('Error fetching paid amount:', err);
          return res.status(500).json({ success: false, error: err.message });
        }
        
        const paidAmount = parseFloat(paidResult[0]?.total_paid || 0);
        const dueAmount = totalFee - paidAmount;
        
        // Get add_on_fee_id for this month
        const addOnIdSql = "SELECT add_on_fee_id FROM master_add_on_fee WHERE month = ? AND status = 'Active' LIMIT 1";
        db.query(addOnIdSql, [month], (err, addOnIdResult) => {
          res.json({
            success: true,
            data: {
              student_id,
              regular_monthly_fee: regularFee,
              add_on_fee: addOnFee,
              total_fee: totalFee,
              paid_fee: paidAmount,
              due_fee: dueAmount,
              payment_status: dueAmount <= 0 ? 'Paid' : dueAmount === totalFee ? 'Not Paid' : 'Partial',
              month: month,
              add_on_fee_id: addOnIdResult?.[0]?.add_on_fee_id || null
            }
          });
        });
      });
    });
  });
});

// =============================================
// STUDENT PAYMENT HISTORY API
// =============================================




// GET RECEIPT BY RECEIPT NUMBER (from fee_payments & school_registration)
// =============================================
app.get('/erp/receipt/:receipt_number', (req, res) => {
  const { receipt_number } = req.params;
  
  const sql = `
    SELECT 
      fp.*,
      sr.student_name,
      sr.father_name,
      sr.mother_name,
      sr.student_mobile,
      cm.class_name,
      sm.section_name,
      sess.session_name,
      sch.school_name,
      sch.address as school_address,
      sch.mobile as school_phone,
      sch.email as school_email,
      sch.school_logo_url as school_logo
    FROM fee_payments fp
    LEFT JOIN student_registration sr ON fp.student_id = sr.student_id
    LEFT JOIN class_master cm ON fp.class_id = cm.class_id
    LEFT JOIN section_master sm ON fp.section_id = sm.section_id
    LEFT JOIN master_session sess ON fp.session_id = sess.session_id
    LEFT JOIN school_registration sch ON sch.id = 1
    WHERE fp.receipt_number = ? AND fp.status = 'Active'
  `;
  
  db.query(sql, [receipt_number], (err, result) => {
    if (err) {
      console.error('Error fetching receipt:', err);
      return res.status(500).json({ 
        success: false, 
        message: 'Database error', 
        error: err.message 
      });
    }
    
    if (!result || result.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Receipt not found' 
      });
    }
    
    res.json({ 
      success: true, 
      data: result[0] 
    });
  });
}); 



// =============================================
// NEW API 1: GET REGULAR FEES BY CLASS
// =============================================
app.get('/erp/regular-fees', (req, res) => {
  const { class_id } = req.query;
  
  let sql = `
    SELECT fs.*, fp.fee_name as plan_name
    FROM master_fee_structure fs
    LEFT JOIN master_fee_plans fp ON fs.fee_plan_id = fp.fee_plan_id
    WHERE fs.status = 'Active'
  `;
  
  if (class_id) {
    sql += ` AND fs.class_id = ?`;
    db.query(sql, [class_id], (err, result) => {
      if (err) return res.status(500).json({ success: false, error: err });
      res.json({ success: true, data: result });
    });
  } else {
    db.query(sql, (err, result) => {
      if (err) return res.status(500).json({ success: false, error: err });
      res.json({ success: true, data: result });
    });
  }
});

// =============================================
// NEW API 2: GET ADD-ON FEES BY MONTH
// =============================================
app.get('/erp/add-on-fees-by-month', (req, res) => {
  const { month } = req.query;
  
  let sql = "SELECT * FROM master_add_on_fee WHERE status = 'Active'";
  const params = [];
  
  if (month) {
    sql += " AND month = ?";
    params.push(month);
  }
  
  sql += " ORDER BY month";
  
  db.query(sql, params, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result });
  });
});


// server.js - Complete student-fee-breakdown API (FIXED - Add-on NOT included in total)

// ✅ FIXED: student-fee-breakdown - Advance carry forward
// server.js - ✅ FIXED: student-fee-breakdown with correct advance calculation



// =============================================
// SAVE BULK PAYMENT - COMPLETELY FIXED
// =============================================
// UPDATED API: STUDENT FEE BREAKDOWN (With fee_name_id)
// =============================================


// =============================================
// UPDATED API: SAVE BULK PAYMENT (With fee_name_id)


// server.js - ✅ FIXED save-bulk-payment ENDPOINT

// server.js - ✅ FIXED save-bulk-payment

// =============================================
// server.js - ✅ FIXED: save-bulk-payment with correct advance_applied

app.post('/erp/save-bulk-payment', async (req, res) => {
  const { 
    student_id, class_id, section_id, session_id, month, school_id,
    payment_date, payment_method, receipt_number,
    transaction_id, remarks, created_by,
    total_amount,
    discount_amount,
    advance_amount,
    late_fine_amount,
    net_amount
  } = req.body;

  console.log('📊 Save Bulk Payment Request:', { 
    student_id, class_id, section_id, session_id, month, school_id,
    total_amount, discount_amount, advance_amount, late_fine_amount, net_amount,
    payment_method
  });

  const currentDateTime = getCurrentDateTime();
  const year = new Date().getFullYear();
  const finalReceiptNumber = receipt_number || `RCPT${Date.now()}`;

  if (!student_id || !total_amount || total_amount <= 0 || !payment_method) {
    return res.status(400).json({ 
      success: false, 
      message: 'Student ID, valid amount and payment method are required' 
    });
  }

  try {
    const payment_id = await generateMasterId(db, 'fee_payments', 'PAY', 'payment_id');

    // ✅ GET TOTAL REGULAR FEE
    const totalFeeSql = `
      SELECT COALESCE(SUM(CAST(amount AS DECIMAL(10,2))), 0) as total 
      FROM master_fee_structure 
      WHERE class_id = ? AND status = 'Active'
    `;

    const feeResult = await new Promise((resolve, reject) => {
      db.query(totalFeeSql, [class_id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });

    const totalFee = parseFloat(feeResult?.total || 0);
    console.log('📊 Total Regular Fee:', totalFee);

    // ✅ GET PREVIOUS PAID AMOUNT FOR THIS MONTH
    const getPreviousPaidSql = `
      SELECT COALESCE(SUM(CAST(paid_amount AS DECIMAL(10,2))), 0) as total_paid
      FROM fee_payments 
      WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? AND month = ? AND status = 'Active'
    `;

    const previousPaidResult = await new Promise((resolve, reject) => {
      db.query(getPreviousPaidSql, [student_id, class_id, section_id, session_id, month], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });

    const previousPaid = parseFloat(previousPaidResult?.total_paid || 0);
    
    // ✅ CALCULATE VALUES
    const discount = parseFloat(discount_amount) || 0;
    const lateFine = parseFloat(late_fine_amount) || 0;
    const paidAmount = parseFloat(total_amount) || 0;
    
    // ✅ NET AMOUNT = PAID - DISCOUNT + LATE FINE
    const netAmountCalculated = paidAmount - discount + lateFine;
    
    // ✅ TOTAL PAID INCLUDING PREVIOUS
    const totalPaidSoFar = previousPaid + paidAmount;
    
    // ✅ CALCULATE ADVANCE - TOTAL PAID - TOTAL FEE
    let advanceCalculated = 0;
    if (totalPaidSoFar > totalFee) {
      advanceCalculated = totalPaidSoFar - totalFee;
    }
    
    // ✅ DUE AMOUNT
    const dueAmount = totalFee - totalPaidSoFar;
    const status = dueAmount <= 0 ? 'Paid' : totalPaidSoFar > 0 ? 'Partial' : 'Not Paid';

    console.log('📊 Fee Summary:');
    console.log('  Total Regular Fee:', totalFee);
    console.log('  Previous Paid:', previousPaid);
    console.log('  Current Paid:', paidAmount);
    console.log('  Total Paid:', totalPaidSoFar);
    console.log('  Discount:', discount);
    console.log('  Late Fine:', lateFine);
    console.log('  Advance Calculated:', advanceCalculated);
    console.log('  Due Amount:', dueAmount);
    console.log('  Status:', status);

    // ✅ INSERT INTO fee_payments
    const insertSql = `
      INSERT INTO fee_payments 
      (payment_id, student_id, class_id, section_id, session_id, school_id, month, year,
       paid_amount, discount_amount, advance_amount, late_fine_amount, net_amount,
       payment_date, payment_method, receipt_number, 
       transaction_id, remarks, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    await new Promise((resolve, reject) => {
      db.query(insertSql, [
        payment_id, 
        student_id, 
        class_id || null, 
        section_id || null, 
        session_id || null, 
        school_id || null,
        month || null, 
        year,
        paidAmount,
        discount,
        advanceCalculated,  // ✅ YAHAN SAVE HOGA
        lateFine,
        netAmountCalculated,
        payment_date || currentDateTime.split(' ')[0], 
        payment_method,
        finalReceiptNumber, 
        transaction_id || null, 
        remarks || null,
        'Active', 
        currentDateTime, 
        created_by || 'admin'
      ], (err) => {
        if (err) {
          console.error('❌ Insert error:', err);
          reject(err);
        } else {
          console.log('✅ Payment inserted with advance:', advanceCalculated);
          resolve();
        }
      });
    });

    // ✅ UPDATE fee_due - advance_applied ko 0 set karo (advance next month apply hoga)
    const checkDueSql = `
      SELECT id FROM fee_due 
      WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? AND month = ?
    `;

    const existingDue = await new Promise((resolve, reject) => {
      db.query(checkDueSql, [student_id, class_id, section_id, session_id, month], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });

    if (existingDue) {
      // ✅ UPDATE EXISTING fee_due - advance_applied = 0 (kyunki advance next month apply hoga)
      await new Promise((resolve, reject) => {
        db.query(
          `UPDATE fee_due 
           SET total_fee = ?, paid_fee = ?, due_fee = ?, status = ?, 
               discount_applied = ?, advance_applied = ?, late_fine_applied = ?,
               updated_at = ?, updated_by = ?
           WHERE id = ?`,
          [totalFee, totalPaidSoFar, dueAmount, status, 
           discount, 0, // ✅ advance_applied = 0 (next month apply hoga)
           lateFine,
           currentDateTime, created_by || 'admin', existingDue.id],
          (err) => {
            if (err) {
              console.error('❌ Update fee_due error:', err);
              reject(err);
            } else {
              console.log('✅ fee_due updated successfully with advance_applied: 0');
              resolve();
            }
          }
        );
      });
    } else {
      const due_id = `DUE${Date.now()}`;
      await new Promise((resolve, reject) => {
        db.query(
          `INSERT INTO fee_due 
          (due_id, student_id, class_id, section_id, session_id, month, year, school_id,
           total_fee, paid_fee, due_fee, status, 
           discount_applied, advance_applied, late_fine_applied,
           created_at, created_by) 
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            due_id, 
            student_id, 
            class_id, 
            section_id, 
            session_id, 
            month || null, 
            year,
            school_id || null,
            totalFee, 
            totalPaidSoFar, 
            dueAmount, 
            status,
            discount,
            0, // ✅ advance_applied = 0
            lateFine,
            currentDateTime, 
            created_by || 'admin'
          ],
          (err) => {
            if (err) {
              console.error('❌ Insert fee_due error:', err);
              reject(err);
            } else {
              console.log('✅ fee_due inserted successfully with advance_applied: 0');
              resolve();
            }
          }
        );
      });
    }

    res.json({ 
      success: true, 
      message: 'Payment recorded successfully', 
      data: { 
        receipt_number: finalReceiptNumber,
        payment_id: payment_id,
        total_paid: totalPaidSoFar,
        total_fee: totalFee,
        due_amount: dueAmount,
        discount: discount,
        advance: advanceCalculated,
        late_fine: lateFine,
        net_amount: netAmountCalculated,
        payment_status: status
      }
    });

  } catch (error) {
    console.error('❌ Error saving payment:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to record payment',
      error: error.message 
    });
  }
});

// server.js - ✅ COMPLETE FIXED: student-fee-breakdown

// =============================================
// STUDENT FEE BREAKDOWN - WITH HOSTEL FEE SUPPORT
// ✅ Transport Fee + Hostel Fee both included
// =============================================
app.get('/erp/student-fee-breakdown/:student_id', (req, res) => {
    const { student_id } = req.params;
    const { class_id, section_id, session_id, month, school_id } = req.query;

    console.log('📊 Fee Breakdown Request:', { student_id, class_id, section_id, session_id, month, school_id });

    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }

    // ✅ Step 1: Get student details
    const studentSql = `
        SELECT 
            sr.joining_date,
            sd.transport_required,
            sd.distance_range,
            sd.transport_type_id,
            sd.hostel_required,
            sd.hostel_id,
            sd.hostel_room_no
        FROM student_registration sr
        INNER JOIN student_details sd ON sr.student_id = sd.student_id AND sr.school_id = sd.school_id
        WHERE sr.student_id = ? AND sr.school_id = ?
    `;

    db.query(studentSql, [student_id, school_id], (err, studentResult) => {
        if (err) {
            console.error('❌ Error:', err);
            return res.status(500).json({ success: false, error: err.message });
        }

        if (studentResult.length === 0) {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        const student = studentResult[0];
        const joiningDate = student.joining_date;
        const transportRequired = student.transport_required === 'Yes';
        const distanceRange = student.distance_range || '';
        const hostelRequired = student.hostel_required === 'Yes';
        const hostelId = student.hostel_id || '';

        const allMonths = ['January','February','March','April','May','June','July','August','September','October','November','December'];
        const joinMonthIndex = joiningDate ? allMonths.indexOf(new Date(joiningDate).toLocaleString('default', { month: 'long' })) : 0;
        const requestedMonthIndex = allMonths.indexOf(month);
        const currentMonthIndex = new Date().getMonth();

        if (joinMonthIndex > requestedMonthIndex) {
            return res.json({
                success: true,
                data: {
                    student_id: student_id,
                    fees: [],
                    summary: {
                        total_amount: 0,
                        total_paid: 0,
                        total_due: 0,
                        previous_due: 0,
                        total_advance: 0,
                        total_discount: 0,
                        total_late_fine: 0,
                        transport_fee: 0,
                        hostel_fee: 0,
                        payment_status: 'Not Applicable',
                        due_breakdown: []
                    }
                }
            });
        }

        // ✅ Step 2: Get regular fees
        const feeSql = `
            SELECT 
                fs.fee_structure_id,
                fs.fee_name_id,
                fn.fee_name,
                fs.amount,
                fs.fee_plan_id,
                fp.fee_name as plan_name
            FROM master_fee_structure fs
            INNER JOIN master_fee_name fn ON fs.fee_name_id = fn.fee_name_id
            LEFT JOIN master_fee_plans fp ON fs.fee_plan_id = fp.fee_plan_id
            WHERE fs.class_id = ? AND fs.school_id = ? AND fs.status = 'Active'
            ORDER BY fn.fee_name
        `;

        db.query(feeSql, [class_id, school_id], (err, feeResult) => {
            if (err) {
                console.error('❌ Error:', err);
                return res.status(500).json({ success: false, error: err.message });
            }

            let allFees = [];
            let monthlyFee = 0;

            feeResult.forEach(fee => {
                const amount = parseFloat(fee.amount) || 0;
                allFees.push({
                    fee_structure_id: fee.fee_structure_id,
                    fee_name_id: fee.fee_name_id,
                    fee_name: fee.fee_name,
                    fee_type: 'regular',
                    amount: amount,
                    paid_amount: 0,
                    due_amount: amount,
                    is_paid: false,
                    plan_name: fee.plan_name
                });
                monthlyFee += amount;
            });

            // ✅ Step 3: Get add-on fees
            const addOnSql = `
                SELECT 
                    af.add_on_fee_id,
                    af.fee_name_id,
                    fn.fee_name,
                    af.amount
                FROM master_add_on_fee af
                INNER JOIN master_fee_name fn ON af.fee_name_id = fn.fee_name_id
                WHERE af.class_id = ? AND af.month = ? AND af.school_id = ? AND af.status = 'Active'
            `;

            db.query(addOnSql, [class_id, month, school_id], (err, addOnResult) => {
                if (err) {
                    console.error('Error fetching add-on fees:', err);
                }

                let addOnTotal = 0;
                if (addOnResult && addOnResult.length > 0) {
                    addOnResult.forEach(fee => {
                        const amount = parseFloat(fee.amount) || 0;
                        allFees.push({
                            add_on_fee_id: fee.add_on_fee_id,
                            fee_name_id: fee.fee_name_id,
                            fee_name: fee.fee_name,
                            fee_type: 'add_on',
                            amount: amount,
                            paid_amount: 0,
                            due_amount: amount,
                            is_paid: false
                        });
                        addOnTotal += amount;
                    });
                }

                // ✅ Step 4: Get transport fee (if applicable)
                let transportFeeAmount = 0;

                const proceedAfterTransport = () => {
                    // ✅ Step 5: Get hostel fee (if applicable) - INNER JOIN with master_hostels
                    let hostelFeeAmount = 0;

                    const proceedAfterHostel = () => {
                        // ✅ Step 6: Calculate totals & get payments
                        const totalMonthlyFee = monthlyFee + addOnTotal + transportFeeAmount + hostelFeeAmount;

                        const allPaymentsSql = `
                            SELECT 
                                month,
                                COALESCE(SUM(paid_amount), 0) as paid_amount,
                                COALESCE(SUM(discount_amount), 0) as discount_amount,
                                COALESCE(SUM(late_fine_amount), 0) as late_fine_amount,
                                COALESCE(SUM(advance_amount), 0) as advance_amount
                            FROM fee_payments
                            WHERE student_id = ? 
                                AND class_id = ? 
                                AND section_id = ? 
                                AND session_id = ? 
                                AND school_id = ?
                                AND status = 'Active'
                            GROUP BY month
                        `;

                        db.query(allPaymentsSql, [student_id, class_id, section_id, session_id, school_id], (err, allPayments) => {
                            if (err) {
                                console.error('❌ Error:', err);
                                return res.status(500).json({ success: false, error: err.message });
                            }

                            let totalPaidAllMonths = 0;
                            let totalDiscountAllMonths = 0;
                            let totalLateFineAllMonths = 0;
                            let totalAdvanceFromDB = 0;
                            let previousDueTotal = 0;
                            let dueBreakdown = [];

                            allPayments.forEach(p => {
                                totalPaidAllMonths += parseFloat(p.paid_amount) || 0;
                                totalDiscountAllMonths += parseFloat(p.discount_amount) || 0;
                                totalLateFineAllMonths += parseFloat(p.late_fine_amount) || 0;
                                totalAdvanceFromDB += parseFloat(p.advance_amount) || 0;
                            });

                            for (let m = joinMonthIndex; m < requestedMonthIndex; m++) {
                                const monthName = allMonths[m];
                                const payment = allPayments.find(p => p.month === monthName);
                                
                                let monthPaid = 0;
                                let monthDiscount = 0;
                                let monthLateFine = 0;
                                
                                if (payment) {
                                    monthPaid = parseFloat(payment.paid_amount) || 0;
                                    monthDiscount = parseFloat(payment.discount_amount) || 0;
                                    monthLateFine = parseFloat(payment.late_fine_amount) || 0;
                                }

                                const monthNetPayable = totalMonthlyFee - monthDiscount + monthLateFine;
                                const monthDue = monthNetPayable - monthPaid;

                                if (monthDue > 0) {
                                    previousDueTotal += monthDue;
                                    dueBreakdown.push({
                                        month: monthName,
                                        amount: monthDue
                                    });
                                }
                            }

                            const currentMonthPayment = allPayments.find(p => p.month === month);
                            let totalPaidCurrentMonth = 0;
                            let totalDiscountCurrentMonth = 0;
                            let totalLateFineCurrentMonth = 0;
                            
                            if (currentMonthPayment) {
                                totalPaidCurrentMonth = parseFloat(currentMonthPayment.paid_amount) || 0;
                                totalDiscountCurrentMonth = parseFloat(currentMonthPayment.discount_amount) || 0;
                                totalLateFineCurrentMonth = parseFloat(currentMonthPayment.late_fine_amount) || 0;
                            }

                            let finalAdvance = 0;
                            const totalMonths = requestedMonthIndex - joinMonthIndex + 1;
                            const totalFeeAllMonths = totalMonthlyFee * totalMonths;
                            
                            if (totalAdvanceFromDB > 0) {
                                finalAdvance = totalAdvanceFromDB;
                            }
                            
                            if (totalPaidAllMonths > totalFeeAllMonths) {
                                finalAdvance = totalPaidAllMonths - totalFeeAllMonths;
                            }

                            let totalDue = 0;
                            const currentMonthNetPayable = totalMonthlyFee - totalDiscountCurrentMonth + totalLateFineCurrentMonth;
                            const currentMonthDue = currentMonthNetPayable - totalPaidCurrentMonth;
                            
                            if (currentMonthDue > 0) {
                                totalDue = currentMonthDue;
                            }
                            if (previousDueTotal > 0) {
                                totalDue = totalDue + previousDueTotal;
                            }
                            
                            if (finalAdvance > 0 && totalDue > 0) {
                                const advanceUsed = Math.min(finalAdvance, totalDue);
                                totalDue = totalDue - advanceUsed;
                                finalAdvance = finalAdvance - advanceUsed;
                            }
                            
                            if (totalDue < 0) totalDue = 0;

                            let paymentStatus = 'Not Paid';
                            if (requestedMonthIndex > currentMonthIndex) {
                                paymentStatus = 'Future Month';
                            } else if (totalDue <= 0 && totalPaidCurrentMonth > 0) {
                                paymentStatus = 'Paid';
                            } else if (totalPaidCurrentMonth > 0 && totalDue > 0) {
                                paymentStatus = 'Partial';
                            } else if (totalDue <= 0 && totalPaidCurrentMonth === 0) {
                                paymentStatus = 'Not Paid';
                            }

                            console.log('📊 Final Summary:');
                            console.log('  Regular Fee:', monthlyFee);
                            console.log('  Add-On Fee:', addOnTotal);
                            console.log('  Transport Fee:', transportFeeAmount);
                            console.log('  Hostel Fee:', hostelFeeAmount);
                            console.log('  Total Monthly Fee:', totalMonthlyFee);
                            console.log('  Total Paid:', totalPaidCurrentMonth);
                            console.log('  Previous Due:', previousDueTotal);
                            console.log('  Advance Available:', finalAdvance);
                            console.log('  Total Due:', totalDue);
                            console.log('  Status:', paymentStatus);

                            res.json({
                                success: true,
                                data: {
                                    student_id: student_id,
                                    class_id: class_id,
                                    section_id: section_id,
                                    session_id: session_id,
                                    month: month,
                                    joining_date: joiningDate,
                                    fees: allFees,
                                    summary: {
                                        total_amount: monthlyFee + addOnTotal,
                                        total_paid: totalPaidCurrentMonth,
                                        total_due: totalDue,
                                        previous_due: previousDueTotal,
                                        total_advance: finalAdvance,
                                        total_discount: totalDiscountCurrentMonth,
                                        total_late_fine: totalLateFineCurrentMonth,
                                        transport_fee: transportFeeAmount,
                                        hostel_fee: hostelFeeAmount,   // ✅ HOSTEL FEE INCLUDED
                                        payment_status: paymentStatus,
                                        due_breakdown: dueBreakdown
                                    }
                                }
                            });
                        });
                    };

                    // ✅ Fetch hostel fee if hostel required
                    if (hostelRequired && hostelId) {
                        const hostelSql = `
                            SELECT 
                                h.hostel_name,
                                h.hostel_fee
                            FROM master_hostels h
                            INNER JOIN student_details sd ON sd.hostel_id = h.hostel_id 
                                AND sd.school_id = h.school_id
                            WHERE h.hostel_id = ? 
                                AND h.school_id = ? 
                                AND h.status = 'Active'
                                AND sd.hostel_required = 'Yes'
                                AND sd.student_id = ?
                            LIMIT 1
                        `;

                        db.query(hostelSql, [hostelId, school_id, student_id], (err, hostelResult) => {
                            if (err) {
                                console.error('Error fetching hostel fee:', err);
                            } else if (hostelResult && hostelResult.length > 0) {
                                hostelFeeAmount = parseFloat(hostelResult[0].hostel_fee) || 0;
                                
                                if (hostelFeeAmount > 0) {
                                    allFees.push({
                                        fee_structure_id: 'hostel_fee',
                                        fee_name_id: 'hostel_fee',
                                        fee_name: `Hostel Fee (${hostelResult[0].hostel_name})`,
                                        fee_type: 'hostel',
                                        amount: hostelFeeAmount,
                                        paid_amount: 0,
                                        due_amount: hostelFeeAmount,
                                        is_paid: false,
                                        hostel_name: hostelResult[0].hostel_name
                                    });
                                    console.log('✅ Hostel fee added:', hostelFeeAmount);
                                }
                            }
                            proceedAfterHostel();
                        });
                    } else {
                        proceedAfterHostel();
                    }
                };

                // ✅ Fetch transport fee if transport required
                if (transportRequired && distanceRange) {
                    const transportSql = `
                        SELECT amount 
                        FROM transport_fee_master 
                        WHERE distance_range = ? AND school_id = ? AND status = 'Active'
                        LIMIT 1
                    `;

                    db.query(transportSql, [distanceRange, school_id], (err, transportResult) => {
                        if (err) {
                            console.error('Error fetching transport fee:', err);
                        } else if (transportResult && transportResult.length > 0) {
                            transportFeeAmount = parseFloat(transportResult[0].amount) || 0;
                            
                            if (transportFeeAmount > 0) {
                                allFees.push({
                                    fee_structure_id: 'transport_fee',
                                    fee_name_id: 'transport_fee',
                                    fee_name: `Transport Fee (${distanceRange})`,
                                    fee_type: 'transport',
                                    amount: transportFeeAmount,
                                    paid_amount: 0,
                                    due_amount: transportFeeAmount,
                                    is_paid: false,
                                    distance_range: distanceRange
                                });
                                console.log('✅ Transport fee added:', transportFeeAmount);
                            }
                        }
                        proceedAfterTransport();
                    });
                } else {
                    proceedAfterTransport();
                }
            });
        });
    });
});

// SAVE BULK PAYMENT V3 - FIXED
// =============================================
app.post('/erp/save-bulk-payment-v3', async (req, res) => {
  const { 
    student_id, class_id, section_id, session_id, month, school_id,
    payment_date, payment_method, receipt_number,
    transaction_id, remarks, created_by,
    total_amount, discount_amount, late_fine_amount,
    previous_due_paid, advance_used, new_advance, new_due
  } = req.body;

  console.log('📊 Save Payment V3:', { 
    student_id, month, total_amount, discount_amount, 
    late_fine_amount, previous_due_paid, advance_used, 
    new_advance, new_due 
  });

  const currentDateTime = getCurrentDateTime();
  const year = new Date().getFullYear();

  if (!student_id || !total_amount || total_amount <= 0) {
    return res.status(400).json({ success: false, message: 'Valid amount required' });
  }

  try {
    const payment_id = await generateMasterId(db, 'fee_payments', 'PAY', 'payment_id');

    // ✅ Get total fee for this month
    const feeSql = `
      SELECT COALESCE(SUM(CAST(amount AS DECIMAL(10,2))), 0) as total 
      FROM master_fee_structure 
      WHERE class_id = ? AND status = 'Active'
    `;
    const feeResult = await new Promise((resolve, reject) => {
      db.query(feeSql, [class_id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });
    const totalFee = parseFloat(feeResult?.total || 0);

    console.log('💰 Total Fee:', totalFee);

    // ✅ Get previous paid for this month
    const prevSql = `
      SELECT 
        COALESCE(SUM(paid_amount), 0) as paid,
        COALESCE(SUM(discount_amount), 0) as discount,
        COALESCE(SUM(late_fine_amount), 0) as late_fine
      FROM fee_payments
      WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? AND month = ? AND status = 'Active'
    `;
    const prevResult = await new Promise((resolve, reject) => {
      db.query(prevSql, [student_id, class_id, section_id, session_id, month], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });

    const prevPaid = parseFloat(prevResult?.paid || 0);
    const prevDiscount = parseFloat(prevResult?.discount || 0);
    const prevLateFine = parseFloat(prevResult?.late_fine || 0);

    const paidAmount = parseFloat(total_amount);
    const discount = parseFloat(discount_amount) || 0;
    const lateFine = parseFloat(late_fine_amount) || 0;

    const totalPaidSoFar = prevPaid + paidAmount;
    const totalDiscountSoFar = prevDiscount + discount;
    const totalLateFineSoFar = prevLateFine + lateFine;

    console.log('💰 Total Paid So Far:', totalPaidSoFar);

    // ✅ 🔥 CRITICAL: Get previous due from ALL previous months
    const prevDueSql = `
      SELECT 
        COALESCE(SUM(due_fee), 0) as previous_due,
        COALESCE(SUM(advance_applied), 0) as previous_advance
      FROM fee_due
      WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? AND month < ?
    `;
    const prevDueResult = await new Promise((resolve, reject) => {
      db.query(prevDueSql, [student_id, class_id, section_id, session_id, month], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });

    let previousDue = parseFloat(prevDueResult?.previous_due || 0);
    let previousAdvance = parseFloat(prevDueResult?.previous_advance || 0);

    console.log('📋 Previous Due:', previousDue);
    console.log('💎 Previous Advance:', previousAdvance);

    // ✅ Also check fee_payments for previous months pending due
    const prevPendingSql = `
      SELECT 
        month,
        COALESCE(SUM(paid_amount), 0) as paid,
        COALESCE(SUM(discount_amount), 0) as discount,
        COALESCE(SUM(late_fine_amount), 0) as late_fine
      FROM fee_payments
      WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? AND month < ? AND status = 'Active'
      GROUP BY month
    `;
    const prevPendingResult = await new Promise((resolve, reject) => {
      db.query(prevPendingSql, [student_id, class_id, section_id, session_id, month], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    let calculatedPreviousDue = 0;
    if (prevPendingResult && prevPendingResult.length > 0) {
      prevPendingResult.forEach(row => {
        const monthTotal = totalFee;
        const monthPaid = parseFloat(row.paid || 0);
        const monthDiscount = parseFloat(row.discount || 0);
        const monthLateFine = parseFloat(row.late_fine || 0);
        
        const monthNetPayable = monthTotal - monthDiscount + monthLateFine;
        const monthDue = monthNetPayable - monthPaid;
        
        if (monthDue > 0) {
          calculatedPreviousDue += monthDue;
        }
      });
    }

    // ✅ Final previous due
    const finalPreviousDue = Math.max(previousDue, calculatedPreviousDue);
    console.log('✅ Final Previous Due:', finalPreviousDue);

    // ✅ Calculate net payable
    const netPayable = totalFee - totalDiscountSoFar + totalLateFineSoFar + finalPreviousDue - previousAdvance;
    
    let finalAdvance = 0;
    let finalDue = 0;

    if (totalPaidSoFar > netPayable) {
      finalAdvance = totalPaidSoFar - netPayable;
    } else if (totalPaidSoFar < netPayable) {
      finalDue = netPayable - totalPaidSoFar;
    }

    console.log('📊 Final Calculation:');
    console.log('  Net Payable:', netPayable);
    console.log('  Final Due:', finalDue);
    console.log('  Final Advance:', finalAdvance);

    let status = 'Partial';
    if (finalDue <= 0 && finalAdvance === 0) status = 'Paid';
    else if (finalAdvance > 0) status = 'Advance';
    else if (totalPaidSoFar > 0) status = 'Partial';
    else status = 'Not Paid';

    // ✅ Insert payment
    const insertSql = `
      INSERT INTO fee_payments 
      (payment_id, student_id, class_id, section_id, session_id, school_id, month, year,
       paid_amount, discount_amount, advance_amount, late_fine_amount,
       advance_used, previous_due,
       payment_date, payment_method, receipt_number, transaction_id, remarks, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    await new Promise((resolve, reject) => {
      db.query(insertSql, [
        payment_id, student_id, class_id, section_id, session_id, school_id,
        month, year, paidAmount, discount, finalAdvance, lateFine,
        advance_used || 0, finalPreviousDue,
        payment_date, payment_method, receipt_number, transaction_id, remarks,
        status, currentDateTime, created_by || 'admin'
      ], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });

    // ✅ Update fee_due
    const checkDueSql = "SELECT id FROM fee_due WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? AND month = ?";
    const existingDue = await new Promise((resolve, reject) => {
      db.query(checkDueSql, [student_id, class_id, section_id, session_id, month], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });

    if (existingDue) {
      await new Promise((resolve, reject) => {
        db.query(
          `UPDATE fee_due SET total_fee = ?, paid_fee = ?, due_fee = ?, status = ?,
           discount_applied = ?, advance_applied = ?, late_fine_applied = ?,
           updated_at = ?, updated_by = ? WHERE id = ?`,
          [totalFee, totalPaidSoFar, finalDue, status, totalDiscountSoFar, finalAdvance, totalLateFineSoFar,
           currentDateTime, created_by || 'admin', existingDue.id],
          (err) => { if (err) reject(err); else resolve(); }
        );
      });
    } else {
      const due_id = `DUE${Date.now()}`;
      await new Promise((resolve, reject) => {
        db.query(
          `INSERT INTO fee_due (due_id, student_id, class_id, section_id, session_id, month, year, school_id,
            total_fee, paid_fee, due_fee, status, discount_applied, advance_applied, late_fine_applied,
            created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [due_id, student_id, class_id, section_id, session_id, month, year, school_id,
           totalFee, totalPaidSoFar, finalDue, status, totalDiscountSoFar, finalAdvance, totalLateFineSoFar,
           currentDateTime, created_by || 'admin'],
          (err) => { if (err) reject(err); else resolve(); }
        );
      });
    }

    res.json({
      success: true,
      message: 'Payment recorded successfully',
      data: {
        receipt_number,
        payment_id,
        total_paid: totalPaidSoFar,
        total_fee: totalFee,
        final_due: finalDue,
        final_advance: finalAdvance,
        discount: totalDiscountSoFar,
        late_fine: totalLateFineSoFar,
        payment_status: status,
        new_advance: finalAdvance,
        new_due: finalDue
      }
    });

  } catch (error) {
    console.error('❌ Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// =============================================
// FEE DUE REPORT - WITH PARTIAL STATUS
// =============================================
// =============================================
// FEE DUE REPORT - FIXED (No sr.father_name)
// =============================================
app.get('/erp/fee-due-report', (req, res) => {
  const { class_id, section_id, session_id, month, school_id } = req.query;

  console.log('📊 Fee Due Report Request:', { class_id, section_id, session_id, month, school_id });

  if (!class_id || !section_id || !session_id) {
    return res.status(400).json({
      success: false,
      message: 'Class, Section and Session are required'
    });
  }

  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }

  // ✅ FIXED: Removed sr.father_name - using spd.father_name instead
  const sql = `
    SELECT 
      sr.student_id,
      sr.student_name,
      sr.joining_date,
      sr.registration_id,
      sr.admission_No,
      spd.father_name,
      spd.mother_name,
      sd.class_roll_number,
      sd.transport_required,
      sd.distance_range,
      cm.class_name,
      sm.section_name,
      sess.session_name,
      COALESCE(
        (SELECT SUM(CAST(amount AS DECIMAL(10,2))) 
         FROM master_fee_structure 
         WHERE class_id = sd.class_id AND school_id = ? AND status = 'Active'), 0
      ) as regular_fee,
      COALESCE(
        (SELECT CAST(amount AS DECIMAL(10,2)) 
         FROM transport_fee_master 
         WHERE distance_range = sd.distance_range AND school_id = ? AND status = 'Active'), 0
      ) as transport_fee,
      COALESCE(
        (SELECT SUM(CAST(amount AS DECIMAL(10,2))) 
         FROM master_fee_structure 
         WHERE class_id = sd.class_id AND school_id = ? AND status = 'Active'), 0
      ) + COALESCE(
        (SELECT CAST(amount AS DECIMAL(10,2)) 
         FROM transport_fee_master 
         WHERE distance_range = sd.distance_range AND school_id = ? AND status = 'Active'), 0
      ) as total_fee,
      COALESCE(
        (SELECT SUM(CAST(paid_amount AS DECIMAL(10,2))) 
         FROM fee_payments 
         WHERE student_id = sr.student_id 
           AND class_id = sd.class_id 
           AND section_id = sd.section_id 
           AND session_id = sd.session_id 
           AND month = ?
           AND school_id = ?
           AND status = 'Active'), 0
      ) as paid_fee,
      COALESCE(
        (SELECT SUM(CAST(discount_amount AS DECIMAL(10,2))) 
         FROM fee_payments 
         WHERE student_id = sr.student_id 
           AND class_id = sd.class_id 
           AND section_id = sd.section_id 
           AND session_id = sd.session_id 
           AND month = ?
           AND school_id = ?
           AND status = 'Active'), 0
      ) as discount_fee,
      COALESCE(
        (SELECT SUM(CAST(late_fine_amount AS DECIMAL(10,2))) 
         FROM fee_payments 
         WHERE student_id = sr.student_id 
           AND class_id = sd.class_id 
           AND section_id = sd.section_id 
           AND session_id = sd.session_id 
           AND month = ?
           AND school_id = ?
           AND status = 'Active'), 0
      ) as late_fine_fee
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id AND sr.school_id = sd.school_id
    LEFT JOIN student_parent_details spd ON sr.student_id = spd.student_id AND sr.school_id = spd.school_id
    LEFT JOIN class_master cm ON sd.class_id = cm.class_id
    LEFT JOIN section_master sm ON sd.section_id = sm.section_id
    LEFT JOIN master_session sess ON sd.session_id = sess.session_id
    WHERE sd.class_id = ? 
      AND sd.section_id = ? 
      AND sd.session_id = ?
      AND sr.school_id = ?
      AND sr.status = 'Active'
      AND sd.status = 'Active'
    ORDER BY sd.class_roll_number ASC
  `;

  // Parameters in order of ? placeholders
  const params = [
    school_id, // for regular_fee
    school_id, // for transport_fee
    school_id, // for total_fee (first)
    school_id, // for total_fee (second)
    month,     // for paid_fee month
    school_id, // for paid_fee school_id
    month,     // for discount_fee month
    school_id, // for discount_fee school_id
    month,     // for late_fine_fee month
    school_id, // for late_fine_fee school_id
    class_id,  // WHERE clause
    section_id,
    session_id,
    school_id
  ];

  console.log('📝 SQL Params:', params);

  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('❌ Error fetching due report:', err);
      return res.status(500).json({ 
        success: false, 
        message: 'Error fetching due report',
        error: err.message 
      });
    }

    console.log(`✅ Found ${result.length} students`);

    // Process the data to calculate due fee
    const processedData = result.map(item => {
      const regularFee = parseFloat(item.regular_fee) || 0;
      const transportFee = parseFloat(item.transport_fee) || 0;
      const totalFee = parseFloat(item.total_fee) || 0;
      const paidFee = parseFloat(item.paid_fee) || 0;
      const discountFee = parseFloat(item.discount_fee) || 0;
      const lateFineFee = parseFloat(item.late_fine_fee) || 0;
      
      // Calculate due fee
      const dueFee = totalFee - paidFee + lateFineFee - discountFee;
      const finalDue = dueFee > 0 ? dueFee : 0;

      let status = 'Not Paid';
      if (finalDue <= 0 && paidFee > 0) {
        status = 'Paid';
      } else if (paidFee > 0 && finalDue > 0) {
        status = 'Partial';
      }

      return {
        ...item,
        regular_fee: regularFee,
        transport_fee: transportFee,
        total_fee: totalFee,
        paid_fee: paidFee,
        discount_fee: discountFee,
        late_fine_fee: lateFineFee,
        due_fee: finalDue,
        status: status
      };
    });

    res.json({ 
      success: true, 
      data: processedData 
    });
  });
});

// =============================================
// =============================================
// STUDENT PAYMENT HISTORY - WITH DUE AMOUNT
// =============================================
// STUDENT PAYMENT HISTORY - FIXED (NO GROUP BY ERROR)
// =============================================
// =============================================
// STUDENT PAYMENT HISTORY - FIXED FOR ONLY_FULL_GROUP_BY
// =============================================
app.get('/erp/student-payment-history/:student_id', (req, res) => {
    const { student_id } = req.params;
    const { class_id, section_id, session_id, month, school_id } = req.query;

    console.log('📊 Payment History Request:', {
        student_id,
        class_id,
        section_id,
        session_id,
        month,
        school_id
    });

    // ✅ CRITICAL: Validate school_id
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }

    // ✅ ✅ ✅ FIXED: Added all non-aggregated columns to GROUP BY
    let sql = `
        SELECT 
            fp.id,
            fp.payment_id,
            fp.student_id,
            fp.class_id,
            fp.section_id,
            fp.session_id,
            fp.school_id,
            fp.month,
            fp.year,
            fp.paid_amount,
            fp.discount_amount,
            fp.advance_amount,
            fp.advance_from_previous,
            fp.due_amount,
            fp.late_fine_amount,
            fp.transport_fee,
            fp.net_amount,
            fp.payment_date,
            fp.payment_method,
            fp.receipt_number,
            fp.transaction_id,
            fp.remarks,
            fp.status,
            fp.created_at,
            fp.created_by,
            fp.fee_name_id,
            fp.total_original_amount,
            fp.fee_details,
            fn.fee_name as fee_name_text,
            sr.student_name,
            cm.class_name,
            sm.section_name,
            sess.session_name
        FROM fee_payments fp
        INNER JOIN student_registration sr ON fp.student_id = sr.student_id AND fp.school_id = sr.school_id
        LEFT JOIN master_fee_name fn ON fp.fee_name_id = fn.fee_name_id
        LEFT JOIN class_master cm ON fp.class_id = cm.class_id
        LEFT JOIN section_master sm ON fp.section_id = sm.section_id
        LEFT JOIN master_session sess ON fp.session_id = sess.session_id
        WHERE fp.student_id = ? 
            AND fp.status = 'Active'
            AND fp.school_id = ?
    `;

    let params = [student_id, school_id];

    // Optional filters
    if (class_id) {
        sql += ` AND fp.class_id = ?`;
        params.push(class_id);
    }
    if (section_id) {
        sql += ` AND fp.section_id = ?`;
        params.push(section_id);
    }
    if (session_id) {
        sql += ` AND fp.session_id = ?`;
        params.push(session_id);
    }
    if (month) {
        sql += ` AND fp.month = ?`;
        params.push(month);
    }

    // ✅ ✅ ✅ CRITICAL FIX: Group by ALL selected non-aggregated columns
    sql += `
        GROUP BY 
            fp.id, fp.payment_id, fp.student_id, fp.class_id, fp.section_id, 
            fp.session_id, fp.school_id, fp.month, fp.year, fp.paid_amount, 
            fp.discount_amount, fp.advance_amount, fp.advance_from_previous, 
            fp.due_amount, fp.late_fine_amount, fp.transport_fee, fp.net_amount,
            fp.payment_date, fp.payment_method, fp.receipt_number, fp.transaction_id, 
            fp.remarks, fp.status, fp.created_at, fp.created_by, fp.fee_name_id,
            fp.total_original_amount, fp.fee_details,
            fn.fee_name, sr.student_name, cm.class_name, sm.section_name, sess.session_name
        ORDER BY fp.payment_date DESC, fp.id DESC
    `;

    console.log('📝 SQL Query:', sql);
    console.log('📝 Params:', params);

    db.query(sql, params, (err, result) => {
        if (err) {
            console.error('❌ Error fetching payment history:', err);
            return res.status(500).json({
                success: false,
                error: err.message
            });
        }

        console.log(`✅ Found ${result.length} unique payment records for student: ${student_id}`);

        res.json({
            success: true,
            data: result
        });
    });
});
// =============================================
// STUDENT PAYMENT HISTORY BY MONTH
// =============================================
app.get('/erp/student-payment-history-month/:student_id', (req, res) => {
  const { student_id } = req.params;
  const { month, school_id } = req.query;

  console.log('📊 Payment History by Month:', { student_id, month, school_id });

  if (!month) {
    return res.status(400).json({
      success: false,
      message: 'Month is required'
    });
  }

  const sql = `
    SELECT 
      fp.*,
      fn.fee_name as fee_name_text,
      sr.student_name,
      cm.class_name,
      sm.section_name,
      sess.session_name
    FROM fee_payments fp
    LEFT JOIN master_fee_name fn ON fp.fee_name_id = fn.fee_name_id
    LEFT JOIN student_registration sr ON fp.student_id = sr.student_id
    LEFT JOIN class_master cm ON fp.class_id = cm.class_id
    LEFT JOIN section_master sm ON fp.section_id = sm.section_id
    LEFT JOIN master_session sess ON fp.session_id = sess.session_id
    WHERE fp.student_id = ? 
      AND fp.month = ?
      AND fp.status = 'Active'
  `;
  
  let params = [student_id, month];

  if (school_id) {
    sql += ` AND fp.school_id = ?`;
    params.push(school_id);
  }

  sql += ` ORDER BY fp.payment_date DESC`;

  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('❌ Error:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    console.log(`✅ Found ${result.length} records for ${month}`);
    res.json({ 
      success: true, 
      data: result 
    });
  });
});
// =============================================
// SAVE BULK PAYMENT - WITH school_id
// =============================================


// =============================================
// GET FEE NAMES MASTER (For Dropdown)
// =============================================


// =============================================
// GET CLASS FEE STRUCTURE (With fee_name_id)
// =============================================


// =============================================
// MASTER ADD-ON FEE TABLE - Ensure columns exist
// =============================================



// GET promotion history from student_details_log
app.get('/erp/promotion-history', async (req, res) => {
  try {
    const sql = `
      SELECT 
        l.*,
        sr.student_name,
        cm.class_name,
        sm.section_name,
        sess.session_name,
        pc.class_name as promote_to_class_name,
        ps.section_name as promote_to_section_name,
        psess.session_name as promote_to_session_name
      FROM student_details_log l
      LEFT JOIN student_registration sr ON l.student_id = sr.student_id
      LEFT JOIN class_master cm ON l.class_id = cm.class_id
      LEFT JOIN section_master sm ON l.section_id = sm.section_id
      LEFT JOIN master_session sess ON l.session_id = sess.session_id
      LEFT JOIN class_master pc ON l.promote_to_class_id = pc.class_id
      LEFT JOIN section_master ps ON l.promote_to_section_id = ps.section_id
      LEFT JOIN master_session psess ON l.new_session_id = psess.session_id
      WHERE l.promotion_note IS NOT NULL
      ORDER BY l.created_at DESC
    `;
    
    db.query(sql, (err, result) => {
      if (err) {
        console.error('Error fetching promotion history:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, data: result });
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET student_details_log all records
app.get('/erp/student-details-log', async (req, res) => {
  try {
    const sql = `
      SELECT 
        l.*,
        sr.student_name
      FROM student_details_log l
      LEFT JOIN student_registration sr ON l.student_id = sr.student_id
      ORDER BY l.created_at DESC
    `;
    
    db.query(sql, (err, result) => {
      if (err) {
        console.error('Error fetching logs:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, data: result });
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});




// =============================================
// EXAM MANAGEMENT API - COMPLETE FIXED (NO AWAIT ERRORS)
// =============================================

// =============================================
// EXAM MANAGEMENT API - WITH SCHOOL ID (COMPLETE)
// =============================================

// =============================================
// 1. GET ALL EXAMS - WITH SCHOOL ID (FIXED)
// =============================================
app.get('/erp/exams', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching exams for school:', school_id);
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      e.id,
      e.school_id,
      e.class_id,
      e.section_id,
      e.session_id,
      e.exam_name,
      e.academic_year,
      e.start_date,
      e.end_date,
      e.status,
      e.created_at,
      e.created_by,
      cm.class_name,
      sm.section_name,
      sess.session_name
    FROM exam_master e
    LEFT JOIN class_master cm ON e.class_id = cm.class_id
    LEFT JOIN section_master sm ON e.section_id = sm.section_id
    LEFT JOIN master_session sess ON e.session_id = sess.session_id
    WHERE e.school_id = ?
    ORDER BY e.id DESC
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching exams:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    console.log(`✅ Found ${result.length} exams for school:`, school_id);
    res.json({ success: true, data: result });
  });
});

// =============================================
// 2. GET EXAM BY ID - WITH SCHOOL ID
// =============================================
app.get('/erp/exams/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = "SELECT * FROM exam_master WHERE id = ? AND school_id = ?";
  db.query(sql, [id, school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching exam:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Exam not found for this school'
      });
    }
    res.json({ success: true, data: result[0] });
  });
});

// =============================================
// 3. CREATE NEW EXAM - WITH SCHOOL ID
// =============================================
app.post('/erp/exams', (req, res) => {
  const { 
    school_id, 
    class_id, 
    section_id, 
    session_id, 
    exam_name, 
    academic_year, 
    start_date, 
    end_date, 
    status, 
    created_by 
  } = req.body;
  
  console.log('📝 Creating exam:', { school_id, class_id, exam_name });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!class_id) {
    return res.status(400).json({
      success: false,
      message: 'Class is required'
    });
  }
  if (!exam_name || !exam_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Exam name is required'
    });
  }
  if (!start_date || !end_date) {
    return res.status(400).json({
      success: false,
      message: 'Start date and end date are required'
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    INSERT INTO exam_master 
    (school_id, class_id, section_id, session_id, exam_name, academic_year, 
     start_date, end_date, status, created_at, created_by) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  
  db.query(sql, [
    school_id, 
    class_id, 
    section_id || null, 
    session_id || null, 
    exam_name.trim(), 
    academic_year || new Date().getFullYear(),
    start_date, 
    end_date, 
    status || 'Active', 
    currentDateTime, 
    created_by || 'admin'
  ], (err, result) => {
    if (err) {
      console.error('❌ Insert error:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    console.log('✅ Exam created successfully, ID:', result.insertId);
    res.json({ 
      success: true, 
      message: 'Exam created successfully', 
      data: { id: result.insertId } 
    });
  });
});

// =============================================
// 4. UPDATE EXAM - WITH SCHOOL ID
// =============================================
app.put('/erp/exams/:id', (req, res) => {
  const { id } = req.params;
  const { 
    school_id,
    class_id, 
    section_id, 
    session_id, 
    exam_name, 
    academic_year, 
    start_date, 
    end_date, 
    status, 
    updated_by 
  } = req.body;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if exam exists and belongs to this school
  const checkSql = "SELECT id FROM exam_master WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Exam not found for this school'
      });
    }
    
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      UPDATE exam_master 
      SET class_id = ?, 
          section_id = ?, 
          session_id = ?, 
          exam_name = ?, 
          academic_year = ?, 
          start_date = ?, 
          end_date = ?, 
          status = ?, 
          updated_by = ?, 
          updated_at = ?
      WHERE id = ? AND school_id = ?
    `;
    
    db.query(sql, [
      class_id, 
      section_id || null, 
      session_id || null, 
      exam_name.trim(), 
      academic_year, 
      start_date, 
      end_date, 
      status || 'Active', 
      updated_by || 'admin', 
      currentDateTime,
      id, 
      school_id
    ], (err, result) => {
      if (err) {
        console.error('❌ Update error:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      console.log('✅ Exam updated successfully, ID:', id);
      res.json({ 
        success: true, 
        message: 'Exam updated successfully' 
      });
    });
  });
});

// =============================================
// 5. DELETE EXAM - WITH SCHOOL ID
// =============================================
app.delete('/erp/exams/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if exam exists and belongs to this school
  const checkSql = "SELECT id FROM exam_master WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Exam not found for this school'
      });
    }
    
    // ✅ Delete exam subjects first
    db.query("DELETE FROM exam_subjects WHERE exam_id = ? AND school_id = ?", 
      [id, school_id], 
      (err) => {
        if (err) console.error('Error deleting exam subjects:', err);
        
        // ✅ Delete exam
        db.query("DELETE FROM exam_master WHERE id = ? AND school_id = ?", 
          [id, school_id], 
          (err, result) => {
            if (err) {
              console.error('❌ Delete error:', err);
              return res.status(500).json({ 
                success: false, 
                error: err.message 
              });
            }
            console.log('✅ Exam deleted successfully, ID:', id);
            res.json({ 
              success: true, 
              message: 'Exam deleted successfully' 
            });
          }
        );
      }
    );
  });
});

// =============================================
// 6. GET EXAM SUBJECTS - WITH SCHOOL ID
// =============================================
app.get('/erp/exam-subjects', (req, res) => {
  const { exam_id, school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if exam belongs to this school
  if (exam_id) {
    const checkExamSql = "SELECT id FROM exam_master WHERE id = ? AND school_id = ?";
    db.query(checkExamSql, [exam_id, school_id], (err, examResult) => {
      if (err) {
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      if (examResult.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Exam not found for this school'
        });
      }
      
      getExamSubjects(exam_id, school_id, res);
    });
  } else {
    getExamSubjects(null, school_id, res);
  }
});

function getExamSubjects(exam_id, school_id, res) {
  let sql = `
    SELECT es.*, s.subject_name, s.subject_id, s.department_id
    FROM exam_subjects es
    LEFT JOIN master_subjects s ON es.subject_id = s.subject_id
    WHERE es.school_id = ?
  `;
  let params = [school_id];
  
  if (exam_id) {
    sql += " AND es.exam_id = ?";
    params.push(exam_id);
  }
  
  sql += " ORDER BY s.subject_name";
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('❌ Error fetching exam subjects:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    console.log(`✅ Found ${result.length} exam subjects`);
    res.json({ success: true, data: result });
  });
}

// =============================================
// 7. ADD SUBJECT TO EXAM - WITH SCHOOL ID
// =============================================
app.post('/erp/exam-subjects', (req, res) => {
  const { 
    exam_id, 
    subject_id, 
    total_marks, 
    passing_marks, 
    created_by,
    school_id 
  } = req.body;
  
  console.log('📝 Adding subject to exam:', { exam_id, subject_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!exam_id || !subject_id || !total_marks || !passing_marks) {
    return res.status(400).json({ 
      success: false, 
      message: 'Missing required fields' 
    });
  }
  
  // ✅ Check if exam exists and belongs to this school
  const checkExamSql = "SELECT id FROM exam_master WHERE id = ? AND school_id = ?";
  db.query(checkExamSql, [exam_id, school_id], (err, examResult) => {
    if (err) {
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    if (examResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Exam not found for this school'
      });
    }
    
    // ✅ Check if subject already exists
    const checkSql = "SELECT id FROM exam_subjects WHERE exam_id = ? AND subject_id = ? AND school_id = ?";
    db.query(checkSql, [exam_id, subject_id, school_id], (err, result) => {
      if (err) {
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      
      if (result.length > 0) {
        return res.status(400).json({ 
          success: false, 
          message: 'Subject already added to this exam' 
        });
      }
      
      const currentDateTime = getCurrentDateTime();
      
      const sql = `
        INSERT INTO exam_subjects 
        (exam_id, subject_id, total_marks, passing_marks, school_id, created_at, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;
      
      db.query(sql, [
        exam_id, 
        subject_id, 
        total_marks, 
        passing_marks, 
        school_id,
        currentDateTime, 
        created_by || 'admin'
      ], (err, result) => {
        if (err) {
          console.error('❌ Insert error:', err);
          return res.status(500).json({ 
            success: false, 
            error: err.message 
          });
        }
        console.log('✅ Subject added to exam, ID:', result.insertId);
        res.json({ 
          success: true, 
          message: 'Subject added to exam', 
          data: { id: result.insertId } 
        });
      });
    });
  });
});

// =============================================
// 8. REMOVE SUBJECT FROM EXAM - WITH SCHOOL ID
// =============================================
app.delete('/erp/exam-subjects/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if subject belongs to this school
  const checkSql = "SELECT id FROM exam_subjects WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Subject not found for this school'
      });
    }
    
    const sql = "DELETE FROM exam_subjects WHERE id = ? AND school_id = ?";
    db.query(sql, [id, school_id], (err, result) => {
      if (err) {
        console.error('❌ Delete error:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      console.log('✅ Subject removed from exam, ID:', id);
      res.json({ 
        success: true, 
        message: 'Subject removed from exam' 
      });
    });
  });
});

console.log('✅ Exam Management APIs with School ID loaded');
// =============================================
// EXAM SCHEDULE API
app.get('/erp/exam-schedule', (req, res) => {
  const { exam_id, class_id, section_id, school_id } = req.query;
  
  console.log('📊 Fetching schedule for:', { exam_id, class_id, section_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  let sql = `
    SELECT DISTINCT
      es.id,
      es.school_id,
      es.schedule_id,
      es.exam_id,
      es.class_id,
      es.section_id,
      es.subject_id,
      es.exam_date,
      es.start_time,
      es.end_time,
      es.room_id,
      es.room_name,
      es.employee_id,
      es.status,
      es.created_at,
      es.updated_at,
      es.created_by,
      es.updated_by,
      s.subject_name,
      cm.class_name,
      sm.section_name,
      COALESCE(cr.room_name, es.room_name) as classroom_name
    FROM exam_schedule es
    INNER JOIN master_class_room cr ON es.room_id = cr.class_room_id AND es.school_id = cr.school_id
    LEFT JOIN master_subjects s ON es.subject_id = s.subject_id
    LEFT JOIN class_master cm ON es.class_id = cm.class_id
    LEFT JOIN section_master sm ON es.section_id = sm.section_id
    WHERE es.school_id = ?
  `;
  
  const params = [school_id];
  
  if (exam_id) {
    sql += " AND es.exam_id = ?";
    params.push(exam_id);
  }
  if (class_id) {
    sql += " AND es.class_id = ?";
    params.push(class_id);
  }
  if (section_id) {
    sql += " AND es.section_id = ?";
    params.push(section_id);
  }
  
  sql += `
    GROUP BY 
      es.id,
      es.school_id,
      es.schedule_id,
      es.exam_id,
      es.class_id,
      es.section_id,
      es.subject_id,
      es.exam_date,
      es.start_time,
      es.end_time,
      es.room_id,
      es.room_name,
      es.employee_id,
      es.status,
      es.created_at,
      es.updated_at,
      es.created_by,
      es.updated_by,
      s.subject_name,
      cm.class_name,
      sm.section_name,
      classroom_name
    ORDER BY es.exam_date, es.start_time
  `;
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('❌ Error fetching exam schedule:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message,
        sql: sql,
        params: params
      });
    }
    console.log(`✅ Found ${result.length} schedule entries for school:`, school_id);
    res.json({ success: true, data: result });
  });
});
// =============================================
// CREATE EXAM SCHEDULE - WITH SCHOOL ID (FIXED)
// =============================================
app.post('/erp/exam-schedule', (req, res) => {
  const { 
    exam_id, 
    class_id, 
    section_id, 
    subject_id, 
    exam_date, 
    start_time, 
    end_time, 
    room_id, 
    room_name, 
    created_by,
    school_id 
  } = req.body;
  
  console.log('📝 Creating exam schedule:', { exam_id, subject_id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!exam_id || !subject_id || !exam_date || !start_time || !end_time) {
    return res.status(400).json({ 
      success: false, 
      message: 'Missing required fields: exam_id, subject_id, exam_date, start_time, end_time' 
    });
  }
  
  // ✅ Check if exam belongs to this school
  const checkExamSql = "SELECT id FROM exam_master WHERE id = ? AND school_id = ?";
  db.query(checkExamSql, [exam_id, school_id], (err, examResult) => {
    if (err) {
      console.error('❌ Exam check error:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    if (examResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Exam not found for this school'
      });
    }
    
    const currentDateTime = getCurrentDateTime();
    const schedule_id = `SCH${Date.now()}${Math.floor(Math.random() * 1000)}`;
    
    // ✅ INSERT with school_id
    const sql = `
      INSERT INTO exam_schedule 
      (schedule_id, exam_id, class_id, section_id, subject_id, school_id, exam_date, 
       start_time, end_time, room_id, room_name, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      schedule_id, 
      exam_id, 
      class_id || null, 
      section_id || null, 
      subject_id, 
      school_id, // ✅ CRITICAL: school_id inserted here
      exam_date, 
      start_time, 
      end_time, 
      room_id || null, 
      room_name || null,
      'Active', 
      currentDateTime, 
      created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('❌ Insert error:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      console.log('✅ Schedule created successfully, ID:', result.insertId, 'School:', school_id);
      res.json({ 
        success: true, 
        message: 'Exam schedule added successfully',
        data: { id: result.insertId, schedule_id: schedule_id, school_id: school_id }
      });
    });
  });
});
// =============================================
// DELETE EXAM SCHEDULE - WITH SCHOOL ID
// =============================================
// =============================================
// DELETE EXAM SCHEDULE - WITH SCHOOL ID
// =============================================
app.delete('/erp/exam-schedule/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  console.log('🗑️ Deleting schedule ID:', id, 'School:', school_id);
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if schedule belongs to this school
  const checkSql = "SELECT id, school_id FROM exam_schedule WHERE id = ?";
  db.query(checkSql, [id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Schedule not found'
      });
    }
    
    if (checkResult[0].school_id !== school_id) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to delete this schedule'
      });
    }
    
    const sql = "DELETE FROM exam_schedule WHERE id = ?";
    db.query(sql, [id], (err, result) => {
      if (err) {
        console.error('❌ Delete error:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      console.log('✅ Schedule deleted successfully, ID:', id);
      res.json({ 
        success: true, 
        message: 'Exam schedule deleted successfully' 
      });
    });
  });
});

// =============================================
// UPDATE EXAM SCHEDULE - WITH SCHOOL ID
// =============================================


// =============================================
// UPDATE EXAM SCHEDULE - WITH SCHOOL ID (FIXED)
// =============================================
// =============================================
// UPDATE EXAM SCHEDULE - WITH SCHOOL ID (FIXED)
// =============================================
app.put('/erp/exam-schedule/:id', (req, res) => {
  const { id } = req.params;
  const { 
    exam_id, 
    class_id, 
    section_id, 
    subject_id, 
    exam_date, 
    start_time, 
    end_time, 
    room_id, 
    room_name, 
    updated_by,
    school_id 
  } = req.body;
  
  console.log('📝 Updating schedule ID:', id);
  console.log('📝 School ID in request:', school_id);
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if schedule exists and belongs to this school
  const checkSql = "SELECT id, school_id FROM exam_schedule WHERE id = ?";
  db.query(checkSql, [id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Schedule not found'
      });
    }
    
    // ✅ Check if school_id matches
    if (checkResult[0].school_id !== school_id) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to update this schedule'
      });
    }
    
    const currentDateTime = getCurrentDateTime();
    
    // ✅ UPDATE - school_id NOT in SET, only in WHERE
    const sql = `
      UPDATE exam_schedule 
      SET exam_id = ?, 
          class_id = ?, 
          section_id = ?, 
          subject_id = ?, 
          exam_date = ?, 
          start_time = ?, 
          end_time = ?, 
          room_id = ?, 
          room_name = ?, 
          updated_by = ?, 
          updated_at = ?
      WHERE id = ?
    `;
    
    db.query(sql, [
      exam_id, 
      class_id || null, 
      section_id || null, 
      subject_id, 
      exam_date, 
      start_time, 
      end_time, 
      room_id || null, 
      room_name || null,
      updated_by || 'admin',
      currentDateTime,
      id
    ], (err, result) => {
      if (err) {
        console.error('❌ Update error:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      console.log('✅ Schedule updated successfully, ID:', id);
      res.json({ 
        success: true, 
        message: 'Schedule updated successfully' 
      });
    });
  });
});


// GET all authors
app.get('/erp/authors', (req, res) => {
  const { school_id } = req.query;
  
  let sql = "SELECT * FROM master_author WHERE 1=1";
  const params = [];
  
  if (school_id && school_id !== 'undefined' && school_id !== 'null' && school_id !== '') {
    sql += " AND school_id = ?";
    params.push(school_id);
  } else {
    return res.json({ success: true, data: [] });
  }
  
  sql += " ORDER BY id DESC";
  
  db.query(sql, params, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// POST - Create new author
app.post('/erp/authors', async function (req, res) {
  const {
    school_id,
    author_name,
    status,
    created_by
  } = req.body;
  
  try {
    const author_id = await generateMasterId(db, 'master_author', 'AUT', 'author_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_author
      (school_id, author_id, author_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, author_id, author_name, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Author added successfully',
          data: {
            id: result.insertId,
            author_id: author_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update author
app.put('/erp/authors/:id', function (req, res) {
  const id = req.params.id;
  const {
    author_name,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_author
    SET
      author_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [author_name, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Author updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete author
app.delete('/erp/authors/:id', function (req, res) {
  const id = req.params.id;
  
  // Check if author is used in any books
  const checkSql = "SELECT COUNT(*) as count FROM master_library_books WHERE author_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking author usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This author is used by ${checkResult[0].count} book(s)`
      });
    }
    
    const sql = "DELETE FROM master_author WHERE id = ?";
    db.query(sql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Author deleted successfully',
        result
      });
    });
  });
});

// =========================
// PUBLISHER MASTER API
// =========================

// GET all publishers
app.get('/erp/publishers', (req, res) => {
  const { school_id } = req.query;
  
  let sql = "SELECT * FROM master_publisher WHERE 1=1";
  const params = [];
  
  if (school_id && school_id !== 'undefined' && school_id !== 'null' && school_id !== '') {
    sql += " AND school_id = ?";
    params.push(school_id);
  } else {
    return res.json({ success: true, data: [] });
  }
  
  sql += " ORDER BY id DESC";
  
  db.query(sql, params, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// POST - Create new publisher
app.post('/erp/publishers', async function (req, res) {
  const {
    school_id,
    publisher_name,
    status,
    created_by
  } = req.body;
  
  try {
    const publisher_id = await generateMasterId(db, 'master_publisher', 'PUB', 'publisher_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_publisher
      (school_id, publisher_id, publisher_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, publisher_id, publisher_name, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Publisher added successfully',
          data: {
            id: result.insertId,
            publisher_id: publisher_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update publisher
app.put('/erp/publishers/:id', function (req, res) {
  const id = req.params.id;
  const {
    publisher_name,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_publisher
    SET
      publisher_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [publisher_name, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Publisher updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete publisher
app.delete('/erp/publishers/:id', function (req, res) {
  const id = req.params.id;
  
  // Check if publisher is used in any books
  const checkSql = "SELECT COUNT(*) as count FROM master_library_books WHERE publisher_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking publisher usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This publisher is used by ${checkResult[0].count} book(s)`
      });
    }
    
    const sql = "DELETE FROM master_publisher WHERE id = ?";
    db.query(sql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Publisher deleted successfully',
        result
      });
    });
  });
});


// =========================
// EDITION MASTER API
// =========================

// GET all editions
app.get('/erp/editions', (req, res) => {
  const { school_id } = req.query;
  
  let sql = "SELECT * FROM master_edition WHERE 1=1";
  const params = [];
  
  if (school_id && school_id !== 'undefined' && school_id !== 'null' && school_id !== '') {
    sql += " AND school_id = ?";
    params.push(school_id);
  } else {
    return res.json({ success: true, data: [] });
  }
  
  sql += " ORDER BY id DESC";
  
  db.query(sql, params, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// POST - Create new edition
app.post('/erp/editions', async function (req, res) {
  const {
    school_id,
    edition_name,
    status,
    created_by
  } = req.body;
  
  try {
    const edition_id = await generateMasterId(db, 'master_edition', 'ED', 'edition_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_edition
      (school_id, edition_id, edition_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, edition_id, edition_name, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Edition added successfully',
          data: {
            id: result.insertId,
            edition_id: edition_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update edition
app.put('/erp/editions/:id', function (req, res) {
  const id = req.params.id;
  const {
    edition_name,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_edition
    SET
      edition_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [edition_name, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Edition updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete edition
app.delete('/erp/editions/:id', function (req, res) {
  const id = req.params.id;
  
  // Check if edition is used in any books
  const checkSql = "SELECT COUNT(*) as count FROM master_library_books WHERE edition_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking edition usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This edition is used by ${checkResult[0].count} book(s)`
      });
    }
    
    const sql = "DELETE FROM master_edition WHERE id = ?";
    db.query(sql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Edition deleted successfully',
        result
      });
    });
  });
});


// =========================
// LOCATION MASTER API
// =========================

// GET all locations
app.get('/erp/locations', (req, res) => {
  const { school_id } = req.query;
  
  let sql = "SELECT * FROM master_location WHERE 1=1";
  const params = [];
  
  if (school_id && school_id !== 'undefined' && school_id !== 'null' && school_id !== '') {
    sql += " AND school_id = ?";
    params.push(school_id);
  } else {
    return res.json({ success: true, data: [] });
  }
  
  sql += " ORDER BY id DESC";
  
  db.query(sql, params, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// POST - Create new location
app.post('/erp/locations', async function (req, res) {
  const {
    school_id,
    location_name,
    status,
    created_by
  } = req.body;
  
  try {
    const location_id = await generateMasterId(db, 'master_location', 'LOC', 'location_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_location
      (school_id, location_id, location_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, location_id, location_name, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Location added successfully',
          data: {
            id: result.insertId,
            location_id: location_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update location
app.put('/erp/locations/:id', function (req, res) {
  const id = req.params.id;
  const {
    location_name,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_location
    SET
      location_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [location_name, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Location updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete location
app.delete('/erp/locations/:id', function (req, res) {
  const id = req.params.id;
  
  // Check if location is used in any books
  const checkSql = "SELECT COUNT(*) as count FROM master_library_books WHERE location_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking location usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This location is used by ${checkResult[0].count} book(s)`
      });
    }
    
    const sql = "DELETE FROM master_location WHERE id = ?";
    db.query(sql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Location deleted successfully',
        result
      });
    });
  });
});


// =========================
// CLASS RACK NUMBER MASTER API
// =========================

// GET all rack numbers
app.get('/erp/class-racks', (req, res) => {
  const { school_id } = req.query;
  
  let sql = "SELECT * FROM class_rack_no WHERE 1=1";
  const params = [];
  
  if (school_id && school_id !== 'undefined' && school_id !== 'null' && school_id !== '') {
    sql += " AND school_id = ?";
    params.push(school_id);
  } else {
    return res.json({ success: true, data: [] });
  }
  
  sql += " ORDER BY id DESC";
  
  db.query(sql, params, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// POST - Create new rack number
app.post('/erp/class-racks', async function (req, res) {
  const {
    school_id,
    rack_no_name,
    status,
    created_by
  } = req.body;
  
  try {
    const rack_no_id = await generateMasterId(db, 'class_rack_no', 'RCK', 'rack_no_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO class_rack_no
      (school_id, rack_no_id, rack_no_name, status, create_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, rack_no_id, rack_no_name, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Rack number added successfully',
          data: {
            id: result.insertId,
            rack_no_id: rack_no_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update rack number
app.put('/erp/class-racks/:id', function (req, res) {
  const id = req.params.id;
  const {
    rack_no_name,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE class_rack_no
    SET
      rack_no_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [rack_no_name, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Rack number updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete rack number
app.delete('/erp/class-racks/:id', function (req, res) {
  const id = req.params.id;
  
  // Check if rack number is used anywhere
  const checkSql = "SELECT COUNT(*) as count FROM class_room WHERE rack_no_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking rack number usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This rack number is used by ${checkResult[0].count} class room(s)`
      });
    }
    
    const sql = "DELETE FROM class_rack_no WHERE id = ?";
    db.query(sql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Rack number deleted successfully',
        result
      });
    });
  });
});



// =========================
// FINE MASTER API
// =========================

// GET all fines
app.get('/erp/fines', (req, res) => {
  const { school_id } = req.query;
  
  let sql = "SELECT * FROM master_fine WHERE 1=1";
  const params = [];
  
  if (school_id && school_id !== 'undefined' && school_id !== 'null' && school_id !== '') {
    sql += " AND school_id = ?";
    params.push(school_id);
  } else {
    return res.json({ success: true, data: [] });
  }
  
  sql += " ORDER BY id DESC";
  
  db.query(sql, params, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// POST - Create new fine
app.post('/erp/fines', async function (req, res) {
  const {
    school_id,
    fine_name,
    status,
    created_by
  } = req.body;
  
  try {
    const fine_id = await generateMasterId(db, 'master_fine', 'FIN', 'fine_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_fine
      (school_id, fine_id, fine_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, fine_id, fine_name, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Fine added successfully',
          data: {
            id: result.insertId,
            fine_id: fine_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update fine
app.put('/erp/fines/:id', function (req, res) {
  const id = req.params.id;
  const {
    fine_name,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_fine
    SET
      fine_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [fine_name, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Fine updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete fine
app.delete('/erp/fines/:id', function (req, res) {
  const id = req.params.id;
  
  const sql = "DELETE FROM master_fine WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({
        success: false,
        message: 'Delete failed',
        error: err
      });
    }
    
    res.json({
      success: true,
      message: 'Fine deleted successfully',
      result
    });
  });
});

// =========================
// LIBRARY CATEGORIES MASTER API
// =========================

// GET all library categories
app.get('/erp/library-categories', (req, res) => {
  const { school_id } = req.query;
  
  let sql = "SELECT * FROM library_categories WHERE 1=1";
  const params = [];
  
  if (school_id && school_id !== 'undefined' && school_id !== 'null' && school_id !== '') {
    sql += " AND school_id = ?";
    params.push(school_id);
  } else {
    return res.json({ success: true, data: [] });
  }
  
  sql += " ORDER BY id DESC";
  
  db.query(sql, params, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// GET single library category
app.get('/erp/library-categories/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM library_categories WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// POST - Create new library category
app.post('/erp/library-categories', async function (req, res) {
  const {
    school_id,
    category_name,
    status,
    created_by
  } = req.body;
  
  try {
    // Generate category_id (CAT00001, CAT00002 format)
    const category_id = await generateLibraryCategoryId(db);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO library_categories
      (school_id, category_id, category_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, category_id, category_name, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Library category added successfully',
          data: {
            id: result.insertId,
            category_id: category_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// Function to generate Library Category ID (CAT00001, CAT00002, etc.)
const generateLibraryCategoryId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT category_id FROM library_categories ORDER BY id DESC LIMIT 1";
    db.query(sql, function (err, result) {
      if (err) return reject(err);
      
      let newId = 'CAT00001';
      if (result.length > 0 && result[0].category_id) {
        const lastId = result[0].category_id;
        const numMatch = lastId.match(/\d+/);
        if (numMatch) {
          const lastNum = parseInt(numMatch[0]);
          const nextNum = lastNum + 1;
          newId = `CAT${nextNum.toString().padStart(5, '0')}`;
        }
      }
      resolve(newId);
    });
  });
};

// PUT - Update library category
app.put('/erp/library-categories/:id', function (req, res) {
  const id = req.params.id;
  const {
    category_name,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE library_categories
    SET
      category_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [category_name, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Library category updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete library category
app.delete('/erp/library-categories/:id', function (req, res) {
  const id = req.params.id;
  
  // First check if this category is used in any books
  const checkSql = "SELECT COUNT(*) as count FROM master_library_books WHERE category_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking category usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This category is used by ${checkResult[0].count} book(s)`
      });
    }
    
    const sql = "DELETE FROM library_categories WHERE id = ?";
    db.query(sql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Library category deleted successfully',
        result
      });
    });
  });
});

// =============================================
// GENERATE ISSUE ID FUNCTION
// =============================================
// =============================================
// GENERATE ISSUE ID FUNCTION
// =============================================

const generateIssueId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT issue_id FROM library_issued_books ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'ISS00001';
      if (result.length > 0 && result[0].issue_id) {
        const match = result[0].issue_id.match(/\d+/);
        if (match) newId = `ISS${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// =============================================
// GET ACTIVE FINE AMOUNT
// =============================================

const getActiveFineAmount = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT fine_name FROM master_fine WHERE status = 'Active' LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      if (result.length > 0) {
        const fineName = result[0].fine_name.toLowerCase();
        const match = fineName.match(/\d+/);
        if (match) {
          resolve(parseInt(match[0]));
        } else {
          resolve(5);
        }
      } else {
        resolve(5);
      }
    });
  });
};

// =============================================
// GET ACTIVE FINE ID
// =============================================

const getActiveFineId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT fine_id FROM master_fine WHERE status = 'Active' LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      resolve(result.length > 0 ? result[0].fine_id : null);
    });
  });
};

// =============================================
// GET ALL ISSUED BOOKS
// =============================================


// =============================================
// GET ISSUED BOOKS - COMPLETE FIXED (NO GROUP BY ERROR)
// =============================================
// =============================================
// GET ISSUED BOOKS - FIXED (No Duplicates)
// =============================================
app.get('/erp/library-issued-books', (req, res) => {
    const { school_id } = req.query;
    
    console.log('📊 Fetching issued books for school:', school_id);
    
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    // ✅ FIXED: INNER JOIN + DISTINCT + GROUP BY
    const sql = `
        SELECT DISTINCT
            ib.id,
            ib.issue_id,
            ib.book_id,
            ib.school_id,
            ib.session_id,
            ib.student_id,
            ib.class_id,
            ib.section_id,
            ib.issue_date,
            ib.due_date,
            ib.return_date,
            ib.status,
            ib.fine_id,
            ib.fine_paid,
            ib.days_overdue,
            ib.fine_amount,
            ib.created_at,
            ib.created_by,
            b.title as book_title,
            b.book_id as book_code,
            sr.student_name,
            cm.class_name,
            sm.section_name,
            sess.session_name
        FROM library_issued_books ib
        INNER JOIN master_library_books b ON ib.book_id = b.book_id 
            AND ib.school_id = b.school_id
        INNER JOIN student_registration sr ON ib.student_id = sr.student_id 
            AND ib.school_id = sr.school_id
            AND sr.status = 'Active'
        INNER JOIN class_master cm ON ib.class_id = cm.class_id
        INNER JOIN section_master sm ON ib.section_id = sm.section_id
        INNER JOIN master_session sess ON ib.session_id = sess.session_id
        WHERE ib.school_id = ?
        GROUP BY 
            ib.id,
            ib.issue_id,
            ib.book_id,
            ib.school_id,
            ib.session_id,
            ib.student_id,
            ib.class_id,
            ib.section_id,
            ib.issue_date,
            ib.due_date,
            ib.return_date,
            ib.status,
            ib.fine_id,
            ib.fine_paid,
            ib.days_overdue,
            ib.fine_amount,
            ib.created_at,
            ib.created_by,
            b.title,
            b.book_id,
            sr.student_name,
            cm.class_name,
            sm.section_name,
            sess.session_name
        ORDER BY ib.id DESC
    `;
    
    db.query(sql, [school_id], (err, result) => {
        if (err) {
            console.error('❌ Error fetching issued books:', err);
            return res.status(500).json({ 
                success: false, 
                error: err.message 
            });
        }
        console.log(`✅ Found ${result?.length || 0} issued books`);
        res.json({ success: true, data: result || [] });
    });
});

// =============================================
// ISSUE BOOK
// =============================================

// =============================================
// ISSUE BOOK - WITH SCHOOL ID (FIXED)
// =============================================
app.post('/erp/library-issue-book', async (req, res) => {
  const { 
    book_id, student_id, class_id, section_id, session_id, 
    issue_date, due_date, created_by, school_id 
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  console.log('📝 Issuing book:', { book_id, student_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!book_id || !student_id || !class_id || !section_id || !session_id || !issue_date || !due_date) {
    return res.status(400).json({ 
      success: false, 
      message: 'Missing required fields' 
    });
  }
  
  // ✅ Check book availability
  const checkSql = "SELECT available_copies FROM master_library_books WHERE book_id = ? AND school_id = ?";
  db.query(checkSql, [book_id, school_id], async (err, bookResult) => {
    if (err) {
      console.error('Book check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (bookResult.length === 0) {
      return res.status(404).json({ success: false, message: 'Book not found for this school' });
    }
    if (parseInt(bookResult[0].available_copies) <= 0) {
      return res.status(400).json({ success: false, message: 'No copies available' });
    }
    
    try {
      const issue_id = await generateIssueId(db);
      const fine_id = await getActiveFineId(db);
      
      const sql = `
        INSERT INTO library_issued_books 
        (issue_id, book_id, school_id, session_id, student_id, class_id, section_id, 
         issue_date, due_date, status, fine_id, fine_paid, created_at, created_by) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      db.query(sql, [
        issue_id, 
        book_id, 
        school_id,  // ✅ ADD school_id
        session_id, 
        student_id, 
        class_id, 
        section_id,
        issue_date, 
        due_date, 
        'Issued', 
        fine_id, 
        'No',
        currentDateTime, 
        created_by || 'admin'
      ], (err, result) => {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({ success: false, error: err.message });
        }
        
        // ✅ Update book copies
        const updateSql = "UPDATE master_library_books SET available_copies = available_copies - 1, issued_copies = issued_copies + 1 WHERE book_id = ? AND school_id = ?";
        db.query(updateSql, [book_id, school_id]);
        
        res.json({ 
          success: true, 
          message: 'Book issued successfully', 
          data: { id: result.insertId, issue_id } 
        });
      });
    } catch (error) {
      console.error('Server error:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });
});

// =============================================
// RETURN BOOK - FIXED
// =============================================

// =============================================
// RETURN BOOK - WITH AUTO FINE PAYMENT RECORD
// =============================================
app.post('/erp/library-return-book', (req, res) => {
  const { issue_id, book_id, school_id } = req.body;
  const currentDateTime = getCurrentDateTime();
  const returnDate = currentDateTime.split(' ')[0];
  
  console.log('📝 Returning book:', { issue_id, book_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!issue_id || !book_id) {
    return res.status(400).json({ success: false, message: 'Issue ID and Book ID are required' });
  }
  
  // ✅ Get issue details
  const getIssueSql = "SELECT due_date, student_id FROM library_issued_books WHERE id = ? AND school_id = ?";
  db.query(getIssueSql, [issue_id, school_id], async (err, issueResult) => {
    if (err) {
      console.error('Error fetching issue:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (issueResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Issue record not found' 
      });
    }
    
    const dueDate = issueResult[0].due_date;
    const studentId = issueResult[0].student_id;
    const fineAmountPerDay = await getActiveFineAmount(db);
    
    const due = new Date(dueDate);
    const ret = new Date(returnDate);
    due.setHours(0, 0, 0, 0);
    ret.setHours(0, 0, 0, 0);
    
    let daysOverdue = 0;
    let fineAmount = 0;
    
    if (ret > due) {
      daysOverdue = Math.ceil((ret - due) / (1000 * 60 * 60 * 24));
      fineAmount = daysOverdue * fineAmountPerDay;
    }
    
    // ✅ Update return status
    const updateSql = `
      UPDATE library_issued_books 
      SET return_date = ?, status = ?, days_overdue = ?, fine_amount = ? 
      WHERE id = ? AND school_id = ?
    `;
    
    db.query(updateSql, [returnDate, 'Returned', daysOverdue, fineAmount, issue_id, school_id], (err, result) => {
      if (err) {
        console.error('Error updating return:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      console.log('✅ Book returned, fineAmount:', fineAmount);
      
      // ✅ ✅ ✅ AUTO CREATE FINE PAYMENT RECORD IF FINE > 0
      if (fineAmount > 0) {
        const payment_id = `PAY${Date.now()}`;
        const receipt_number = `FINE${Date.now()}`;
        
        const insertPaymentSql = `
          INSERT INTO library_fine_payments 
          (payment_id, issue_id, book_id, student_id, fine_amount, paid_amount, payment_date, 
           payment_method, receipt_number, school_id, status, created_at, created_by) 
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        db.query(insertPaymentSql, [
          payment_id, 
          issue_id, 
          book_id, 
          studentId, 
          fineAmount, 
          0,  // paid_amount = 0 (pending)
          returnDate, 
          'pending', 
          receipt_number, 
          school_id, 
          'Pending', 
          currentDateTime, 
          'admin'
        ], (err) => {
          if (err) {
            console.error('❌ Error creating fine payment record:', err);
          } else {
            console.log('✅ Fine payment record created automatically!');
          }
        });
      }
      
      // ✅ Update book copies
      const updateBookSql = "UPDATE master_library_books SET available_copies = available_copies + 1, issued_copies = issued_copies - 1 WHERE book_id = ? AND school_id = ?";
      db.query(updateBookSql, [book_id, school_id], (err) => {
        if (err) console.error('Error updating book copies:', err);
      });
      
      res.json({ 
        success: true, 
        message: 'Book returned successfully', 
        data: { daysOverdue, fineAmount, hasFine: fineAmount > 0 } 
      });
    });
  });
});
// =============================================
// GENERATE FINE PAYMENT ID
// =============================================

const generateFinePaymentId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT payment_id FROM library_fine_payments ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'PAY00001';
      if (result.length > 0 && result[0].payment_id) {
        const match = result[0].payment_id.match(/\d+/);
        if (match) newId = `PAY${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// =============================================
// =============================================
// =============================================
// GET FINE PAYMENTS - COMPLETE FIXED (NO GROUP BY ERROR)
// =============================================
app.get('/erp/library-fine-payments', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching fine payments for school:', school_id);
  
  let sql = `
    SELECT DISTINCT
      fp.id,
      fp.payment_id,
      fp.issue_id,
      fp.book_id,
      fp.student_id,
      fp.fine_amount,
      fp.paid_amount,
      fp.payment_date,
      fp.payment_method,
      fp.receipt_number,
      fp.school_id,
      fp.status,
      fp.created_at,
      fp.created_by,
      sr.student_name,
      b.title as book_title
    FROM library_fine_payments fp
    LEFT JOIN student_registration sr ON fp.student_id = sr.student_id
    LEFT JOIN master_library_books b ON fp.book_id = b.book_id
    WHERE fp.status IN ('Active', 'Pending', 'Paid') OR fp.status IS NULL
  `;
  const params = [];
  
  if (school_id && school_id !== 'undefined' && school_id !== 'null' && school_id !== '') {
    sql += ' AND fp.school_id = ?';
    params.push(school_id);
  }
  
  // ✅ ✅ ✅ CRITICAL FIX: Added ALL non-aggregated columns to GROUP BY
  sql += `
    GROUP BY 
      fp.id,
      fp.payment_id,
      fp.issue_id,
      fp.book_id,
      fp.student_id,
      fp.fine_amount,
      fp.paid_amount,
      fp.payment_date,
      fp.payment_method,
      fp.receipt_number,
      fp.school_id,
      fp.status,
      fp.created_at,
      fp.created_by,
      sr.student_name,
      b.title
    ORDER BY fp.id DESC
  `;
  
  console.log('📝 SQL Query:', sql);
  console.log('📝 Params:', params);
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('❌ Error fetching fine payments:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    console.log(`✅ Found ${result?.length || 0} fine payments`);
    res.json({ success: true, data: result || [] });
  });
});
// =============================================
// PAY FINE
// =============================================



// =============================================
// BOOKS API
// =============================================

const generateBookId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT book_id FROM master_library_books ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'BK00001';
      if (result.length > 0 && result[0].book_id) {
        const match = result[0].book_id.match(/\d+/);
        if (match) newId = `BK${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// =============================================
// =============================================
// GET ALL BOOKS - COMPLETE FIXED (NO DUPLICATES)
// =============================================
app.get('/erp/library-books', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching books for school:', school_id);
  
  // ✅ FIXED: Removed DISTINCT and GROUP BY
  let sql = `
    SELECT 
      b.id,
      b.book_id,
      b.school_id,
      b.title,
      b.author_id,
      b.publisher_id,
      b.category_id,
      b.edition_id,
      b.total_copies,
      b.available_copies,
      b.issued_copies,
      b.location_id,
      b.rack_no_id,
      b.price,
      b.status,
      b.added_date,
      b.created_at,
      b.created_by,
      a.author_name,
      p.publisher_name,
      c.category_name,
      e.edition_name,
      l.location_name,
      r.rack_no_name
    FROM master_library_books b
    LEFT JOIN master_author a ON b.author_id = a.author_id
    LEFT JOIN master_publisher p ON b.publisher_id = p.publisher_id
    LEFT JOIN library_categories c ON b.category_id = c.category_id
    LEFT JOIN master_edition e ON b.edition_id = e.edition_id
    LEFT JOIN master_location l ON b.location_id = l.location_id
    LEFT JOIN class_rack_no r ON b.rack_no_id = r.rack_no_id
    WHERE b.status = 'Active'
  `;
  
  const params = [];
  
  if (school_id && school_id !== 'undefined' && school_id !== 'null') {
    sql += ' AND b.school_id = ?';
    params.push(school_id);
  }
  
  sql += ' ORDER BY b.id DESC';
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching books:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    console.log(`✅ Found ${result?.length || 0} books`);
    res.json({ success: true, data: result || [] });
  });
});
// =============================================
// CREATE BOOK - WITH SCHOOL ID (FIXED)
// =============================================
app.post('/erp/library-books', async (req, res) => {
  const { 
    title, author_id, publisher_id, category_id, edition_id, 
    total_copies, available_copies, location_id, rack_no_id, price, 
    created_by, school_id
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  console.log('📝 Adding book:', { title, school_id });
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!title) {
    return res.status(400).json({ success: false, message: 'Title is required' });
  }
  if (!category_id) {
    return res.status(400).json({ success: false, message: 'Category is required' });
  }
  if (!total_copies) {
    return res.status(400).json({ success: false, message: 'Total copies is required' });
  }
  
  try {
    const book_id = await generateBookId(db);
    const issued_copies = 0;
    const finalAvailableCopies = available_copies || total_copies;
    
    const sql = `
      INSERT INTO master_library_books 
      (book_id, school_id, title, author_id, publisher_id, category_id, edition_id, 
       total_copies, available_copies, issued_copies, location_id, rack_no_id, price, 
       status, added_date, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      book_id, 
      school_id,  // ✅ ADD school_id
      title, 
      author_id || null, 
      publisher_id || null, 
      category_id, 
      edition_id || null,
      total_copies, 
      finalAvailableCopies, 
      issued_copies, 
      location_id || null, 
      rack_no_id || null, 
      price || null,
      'Active', 
      currentDateTime.split(' ')[0], 
      currentDateTime, 
      created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ 
        success: true, 
        message: 'Book added successfully', 
        data: { id: result.insertId, book_id } 
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});


// =============================================
// UPDATE BOOK - WITH SCHOOL ID (FIXED)
// =============================================
app.put('/erp/library-books/:id', (req, res) => {
  const { id } = req.params;
  const { 
    title, author_id, publisher_id, category_id, edition_id, 
    total_copies, available_copies, location_id, rack_no_id, price, 
    status, updated_by, school_id
  } = req.body;
  
  console.log('📝 Updating book:', { id, school_id });
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if book exists and belongs to this school
  const checkSql = "SELECT id FROM master_library_books WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Book not found for this school' 
      });
    }
    
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      UPDATE master_library_books 
      SET title = ?, author_id = ?, publisher_id = ?, category_id = ?, edition_id = ?, 
          total_copies = ?, available_copies = ?, location_id = ?, rack_no_id = ?, 
          price = ?, status = ?, updated_at = ?, updated_by = ?
      WHERE id = ? AND school_id = ?
    `;
    
    db.query(sql, [
      title, 
      author_id || null, 
      publisher_id || null, 
      category_id, 
      edition_id || null,
      total_copies, 
      available_copies, 
      location_id || null, 
      rack_no_id || null, 
      price || null,
      status || 'Active', 
      currentDateTime, 
      updated_by || 'admin',
      id, 
      school_id
    ], (err) => {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Book updated successfully' });
    });
  });
});

// =============================================
// DELETE BOOK - WITH SCHOOL ID (FIXED)
// =============================================
app.delete('/erp/library-books/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  console.log('🗑️ Deleting book:', { id, school_id });
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if book exists and belongs to this school
  const checkSql = "SELECT id, book_id FROM master_library_books WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Book not found for this school' 
      });
    }
    
    // ✅ Check if book is issued
    const bookId = checkResult[0].book_id;
    const checkIssueSql = "SELECT COUNT(*) as count FROM library_issued_books WHERE book_id = ? AND return_date IS NULL";
    db.query(checkIssueSql, [bookId], (err, issueResult) => {
      if (err) {
        return res.status(500).json({ success: false, error: err.message });
      }
      
      if (issueResult[0].count > 0) {
        return res.status(400).json({ 
          success: false, 
          message: `Cannot delete: This book is currently issued to ${issueResult[0].count} student(s)` 
        });
      }
      
      // ✅ Delete book with school_id
      const deleteSql = "DELETE FROM master_library_books WHERE id = ? AND school_id = ?";
      db.query(deleteSql, [id, school_id], (err) => {
        if (err) {
          console.error('Delete error:', err);
          return res.status(500).json({ success: false, error: err.message });
        }
        res.json({ success: true, message: 'Book deleted successfully' });
      });
    });
  });
});

// =============================================
// LIBRARY CARD REQUESTS API
// =============================================

const generateRequestId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT request_id FROM library_card_requests ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'REQ00001';
      if (result.length > 0 && result[0].request_id) {
        const match = result[0].request_id.match(/\d+/);
        if (match) newId = `REQ${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// =============================================
// GET CARD REQUESTS - WITH SCHOOL ID (FIXED)
// =============================================
// =============================================
// GET CARD REQUESTS - COMPLETE FIXED (NO DUPLICATES)
// =============================================
// =============================================
// GET CARD REQUESTS - FIXED (No Duplicates)
// =============================================
app.get('/erp/library-card-requests', (req, res) => {
    const { school_id } = req.query;
    
    console.log('📊 Fetching card requests for school:', school_id);
    
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    // ✅ FIXED: INNER JOIN + DISTINCT + GROUP BY
    const sql = `
        SELECT DISTINCT
            cr.id,
            cr.request_id,
            cr.school_id,
            cr.student_id,
            cr.class_id,
            cr.session_id,
            cr.card_fee,
            cr.fee_paid,
            cr.payment_date,
            cr.payment_mode,
            cr.receipt_number,
            cr.card_status,
            cr.card_issued_date,
            cr.card_expiry_date,
            cr.status,
            cr.created_at,
            cr.created_by,
            sr.student_name,
            cm.class_name,
            sess.session_name
        FROM library_card_requests cr
        INNER JOIN student_registration sr ON cr.student_id = sr.student_id 
            AND cr.school_id = sr.school_id
            AND sr.status = 'Active'
        INNER JOIN class_master cm ON cr.class_id = cm.class_id
        INNER JOIN master_session sess ON cr.session_id = sess.session_id
        WHERE cr.school_id = ?
            AND cr.status = 'Active'
        GROUP BY 
            cr.id,
            cr.request_id,
            cr.school_id,
            cr.student_id,
            cr.class_id,
            cr.session_id,
            cr.card_fee,
            cr.fee_paid,
            cr.payment_date,
            cr.payment_mode,
            cr.receipt_number,
            cr.card_status,
            cr.card_issued_date,
            cr.card_expiry_date,
            cr.status,
            cr.created_at,
            cr.created_by,
            sr.student_name,
            cm.class_name,
            sess.session_name
        ORDER BY cr.id DESC
    `;
    
    db.query(sql, [school_id], (err, result) => {
        if (err) {
            console.error('❌ Error fetching card requests:', err);
            return res.status(500).json({ 
                success: false, 
                error: err.message 
            });
        }
        console.log(`✅ Found ${result?.length || 0} card requests`);
        res.json({ success: true, data: result || [] });
    });
});

// =============================================
// CREATE CARD REQUEST - WITH SCHOOL ID (FIXED)
// =============================================
// ✅ CREATE CARD REQUEST - WITH SCHOOL ID (FIXED)
app.post('/erp/library-card-requests', async (req, res) => {
  const { student_id, class_id, session_id, card_fee, payment_mode, created_by, school_id } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  console.log('📝 Card request:', { student_id, class_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!student_id) {
    return res.status(400).json({ success: false, message: 'Student ID is required' });
  }
  if (!class_id) {
    return res.status(400).json({ success: false, message: 'Class ID is required' });
  }
  
  try {
    const request_id = await generateRequestId(db);
    const receipt_number = `CR${Date.now()}`;
    
    const sql = `
      INSERT INTO library_card_requests 
      (request_id, school_id, student_id, class_id, session_id, card_fee, fee_paid, payment_date, 
       payment_mode, receipt_number, card_status, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      request_id, 
      school_id,
      student_id, 
      class_id, 
      session_id || null, 
      card_fee || '100', 
      'Yes', 
      currentDateTime.split(' ')[0],
      payment_mode || 'cash', 
      receipt_number, 
      'Pending', 
      'Active', 
      currentDateTime, 
      created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ 
        success: true, 
        message: 'Card request submitted successfully', 
        data: { id: result.insertId, request_id, receipt_number } 
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});


// =============================================
// UPDATE CARD STATUS - WITH SCHOOL ID (FIXED)
// =============================================
// ✅ UPDATE CARD STATUS - WITH SCHOOL ID (FIXED)
app.put('/erp/library-card-requests/:id/status', (req, res) => {
  const { id } = req.params;
  const { card_status, school_id } = req.body;
  const currentDateTime = getCurrentDateTime();
  const expiryDate = new Date();
  expiryDate.setFullYear(expiryDate.getFullYear() + 1);
  
  console.log('📝 Updating card status:', { id, card_status, school_id });
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  const checkSql = "SELECT id FROM library_card_requests WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Card request not found for this school' 
      });
    }
    
    const sql = `
      UPDATE library_card_requests 
      SET card_status = ?, card_issued_date = ?, card_expiry_date = ?, updated_at = ?
      WHERE id = ? AND school_id = ?
    `;
    
    db.query(sql, [
      card_status, 
      currentDateTime.split(' ')[0], 
      expiryDate.toISOString().split('T')[0], 
      currentDateTime,
      id, 
      school_id
    ], (err) => {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: `Card ${card_status} successfully` });
    });
  });
});

// =============================================
// PAY FINE - SINGLE CORRECT API
// =============================================
// =============================================
// PAY FINE - WITH SCHOOL ID (FIXED)
// =============================================
app.post('/erp/library-pay-fine', async (req, res) => {
  const { 
    issue_id, book_id, student_id, fine_amount, paid_amount, 
    payment_method, created_by, school_id 
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const paymentDate = currentDateTime.split(' ')[0];
  
  console.log('💰 Paying fine:', { issue_id, student_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!issue_id) {
    return res.status(400).json({ success: false, message: 'Issue ID is required' });
  }
  if (!book_id) {
    return res.status(400).json({ success: false, message: 'Book ID is required' });
  }
  if (!student_id) {
    return res.status(400).json({ success: false, message: 'Student ID is required' });
  }
  if (!paid_amount || paid_amount <= 0) {
    return res.status(400).json({ success: false, message: 'Valid paid amount is required' });
  }
  
  try {
    const payment_id = await generateFinePaymentId(db);
    const receipt_number = `FINE${Date.now()}`;
    
    const sql = `
      INSERT INTO library_fine_payments 
      (payment_id, issue_id, book_id, student_id, fine_amount, paid_amount, payment_date, 
       payment_method, receipt_number, school_id, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      payment_id, 
      issue_id, 
      book_id, 
      student_id, 
      fine_amount || paid_amount, 
      paid_amount, 
      paymentDate,
      payment_method, 
      receipt_number,
      school_id,  // ✅ ADD school_id
      'Paid', 
      currentDateTime, 
      created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      // ✅ Update issued book - mark fine as paid
      const updateIssueSql = "UPDATE library_issued_books SET fine_paid = 'Yes' WHERE id = ? AND school_id = ?";
      db.query(updateIssueSql, [issue_id, school_id], (err) => {
        if (err) console.error('Error updating fine paid status:', err);
      });
      
      res.json({ 
        success: true, 
        message: 'Fine paid successfully', 
        data: { 
          id: result.insertId, 
          payment_id: payment_id, 
          receipt_number: receipt_number 
        } 
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});


// =============================================
// UPDATE FINE PAYMENT - WITH SCHOOL ID (FIXED)
// =============================================
app.put('/erp/library-fine-payments/:id', (req, res) => {
  const { id } = req.params;
  const { 
    fine_amount, paid_amount, payment_method, updated_by, school_id 
  } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  console.log('📝 Updating fine payment:', { id, school_id });
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if payment exists and belongs to this school
  const checkSql = "SELECT id FROM library_fine_payments WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Fine payment not found for this school' 
      });
    }
    
    const sql = `
      UPDATE library_fine_payments 
      SET fine_amount = ?, paid_amount = ?, payment_method = ?, 
          updated_at = ?, updated_by = ?
      WHERE id = ? AND school_id = ?
    `;
    
    db.query(sql, [
      fine_amount, 
      paid_amount, 
      payment_method,
      currentDateTime, 
      updated_by || 'admin',
      id, 
      school_id
    ], (err) => {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Fine payment updated successfully' });
    });
  });
});

// =============================================
// DELETE FINE PAYMENT - WITH SCHOOL ID (FIXED)
// =============================================
app.delete('/erp/library-fine-payments/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  const currentDateTime = getCurrentDateTime();
  
  console.log('🗑️ Deleting fine payment:', { id, school_id });
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if payment exists and belongs to this school
  const checkSql = "SELECT id FROM library_fine_payments WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Fine payment not found for this school' 
      });
    }
    
    const sql = "UPDATE library_fine_payments SET status = 'Inactive', updated_at = ? WHERE id = ? AND school_id = ?";
    db.query(sql, [currentDateTime, id, school_id], (err) => {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Fine payment deleted successfully' });
    });
  });
});

// =============================================
// UPDATE ISSUED BOOK DUE DATE - WITH SCHOOL ID
// =============================================
app.put('/erp/library-issued-books/:id', (req, res) => {
  const { id } = req.params;
  const { due_date, school_id } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  console.log('📝 Updating issued book due date:', { id, due_date, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!due_date) {
    return res.status(400).json({ 
      success: false, 
      message: 'Due date is required' 
    });
  }
  
  // ✅ Check if record exists and belongs to this school
  const checkSql = "SELECT id, due_date FROM library_issued_books WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Issued book record not found for this school' 
      });
    }
    
    // ✅ Update due date
    const sql = `
      UPDATE library_issued_books 
      SET due_date = ?, updated_at = ?, updated_by = 'admin'
      WHERE id = ? AND school_id = ?
    `;
    
    db.query(sql, [due_date, currentDateTime, id, school_id], (err, result) => {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      console.log('✅ Due date updated successfully for ID:', id);
      res.json({ 
        success: true, 
        message: 'Due date updated successfully' 
      });
    });
  });
});

// =============================================
// DELETE ISSUED BOOK RECORD - WITH SCHOOL ID
// =============================================
app.delete('/erp/library-issued-books/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  console.log('🗑️ Deleting issued book record:', { id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if record exists and belongs to this school
  const checkSql = "SELECT id, book_id FROM library_issued_books WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Issued book record not found for this school' 
      });
    }
    
    const bookId = checkResult[0].book_id;
    
    // ✅ If book is issued, increase available copies
    const updateBookSql = `
      UPDATE master_library_books 
      SET available_copies = available_copies + 1, 
          issued_copies = issued_copies - 1 
      WHERE book_id = ? AND school_id = ?
    `;
    
    db.query(updateBookSql, [bookId, school_id], (err) => {
      if (err) {
        console.error('Error updating book copies:', err);
        // Continue with deletion even if book update fails
      }
      
      // ✅ Delete the issued record
      const deleteSql = "DELETE FROM library_issued_books WHERE id = ? AND school_id = ?";
      db.query(deleteSql, [id, school_id], (err) => {
        if (err) {
          console.error('Delete error:', err);
          return res.status(500).json({ success: false, error: err.message });
        }
        
        console.log('✅ Issued book record deleted successfully:', id);
        res.json({ 
          success: true, 
          message: 'Issued book record deleted successfully' 
        });
      });
    });
  });
});

// =============================================
// MANUALLY ADD FINE PAYMENT - WITH SCHOOL ID
// =============================================
app.post('/erp/library-fine-payments/manual', async (req, res) => {
  const { 
    issue_id, book_id, student_id, fine_amount, paid_amount, 
    payment_method, created_by, school_id 
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const paymentDate = currentDateTime.split(' ')[0];
  
  console.log('💰 Manual Fine Payment:', { issue_id, student_id, school_id, fine_amount, paid_amount });
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!issue_id) {
    return res.status(400).json({ success: false, message: 'Issue ID is required' });
  }
  if (!book_id) {
    return res.status(400).json({ success: false, message: 'Book ID is required' });
  }
  if (!student_id) {
    return res.status(400).json({ success: false, message: 'Student ID is required' });
  }
  if (!paid_amount || paid_amount <= 0) {
    return res.status(400).json({ success: false, message: 'Valid paid amount is required' });
  }
  
  try {
    const payment_id = `PAY${Date.now()}`;
    const receipt_number = `FINE${Date.now()}`;
    
    // Check if payment already exists for this issue
    const checkSql = "SELECT id FROM library_fine_payments WHERE issue_id = ? AND school_id = ?";
    const checkResult = await new Promise((resolve, reject) => {
      db.query(checkSql, [issue_id, school_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    if (checkResult.length > 0) {
      // Update existing payment
      const updateSql = `
        UPDATE library_fine_payments 
        SET fine_amount = ?, paid_amount = ?, payment_method = ?, 
            payment_date = ?, receipt_number = ?, 
            updated_at = ?, updated_by = ?
        WHERE issue_id = ? AND school_id = ?
      `;
      
      await new Promise((resolve, reject) => {
        db.query(updateSql, [
          fine_amount, paid_amount, payment_method, 
          paymentDate, receipt_number,
          currentDateTime, created_by || 'admin',
          issue_id, school_id
        ], (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    } else {
      // Insert new payment
      const insertSql = `
        INSERT INTO library_fine_payments 
        (payment_id, issue_id, book_id, student_id, fine_amount, paid_amount, payment_date, 
         payment_method, receipt_number, school_id, status, created_at, created_by) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      await new Promise((resolve, reject) => {
        db.query(insertSql, [
          payment_id, issue_id, book_id, student_id, 
          fine_amount || paid_amount, paid_amount, paymentDate,
          payment_method, receipt_number, school_id, 
          'Paid', currentDateTime, created_by || 'admin'
        ], (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }
    
    // Update issued book - mark fine as paid
    const updateIssueSql = "UPDATE library_issued_books SET fine_paid = 'Yes', updated_at = ? WHERE id = ? AND school_id = ?";
    await new Promise((resolve, reject) => {
      db.query(updateIssueSql, [currentDateTime, issue_id, school_id], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    
    res.json({ 
      success: true, 
      message: 'Fine payment recorded successfully', 
      data: { 
        receipt_number: receipt_number,
        payment_id: payment_id
      } 
    });
    
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to record fine payment', 
      error: error.message 
    });
  }
});



// =========================
// EXPENSE HEAD MASTER API
// =========================

// GET all expense heads
// =============================================
// GET EXPENSE HEADS - WITH SCHOOL ID (FIXED)
// =============================================
// =============================================
// GET EXPENSE HEADS - WITHOUT SCHOOL ID (TEMPORARY)
// =============================================
// GET all expense heads
app.get('/erp/expense-heads', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching expense heads for school:', school_id);
  
  // ✅ TEMPORARY: Remove school_id filter if column doesn't exist
  let sql = "SELECT * FROM expense_head WHERE status = 'Active' OR status IS NULL ORDER BY expense_head_name ASC";
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching expense heads:', err);
      return res.status(500).json({ 
        success: false, 
        message: 'Error fetching data', 
        error: err.message 
      });
    }
    console.log(`✅ Found ${result?.length || 0} expense heads`);
    res.json({
      success: true,
      data: result || []
    });
  });
});

// =============================================
// UPDATE EXPENSE HEAD - WITH SCHOOL ID
// =============================================
app.put('/erp/expense-heads/:id', (req, res) => {
  const { id } = req.params;
  const {
    school_id,
    expense_head_name,
    status,
    updated_by
  } = req.body;

  console.log('📝 Updating expense head:', { id, school_id });

  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }

  if (!expense_head_name || !expense_head_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Expense head name is required'
    });
  }

  // ✅ Check if expense head exists and belongs to this school
  const checkSql = "SELECT id FROM expense_head WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking expense head',
        error: err.message
      });
    }

    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Expense head not found for this school'
      });
    }

    // ✅ FIXED: Remove updated_at - table doesn't have this column
    const sql = `
      UPDATE expense_head 
      SET 
        expense_head_name = ?,
        status = ?
      WHERE id = ? AND school_id = ?
    `;

    db.query(sql, [
      expense_head_name.trim(),
      status || 'Active',
      id,
      school_id
    ], (err, result) => {
      if (err) {
        console.error('❌ Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err.message
        });
      }

      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Expense head not found'
        });
      }

      console.log('✅ Expense head updated successfully, ID:', id);
      res.json({
        success: true,
        message: 'Expense head updated successfully'
      });
    });
  });
});

// GET single expense head
app.get('/erp/expense-heads/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM expense_head WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// Function to generate Expense Head ID (EXP0001, EXP0002 format)
const generateExpenseHeadId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT expense_head_id FROM expense_head ORDER BY id DESC LIMIT 1";
    db.query(sql, function (err, result) {
      if (err) return reject(err);
      
      let newId = 'EXP0001';
      if (result.length > 0 && result[0].expense_head_id) {
        const lastId = result[0].expense_head_id;
        const numMatch = lastId.match(/\d+/);
        if (numMatch) {
          const lastNum = parseInt(numMatch[0]);
          const nextNum = lastNum + 1;
          newId = `EXP${nextNum.toString().padStart(4, '0')}`;
        }
      }
      resolve(newId);
    });
  });
};

// POST - Create new expense head
// =============================================
// CREATE EXPENSE HEAD - WITH SCHOOL ID (FIXED)
// =============================================
app.post('/erp/expense-heads', async (req, res) => {
  const {
    school_id,
    expense_head_name,
    status,
    created_by
  } = req.body;
  
  console.log('📝 Creating expense head:', { expense_head_name, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!expense_head_name || !expense_head_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Expense head name is required'
    });
  }
  
  try {
    const expense_head_id = await generateExpenseHeadId(db);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO expense_head
      (school_id, expense_head_id, expense_head_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      school_id,  // ✅ ADD school_id
      expense_head_id, 
      expense_head_name.trim(), 
      status || 'Active', 
      currentDateTime, 
      created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({
          success: false,
          message: 'Insert failed',
          error: err.message
        });
      }
      
      res.json({
        success: true,
        message: 'Expense head added successfully',
        data: {
          id: result.insertId,
          expense_head_id: expense_head_id
        }
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// PUT - Update expense head
// =============================================
// UPDATE EXPENSE - WITH SCHOOL ID (FIXED)
// =============================================
app.put('/erp/expenses/:id', (req, res) => {
  const { id } = req.params;
  const { 
    expense_head_id, expense_date, amount, description, 
    session_id, month, year, status, updated_by, school_id 
  } = req.body;
  
  console.log('📝 Updating expense:', { id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if expense exists and belongs to this school
  const checkSql = "SELECT id FROM expenses WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Expense not found for this school' 
      });
    }
    
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      UPDATE expenses 
      SET expense_head_id = ?, expense_date = ?, amount = ?, description = ?, 
          session_id = ?, month = ?, year = ?, status = ?, 
          updated_at = ?, updated_by = ?
      WHERE id = ? AND school_id = ?
    `;
    
    db.query(sql, [
      expense_head_id, expense_date, amount, description || null,
      session_id || null, month, year, status || 'Active',
      currentDateTime, updated_by || 'admin',
      id, school_id
    ], (err) => {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Expense updated successfully' });
    });
  });
});

// DELETE - Delete expense head
app.delete('/erp/expense-heads/:id', function (req, res) {
  const id = req.params.id;
  
  // First check if this expense head is used in any expenses
  const checkSql = "SELECT COUNT(*) as count FROM expenses WHERE expense_head_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking expense head usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This expense head is used by ${checkResult[0].count} expense(s)`
      });
    }
    
    const sql = "DELETE FROM expense_head WHERE id = ?";
    db.query(sql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Expense head deleted successfully',
        result
      });
    });
  });
});

// =============================================
// GET ALL EXPENSES - WITH SCHOOL ID (FIXED)
// =============================================
// GET ALL EXPENSES - WITH SCHOOL ID (FIXED)
app.get('/erp/expenses', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching expenses for school:', school_id);
  
  let sql = `
    SELECT e.*, eh.expense_head_name
    FROM expenses e
    LEFT JOIN expense_head eh ON e.expense_head_id = eh.expense_head_id
    WHERE e.status = 'Active'
  `;
  const params = [];
  
  if (school_id && school_id !== 'undefined' && school_id !== 'null' && school_id !== '') {
    sql += ' AND e.school_id = ?';
    params.push(school_id);
  }
  
  sql += ' ORDER BY e.id DESC';
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching expenses:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    console.log(`✅ Found ${result?.length || 0} expenses`);
    res.json({ success: true, data: result });
  });
});
// POST - Create expense
// =============================================
// CREATE EXPENSE - WITH SCHOOL ID (FIXED)
// =============================================
app.post('/erp/expenses', async (req, res) => {
  const { 
    expense_head_id, expense_date, amount, description, 
    session_id, month, year, status, created_by, school_id 
  } = req.body;
  
  const expense_id = `EXP${Date.now()}`;
  const currentDateTime = getCurrentDateTime();
  
  console.log('📝 Creating expense:', { expense_head_id, amount, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!expense_head_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Expense head is required' 
    });
  }
  
  if (!amount || amount <= 0) {
    return res.status(400).json({ 
      success: false, 
      message: 'Valid amount is required' 
    });
  }
  
  const sql = `
    INSERT INTO expenses 
    (expense_id, school_id, expense_head_id, expense_date, amount, description, 
     session_id, month, year, status, created_at, created_by) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  
  db.query(sql, [
    expense_id, 
    school_id,  // ✅ ADD school_id
    expense_head_id, 
    expense_date, 
    amount, 
    description || null,
    session_id || null, 
    month || new Date().getMonth() + 1, 
    year || new Date().getFullYear(), 
    status || 'Active', 
    currentDateTime, 
    created_by || 'admin'
  ], (err, result) => {
    if (err) {
      console.error('Insert error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ 
      success: true, 
      message: 'Expense added successfully', 
      data: { id: result.insertId, expense_id } 
    });
  });
});



// PUT - Update expense
// =============================================
// UPDATE EXPENSE - WITH SCHOOL ID (FIXED)
// =============================================
app.put('/erp/expenses/:id', (req, res) => {
  const { id } = req.params;
  const { 
    expense_head_id, expense_date, amount, description, 
    session_id, month, year, status, updated_by, school_id 
  } = req.body;
  
  console.log('📝 Updating expense:', { id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if expense exists and belongs to this school
  const checkSql = "SELECT id FROM expenses WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Expense not found for this school' 
      });
    }
    
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      UPDATE expenses 
      SET expense_head_id = ?, expense_date = ?, amount = ?, description = ?, 
          session_id = ?, month = ?, year = ?, status = ?, 
          updated_at = ?, updated_by = ?
      WHERE id = ? AND school_id = ?
    `;
    
    db.query(sql, [
      expense_head_id, expense_date, amount, description || null,
      session_id || null, month, year, status || 'Active',
      currentDateTime, updated_by || 'admin',
      id, school_id
    ], (err) => {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Expense updated successfully' });
    });
  });
});
// DELETE - Delete expense
// =============================================
// DELETE EXPENSE - WITH SCHOOL ID (FIXED)
// =============================================
app.delete('/erp/expenses/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  console.log('🗑️ Deleting expense:', { id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if expense exists and belongs to this school
  const checkSql = "SELECT id FROM expenses WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Expense not found for this school' 
      });
    }
    
    const sql = "DELETE FROM expenses WHERE id = ? AND school_id = ?";
    db.query(sql, [id, school_id], (err) => {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Expense deleted successfully' });
    });
  });
});




// =============================================
// GET FINANCIAL SUMMARY - NET PROFIT/LOSS
// =============================================
app.get('/erp/financial-summary', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching financial summary for school:', school_id);
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Total Fee Collected (current month)
  const currentMonth = new Date().toLocaleString('default', { month: 'long' });
  const currentYear = new Date().getFullYear();
  
  const feeSql = `
    SELECT COALESCE(SUM(CAST(paid_amount AS DECIMAL(10,2))), 0) as total_fee
    FROM fee_payments
    WHERE school_id = ? 
      AND month = ?
      AND year = ?
      AND status = 'Active'
  `;
  
  db.query(feeSql, [school_id, currentMonth, currentYear], (err, feeResult) => {
    if (err) {
      console.error('Error fetching fee total:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    const totalFeeCollected = parseFloat(feeResult[0]?.total_fee || 0);
    
    // ✅ Total Staff Salary (current month)
    const salarySql = `
      SELECT COALESCE(SUM(CAST(total_salary AS DECIMAL(10,2))), 0) as total_salary
      FROM employee_salary
      WHERE school_id = ? 
        AND month = ?
        AND year = ?
    `;
    
    db.query(salarySql, [school_id, currentMonth, currentYear], (err, salaryResult) => {
      if (err) {
        console.error('Error fetching salary total:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      
      const totalStaffSalary = parseFloat(salaryResult[0]?.total_salary || 0);
      
      // ✅ Total Expenses (current month)
      const expenseSql = `
        SELECT COALESCE(SUM(CAST(amount AS DECIMAL(10,2))), 0) as total_expense
        FROM expenses
        WHERE school_id = ? 
          AND month = ?
          AND year = ?
          AND status = 'Active'
      `;
      
      db.query(expenseSql, [school_id, currentMonth, currentYear], (err, expenseResult) => {
        if (err) {
          console.error('Error fetching expense total:', err);
          return res.status(500).json({ 
            success: false, 
            error: err.message 
          });
        }
        
        const totalExpenses = parseFloat(expenseResult[0]?.total_expense || 0);
        
        // ✅ Calculate Net Profit/Loss
        const netProfitLoss = totalFeeCollected - totalStaffSalary - totalExpenses;
        const isProfit = netProfitLoss >= 0;
        
        res.json({
          success: true,
          data: {
            total_fee_collected: totalFeeCollected,
            total_staff_salary: totalStaffSalary,
            total_expenses: totalExpenses,
            net_profit_loss: netProfitLoss,
            is_profit: isProfit,
            month: currentMonth,
            year: currentYear,
            // ✅ Previous month comparison
            previous_month: new Date(new Date().setMonth(new Date().getMonth() - 1)).toLocaleString('default', { month: 'long' })
          }
        });
      });
    });
  });
});

// =============================================
// GET FINANCIAL SUMMARY - MONTH WISE (For Charts)
// =============================================
app.get('/erp/financial-summary-monthly', (req, res) => {
  const { school_id, year } = req.query;
  
  console.log('📊 Fetching monthly financial summary for school:', school_id);
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const targetYear = year || new Date().getFullYear();
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 
                  'July', 'August', 'September', 'October', 'November', 'December'];
  
  let results = [];
  let completed = 0;
  
  months.forEach((month, index) => {
    const monthNumber = index + 1;
    
    // Fee collected
    const feeSql = `
      SELECT COALESCE(SUM(CAST(paid_amount AS DECIMAL(10,2))), 0) as total
      FROM fee_payments
      WHERE school_id = ? AND month = ? AND year = ? AND status = 'Active'
    `;
    
    db.query(feeSql, [school_id, month, targetYear], (err, feeResult) => {
      if (err) {
        console.error('Error:', err);
        results.push({ month, fee: 0, salary: 0, expense: 0, profit: 0 });
        completed++;
        if (completed === months.length) {
          res.json({ success: true, data: results });
        }
        return;
      }
      
      const fee = parseFloat(feeResult[0]?.total || 0);
      
      // Salary
      const salarySql = `
        SELECT COALESCE(SUM(CAST(total_salary AS DECIMAL(10,2))), 0) as total
        FROM employee_salary
        WHERE school_id = ? AND month = ? AND year = ?
      `;
      
      db.query(salarySql, [school_id, month, targetYear], (err, salaryResult) => {
        if (err) {
          console.error('Error:', err);
          results.push({ month, fee, salary: 0, expense: 0, profit: 0 });
          completed++;
          if (completed === months.length) {
            res.json({ success: true, data: results });
          }
          return;
        }
        
        const salary = parseFloat(salaryResult[0]?.total || 0);
        
        // Expense
        const expenseSql = `
          SELECT COALESCE(SUM(CAST(amount AS DECIMAL(10,2))), 0) as total
          FROM expenses
          WHERE school_id = ? AND month = ? AND year = ? AND status = 'Active'
        `;
        
        db.query(expenseSql, [school_id, month, targetYear], (err, expenseResult) => {
          if (err) {
            console.error('Error:', err);
            results.push({ month, fee, salary, expense: 0, profit: 0 });
            completed++;
            if (completed === months.length) {
              res.json({ success: true, data: results });
            }
            return;
          }
          
          const expense = parseFloat(expenseResult[0]?.total || 0);
          const profit = fee - salary - expense;
          
          results.push({
            month,
            month_number: monthNumber,
            fee_collected: fee,
            staff_salary: salary,
            expenses: expense,
            net_profit: profit,
            is_profit: profit >= 0
          });
          
          completed++;
          if (completed === months.length) {
            res.json({ success: true, data: results });
          }
        });
      });
    });
  });
});

console.log('✅ Financial Summary APIs loaded');

// Add this to your server.js

// Get attendance summary for all students
// =============================================
// FIXED: ATTENDANCE SUMMARY - COUNTS ALL STUDENTS
// =============================================
app.get('/erp/attendance-summary-all', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Attendance Summary Request - School:', school_id);
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ STEP 1: Get total active students for this school
  const totalSql = `
    SELECT COUNT(DISTINCT sr.student_id) as total
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id AND sr.school_id = sd.school_id
    WHERE sr.school_id = ? 
      AND sr.status = 'Active' 
      AND sd.status = 'Active'
  `;
  
  db.query(totalSql, [school_id], (err, totalResult) => {
    if (err) {
      console.error('❌ Error fetching total students:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    const totalStudents = parseInt(totalResult[0]?.total) || 0;
    console.log('📊 Total Active Students:', totalStudents);
    
    // ✅ STEP 2: Get present students for today
    const presentSql = `
      SELECT COUNT(DISTINCT student_id) as present
      FROM student_attendance
      WHERE school_id = ? 
        AND date = CURDATE() 
        AND attendance_status = 'present'
    `;
    
    db.query(presentSql, [school_id], (err, presentResult) => {
      if (err) {
        console.error('❌ Error fetching present students:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      
      const presentStudents = parseInt(presentResult[0]?.present) || 0;
      console.log('📊 Present Students Today:', presentStudents);
      
      // ✅ STEP 3: Get absent students
      const absentSql = `
        SELECT COUNT(DISTINCT student_id) as absent
        FROM student_attendance
        WHERE school_id = ? 
          AND date = CURDATE() 
          AND attendance_status = 'absent'
      `;
      
      db.query(absentSql, [school_id], (err, absentResult) => {
        if (err) {
          console.error('❌ Error fetching absent students:', err);
          // Continue with present and total only
        }
        
        const absentStudents = parseInt(absentResult?.[0]?.absent) || 0;
        
        // ✅ STEP 4: Get late students
        const lateSql = `
          SELECT COUNT(DISTINCT student_id) as late
          FROM student_attendance
          WHERE school_id = ? 
            AND date = CURDATE() 
            AND attendance_status = 'late'
        `;
        
        db.query(lateSql, [school_id], (err, lateResult) => {
          if (err) {
            console.error('❌ Error fetching late students:', err);
          }
          
          const lateStudents = parseInt(lateResult?.[0]?.late) || 0;
          
          // ✅ STEP 5: Get half-day students
          const halfDaySql = `
            SELECT COUNT(DISTINCT student_id) as half_day
            FROM student_attendance
            WHERE school_id = ? 
              AND date = CURDATE() 
              AND attendance_status = 'half-day'
          `;
          
          db.query(halfDaySql, [school_id], (err, halfDayResult) => {
            if (err) {
              console.error('❌ Error fetching half-day students:', err);
            }
            
            const halfDayStudents = parseInt(halfDayResult?.[0]?.half_day) || 0;
            
            // ✅ STEP 6: Get students not marked
            const notMarked = totalStudents - presentStudents - absentStudents - lateStudents - halfDayStudents;
            
            console.log('📊 Attendance Summary:');
            console.log('  Total:', totalStudents);
            console.log('  Present:', presentStudents);
            console.log('  Absent:', absentStudents);
            console.log('  Late:', lateStudents);
            console.log('  Half-Day:', halfDayStudents);
            console.log('  Not Marked:', notMarked);
            
            res.json({
              success: true,
              data: {
                present: presentStudents,
                total: totalStudents,
                absent: absentStudents,
                late: lateStudents,
                half_day: halfDayStudents,
                not_marked: notMarked,
                date: new Date().toISOString().split('T')[0]
              }
            });
          });
        });
      });
    });
  });
});

// Get all fee payments
app.get('/erp/fee-payments', (req, res) => {
  const sql = "SELECT * FROM fee_payments ORDER BY id DESC";
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result });
  });
});



// =========================
// MASTER EVENT TYPE API - GLOBAL (No school_id filter)
// =========================

// GET all event types - NO school_id filter
app.get('/erp/event-types', function (req, res) {
  const sql = "SELECT * FROM master_event_type WHERE status = 'Active' ORDER BY id DESC";
  
  console.log('📊 Fetching all event types (global)');
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching event types:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err.message
      });
    }
    console.log(`✅ Found ${result?.length || 0} event types`);
    res.json({ 
      success: true, 
      data: result || [] 
    });
  });
});

// GET single event type - NO school_id filter
app.get('/erp/event-types/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM master_event_type WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err.message
      });
    }
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Event type not found'
      });
    }
    res.json({
      success: true,
      data: result[0] || null
    });
  });
});

// POST - Create event type (school_id optional - can be NULL)
app.post('/erp/event-types', async function (req, res) {
  const {
    school_id,
    event_name,
    status,
    created_by
  } = req.body;
  
  if (!event_name || !event_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Event name is required'
    });
  }
  
  try {
    const event_type_id = await generateMasterId(db, 'master_event_type', 'EVT', 'event_type_id');
    const currentDateTime = getCurrentDateTime();
    
    // ✅ school_id optional - agar nahi aaya toh NULL
    const finalSchoolId = school_id || null;
    
    const sql = `
      INSERT INTO master_event_type
      (school_id, event_type_id, event_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [finalSchoolId, event_type_id, event_name.trim(), status || 'Active', currentDateTime, created_by || 'admin'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err.message
          });
        }
        
        res.json({
          success: true,
          message: 'Event type added successfully',
          data: {
            id: result.insertId,
            event_type_id: event_type_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// PUT - Update event type
app.put('/erp/event-types/:id', function (req, res) {
  const id = req.params.id;
  const {
    event_name,
    status,
    updated_by
  } = req.body;
  
  if (!event_name || !event_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Event name is required'
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_event_type
    SET
      event_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [event_name.trim(), status || 'Active', updated_by || 'admin', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err.message
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Event type not found'
        });
      }
      
      res.json({
        success: true,
        message: 'Event type updated successfully',
        data: result
      });
    }
  );
});

// DELETE - Delete event type
app.delete('/erp/event-types/:id', function (req, res) {
  const id = req.params.id;
  
  // Check if this event type is used in event_master
  const checkSql = "SELECT COUNT(*) as count FROM event_master WHERE event_type_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking event type usage',
        error: err.message
      });
    }
    
    if (checkResult && checkResult[0] && checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This event type is used by ${checkResult[0].count} event(s)`
      });
    }
    
    const deleteSql = "DELETE FROM master_event_type WHERE id = ?";
    db.query(deleteSql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err.message
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Event type not found'
        });
      }
      
      res.json({
        success: true,
        message: 'Event type deleted successfully',
        data: result
      });
    });
  });
});

console.log('✅ Event Type Master APIs (Global) loaded successfully');

// =============================================
// EVENT MANAGEMENT APIS
// =============================================

// Helper Functions
const generateEventMasterId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT event_id FROM event_master ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'EVT00001';
      if (result.length > 0 && result[0]?.event_id) {
        const match = result[0].event_id.match(/\d+/);
        if (match) newId = `EVT${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

const generateEventAgendaId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT agenda_id FROM event_agenda ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'AGD00001';
      if (result.length > 0 && result[0]?.agenda_id) {
        const match = result[0].agenda_id.match(/\d+/);
        if (match) newId = `AGD${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

const generateEventRegistrationId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT event_registration_id FROM event_registrations ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'EREG00001';
      if (result.length > 0 && result[0]?.event_registration_id) {
        const match = result[0].event_registration_id.match(/\d+/);
        if (match) newId = `EREG${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// 1. GET ALL EVENTS
// =============================================
// GET ALL EVENTS (FIXED)
// =============================================
// =============================================
// GET ALL EVENTS - WITH SCHOOL ID (FIXED)
// =============================================
// =============================================
// GET ALL EVENTS - WITH SCHOOL ID
// =============================================
app.get('/erp/events', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching events for school:', school_id);
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT e.*, et.event_name as event_type_name 
    FROM event_master e
    LEFT JOIN master_event_type et ON e.event_type_id = et.event_type_id
    WHERE e.status = 'Active' AND e.school_id = ?
    ORDER BY e.id DESC
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('Error fetching events:', err);
      return res.status(500).json({ 
        success: false, 
        message: 'Database error', 
        error: err.message 
      });
    }
    
    console.log('Events found:', result?.length || 0);
    res.json({ 
      success: true, 
      data: result || [] 
    });
  });
});
// =============================================
// EVENT IMAGE UPLOAD CONFIGURATION
// ✅ NEW CODE - EVENT IMAGE STORAGE (FIXED)
const eventImageStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const eventImageDir = path.join(__dirname, 'app', 'uploads', 'events');
    if (!fs.existsSync(eventImageDir)) {
      fs.mkdirSync(eventImageDir, { recursive: true });
    }
    cb(null, eventImageDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueName = `event_${crypto.randomBytes(16).toString('hex')}${ext}`;
    cb(null, uniqueName);
  }
});

const eventUpload = multer({
  storage: eventImageStorage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (isAllowedUploadMetadata(file) && file.mimetype !== 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Invalid image type'));
    }
  }
});
// =============================================
// CREATE EVENT (WITH IMAGE UPLOAD)
// ✅ COMPLETE CREATE EVENT - FIXED
app.post('/erp/events', withUploadValidation(eventUpload.single('event_image')), async (req, res) => {
  console.log('📥 Request body:', req.body);
  console.log('📸 Uploaded file:', req.file);
  
  const {
    event_name, event_type_id, description, venue, start_date, end_date,
    start_time, end_time, organizer, coordinator, contact, total_seats,
    fee, event_status, featured, created_by, school_id
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  let image_url = null;
  
  // ✅ HANDLE IMAGE UPLOAD - FIXED PATH
  if (req.file) {
    const eventImageDir = path.join(__dirname, 'app', 'uploads', 'events');
    if (!fs.existsSync(eventImageDir)) {
      fs.mkdirSync(eventImageDir, { recursive: true });
    }
    
    const timestamp = Date.now();
    const ext = path.extname(req.file.originalname);
    const uniqueName = `event_${timestamp}${ext}`;
    const targetPath = path.join(eventImageDir, uniqueName);
    
    if (req.file.path && fs.existsSync(req.file.path)) {
      fs.renameSync(req.file.path, targetPath);
      // ✅ FIXED: /app/uploads/events/
      image_url = `/app/uploads/events/${uniqueName}`;
      console.log('✅ Image uploaded:', image_url);
    }
  }
  
  if (!event_name) {
    return res.status(400).json({ success: false, message: 'Event name is required' });
  }
  if (!event_type_id) {
    return res.status(400).json({ success: false, message: 'Event type is required' });
  }
  if (!school_id) {
    return res.status(400).json({ success: false, message: 'School ID is required' });
  }
  
  try {
    const event_id = await generateEventMasterId(db);
    
    const sql = `
      INSERT INTO event_master 
      (event_id, school_id, event_name, event_type_id, description, venue, 
       start_date, end_date, start_time, end_time, organizer, coordinator, 
       contact, total_seats, fee, event_status, featured, image_url, 
       status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      event_id, 
      school_id,  
      event_name, 
      event_type_id, 
      description || '', 
      venue || '',
      start_date || '', 
      end_date || '', 
      start_time || '', 
      end_time || '',
      organizer || '', 
      coordinator || '', 
      contact || '', 
      total_seats || '0',
      fee || '0', 
      event_status || 'Upcoming', 
      featured || 'No', 
      image_url,
      'Active', 
      currentDateTime, 
      created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ 
        success: true, 
        message: 'Event created successfully', 
        data: { 
          id: result.insertId, 
          event_id, 
          image_url: image_url 
        } 
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// UPDATE EVENT (WITH IMAGE UPLOAD)
// ✅ COMPLETE UPDATE EVENT - FIXED
app.put('/erp/events/:event_id', withUploadValidation(eventUpload.single('event_image')), (req, res) => {
  const { event_id } = req.params;
  const { school_id } = req.query;
  
  console.log('📝 Updating event:', { event_id, school_id });
  console.log('📥 Request body:', req.body);
  console.log('📸 File:', req.file);
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const checkSql = "SELECT id, image_url, school_id FROM event_master WHERE event_id = ? AND school_id = ?";
  db.query(checkSql, [event_id, school_id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Event not found for this school' 
      });
    }
    
    const existingEvent = checkResult[0];
    
    const {
      event_name, event_type_id, description, venue, start_date, end_date,
      start_time, end_time, organizer, coordinator, contact, total_seats,
      fee, event_status, featured, status, updated_by, existing_image
    } = req.body;
    
    const currentDateTime = getCurrentDateTime();
    let image_url = existing_image || null;
    
    // ✅ HANDLE IMAGE UPLOAD - FIXED PATH
    if (req.file) {
      const eventImageDir = path.join(__dirname, 'app', 'uploads', 'events');
      if (!fs.existsSync(eventImageDir)) {
        fs.mkdirSync(eventImageDir, { recursive: true });
      }
      
      const timestamp = Date.now();
      const ext = path.extname(req.file.originalname);
      const uniqueName = `event_${timestamp}${ext}`;
      const targetPath = path.join(eventImageDir, uniqueName);
      
      if (req.file.path && fs.existsSync(req.file.path)) {
        fs.renameSync(req.file.path, targetPath);
        // ✅ FIXED: /app/uploads/events/
        image_url = `/app/uploads/events/${uniqueName}`;
        console.log('✅ New image uploaded:', image_url);
        
        // ✅ Delete old image
        if (existing_image && existing_image !== image_url) {
          const oldImagePath = path.join(__dirname, existing_image);
          if (fs.existsSync(oldImagePath)) {
            fs.unlinkSync(oldImagePath);
            console.log('🗑️ Old image deleted:', oldImagePath);
          }
        }
      }
    }
    
    const sql = `
      UPDATE event_master 
      SET event_name = ?, event_type_id = ?, description = ?, venue = ?,
          start_date = ?, end_date = ?, start_time = ?, end_time = ?,
          organizer = ?, coordinator = ?, contact = ?, total_seats = ?,
          fee = ?, event_status = ?, featured = ?, image_url = ?,
          status = ?, updated_at = ?, updated_by = ?
      WHERE event_id = ? AND school_id = ?
    `;
    
    db.query(sql, [
      event_name, event_type_id, description, venue,
      start_date, end_date, start_time, end_time,
      organizer, coordinator, contact, total_seats,
      fee, event_status, featured, image_url,
      status || 'Active', currentDateTime, updated_by || 'admin',
      event_id, school_id
    ], (err, result) => {
      if (err) {
        console.error('❌ Update error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ 
          success: false, 
          message: 'Event not found or you do not have permission' 
        });
      }
      
      console.log('✅ Event updated successfully:', event_id);
      res.json({ 
        success: true, 
        message: 'Event updated successfully', 
        data: { 
          image_url: image_url 
        } 
      });
    });
  });
});

// 5. DELETE EVENT
// =============================================
// ✅ DELETE EVENT - COMPLETE FIXED CODE
app.delete('/erp/events/:event_id', (req, res) => {
  const { event_id } = req.params;
  const { school_id } = req.query;
  const currentDateTime = getCurrentDateTime();
  
  console.log('🗑️ Deleting event:', { event_id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if event exists and belongs to this school
  const checkSql = "SELECT id, image_url FROM event_master WHERE event_id = ? AND school_id = ?";
  db.query(checkSql, [event_id, school_id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Event not found for this school' 
      });
    }
    
    // ✅ Delete event image if exists
    if (checkResult[0].image_url) {
      const imagePath = path.join(__dirname, checkResult[0].image_url);
      console.log('🗑️ Looking for image:', imagePath);
      
      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
        console.log('🗑️ Event image deleted successfully:', imagePath);
      } else {
        console.log('⚠️ Image file not found:', imagePath);
      }
    }
    
    // ✅ Soft delete event with school_id in WHERE
    const sql = "UPDATE event_master SET status = 'Inactive', updated_at = ? WHERE event_id = ? AND school_id = ?";
    
    db.query(sql, [currentDateTime, event_id, school_id], (err, result) => {
      if (err) {
        console.error('❌ Delete error:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      
      console.log('✅ Event deleted successfully:', event_id);
      res.json({ 
        success: true, 
        message: 'Event deleted successfully' 
      });
    });
  });
});

// =============================================
// DELETE ALL REGISTRATIONS FOR AN EVENT (CLEANUP)
// =============================================
app.delete('/erp/events/:event_id/registrations/all', (req, res) => {
  const { event_id } = req.params;
  const { school_id } = req.query;
  const currentDateTime = getCurrentDateTime();
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // Check if event belongs to this school
  const checkSql = "SELECT id FROM event_master WHERE event_id = ? AND school_id = ?";
  db.query(checkSql, [event_id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Event not found for this school' 
      });
    }
    
    // ✅ Soft delete all registrations for this event
    const sql = "UPDATE event_registrations SET status = 'Inactive', updated_at = ? WHERE event_id = ?";
    db.query(sql, [currentDateTime, event_id], (err) => {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ 
        success: true, 
        message: 'All registrations deleted successfully' 
      });
    });
  });
});

// 6. ADD AGENDA ITEM
app.post('/erp/events/agenda', async (req, res) => {
  const { event_id, agenda_time, activity, venue, created_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  if (!event_id || !agenda_time || !activity) return res.status(400).json({ success: false, message: 'Event ID, time and activity are required' });
  try {
    const agenda_id = await generateEventAgendaId(db);
    const sql = `INSERT INTO event_agenda (agenda_id, event_id, school_id, agenda_time, activity, venue, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    db.query(sql, [agenda_id, event_id, '1', agenda_time, activity, venue || '', 'Active', currentDateTime, created_by || 'admin'], (err, result) => {
      if (err) return res.status(500).json({ success: false, error: err.message });
      res.json({ success: true, message: 'Agenda added', data: { id: result.insertId, agenda_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 7. DELETE AGENDA ITEM
app.delete('/erp/events/agenda/:agenda_id', (req, res) => {
  const { agenda_id } = req.params;
  const currentDateTime = getCurrentDateTime();
  db.query("UPDATE event_agenda SET status = 'Inactive', updated_at = ? WHERE agenda_id = ?", [currentDateTime, agenda_id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Agenda deleted successfully' });
  });
});

// 8. GET REGISTRATIONS FOR EVENT

app.get('/erp/events/:event_id/registrations', (req, res) => {
  const { event_id } = req.params;
  const { school_id } = req.query;
  
  console.log('📊 Fetching registrations:', { event_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if event belongs to this school
  const checkSql = "SELECT id FROM event_master WHERE event_id = ? AND school_id = ?";
  db.query(checkSql, [event_id, school_id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Event not found for this school' 
      });
    }
    
    // ✅ INNER JOIN - Only shows records where all related data exists
    const sql = `
      SELECT 
        er.id,
        er.school_id,
        er.event_registration_id,
        er.event_id,
        er.session_id,
        er.section_id,
        er.student_id,
        er.class_id,
        er.mobile,
        er.registration_date,
        er.payment_status,
        er.registration_status,
        er.qr_code,
        er.receipt_number,
        er.status,
        er.created_at,
        er.created_by,
        er.updated_at,
        er.updated_by,
        sr.student_name,
        spd.father_name,
        spd.mother_name,
        sd.class_roll_number as roll_no,
        cm.class_name,
        sm.section_name,
        sess.session_name
      FROM event_registrations er
      INNER JOIN student_registration sr ON er.student_id = sr.student_id AND er.school_id = sr.school_id
      INNER JOIN student_details sd ON er.student_id = sd.student_id AND er.class_id = sd.class_id AND er.school_id = sd.school_id
      INNER JOIN class_master cm ON er.class_id = cm.class_id
      INNER JOIN section_master sm ON er.section_id = sm.section_id
      INNER JOIN master_session sess ON er.session_id = sess.session_id
      LEFT JOIN student_parent_details spd ON er.student_id = spd.student_id AND er.school_id = spd.school_id
      WHERE er.event_id = ? 
        AND er.status = 'Active'
        AND sr.status = 'Active'
      ORDER BY er.id DESC
    `;
    
    db.query(sql, [event_id], (err, result) => {
      if (err) {
        console.error('❌ Error fetching registrations:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      console.log(`✅ Found ${result?.length || 0} registrations`);
      res.json({ success: true, data: result || [] });
    });
  });
});

// =============================================
// COMPLETE FIXED: REGISTER EVENT
// =============================================
// =============================================
// ✅ REGISTER EVENT - WITH INNER JOIN VALIDATION
// =============================================
app.post('/erp/events/register', async (req, res) => {
  const { 
    event_id, student_id, class_id, section_id, session_id, 
    payment_status, created_by, school_id 
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  console.log('=========================================');
  console.log('📝 REGISTRATION REQUEST');
  console.log('=========================================');
  console.log('  event_id:', event_id);
  console.log('  student_id:', student_id);
  console.log('  class_id:', class_id);
  console.log('  section_id:', section_id);
  console.log('  session_id:', session_id);
  console.log('  school_id:', school_id);
  console.log('=========================================');
  
  // ✅ VALIDATION
  if (!school_id) {
    return res.status(400).json({ success: false, message: 'School ID is required' });
  }
  if (!event_id) {
    return res.status(400).json({ success: false, message: 'Event ID is required' });
  }
  if (!student_id) {
    return res.status(400).json({ success: false, message: 'Student ID is required' });
  }
  if (!class_id) {
    return res.status(400).json({ success: false, message: 'Class ID is required' });
  }
  if (!section_id) {
    return res.status(400).json({ success: false, message: 'Section ID is required' });
  }
  if (!session_id) {
    return res.status(400).json({ success: false, message: 'Session ID is required' });
  }
  
  try {
    // ✅ STEP 1: Check event with INNER JOIN
    const eventResult = await new Promise((resolve, reject) => {
      const eventSql = `
        SELECT 
          em.id, 
          em.fee,
          em.event_name,
          em.school_id
        FROM event_master em
        INNER JOIN school_registration sr ON em.school_id = sr.school_id
        WHERE em.event_id = ? 
          AND em.school_id = ? 
          AND em.status = 'Active'
      `;
      db.query(eventSql, [event_id, school_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    if (!eventResult || eventResult.length === 0) {
      console.log('❌ Event not found');
      return res.status(404).json({ 
        success: false, 
        message: 'Event not found for this school' 
      });
    }
    
    console.log('✅ Event found:', eventResult[0].event_name);
    
    // ✅ STEP 2: Check student with INNER JOIN (student + student_details)
    const studentResult = await new Promise((resolve, reject) => {
      const studentSql = `
        SELECT 
          sr.student_id,
          sr.student_name,
          sr.mobile_number,
          sr.status as student_status,
          sd.class_id,
          sd.section_id,
          sd.session_id,
          sd.class_roll_number
        FROM student_registration sr
        INNER JOIN student_details sd ON sr.student_id = sd.student_id 
          AND sr.school_id = sd.school_id
        WHERE sr.student_id = ? 
          AND sr.school_id = ?
          AND sr.status = 'Active'
          AND sd.status = 'Active'
      `;
      db.query(studentSql, [student_id, school_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    if (!studentResult || studentResult.length === 0) {
      console.log('❌ Student not found or incomplete data');
      return res.status(404).json({ 
        success: false, 
        message: 'Student not found or student details incomplete' 
      });
    }
    
    const student = studentResult[0];
    console.log('✅ Student found:', student.student_name);
    console.log('  Student class_id:', student.class_id);
    console.log('  Student section_id:', student.section_id);
    console.log('  Student session_id:', student.session_id);
    
    // ✅ STEP 3: Validate class/section/session with INNER JOIN
    const validationResult = await new Promise((resolve, reject) => {
      const validationSql = `
        SELECT 
          cm.class_id,
          cm.class_name,
          sm.section_id,
          sm.section_name,
          sess.session_id,
          sess.session_name
        FROM class_master cm
        INNER JOIN section_master sm ON cm.class_id = ?
          AND sm.section_id = ?
        INNER JOIN master_session sess ON sess.session_id = ?
        WHERE cm.class_id = ?
          AND sm.section_id = ?
          AND sess.session_id = ?
          AND cm.status = 'Active'
          AND sm.status = 'Active'
          AND sess.status = 'Active'
      `;
      db.query(validationSql, [
        class_id, section_id, session_id,
        class_id, section_id, session_id
      ], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    if (!validationResult || validationResult.length === 0) {
      console.log('❌ Invalid class/section/session combination');
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid class, section or session. Please check again.' 
      });
    }
    
    console.log('✅ Class/Section/Session validated');
    
    // ✅ STEP 4: Check duplicate registration
    const duplicateResult = await new Promise((resolve, reject) => {
      const dupSql = `
        SELECT er.id 
        FROM event_registrations er
        INNER JOIN student_registration sr ON er.student_id = sr.student_id
        WHERE er.event_id = ? 
          AND er.student_id = ? 
          AND er.status = 'Active'
      `;
      db.query(dupSql, [event_id, student_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    if (duplicateResult && duplicateResult.length > 0) {
      console.log('⚠️ Student already registered');
      return res.status(400).json({ 
        success: false, 
        message: 'Student is already registered for this event',
        already_registered: true
      });
    }
    
    // ✅ STEP 5: Generate IDs
    const event_registration_id = `EREG${Date.now()}`;
    const qr_code = `${event_id}-${student_id}-${Date.now()}`;
    const registration_date = currentDateTime.split(' ')[0];
    const registration_status = payment_status === 'Paid' ? 'Confirmed' : 'Pending';
    const mobile = student.mobile_number || '';
    
    console.log('📝 Generated:');
    console.log('  event_registration_id:', event_registration_id);
    console.log('  qr_code:', qr_code);
    
    // ✅ STEP 6: Insert into event_registrations
    const insertSql = `
      INSERT INTO event_registrations 
      (event_registration_id, event_id, school_id, student_id, class_id, section_id, 
       session_id, mobile, registration_date, payment_status, registration_status, 
       qr_code, receipt_number, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    const insertResult = await new Promise((resolve, reject) => {
      db.query(insertSql, [
        event_registration_id, 
        event_id, 
        school_id, 
        student_id, 
        class_id, 
        section_id,
        session_id, 
        mobile, 
        registration_date, 
        payment_status || 'Pending',
        registration_status, 
        qr_code, 
        null,
        'Active', 
        currentDateTime, 
        created_by || 'admin'
      ], (err, result) => {
        if (err) {
          console.error('❌ Insert error:', err);
          reject(err);
        } else {
          console.log('✅ Insert success! ID:', result.insertId);
          resolve(result);
        }
      });
    });
    
    console.log('=========================================');
    console.log('✅ REGISTRATION SUCCESSFUL');
    console.log('=========================================');
    
    res.json({ 
      success: true, 
      message: 'Student registered successfully!', 
      data: { 
        id: insertResult.insertId, 
        event_registration_id,
        qr_code,
        student_name: student.student_name,
        class_name: validationResult[0].class_name,
        section_name: validationResult[0].section_name,
        session_name: validationResult[0].session_name
      } 
    });
    
  } catch (error) {
    console.error('❌ Server error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error: ' + error.message,
      error: error.message 
    });
  }
});

// 9. ADD REGISTRATION

// =============================================
// UPDATE REGISTRATION - WITH SCHOOL ID (FIXED)
// =============================================
app.put('/erp/events/registrations/:event_registration_id', (req, res) => {
  const { event_registration_id } = req.params;
  const { payment_status, registration_status, updated_by, school_id } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // Check if registration exists and belongs to this school
  const checkSql = `
    SELECT er.id, e.school_id 
    FROM event_registrations er
    JOIN event_master e ON er.event_id = e.event_id
    WHERE er.event_registration_id = ? AND e.school_id = ?
  `;
  
  db.query(checkSql, [event_registration_id, school_id], (err, checkResult) => {
    if (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Registration not found for this school' 
      });
    }
    
    const sql = `
      UPDATE event_registrations 
      SET payment_status = ?, registration_status = ?, updated_at = ?, updated_by = ? 
      WHERE event_registration_id = ?
    `;
    
    db.query(sql, [
      payment_status, 
      registration_status || (payment_status === 'Paid' ? 'Confirmed' : 'Pending'), 
      currentDateTime, 
      updated_by || 'admin', 
      event_registration_id
    ], (err) => {
      if (err) {
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Registration updated successfully' });
    });
  });
});

// 11. DELETE REGISTRATION
// =============================================
// DELETE REGISTRATION - FIXED
// =============================================
app.delete('/erp/events/registrations/:event_registration_id', (req, res) => {
  const { event_registration_id } = req.params;
  const { school_id } = req.query;
  const currentDateTime = getCurrentDateTime();
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if registration exists and belongs to this school via event_master
  const checkSql = `
    SELECT er.id, em.school_id 
    FROM event_registrations er
    INNER JOIN event_master em ON er.event_id = em.event_id
    WHERE er.event_registration_id = ? AND em.school_id = ?
  `;
  
  db.query(checkSql, [event_registration_id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Registration not found for this school' 
      });
    }
    
    const sql = "UPDATE event_registrations SET status = 'Inactive', updated_at = ? WHERE event_registration_id = ?";
    db.query(sql, [currentDateTime, event_registration_id], (err) => {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Registration deleted successfully' });
    });
  });
});

// 12. GET DASHBOARD STATS
app.get('/erp/events/stats', (req, res) => {
  const sql = `SELECT COUNT(*) as total_events, SUM(CASE WHEN event_status = 'Upcoming' THEN 1 ELSE 0 END) as upcoming, SUM(CASE WHEN event_status = 'Ongoing' THEN 1 ELSE 0 END) as ongoing, SUM(CASE WHEN event_status = 'Completed' THEN 1 ELSE 0 END) as completed, (SELECT COUNT(*) FROM event_registrations WHERE status = 'Active') as total_registrations FROM event_master WHERE status = 'Active'`;
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result?.[0] || { total_events: 0, upcoming: 0, ongoing: 0, completed: 0, total_registrations: 0 } });
  });
});

// =============================================
// EVENT PAYMENT APIS
// =============================================

const generateEventPaymentId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT payment_id FROM event_payments ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'EPAY00001';
      if (result.length > 0 && result[0]?.payment_id) {
        const match = result[0].payment_id.match(/\d+/);
        if (match) newId = `EPAY${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

const generateEventReceiptNumber = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT receipt_number FROM event_payments ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'ERCPT00001';
      if (result.length > 0 && result[0]?.receipt_number) {
        const match = result[0].receipt_number.match(/\d+/);
        if (match) newId = `ERCPT${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// GET EVENT FEE DETAILS
app.get('/erp/events/:event_id/fee-details', (req, res) => {
  const { event_id } = req.params;
  db.query("SELECT event_id, event_name, fee, total_seats FROM event_master WHERE event_id = ? AND status = 'Active'", [event_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    if (!result || result.length === 0) return res.status(404).json({ success: false, message: 'Event not found' });
    res.json({ success: true, data: result[0] });
  });
});

// GET ALL PAYMENTS FOR AN EVENT
// =============================================
// =============================================
// GET PAYMENTS - FIXED (Remove school_id)
// =============================================
// =============================================
// GET PAYMENTS - FIXED (Remove school_id)
// =============================================
app.get('/erp/events/:event_id/payments', (req, res) => {
  const { event_id } = req.params;
  const { school_id } = req.query;
  
  console.log('📊 Fetching payments:', { event_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if event belongs to this school
  const checkSql = "SELECT id FROM event_master WHERE event_id = ? AND school_id = ?";
  db.query(checkSql, [event_id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Event not found for this school' 
      });
    }
    
    // ✅ FIXED: Remove ep.school_id from WHERE
    const sql = `
      SELECT 
        ep.*, 
        sr.student_name,
        spd.father_name,
        spd.mother_name,
        cm.class_name, 
        sm.section_name,
        sess.session_name
      FROM event_payments ep 
      LEFT JOIN student_registration sr ON ep.student_id = sr.student_id
      LEFT JOIN student_parent_details spd ON ep.student_id = spd.student_id
      LEFT JOIN class_master cm ON ep.class_id = cm.class_id 
      LEFT JOIN section_master sm ON ep.section_id = sm.section_id
      LEFT JOIN master_session sess ON ep.session_id = sess.session_id
      WHERE ep.event_id = ? AND ep.status = 'Active'
      ORDER BY ep.id DESC
    `;
    
    db.query(sql, [event_id], (err, result) => {
      if (err) {
        console.error('Error fetching payments:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      console.log(`Found ${result?.length || 0} payments`);
      res.json({ success: true, data: result || [] });
    });
  });
});

// GET SINGLE PAYMENT BY RECEIPT NUMBER
// =============================================
// GET RECEIPT - FIXED
// =============================================
app.get('/erp/event-payments/receipt/:receipt_number', (req, res) => {
  const { receipt_number } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ FIXED: Remove ep.school_id from WHERE
  const sql = `
    SELECT 
      ep.*,
      sr.student_name, 
      sr.mobile_number,
      spd.father_name,
      spd.mother_name,
      cm.class_name, 
      sm.section_name, 
      sess.session_name,
      em.event_name, 
      em.fee as event_fee,
      em.school_id as event_school_id,
      sch.school_name, 
      sch.address as school_address, 
      sch.mobile as school_phone, 
      sch.email as school_email,
      sch.school_logo_url
    FROM event_payments ep
    LEFT JOIN student_registration sr ON ep.student_id = sr.student_id
    LEFT JOIN student_parent_details spd ON ep.student_id = spd.student_id
    LEFT JOIN class_master cm ON ep.class_id = cm.class_id
    LEFT JOIN section_master sm ON ep.section_id = sm.section_id
    LEFT JOIN master_session sess ON ep.session_id = sess.session_id
    LEFT JOIN event_master em ON ep.event_id = em.event_id
    LEFT JOIN school_registration sch ON sch.school_id = em.school_id
    WHERE ep.receipt_number = ? AND ep.status = 'Active'
  `;
  
  db.query(sql, [receipt_number], (err, result) => {
    if (err) {
      console.error('Error fetching receipt:', err);
      return res.status(500).json({ 
        success: false, 
        message: 'Database error', 
        error: err.message 
      });
    }
    
    if (!result || result.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Receipt not found' 
      });
    }
    
    // ✅ Verify school_id matches
    if (result[0].event_school_id !== school_id) {
      return res.status(403).json({ 
        success: false, 
        message: 'You do not have permission to view this receipt' 
      });
    }
    
    res.json({ 
      success: true, 
      data: result[0] 
    });
  });
});

// COLLECT EVENT FEE PAYMENT
// =============================================
// COLLECT EVENT FEE PAYMENT - FIXED with receipt_number save
// =============================================
// =============================================
// COLLECT EVENT FEE PAYMENT - WITH SCHOOL ID (FIXED)
// =============================================
app.post('/erp/events/collect-fee', async (req, res) => {
  const { 
    event_id, student_id, class_id, section_id, session_id,
    registration_id, amount, payment_mode, transaction_id,
    remarks, created_by, school_id
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const payment_date = currentDateTime.split(' ')[0];
  
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!event_id) {
    return res.status(400).json({ success: false, message: 'Event ID is required' });
  }
  if (!student_id) {
    return res.status(400).json({ success: false, message: 'Student ID is required' });
  }
  if (!amount || amount <= 0) {
    return res.status(400).json({ success: false, message: 'Valid amount is required' });
  }
  if (!payment_mode) {
    return res.status(400).json({ success: false, message: 'Payment mode is required' });
  }
  
  try {
    // Verify event exists and belongs to this school
    const eventResult = await new Promise((resolve, reject) => {
      db.query(
        "SELECT event_id, event_name, fee FROM event_master WHERE event_id = ? AND school_id = ? AND status = 'Active'", 
        [event_id, school_id], 
        (err, result) => {
          if (err) reject(err);
          else resolve(result);
        }
      );
    });
    
    if (!eventResult || eventResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Event not found for this school' 
      });
    }
    
    // Verify student exists
    const studentResult = await new Promise((resolve, reject) => {
      db.query(
        "SELECT student_name FROM student_registration WHERE student_id = ? AND status = 'Active'", 
        [student_id], 
        (err, result) => {
          if (err) reject(err);
          else resolve(result);
        }
      );
    });
    
    if (!studentResult || studentResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Student not found' 
      });
    }
    
    // Generate payment ID and receipt number
    const payment_id = await generateEventPaymentId(db);
    const receipt_number = await generateEventReceiptNumber(db);
    
    // Insert into event_payments table
    const insertSql = `
      INSERT INTO event_payments 
      (payment_id, event_id, student_id, class_id, section_id, session_id, 
       registration_id, amount, payment_mode, transaction_id, receipt_number,
       payment_date, payment_status, school_id, remarks, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(insertSql, [
      payment_id, event_id, student_id, class_id || null, section_id || null, session_id || null,
      registration_id || null, amount, payment_mode, transaction_id || null, receipt_number,
      payment_date, 'Paid', school_id, remarks || null, 'Active', 
      currentDateTime, created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert payment error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      // Update registration table with receipt_number
      if (registration_id) {
        const updateRegSql = `
          UPDATE event_registrations 
          SET payment_status = 'Paid', registration_status = 'Confirmed', 
              receipt_number = ?, updated_at = ?, updated_by = ?
          WHERE event_registration_id = ?
        `;
        
        db.query(updateRegSql, [
          receipt_number, currentDateTime, created_by || 'admin', registration_id
        ], (err) => {
          if (err) console.error('Error updating registration with receipt:', err);
        });
      }
      
      res.json({ 
        success: true, 
        message: 'Payment collected successfully', 
        data: { 
          id: result.insertId, 
          payment_id, 
          receipt_number,
          amount,
          payment_mode,
          school_id
        } 
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});
// GET STUDENT PAYMENT HISTORY
app.get('/erp/student-event-payments/:student_id', (req, res) => {
  const { student_id } = req.params;
  const sql = `SELECT ep.*, em.event_name, em.fee as event_fee FROM event_payments ep LEFT JOIN event_master em ON ep.event_id = em.event_id WHERE ep.student_id = ? AND ep.status = 'Active' ORDER BY ep.id DESC`;
  db.query(sql, [student_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result || [] });
  });
});

// GET EVENT PAYMENT SUMMARY
app.get('/erp/events/:event_id/payment-summary', (req, res) => {
  const { event_id } = req.params;
  const sql = `SELECT COUNT(*) as total_payments, SUM(CAST(amount AS DECIMAL(10,2))) as total_amount, COUNT(DISTINCT student_id) as unique_students FROM event_payments WHERE event_id = ? AND status = 'Active'`;
  db.query(sql, [event_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result?.[0] || { total_payments: 0, total_amount: 0, unique_students: 0 } });
  });
});

// =============================================
// =============================================
// GET SINGLE EVENT - WITH SCHOOL ID (FIXED)
// =============================================
// =============================================
// GET SINGLE EVENT - WITH IMAGE URL (Like Student Profile)
// =============================================
app.get('/erp/events/:event_id', (req, res) => {
  const { event_id } = req.params;
  const { school_id } = req.query;
  
  console.log('📊 Fetching event details:', { event_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if event exists and belongs to this school
  const checkSql = "SELECT * FROM event_master WHERE event_id = ? AND status = 'Active' AND school_id = ?";
  
  db.query(checkSql, [event_id, school_id], (err, eventResult) => {
    if (err) {
      console.error('❌ Database error:', err);
      return res.status(500).json({ 
        success: false, 
        message: 'Database error', 
        error: err.message 
      });
    }
    
    if (!eventResult || eventResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Event not found for this school' 
      });
    }
    
    const event = eventResult[0];
    
    // ✅ Get agenda items
    const agendaSql = "SELECT * FROM event_agenda WHERE event_id = ? AND status = 'Active' ORDER BY agenda_time";
    
    db.query(agendaSql, [event_id], (err, agendaResult) => {
      if (err) {
        console.error('❌ Agenda fetch error:', err);
        return res.status(500).json({ 
          success: false, 
          message: 'Error fetching agenda', 
          error: err.message 
        });
      }
      
      res.json({ 
        success: true, 
        data: event,
        agenda: agendaResult || []
      });
    });
  });
});
// =========================
// VISITOR PURPOSE MASTER API
// =========================


// =============================================
// GET VISITOR PURPOSES - WITH SCHOOL ID (FIXED)
// =============================================
app.get('/erp/visitor-purposes', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching visitor purposes for school:', school_id);
  
  let sql = "SELECT * FROM visitor_purpose_master WHERE status = 'Active' ORDER BY purpose_name";
  const params = [];
  
  if (school_id && school_id !== 'undefined' && school_id !== 'null' && school_id !== '') {
    sql += ' AND school_id = ?';
    params.push(school_id);
  }
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching purposes:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    console.log(`✅ Found ${result?.length || 0} visitor purposes`);
    res.json({ success: true, data: result });
  });
});

// GET single visitor purpose
app.get('/erp/visitor-purposes/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM visitor_purpose_master WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// Function to generate Visitor Purpose ID (PUR0001, PUR0002 format)
const generateVisitorPurposeId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT purpose_id FROM visitor_purpose_master ORDER BY id DESC LIMIT 1";
    db.query(sql, function (err, result) {
      if (err) return reject(err);
      
      let newId = 'PUR0001';
      if (result.length > 0 && result[0].purpose_id) {
        const lastId = result[0].purpose_id;
        const numMatch = lastId.match(/\d+/);
        if (numMatch) {
          const lastNum = parseInt(numMatch[0]);
          const nextNum = lastNum + 1;
          newId = `PUR${nextNum.toString().padStart(4, '0')}`;
        }
      }
      resolve(newId);
    });
  });
};

// POST - Create new visitor purpose
app.post('/erp/visitor-purposes', async function (req, res) {
  const {
    school_id,
    purpose_name,
    status,
    created_by
  } = req.body;
  
  try {
    const purpose_id = await generateVisitorPurposeId(db);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO visitor_purpose_master
      (school_id, purpose_id, purpose_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, purpose_id, purpose_name, status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Visitor purpose added successfully',
          data: {
            id: result.insertId,
            purpose_id: purpose_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update visitor purpose
app.put('/erp/visitor-purposes/:id', function (req, res) {
  const id = req.params.id;
  const {
    purpose_name,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE visitor_purpose_master
    SET
      purpose_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [purpose_name, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Visitor purpose updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete visitor purpose
app.delete('/erp/visitor-purposes/:id', function (req, res) {
  const id = req.params.id;
  
  // First check if this purpose is used in any visitor entries
  const checkSql = "SELECT COUNT(*) as count FROM visitor_entry WHERE purpose_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking purpose usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This purpose is used by ${checkResult[0].count} visitor(s)`
      });
    }
    
    const sql = "DELETE FROM visitor_purpose_master WHERE id = ?";
    db.query(sql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Visitor purpose deleted successfully',
        result
      });
    });
  });
});

// =============================================
// VISITOR MANAGEMENT APIS WITH STAFF DATA
// =============================================

// Helper: Generate Visitor ID
const generateVisitorId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT visitor_id FROM visitors ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'VIS00001';
      if (result.length > 0 && result[0].visitor_id) {
        const match = result[0].visitor_id.match(/\d+/);
        if (match) newId = `VIS${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// =============================================
// 1. GET ALL STAFF MEMBERS (for dropdown)
// =============================================
app.get('/erp/staff-members', (req, res) => {
  const sql = `
    SELECT 
      s.employee_id, 
      s.first_name, 
      s.last_name, 
      s.designation_id, 
      s.department_id,
      d.designation_name,
      dep.department_name,
      CONCAT(s.first_name, ' ', s.last_name) as full_name
    FROM staff s
    LEFT JOIN staff_designation_master d ON s.designation_id = d.designation_id
    LEFT JOIN staff_departments_master dep ON s.department_id = dep.department_id
    WHERE s.status = 'Active'
    ORDER BY s.first_name
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching staff:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// =============================================
// 2. GET ALL DESIGNATIONS
// =============================================
app.get('/erp/designations', (req, res) => {
  const sql = "SELECT designation_id, designation_name FROM staff_designation_master WHERE status = 'Active' ORDER BY designation_name";
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});




// =============================================
// 4. GET ALL DEPARTMENTS
// =============================================
app.get('/erp/staff-departments', (req, res) => {
  const sql = "SELECT * FROM staff_departments_master ORDER BY department_name";
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// =============================================
// 5. GET ALL VISITORS
// =============================================
// =============================================
// GET ALL VISITORS - WITH SCHOOL ID (FIXED)
// =============================================
app.get('/erp/visitors', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching visitors for school:', school_id);
  
  let sql = `
    SELECT 
      v.*,
      vp.purpose_name,
      d.department_name,
      CONCAT(s.first_name, ' ', s.last_name) as staff_name
    FROM visitors v
    LEFT JOIN visitor_purpose_master vp ON v.purpose_id = vp.purpose_id
    LEFT JOIN staff_departments_master d ON v.department_id = d.department_id
    LEFT JOIN staff s ON v.whome_to_meet = s.employee_id
    WHERE v.status = 'Active'
  `;
  const params = [];
  
  if (school_id && school_id !== 'undefined' && school_id !== 'null' && school_id !== '') {
    sql += ' AND v.school_id = ?';
    params.push(school_id);
  }
  
  sql += ' ORDER BY v.id DESC';
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching visitors:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    console.log(`✅ Found ${result?.length || 0} visitors`);
    res.json({ success: true, data: result });
  });
});

// =============================================
// 6. CHECK IN VISITOR
// =============================================
// =============================================
// CHECK IN VISITOR - WITH SCHOOL ID (FIXED)
// =============================================
app.post('/erp/visitors/checkin', async (req, res) => {
  const { 
    visitor_name, phone, email, purpose_id, whome_to_meet, 
    department_id, vehicle_no, address, id_card_issued, remarks, 
    created_by, school_id 
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  console.log('📝 Check-in visitor:', { visitor_name, phone, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!visitor_name || !phone || !purpose_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Name, phone and purpose are required' 
    });
  }
  
  try {
    const visitor_id = await generateVisitorId(db);
    const check_in = currentDateTime;
    
    const sql = `
      INSERT INTO visitors 
      (visitor_id, school_id, visitor_name, phone, email, purpose_id, whome_to_meet, 
       department_id, check_in, visit_status, id_card_issued, vehicle_no, address, 
       remarks, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      visitor_id, 
      school_id,  // ✅ ADD school_id
      visitor_name, 
      phone, 
      email || null, 
      purpose_id, 
      whome_to_meet || null,
      department_id || null, 
      check_in, 
      'Inside', 
      id_card_issued || 'Yes', 
      vehicle_no || null,
      address || null, 
      remarks || null, 
      'Active', 
      currentDateTime, 
      created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ 
        success: true, 
        message: 'Visitor checked in successfully', 
        data: { id: result.insertId, visitor_id } 
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// 7. CHECK OUT VISITOR
// =============================================
// =============================================
// CHECK OUT VISITOR - WITH SCHOOL ID (FIXED)
// =============================================
// =============================================
// CHECK OUT VISITOR - WITH SCHOOL ID (FIXED)
// =============================================
app.put('/erp/visitors/checkout/:visitor_id', (req, res) => {
  const { visitor_id } = req.params;
  const { school_id } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  console.log('📝 Check-out visitor:', { visitor_id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if visitor exists and belongs to this school
  const checkSql = "SELECT id, visit_status FROM visitors WHERE visitor_id = ? AND school_id = ? AND status = 'Active'";
  db.query(checkSql, [visitor_id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Visitor not found for this school' 
      });
    }
    
    if (checkResult[0].visit_status === 'Departed') {
      return res.status(400).json({ 
        success: false, 
        message: 'Visitor already checked out' 
      });
    }
    
    const sql = `
      UPDATE visitors 
      SET check_out = ?, visit_status = 'Departed', updated_at = ? 
      WHERE visitor_id = ? AND school_id = ?
    `;
    
    db.query(sql, [currentDateTime, currentDateTime, visitor_id, school_id], (err, result) => {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ 
        success: true, 
        message: 'Visitor checked out successfully' 
      });
    });
  });
});
// =============================================
// 8. UPDATE VISITOR
// =============================================
// =============================================
// UPDATE VISITOR - WITH SCHOOL ID (FIXED)
// =============================================
// =============================================
// UPDATE VISITOR - WITH SCHOOL ID (FIXED)
// =============================================
app.put('/erp/visitors/:visitor_id', (req, res) => {
  const { visitor_id } = req.params;
  const { 
    visitor_name, phone, email, purpose_id, whome_to_meet, department_id, 
    vehicle_no, address, id_card_issued, remarks, updated_by, school_id 
  } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  console.log('📝 Updating visitor:', { visitor_id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if visitor exists and belongs to this school
  const checkSql = "SELECT id FROM visitors WHERE visitor_id = ? AND school_id = ? AND status = 'Active'";
  db.query(checkSql, [visitor_id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Visitor not found for this school' 
      });
    }
    
    const sql = `
      UPDATE visitors 
      SET visitor_name = ?, phone = ?, email = ?, purpose_id = ?, whome_to_meet = ?,
          department_id = ?, vehicle_no = ?, address = ?, id_card_issued = ?, remarks = ?,
          updated_at = ?, updated_by = ?
      WHERE visitor_id = ? AND school_id = ?
    `;
    
    db.query(sql, [
      visitor_name, phone, email, purpose_id, whome_to_meet, department_id, 
      vehicle_no, address, id_card_issued, remarks, currentDateTime, 
      updated_by || 'admin', visitor_id, school_id
    ], (err) => {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ 
        success: true, 
        message: 'Visitor updated successfully' 
      });
    });
  });
});
// =============================================
// 9. DELETE VISITOR
// =============================================
// =============================================
// DELETE VISITOR - WITH SCHOOL ID (FIXED)
// =============================================
app.delete('/erp/visitors/:visitor_id', (req, res) => {
  const { visitor_id } = req.params;
  const { school_id } = req.query;
  const currentDateTime = getCurrentDateTime();
  
  console.log('🗑️ Deleting visitor:', { visitor_id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if visitor exists and belongs to this school
  const checkSql = "SELECT id FROM visitors WHERE visitor_id = ? AND school_id = ?";
  db.query(checkSql, [visitor_id, school_id], (err, checkResult) => {
    if (err) {
      console.error('Check error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Visitor not found for this school' 
      });
    }
    
    const sql = "UPDATE visitors SET status = 'Inactive', updated_at = ? WHERE visitor_id = ? AND school_id = ?";
    db.query(sql, [currentDateTime, visitor_id, school_id], (err) => {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ 
        success: true, 
        message: 'Visitor deleted successfully' 
      });
    });
  });
});

// =============================================
// 10. GET STAFF BY DEPARTMENT
// =============================================
app.get('/erp/staff-by-department/:department_id', (req, res) => {
  const { department_id } = req.params;
  
  const sql = `
    SELECT 
      s.employee_id, 
      CONCAT(s.first_name, ' ', s.last_name) as full_name,
      s.designation_id,
      d.designation_name
    FROM staff s
    LEFT JOIN staff_designation_master d ON s.designation_id = d.designation_id
    WHERE s.department_id = ? AND s.status = 'Active'
    ORDER BY s.first_name
  `;
  
  db.query(sql, [department_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

console.log('✅ Visitor Management APIs with Staff Data loaded successfully');

// =============================================
// VISITOR MANAGEMENT APIS
// =============================================

// Helper: Generate Visitor ID (RENAMED to avoid duplicate)
const generateNewVisitorId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT visitor_id FROM visitors ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'VIS00001';
      if (result.length > 0 && result[0].visitor_id) {
        const match = result[0].visitor_id.match(/\d+/);
        if (match) newId = `VIS${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};






// 3. GET ALL DEPARTMENTS
app.get('/erp/staff-departments', (req, res) => {
  const sql = "SELECT * FROM staff_departments_master ORDER BY department_name";
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});



// 5. CHECK IN VISITOR (using renamed function)
app.post('/erp/visitors/checkin', async (req, res) => {
  const { visitor_name, phone, email, purpose_id, whome_to_meet, department_id, vehicle_no, address, id_card_issued, remarks, created_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  if (!visitor_name || !phone || !purpose_id) {
    return res.status(400).json({ success: false, message: 'Name, phone and purpose are required' });
  }
  
  try {
    const visitor_id = await generateNewVisitorId(db);  // ✅ Using renamed function
    const check_in = currentDateTime;
    
    const sql = `
      INSERT INTO visitors 
      (visitor_id, school_id, visitor_name, phone, email, purpose_id, whome_to_meet, 
       department_id, check_in, visit_status, id_card_issued, vehicle_no, address, 
       remarks, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      visitor_id, '1', visitor_name, phone, email || null, purpose_id, whome_to_meet || null,
      department_id || null, check_in, 'Inside', id_card_issued || 'Yes', vehicle_no || null,
      address || null, remarks || null, 'Active', currentDateTime, created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Visitor checked in successfully', data: { id: result.insertId, visitor_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 6. CHECK OUT VISITOR
app.put('/erp/visitors/checkout/:visitor_id', (req, res) => {
  const { visitor_id } = req.params;
  const currentDateTime = getCurrentDateTime();
  
  const sql = "UPDATE visitors SET check_out = ?, visit_status = 'Departed', updated_at = ? WHERE visitor_id = ? AND visit_status = 'Inside'";
  
  db.query(sql, [currentDateTime, currentDateTime, visitor_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Visitor not found or already checked out' });
    }
    res.json({ success: true, message: 'Visitor checked out successfully' });
  });
});

// 7. UPDATE VISITOR



console.log('✅ Visitor Management APIs loaded successfully');






// =========================
// HOLIDAY TYPE MASTER API
// =========================

// GET all holiday types
// =============================================
// GET HOLIDAY TYPES - WITH SCHOOL ID FILTER
// =============================================
app.get('/erp/holiday-types', (req, res) => {
    const { school_id } = req.query;
    
    console.log('📊 Fetching holiday types for school:', school_id);
    
    let sql = "SELECT * FROM master_holiday_type WHERE status = 'Active'";
    const params = [];
    
    if (school_id && school_id !== 'undefined' && school_id !== 'null') {
        sql += ' AND school_id = ?';
        params.push(school_id);
    }
    
    sql += ' ORDER BY holiday_type_name';
    
    db.query(sql, params, (err, result) => {
        if (err) {
            console.error('Error fetching holiday types:', err);
            return res.status(500).json({
                success: false,
                message: 'Error fetching holiday types',
                error: err.message
            });
        }
        res.json({ success: true, data: result || [] });
    });
});

// GET single holiday type
app.get('/erp/holiday-types/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM master_holiday_type WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// Function to generate Holiday Type ID (HLT0001, HLT0002 format)
const generateHolidayTypeId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT holiday_type_id FROM master_holiday_type ORDER BY id DESC LIMIT 1";
    db.query(sql, function (err, result) {
      if (err) return reject(err);
      
      let newId = 'HLT0001';
      if (result.length > 0 && result[0].holiday_type_id) {
        const lastId = result[0].holiday_type_id;
        const numMatch = lastId.match(/\d+/);
        if (numMatch) {
          const lastNum = parseInt(numMatch[0]);
          const nextNum = lastNum + 1;
          newId = `HLT${nextNum.toString().padStart(4, '0')}`;
        }
      }
      resolve(newId);
    });
  });
};

// POST - Create new holiday type
app.post('/erp/holiday-types', async function (req, res) {
  const {
    school_id,
    holiday_type_name,
    holiday_type_code,
    color_code,
    status,
    created_by
  } = req.body;
  
  try {
    const holiday_type_id = await generateHolidayTypeId(db);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_holiday_type
      (school_id, holiday_type_id, holiday_type_name, holiday_type_code, color_code, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, holiday_type_id, holiday_type_name, holiday_type_code, color_code || '#3B82F6', status || 'Active', currentDateTime, created_by || '1'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err
          });
        }
        
        res.json({
          success: true,
          message: 'Holiday type added successfully',
          data: {
            id: result.insertId,
            holiday_type_id: holiday_type_id
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error
    });
  }
});

// PUT - Update holiday type
app.put('/erp/holiday-types/:id', function (req, res) {
  const id = req.params.id;
  const {
    holiday_type_name,
    holiday_type_code,
    color_code,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_holiday_type
    SET
      holiday_type_name = ?,
      holiday_type_code = ?,
      color_code = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [holiday_type_name, holiday_type_code, color_code, status, updated_by || '1', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Holiday type updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete holiday type
app.delete('/erp/holiday-types/:id', function (req, res) {
  const id = req.params.id;
  
  // First check if this holiday type is used in any holidays
  const checkSql = "SELECT COUNT(*) as count FROM holiday WHERE holiday_type_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking holiday type usage',
        error: err
      });
    }
    
    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This holiday type is used by ${checkResult[0].count} holiday(s)`
      });
    }
    
    const sql = "DELETE FROM master_holiday_type WHERE id = ?";
    db.query(sql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err
        });
      }
      
      res.json({
        success: true,
        message: 'Holiday type deleted successfully',
        result
      });
    });
  });
});

// =============================================
// HOLIDAY MASTER API (Add this after holiday-types)
// =============================================

// Helper: Generate Holiday ID
const generateHolidayId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT holiday_id FROM master_holiday ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'HOL00001';
      if (result.length > 0 && result[0].holiday_id) {
        const match = result[0].holiday_id.match(/\d+/);
        if (match) newId = `HOL${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// =============================================
// 1. GET ALL HOLIDAYS
// =============================================
// =============================================
// GET HOLIDAYS - WITH SCHOOL ID FILTER
// =============================================
app.get('/erp/holidays', (req, res) => {
    const { school_id } = req.query;
    
    console.log('📊 Fetching holidays for school:', school_id);
    
    // ✅ Allow school_id optional (super admin ke liye)
    let sql = `
        SELECT h.*, t.holiday_type_name, t.color_code 
        FROM master_holiday h
        LEFT JOIN master_holiday_type t ON h.holiday_type_id = t.holiday_type_id
        WHERE h.status = 'Active'
    `;
    const params = [];
    
    if (school_id && school_id !== 'undefined' && school_id !== 'null') {
        sql += ' AND h.school_id = ?';
        params.push(school_id);
    }
    
    sql += ' ORDER BY h.holiday_date ASC';
    
    db.query(sql, params, (err, result) => {
        if (err) {
            console.error('Error fetching holidays:', err);
            return res.status(500).json({
                success: false,
                message: 'Error fetching holidays',
                error: err.message
            });
        }
        res.json({ success: true, data: result || [] });
    });
});
// =============================================
// 2. GET SINGLE HOLIDAY
// =============================================
app.get('/erp/holidays/:id', (req, res) => {
  const { id } = req.params;
  const sql = "SELECT * FROM master_holiday WHERE id = ? AND status = 'Active'";
  
  db.query(sql, [id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    if (result.length === 0) {
      return res.status(404).json({ success: false, message: 'Holiday not found' });
    }
    res.json({ success: true, data: result[0] });
  });
});

// =============================================
// 3. CREATE HOLIDAY
// =============================================
// =============================================
// CREATE HOLIDAY - WITH SCHOOL ID
// =============================================
app.post('/erp/holidays', async (req, res) => {
    const {
        holiday_name,
        holiday_date,
        holiday_type_id,
        description,
        applicable_for,
        session_id,
        year,
        is_optional,
        status,
        created_by,
        school_id  // ✅ ADD school_id
    } = req.body;
    
    const currentDateTime = getCurrentDateTime();
    
    // ✅ VALIDATE school_id
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    if (!holiday_name || !holiday_date || !holiday_type_id) {
        return res.status(400).json({
            success: false,
            message: 'Holiday name, date and type are required'
        });
    }
    
    try {
        const holiday_id = await generateHolidayId(db);
        const holidayYear = year || new Date(holiday_date).getFullYear();
        
        const sql = `
            INSERT INTO master_holiday 
            (holiday_id, school_id, holiday_name, holiday_date, holiday_type_id, description, 
             applicable_for, session_id, year, is_optional, status, created_at, created_by) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        db.query(sql, [
            holiday_id,
            school_id,  
            holiday_name,
            holiday_date,
            holiday_type_id,
            description || null,
            applicable_for || 'All',
            session_id || null,
            holidayYear,
            is_optional || 'No',
            status || 'Active',
            currentDateTime,
            created_by || 'admin'
        ], (err, result) => {
            if (err) {
                console.error('Insert error:', err);
                return res.status(500).json({
                    success: false,
                    message: 'Failed to create holiday',
                    error: err.message
                });
            }
            res.json({
                success: true,
                message: 'Holiday added successfully',
                data: { id: result.insertId, holiday_id }
            });
        });
    } catch (error) {
        console.error('Server error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error',
            error: error.message
        });
    }
});

// =============================================
// 4. UPDATE HOLIDAY
// =============================================
// =============================================
// UPDATE HOLIDAY - WITH SCHOOL ID CHECK
// =============================================
app.put('/erp/holidays/:id', (req, res) => {
    const { id } = req.params;
    const {
        holiday_name,
        holiday_date,
        holiday_type_id,
        description,
        applicable_for,
        session_id,
        year,
        is_optional,
        status,
        updated_by,
        school_id  // ✅ ADD school_id
    } = req.body;
    
    const currentDateTime = getCurrentDateTime();
    const holidayYear = year || (holiday_date ? new Date(holiday_date).getFullYear() : null);
    
    // ✅ VALIDATE school_id
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    // ✅ Check if holiday exists and belongs to this school
    const checkSql = "SELECT id FROM master_holiday WHERE id = ? AND school_id = ?";
    db.query(checkSql, [id, school_id], (err, checkResult) => {
        if (err) {
            return res.status(500).json({
                success: false,
                message: 'Error checking holiday',
                error: err.message
            });
        }
        if (checkResult.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Holiday not found for this school'
            });
        }
        
        const sql = `
            UPDATE master_holiday 
            SET holiday_name = ?, holiday_date = ?, holiday_type_id = ?, description = ?,
                applicable_for = ?, session_id = ?, year = ?, is_optional = ?,
                status = ?, updated_at = ?, updated_by = ?
            WHERE id = ? AND school_id = ?
        `;
        
        db.query(sql, [
            holiday_name,
            holiday_date,
            holiday_type_id,
            description,
            applicable_for,
            session_id,
            holidayYear,
            is_optional,
            status,
            currentDateTime,
            updated_by || 'admin',
            id,
            school_id  // ✅ ADD school_id in WHERE
        ], (err, result) => {
            if (err) {
                console.error('Update error:', err);
                return res.status(500).json({
                    success: false,
                    message: 'Failed to update holiday',
                    error: err.message
                });
            }
            res.json({
                success: true,
                message: 'Holiday updated successfully'
            });
        });
    });
});

// =============================================
// 5. DELETE HOLIDAY (Soft Delete)
// =============================================
// =============================================
// DELETE HOLIDAY - WITH SCHOOL ID CHECK
// =============================================
app.delete('/erp/holidays/:id', (req, res) => {
    const { id } = req.params;
    const { school_id } = req.query;  // ✅ Query se school_id lo
    const currentDateTime = getCurrentDateTime();
    
    console.log('🗑️ Deleting holiday:', { id, school_id });
    
    // ✅ VALIDATE school_id
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }
    
    // ✅ Check if holiday exists and belongs to this school
    const checkSql = "SELECT id FROM master_holiday WHERE id = ? AND school_id = ?";
    db.query(checkSql, [id, school_id], (err, checkResult) => {
        if (err) {
            return res.status(500).json({
                success: false,
                message: 'Error checking holiday',
                error: err.message
            });
        }
        if (checkResult.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Holiday not found for this school'
            });
        }
        
        // ✅ Soft delete with school_id
        const sql = "UPDATE master_holiday SET status = 'Inactive', updated_at = ? WHERE id = ? AND school_id = ?";
        db.query(sql, [currentDateTime, id, school_id], (err, result) => {
            if (err) {
                console.error('Delete error:', err);
                return res.status(500).json({
                    success: false,
                    message: 'Failed to delete holiday',
                    error: err.message
                });
            }
            res.json({
                success: true,
                message: 'Holiday deleted successfully'
            });
        });
    });
});

// =============================================
// 6. CHECK IF DATE IS HOLIDAY
// =============================================
// =============================================
// CHECK DATE - WITH SCHOOL ID
// =============================================
app.get('/erp/holiday-check', (req, res) => {
    const { date, school_id } = req.query;
    
    console.log('📊 Checking holiday:', { date, school_id });
    
    if (!date) {
        return res.status(400).json({
            success: false,
            message: 'Date is required'
        });
    }
    
    let sql = `
        SELECT h.*, t.holiday_type_name, t.color_code 
        FROM master_holiday h
        LEFT JOIN master_holiday_type t ON h.holiday_type_id = t.holiday_type_id
        WHERE h.holiday_date = ? AND h.status = 'Active'
    `;
    const params = [date];
    
    if (school_id && school_id !== 'undefined' && school_id !== 'null') {
        sql += ' AND h.school_id = ?';
        params.push(school_id);
    }
    
    db.query(sql, params, (err, result) => {
        if (err) {
            console.error('Error checking holiday:', err);
            return res.status(500).json({
                success: false,
                message: 'Error checking holiday',
                error: err.message
            });
        }
        
        if (result.length > 0) {
            res.json({
                success: true,
                data: {
                    is_holiday: true,
                    holiday_name: result[0].holiday_name,
                    holiday_type_id: result[0].holiday_type_id,
                    holiday_type_name: result[0].holiday_type_name,
                    description: result[0].description,
                    color_code: result[0].color_code
                }
            });
        } else {
            res.json({
                success: true,
                data: { is_holiday: false }
            });
        }
    });
});

// =============================================
// 7. GET HOLIDAYS BY YEAR
// =============================================
app.get('/erp/holidays-by-year', (req, res) => {
  const { year } = req.query;
  
  let sql = `
    SELECT h.*, t.holiday_type_name, t.color_code 
    FROM master_holiday h
    LEFT JOIN master_holiday_type t ON h.holiday_type_id = t.holiday_type_id
    WHERE h.status = 'Active'
  `;
  const params = [];
  
  if (year) {
    sql += ` AND h.year = ?`;
    params.push(year);
  }
  
  sql += ` ORDER BY h.holiday_date ASC`;
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching holidays by year:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// =============================================
// 8. GET HOLIDAYS BY TYPE
// =============================================
app.get('/erp/holidays-by-type/:type_id', (req, res) => {
  const { type_id } = req.params;
  
  const sql = `
    SELECT h.*, t.holiday_type_name, t.color_code 
    FROM master_holiday h
    LEFT JOIN master_holiday_type t ON h.holiday_type_id = t.holiday_type_id
    WHERE h.holiday_type_id = ? AND h.status = 'Active'
    ORDER BY h.holiday_date ASC
  `;
  
  db.query(sql, [type_id], (err, result) => {
    if (err) {
      console.error('Error fetching holidays by type:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// =============================================
// 9. GET HOLIDAY SUMMARY (Count by type and year)
// =============================================
app.get('/erp/holiday-summary', (req, res) => {
  const { year } = req.query;
  
  let sql = `
    SELECT 
      t.holiday_type_id,
      t.holiday_type_name,
      t.color_code,
      COUNT(h.id) as total_holidays
    FROM master_holiday_type t
    LEFT JOIN master_holiday h ON t.holiday_type_id = h.holiday_type_id 
      AND h.status = 'Active'
  `;
  
  if (year) {
    sql += ` AND h.year = ?`;
  }
  
  sql += ` GROUP BY t.holiday_type_id ORDER BY t.holiday_type_name`;
  
  const params = year ? [year] : [];
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching holiday summary:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

console.log('✅ Holiday Management APIs loaded successfully');



// =============================================
// STAFF BANK DETAILS API - Add this to server.js
// =============================================

const generateBankDetailsId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT bank_details_id FROM staff_bank_details ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'BANK00001';
      if (result.length > 0 && result[0].bank_details_id) {
        const match = result[0].bank_details_id.match(/\d+/);
        if (match) newId = `BANK${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// GET - Fetch bank details
app.get('/erp/staff-bank-details/:employee_id', (req, res) => {
  const { employee_id } = req.params;
  const sql = "SELECT * FROM staff_bank_details WHERE employee_id = ? AND status = 'Active'";
  
  db.query(sql, [employee_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result[0] || null });
  });
});

// POST - Save bank details
app.post('/erp/staff-bank-details', async (req, res) => {
  const { employee_id, registration_id, bank_name, account_number, ifsc_code, branch_name, upi_id, created_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  if (!employee_id) {
    return res.status(400).json({ success: false, message: 'Employee ID required' });
  }
  
  // Check if exists
  db.query("SELECT id FROM staff_bank_details WHERE employee_id = ? AND status = 'Active'", [employee_id], async (err, existing) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    
    if (existing.length > 0) {
      // Update
      const sql = `UPDATE staff_bank_details SET bank_name = ?, account_number = ?, ifsc_code = ?, branch_name = ?, upi_id = ?, updated_at = ?, updated_by = ? WHERE employee_id = ?`;
      db.query(sql, [bank_name, account_number, ifsc_code, branch_name, upi_id, currentDateTime, created_by || 'admin', employee_id], (err) => {
        if (err) return res.status(500).json({ success: false, error: err.message });
        res.json({ success: true, message: 'Bank details updated successfully' });
      });
    } else {
      // Insert
      const bank_details_id = await generateBankDetailsId(db);
      const sql = `INSERT INTO staff_bank_details (bank_details_id, employee_id, registration_id, bank_name, account_number, ifsc_code, branch_name, upi_id, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
      db.query(sql, [bank_details_id, employee_id, registration_id, bank_name, account_number, ifsc_code, branch_name, upi_id, 'Active', currentDateTime, created_by || 'admin'], (err, result) => {
        if (err) return res.status(500).json({ success: false, error: err.message });
        res.json({ success: true, message: 'Bank details saved successfully', data: { id: result.insertId } });
      });
    }
  });
});

// DELETE - Delete bank details
app.delete('/erp/staff-bank-details/:employee_id', (req, res) => {
  const { employee_id } = req.params;
  const currentDateTime = getCurrentDateTime();
  const sql = "UPDATE staff_bank_details SET status = 'Inactive', updated_at = ? WHERE employee_id = ?";
  db.query(sql, [currentDateTime, employee_id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Bank details deleted successfully' });
  });
});


// =============================================
// NOTICE BOARD APIS WITH EMAIL (PRODUCTION URL FIX)
// =============================================

const nodemailer = require('nodemailer');

// ✅ PRODUCTION BASE URL - YE APNE LIVE DOMAIN SE BADLEIN
const BASE_URL = 'https://schoolzenerp.com';  // <-- YAHAN APNA DOMAIN DAALEIN

// ✅ Email Configuration - YOUR APP PASSWORD
const emailTransporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: 'kushmaniagot@gmail.com',
    pass: 'rrix obsy cavq pnao'
  },
  // ✅ ADD THESE TO PREVENT DRAFTS
  tls: {
    rejectUnauthorized: false
  },
  pool: true,
  maxConnections: 1,
  rateLimit: 2
});

// Test email connection
emailTransporter.verify((error, success) => {
  if (error) {
    console.error('❌ Email Error:', error.message);
  } else {
    console.log('✅ Email is ready to send notifications');
  }
});

// Helper: Generate Notice ID
const generateNoticeId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT notice_id FROM notice_board ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'NTC00001';
      if (result.length > 0 && result[0].notice_id) {
        const match = result[0].notice_id.match(/\d+/);
        if (match) newId = `NTC${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// Function to get recipient emails
// =============================================
// GET RECIPIENT EMAILS - WITH SCHOOL ID (FIXED)
// =============================================
const getRecipientEmails = async (db, noticeData) => {
  const { target_audience, role_id, department_id, class_id, section_id, session_id, specific_user_id } = noticeData;
  let emails = [];
  
  try {
    if (target_audience === 'All') {
      const staffSql = "SELECT email FROM staff WHERE status = 'Active' AND email IS NOT NULL AND email != ''";
      const staffEmails = await new Promise((resolve, reject) => {
        db.query(staffSql, (err, result) => {
          if (err) reject(err);
          else resolve(result.map(r => r.email));
        });
      });
      
      const studentSql = "SELECT email FROM student_registration WHERE status = 'Active' AND email IS NOT NULL AND email != ''";
      const studentEmails = await new Promise((resolve, reject) => {
        db.query(studentSql, (err, result) => {
          if (err) reject(err);
          else resolve(result.map(r => r.email));
        });
      });
      
      emails = [...staffEmails, ...studentEmails];
      console.log(`📧 Found ${emails.length} total recipients`);
    }
    else if (target_audience === 'Staff') {
      let sql = "SELECT email FROM staff WHERE status = 'Active' AND email IS NOT NULL AND email != ''";
      const params = [];
      
      if (department_id) {
        sql += " AND department_id = ?";
        params.push(department_id);
      }
      if (role_id) {
        sql += " AND role_id = ?";
        params.push(role_id);
      }
      if (specific_user_id) {
        sql += " AND employee_id = ?";
        params.push(specific_user_id);
      }
      
      const result = await new Promise((resolve, reject) => {
        db.query(sql, params, (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
      emails = result.map(r => r.email);
      console.log(`📧 Found ${emails.length} staff recipients`);
    }
    else if (target_audience === 'Students') {
      let sql = `
        SELECT DISTINCT sr.email 
        FROM student_registration sr
        INNER JOIN student_details sd ON sr.student_id = sd.student_id
        WHERE sr.status = 'Active' 
          AND sr.email IS NOT NULL 
          AND sr.email != ''
      `;
      const params = [];
      
      if (class_id) {
        sql += " AND sd.class_id = ?";
        params.push(class_id);
      }
      if (section_id) {
        sql += " AND sd.section_id = ?";
        params.push(section_id);
      }
      if (session_id) {
        sql += " AND sd.session_id = ?";
        params.push(session_id);
      }
      if (specific_user_id) {
        sql += " AND sr.student_id = ?";
        params.push(specific_user_id);
      }
      
      const result = await new Promise((resolve, reject) => {
        db.query(sql, params, (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
      emails = result.map(r => r.email);
      console.log(`📧 Found ${emails.length} student recipients`);
    }
    
    emails = [...new Set(emails.filter(email => email && email.trim() !== ''))];
    return emails;
  } catch (error) {
    console.error('Error getting emails:', error);
    return [];
  }
};

// ✅ UPDATED: Send email with PRODUCTION URL
const sendEmailNotification = async (to, title, description, notice_id) => {
  // ✅ USE PRODUCTION URL - NOT LOCALHOST
  const noticeLink = `${BASE_URL}/notices/${notice_id}`;
  const subject = `📢 New Notice: ${title}`;
  
  // Get current date and time for email headers
  const currentDateTime = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  
  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>School ERP Notice</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
          line-height: 1.6;
          color: #333;
          margin: 0;
          padding: 0;
          background-color: #f4f7fb;
        }
        .email-container {
          max-width: 600px;
          margin: 0 auto;
          background: #ffffff;
          border-radius: 16px;
          overflow: hidden;
          box-shadow: 0 4px 15px rgba(0,0,0,0.1);
        }
        .email-header {
          background: linear-gradient(135deg, #1e3c72 0%, #2a5298 100%);
          color: white;
          padding: 30px 20px;
          text-align: center;
        }
        .email-header h1 {
          margin: 0;
          font-size: 24px;
          letter-spacing: 1px;
        }
        .email-header p {
          margin: 10px 0 0;
          opacity: 0.9;
          font-size: 14px;
        }
        .email-body {
          padding: 30px;
          background: #ffffff;
        }
        .notice-title {
          color: #1e3c72;
          font-size: 22px;
          margin: 0 0 15px 0;
          padding-bottom: 10px;
          border-bottom: 2px solid #e0e7ff;
        }
        .notice-description {
          color: #4a5568;
          margin: 20px 0;
          line-height: 1.8;
          white-space: pre-wrap;
          background: #f8fafc;
          padding: 15px;
          border-radius: 8px;
        }
        .notice-meta {
          background: #f0f4f8;
          padding: 12px 15px;
          border-radius: 8px;
          margin: 20px 0;
          font-size: 13px;
          color: #4a5568;
        }
        .notice-meta span {
          display: inline-block;
          margin-right: 20px;
        }
        .btn {
          display: inline-block;
          padding: 12px 28px;
          background: linear-gradient(135deg, #1e3c72 0%, #2a5298 100%);
          color: white;
          text-decoration: none;
          border-radius: 8px;
          font-weight: 600;
          margin: 15px 0;
          transition: all 0.3s ease;
        }
        .btn:hover {
          transform: translateY(-2px);
          box-shadow: 0 5px 15px rgba(0,0,0,0.2);
        }
        .email-footer {
          background: #f8fafc;
          padding: 20px;
          text-align: center;
          font-size: 12px;
          color: #94a3b8;
          border-top: 1px solid #e2e8f0;
        }
        .email-footer p {
          margin: 5px 0;
        }
        .badge {
          display: inline-block;
          background: #10b981;
          color: white;
          padding: 4px 12px;
          border-radius: 20px;
          font-size: 12px;
          font-weight: 600;
        }
      </style>
    </head>
    <body>
      <div class="email-container">
        <div class="email-header">
          <h1>🏫 School ERP Notice Board</h1>
          <p>Official Communication Portal</p>
        </div>
        <div class="email-body">
          <div class="badge">NEW NOTIFICATION</div>
          <h2 class="notice-title">📢 ${title.replace(/[<>]/g, '')}</h2>
          <div class="notice-description">
            ${description.replace(/\n/g, '<br>').replace(/[<>]/g, '')}
          </div>
          <div class="notice-meta">
            <span>📅 Posted: ${currentDateTime}</span>
            <span>🔔 Priority: Normal</span>
          </div>
          <center>
            <a href="${noticeLink}" class="btn">🔗 View Full Notice</a>
          </center>
          <p style="font-size: 13px; color: #6b7280; text-align: center; margin-top: 20px;">
            ⚡ This is an automated notification from School ERP System.<br>
            Please click the button above to view complete details.
          </p>
        </div>
        <div class="email-footer">
          <p>© ${new Date().getFullYear()} School ERP System | All Rights Reserved</p>
          <p>This is a system generated email, please do not reply.</p>
          <p>For any assistance, contact school administration.</p>
        </div>
      </div>
    </body>
    </html>
  `;
  
  // ✅ IMPROVED: Added proper email headers to avoid spam
  const mailOptions = {
    from: {
      name: 'School ERP System',
      address: 'kushmaniagot@gmail.com'
    },
    to: to,
    subject: subject,
    html: htmlContent,
    headers: {
      'X-Priority': '3 (Normal)',
      'X-Mailer': 'School ERP System v1.0',
      'X-Organization': 'School Management System',
      'Disposition-Notification-To': 'kushmaniagot@gmail.com'
    }
  };
  
  try {
    const info = await emailTransporter.sendMail(mailOptions);
    console.log(`📧 Email sent to: ${to} | MessageId: ${info.messageId}`);
    return true;
  } catch (error) {
    console.error(`❌ Failed to send email to ${to}:`, error.message);
    if (error.code === 'EAUTH') {
      console.error('❌ Authentication failed! Check your app password.');
    } else if (error.response) {
      console.error('❌ Gmail response:', error.response);
    }
    return false;
  }
};

// Send bulk emails
const sendBulkEmails = async (recipients, title, description, notice_id) => {
  if (!recipients || recipients.length === 0) {
    console.log('⚠️ No recipients to send email');
    return { sent: 0, failed: 0 };
  }
  
  console.log(`📧 Starting to send ${recipients.length} emails...`);
  let sent = 0;
  let failed = 0;
  
  for (const email of recipients) {
    const success = await sendEmailNotification(email, title, description, notice_id);
    if (success) {
      sent++;
    } else {
      failed++;
    }
    // Delay to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  console.log(`📧 Email Summary: Sent: ${sent}, Failed: ${failed}`);
  return { sent, failed };
};

// =============================================
// 1. GET ALL NOTICES
// =============================================
// =============================================
// GET ALL NOTICES - WITH SCHOOL ID (FIXED)
// =============================================
app.get('/erp/notices', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching notices for school:', school_id);
  
  let sql = `
    SELECT n.*, 
           CONCAT(s.first_name, ' ', s.last_name) as creator_name
    FROM notice_board n
    LEFT JOIN staff s ON n.created_by = s.employee_id
    WHERE n.status = 'Active'
  `;
  const params = [];
  
  if (school_id) {
    sql += ' AND n.school_id = ?';
    params.push(school_id);
  }
  
  sql += ' ORDER BY n.is_pinned DESC, n.created_at DESC';
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching notices:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// =============================================
// 2. CREATE NOTICE (WITH EMAIL)
// =============================================
// =============================================
// CREATE NOTICE - WITH SCHOOL ID (FIXED)
// =============================================
app.post('/erp/notices', async (req, res) => {
  const {
    title, description, notice_type, target_audience, role_id,
    department_id, class_id, section_id, session_id, specific_user_id,
    priority, send_email, is_pinned, start_date, end_date, attachment_url,
    created_by, school_id
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  console.log('📝 Creating notice:', { title, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!title || !description) {
    return res.status(400).json({ 
      success: false, 
      message: 'Title and description are required' 
    });
  }
  
  try {
    const notice_id = await generateNoticeId(db);
    
    const sql = `
      INSERT INTO notice_board 
      (notice_id, school_id, title, description, notice_type, target_audience, role_id,
       department_id, class_id, section_id, session_id, specific_user_id,
       priority, send_email, is_pinned, start_date, end_date, attachment_url,
       status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      notice_id, 
      school_id,  // ✅ ADD school_id
      title, 
      description, 
      notice_type || 'General',
      target_audience || 'All', 
      role_id || null, 
      department_id || null,
      class_id || null, 
      section_id || null, 
      session_id || null, 
      specific_user_id || null,
      priority || 'Normal', 
      send_email || 'No', 
      is_pinned || 'No',
      start_date || null, 
      end_date || null, 
      attachment_url || null,
      'Active', 
      currentDateTime, 
      created_by || 'admin'
    ], async (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      console.log(`✅ Notice created: ${notice_id}`);
      
      // ✅ Send email notifications if send_email is Yes
      if (send_email === 'Yes') {
        console.log('📧 Sending email notifications...');
        
        const recipients = await getRecipientEmails(db, {
          target_audience, role_id, department_id, class_id, section_id, session_id, specific_user_id
        });
        
        if (recipients.length > 0) {
          // Send emails in background
          sendBulkEmails(recipients, title, description, notice_id).then(({ sent, failed }) => {
            console.log(`📧 Email Summary: Sent: ${sent}, Failed: ${failed}`);
          });
        } else {
          console.log('⚠️ No recipients found for email notification');
        }
      }
      
      res.json({ 
        success: true, 
        message: 'Notice created successfully', 
        data: { id: result.insertId, notice_id } 
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// 3. UPDATE NOTICE
// =============================================
// =============================================
// UPDATE NOTICE - WITH SCHOOL ID (FIXED)
// =============================================
// =============================================
// UPDATE NOTICE - WITH SCHOOL ID (FIXED)
// =============================================
app.put('/erp/notices/:notice_id', (req, res) => {
  const { notice_id } = req.params;
  const {
    school_id,
    title, description, notice_type, target_audience, role_id,
    department_id, class_id, section_id, session_id, specific_user_id,
    priority, send_email, is_pinned, start_date, end_date, attachment_url,
    status, updated_by
  } = req.body;
  
  // ✅ Query param se bhi school_id lo (safety)
  const querySchoolId = req.query.school_id;
  const finalSchoolId = school_id || querySchoolId;
  
  console.log('📝 Updating notice:', { notice_id, school_id: finalSchoolId });
  
  // ✅ VALIDATE school_id
  if (!finalSchoolId) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if notice exists and belongs to this school
  const checkSql = "SELECT id FROM notice_board WHERE notice_id = ? AND school_id = ?";
  db.query(checkSql, [notice_id, finalSchoolId], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking notice',
        error: err.message
      });
    }
    
    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Notice not found for this school'
      });
    }
    
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      UPDATE notice_board 
      SET 
        title = ?,
        description = ?,
        notice_type = ?,
        target_audience = ?,
        role_id = ?,
        department_id = ?,
        class_id = ?,
        section_id = ?,
        session_id = ?,
        specific_user_id = ?,
        priority = ?,
        send_email = ?,
        is_pinned = ?,
        start_date = ?,
        end_date = ?,
        attachment_url = ?,
        status = ?,
        updated_at = ?,
        updated_by = ?
      WHERE notice_id = ? AND school_id = ?
    `;
    
    db.query(sql, [
      title,
      description,
      notice_type || 'General',
      target_audience || 'All',
      role_id || null,
      department_id || null,
      class_id || null,
      section_id || null,
      session_id || null,
      specific_user_id || null,
      priority || 'Normal',
      send_email || 'No',
      is_pinned || 'No',
      start_date || null,
      end_date || null,
      attachment_url || null,
      status || 'Active',
      currentDateTime,
      updated_by || 'admin',
      notice_id,
      finalSchoolId
    ], (err, result) => {
      if (err) {
        console.error('❌ Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Failed to update notice',
          error: err.message
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Notice not found or no changes made'
        });
      }
      
      console.log('✅ Notice updated successfully:', notice_id);
      res.json({
        success: true,
        message: 'Notice updated successfully'
      });
    });
  });
});

// =============================================
// 4. DELETE NOTICE
// =============================================
// =============================================
// DELETE NOTICE - WITH SCHOOL ID (FIXED)
// =============================================
// =============================================
// DELETE NOTICE - WITH SCHOOL ID (FIXED)
// =============================================
app.delete('/erp/notices/:notice_id', (req, res) => {
  const { notice_id } = req.params;
  const { school_id } = req.query;
  const currentDateTime = getCurrentDateTime();
  
  console.log('🗑️ Deleting notice:', { notice_id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if notice exists and belongs to this school
  const checkSql = "SELECT id FROM notice_board WHERE notice_id = ? AND school_id = ?";
  db.query(checkSql, [notice_id, school_id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking notice',
        error: err.message
      });
    }
    
    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Notice not found for this school'
      });
    }
    
    const sql = "UPDATE notice_board SET status = 'Inactive', updated_at = ? WHERE notice_id = ? AND school_id = ?";
    
    db.query(sql, [currentDateTime, notice_id, school_id], (err) => {
      if (err) {
        console.error('❌ Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Failed to delete notice',
          error: err.message
        });
      }
      console.log('✅ Notice deleted successfully:', notice_id);
      res.json({
        success: true,
        message: 'Notice deleted successfully'
      });
    });
  });
});

// =============================================
// 5. GET NOTICE STATS
// =============================================
// =============================================
// GET NOTICE STATS - WITH SCHOOL ID (FIXED)
// =============================================
app.get('/erp/notices/stats', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching notice stats for school:', school_id);
  
  let sql = `
    SELECT 
      COUNT(*) as total_notices,
      SUM(CASE WHEN is_pinned = 'Yes' THEN 1 ELSE 0 END) as pinned,
      SUM(CASE WHEN target_audience = 'All' THEN 1 ELSE 0 END) as for_all,
      SUM(CASE WHEN target_audience = 'Staff' THEN 1 ELSE 0 END) as for_staff,
      SUM(CASE WHEN target_audience = 'Students' THEN 1 ELSE 0 END) as for_students
    FROM notice_board
    WHERE status = 'Active'
  `;
  const params = [];
  
  if (school_id) {
    sql += ' AND school_id = ?';
    params.push(school_id);
  }
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching stats:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    res.json({ 
      success: true, 
      data: result[0] || { 
        total_notices: 0, 
        pinned: 0, 
        for_all: 0, 
        for_staff: 0, 
        for_students: 0 
      } 
    });
  });
});

console.log('✅ Notice Board APIs with Email loaded successfully');

// =============================================
// ONLINE CLASS DASHBOARD - COMPLETE FIXED APIs
// =============================================

// Helper: Generate Class ID
const generateLiveClassId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT class_id FROM live_classes ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'LIV00001';
      if (result.length > 0 && result[0].class_id) {
        const match = result[0].class_id.match(/\d+/);
        if (match) newId = `LIV${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// Helper: Generate Recording ID
// Helper: Generate Recording ID
const generateRecordingId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT recording_id FROM class_recordings ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'REC00001';
      if (result.length > 0 && result[0].recording_id) {
        const match = result[0].recording_id.match(/\d+/);
        if (match) newId = `REC${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// Helper: Generate Quiz ID
const generateQuizId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT quiz_id FROM quizzes ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'QUZ00001';
      if (result.length > 0 && result[0].quiz_id) {
        const match = result[0].quiz_id.match(/\d+/);
        if (match) newId = `QUZ${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

// Helper: Format date to YYYY-MM-DD
const formatDateOnly = (dateStr) => {
  if (!dateStr) return null;
  // Handle ISO format: 2026-06-09T18:30:00.000Z
  if (dateStr.includes('T')) {
    return dateStr.split('T')[0];
  }
  return dateStr;
};
// =============================================
// ONLINE CLASS API - WITH SCHOOL ID FILTER (UPDATED)
// =============================================

// 1. GET LIVE CLASSES - WITH SCHOOL ID
// =============================================
// GET LIVE CLASSES - WITH SCHOOL ID (FIXED - NO DUPLICATES)
// =============================================
app.get('/erp/live-classes', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching live classes for school:', school_id);
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ FIXED: INNER JOIN + DISTINCT + GROUP BY
  const sql = `
    SELECT DISTINCT
      lc.id,
      lc.class_id,
      lc.subject_id,
      lc.teacher_id,
      lc.school_id,
      lc.topic,
      lc.description,
      lc.date,
      lc.start_time,
      lc.end_time,
      lc.meet_link,
      lc.meet_password,
      lc.class_room_id,
      lc.status,
      lc.is_recorded,
      lc.recording_url,
      lc.students_count,
      lc.created_at,
      lc.created_by,
      lc.updated_at,
      lc.updated_by,
      s.subject_name,
      CONCAT(st.first_name, ' ', st.last_name) as teacher_name
    FROM live_classes lc
    INNER JOIN master_subjects s ON lc.subject_id = s.subject_id
    INNER JOIN staff st ON lc.teacher_id = st.employee_id 
      AND lc.school_id = st.school_id
      AND st.status = 'Active'
    WHERE lc.school_id = ?
    GROUP BY 
      lc.id,
      lc.class_id,
      lc.subject_id,
      lc.teacher_id,
      lc.school_id,
      lc.topic,
      lc.description,
      lc.date,
      lc.start_time,
      lc.end_time,
      lc.meet_link,
      lc.meet_password,
      lc.class_room_id,
      lc.status,
      lc.is_recorded,
      lc.recording_url,
      lc.students_count,
      lc.created_at,
      lc.created_by,
      lc.updated_at,
      lc.updated_by,
      s.subject_name,
      st.first_name,
      st.last_name
    ORDER BY FIELD(lc.status, 'live', 'scheduled'), lc.date, lc.start_time
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching live classes:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    // Format dates
    const formatted = result.map(r => ({
      ...r,
      date: r.date ? new Date(r.date).toISOString().split('T')[0] : null
    }));
    
    console.log(`✅ Found ${formatted.length} live classes for school:`, school_id);
    res.json({ success: true, data: formatted });
  });
});

// 2. GET UPCOMING CLASSES - WITH SCHOOL ID
// =============================================
// GET UPCOMING CLASSES - WITH SCHOOL ID (FIXED)
// =============================================
app.get('/erp/upcoming-classes', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching upcoming classes for school:', school_id);
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT DISTINCT
      lc.id,
      lc.class_id,
      lc.subject_id,
      lc.teacher_id,
      lc.school_id,
      lc.topic,
      lc.description,
      lc.date,
      lc.start_time,
      lc.end_time,
      lc.meet_link,
      lc.meet_password,
      lc.class_room_id,
      lc.status,
      lc.is_recorded,
      lc.recording_url,
      lc.students_count,
      lc.created_at,
      lc.created_by,
      lc.updated_at,
      lc.updated_by,
      s.subject_name,
      CONCAT(st.first_name, ' ', st.last_name) as teacher_name
    FROM live_classes lc
    INNER JOIN master_subjects s ON lc.subject_id = s.subject_id
    INNER JOIN staff st ON lc.teacher_id = st.employee_id 
      AND lc.school_id = st.school_id
      AND st.status = 'Active'
    WHERE lc.school_id = ?
      AND lc.status = 'scheduled' 
      AND lc.date >= CURDATE()
    GROUP BY 
      lc.id,
      lc.class_id,
      lc.subject_id,
      lc.teacher_id,
      lc.school_id,
      lc.topic,
      lc.description,
      lc.date,
      lc.start_time,
      lc.end_time,
      lc.meet_link,
      lc.meet_password,
      lc.class_room_id,
      lc.status,
      lc.is_recorded,
      lc.recording_url,
      lc.students_count,
      lc.created_at,
      lc.created_by,
      lc.updated_at,
      lc.updated_by,
      s.subject_name,
      st.first_name,
      st.last_name
    ORDER BY lc.date, lc.start_time
    LIMIT 10
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching upcoming classes:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    const formatted = result.map(r => ({
      ...r,
      date: r.date ? new Date(r.date).toISOString().split('T')[0] : null
    }));
    
    console.log(`✅ Found ${formatted.length} upcoming classes`);
    res.json({ success: true, data: formatted });
  });
});

// 3. GET CLASS RECORDINGS - WITH SCHOOL ID
// =============================================
// GET CLASS RECORDINGS - WITH SCHOOL ID (FIXED)
// =============================================
app.get('/erp/class-recordings', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching recordings for school:', school_id);
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT DISTINCT
      cr.id,
      cr.recording_id,
      cr.subject_id,
      cr.teacher_id,
      cr.school_id,
      cr.topic,
      cr.description,
      cr.recording_url,
      cr.duration,
      cr.date,
      cr.status,
      cr.created_at,
      cr.created_by,
      cr.updated_at,
      cr.updated_by,
      s.subject_name,
      CONCAT(st.first_name, ' ', st.last_name) as teacher_name
    FROM class_recordings cr
    INNER JOIN master_subjects s ON cr.subject_id = s.subject_id
    INNER JOIN staff st ON cr.teacher_id = st.employee_id 
      AND cr.school_id = st.school_id
      AND st.status = 'Active'
    WHERE cr.school_id = ?
      AND cr.status = 'Active'
    GROUP BY 
      cr.id,
      cr.recording_id,
      cr.subject_id,
      cr.teacher_id,
      cr.school_id,
      cr.topic,
      cr.description,
      cr.recording_url,
      cr.duration,
      cr.date,
      cr.status,
      cr.created_at,
      cr.created_by,
      cr.updated_at,
      cr.updated_by,
      s.subject_name,
      st.first_name,
      st.last_name
    ORDER BY cr.id DESC
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching recordings:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    const formatted = result.map(r => ({
      ...r,
      date: r.date ? new Date(r.date).toISOString().split('T')[0] : null
    }));
    
    console.log(`✅ Found ${formatted.length} recordings`);
    res.json({ success: true, data: formatted });
  });
});

// 4. GET QUIZZES - WITH SCHOOL ID
// =============================================
// GET QUIZZES - WITH SCHOOL ID (FIXED)
// =============================================
app.get('/erp/quizzes', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching quizzes for school:', school_id);
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT DISTINCT
      q.id,
      q.quiz_id,
      q.title,
      q.subject_id,
      q.teacher_id,
      q.school_id,
      q.description,
      q.date,
      q.start_time,
      q.end_time,
      q.duration_minutes,
      q.total_marks,
      q.total_questions,
      q.passing_marks,
      q.class_id,
      q.section_id,
      q.session_id,
      q.status,
      q.created_at,
      q.created_by,
      q.updated_at,
      q.updated_by,
      s.subject_name,
      CONCAT(st.first_name, ' ', st.last_name) as teacher_name
    FROM quizzes q
    INNER JOIN master_subjects s ON q.subject_id = s.subject_id
    INNER JOIN staff st ON q.teacher_id = st.employee_id 
      AND q.school_id = st.school_id
      AND st.status = 'Active'
    WHERE q.school_id = ?
    GROUP BY 
      q.id,
      q.quiz_id,
      q.title,
      q.subject_id,
      q.teacher_id,
      q.school_id,
      q.description,
      q.date,
      q.start_time,
      q.end_time,
      q.duration_minutes,
      q.total_marks,
      q.total_questions,
      q.passing_marks,
      q.class_id,
      q.section_id,
      q.session_id,
      q.status,
      q.created_at,
      q.created_by,
      q.updated_at,
      q.updated_by,
      s.subject_name,
      st.first_name,
      st.last_name
    ORDER BY q.id DESC
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching quizzes:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    const formatted = result.map(r => ({
      ...r,
      date: r.date ? new Date(r.date).toISOString().split('T')[0] : null
    }));
    
    console.log(`✅ Found ${formatted.length} quizzes`);
    res.json({ success: true, data: formatted });
  });
});

// 5. GET CLASS STATS - WITH SCHOOL ID
app.get('/erp/class-stats', (req, res) => {
  const { school_id } = req.query;
  
  let totalClassesSql = "SELECT COUNT(*) as total FROM live_classes";
  let attendedClassesSql = "SELECT COUNT(*) as attended FROM class_attendance WHERE attendance_status = 'Present'";
  let upcomingClassesSql = "SELECT COUNT(*) as upcoming FROM live_classes WHERE date >= CURDATE() AND status != 'completed'";
  let totalRecordingsSql = "SELECT COUNT(*) as recordings FROM class_recordings WHERE status = 'Active'";
  
  const params = [];

  if (school_id) {
    totalClassesSql += " WHERE school_id = ?";
    attendedClassesSql += " AND school_id = ?";
    upcomingClassesSql += " AND school_id = ?";
    totalRecordingsSql += " AND school_id = ?";
    // Push same school_id 4 times
    for (let i = 0; i < 4; i++) params.push(school_id);
  }

  // Execute all queries
  db.query(totalClassesSql, params.length > 0 ? [school_id] : [], (err, totalResult) => {
    if (err) {
      console.error('Error fetching stats:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    const totalClasses = totalResult[0]?.total || 0;
    
    db.query(attendedClassesSql, params.length > 0 ? [school_id] : [], (err, attendedResult) => {
      if (err) {
        console.error('Error fetching attended:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      const attendedClasses = attendedResult[0]?.attended || 0;
      
      db.query(upcomingClassesSql, params.length > 0 ? [school_id] : [], (err, upcomingResult) => {
        if (err) {
          console.error('Error fetching upcoming:', err);
          return res.status(500).json({ success: false, error: err.message });
        }
        
        const upcomingClasses = upcomingResult[0]?.upcoming || 0;
        
        db.query(totalRecordingsSql, params.length > 0 ? [school_id] : [], (err, recordingsResult) => {
          if (err) {
            console.error('Error fetching recordings:', err);
            return res.status(500).json({ success: false, error: err.message });
          }
          
          const totalRecordings = recordingsResult[0]?.recordings || 0;
          const attendanceRate = totalClasses > 0 ? Math.round((attendedClasses / totalClasses) * 100) : 0;
          
          res.json({
            success: true,
            data: {
              totalClasses,
              attendedClasses,
              attendanceRate,
              upcomingClasses,
              totalRecordings
            }
          });
        });
      });
    });
  });
});

// 6. CREATE LIVE CLASS - WITH SCHOOL ID
app.post('/erp/live-classes', async (req, res) => {
  const {
    subject_id, teacher_id, topic, description, date, start_time, end_time, 
    meet_link, status, created_by, school_id
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const formattedDate = date ? new Date(date).toISOString().split('T')[0] : null;
  
  if (!subject_id || !teacher_id || !formattedDate) {
    return res.status(400).json({ 
      success: false, 
      message: 'Subject, Teacher, and Date are required' 
    });
  }
  
  try {
    const class_id = await generateLiveClassId(db);
    
    const sql = `
      INSERT INTO live_classes 
      (class_id, subject_id, teacher_id, topic, description, date, start_time, end_time, 
       meet_link, status, school_id, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      class_id, subject_id, teacher_id, topic || null, description || null, 
      formattedDate, start_time || null, end_time || null,
      meet_link || null, status || 'scheduled', school_id || 1, 
      currentDateTime, created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ 
        success: true, 
        message: 'Class scheduled successfully', 
        data: { id: result.insertId, class_id } 
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 7. UPDATE LIVE CLASS - WITH SCHOOL ID
app.put('/erp/live-classes/:class_id', (req, res) => {
  const { class_id } = req.params;
  const {
    subject_id, teacher_id, topic, description, date, start_time, end_time, 
    meet_link, status, updated_by, school_id
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const formattedDate = date ? new Date(date).toISOString().split('T')[0] : null;
  
  let sql = `
    UPDATE live_classes 
    SET subject_id = ?, teacher_id = ?, topic = ?, description = ?, date = ?, 
        start_time = ?, end_time = ?, meet_link = ?, status = ?, 
        updated_at = ?, updated_by = ?
  `;
  const params = [
    subject_id, teacher_id, topic, description, formattedDate, 
    start_time, end_time, meet_link, status, currentDateTime, updated_by || 'admin'
  ];
  
  // Add WHERE clause with school_id if provided
  if (school_id) {
    sql += ' WHERE class_id = ? AND school_id = ?';
    params.push(class_id, school_id);
  } else {
    sql += ' WHERE class_id = ?';
    params.push(class_id);
  }
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Class not found or you do not have permission' 
      });
    }
    res.json({ success: true, message: 'Class updated successfully' });
  });
});

// 8. DELETE LIVE CLASS - WITH SCHOOL ID
app.delete('/erp/live-classes/:class_id', (req, res) => {
  const { class_id } = req.params;
  const { school_id } = req.query;
  
  let sql = "DELETE FROM live_classes WHERE class_id = ?";
  const params = [class_id];
  
  if (school_id) {
    sql += " AND school_id = ?";
    params.push(school_id);
  }
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Class not found or you do not have permission' 
      });
    }
    res.json({ success: true, message: 'Class deleted successfully' });
  });
});

// 9. CREATE CLASS RECORDING - WITH SCHOOL ID
// =============================================
// CREATE RECORDING - WITH SCHOOL ID (FIXED)
// =============================================
app.post('/erp/class-recordings', async (req, res) => {
  const {
    subject_id,
    teacher_id,
    topic,
    description,
    recording_url,
    duration,
    date,
    created_by,
    school_id
  } = req.body;
  
  console.log('📝 Creating recording:', { subject_id, topic, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ VALIDATE required fields
  if (!subject_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Subject is required' 
    });
  }
  if (!recording_url) {
    return res.status(400).json({ 
      success: false, 
      message: 'Recording URL is required' 
    });
  }
  if (!topic || !topic.trim()) {
    return res.status(400).json({ 
      success: false, 
      message: 'Topic is required' 
    });
  }
  
  try {
    const recording_id = await generateRecordingId(db);
    const currentDateTime = getCurrentDateTime();
    const formattedDate = date ? new Date(date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0];
    
    const sql = `
      INSERT INTO class_recordings 
      (recording_id, school_id, subject_id, teacher_id, topic, description, 
       recording_url, duration, date, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      recording_id,
      school_id,
      subject_id,
      teacher_id || null,
      topic.trim(),
      description || null,
      recording_url.trim(),
      duration || 0,
      formattedDate,
      'Active',
      currentDateTime,
      created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('❌ Insert error:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      
      console.log('✅ Recording created successfully, ID:', result.insertId);
      res.json({ 
        success: true, 
        message: 'Recording added successfully', 
        data: { 
          id: result.insertId, 
          recording_id: recording_id,
          school_id: school_id
        } 
      });
    });
  } catch (error) {
    console.error('❌ Server error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// =============================================
// UPDATE RECORDING - WITH SCHOOL ID (FIXED)
// =============================================
app.put('/erp/class-recordings/:recording_id', (req, res) => {
  const { recording_id } = req.params;
  const {
    subject_id,
    teacher_id,
    topic,
    description,
    recording_url,
    duration,
    date,
    status,
    updated_by,
    school_id
  } = req.body;
  
  console.log('📝 Updating recording:', { recording_id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if recording exists and belongs to this school
  const checkSql = "SELECT id FROM class_recordings WHERE recording_id = ? AND school_id = ?";
  db.query(checkSql, [recording_id, school_id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Recording not found for this school' 
      });
    }
    
    const currentDateTime = getCurrentDateTime();
    const formattedDate = date ? new Date(date).toISOString().split('T')[0] : null;
    
    const sql = `
      UPDATE class_recordings 
      SET 
        subject_id = ?,
        teacher_id = ?,
        topic = ?,
        description = ?,
        recording_url = ?,
        duration = ?,
        date = ?,
        status = ?,
        updated_at = ?,
        updated_by = ?
      WHERE recording_id = ? AND school_id = ?
    `;
    
    db.query(sql, [
      subject_id,
      teacher_id || null,
      topic,
      description || null,
      recording_url,
      duration || 0,
      formattedDate,
      status || 'Active',
      currentDateTime,
      updated_by || 'admin',
      recording_id,
      school_id
    ], (err, result) => {
      if (err) {
        console.error('❌ Update error:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ 
          success: false, 
          message: 'Recording not found or no changes made' 
        });
      }
      
      console.log('✅ Recording updated successfully:', recording_id);
      res.json({ 
        success: true, 
        message: 'Recording updated successfully' 
      });
    });
  });
});


// =============================================
// DELETE RECORDING - WITH SCHOOL ID (FIXED)
// =============================================
app.delete('/erp/class-recordings/:recording_id', (req, res) => {
  const { recording_id } = req.params;
  const { school_id } = req.query;
  
  console.log('🗑️ Deleting recording:', { recording_id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  // ✅ Check if recording exists and belongs to this school
  const checkSql = "SELECT id FROM class_recordings WHERE recording_id = ? AND school_id = ?";
  db.query(checkSql, [recording_id, school_id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    if (checkResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Recording not found for this school' 
      });
    }
    
    // ✅ Soft delete - update status to Inactive
    const currentDateTime = getCurrentDateTime();
    const sql = `
      UPDATE class_recordings 
      SET status = 'Inactive', updated_at = ? 
      WHERE recording_id = ? AND school_id = ?
    `;
    
    db.query(sql, [currentDateTime, recording_id, school_id], (err, result) => {
      if (err) {
        console.error('❌ Delete error:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      
      console.log('✅ Recording deleted successfully:', recording_id);
      res.json({ 
        success: true, 
        message: 'Recording deleted successfully' 
      });
    });
  });
});


// =============================================
// GET SINGLE RECORDING - WITH SCHOOL ID (FIXED)
// =============================================
app.get('/erp/class-recordings/:recording_id', (req, res) => {
  const { recording_id } = req.params;
  const { school_id } = req.query;
  
  console.log('📊 Fetching recording:', { recording_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT DISTINCT
      cr.*,
      s.subject_name,
      CONCAT(st.first_name, ' ', st.last_name) as teacher_name
    FROM class_recordings cr
    INNER JOIN master_subjects s ON cr.subject_id = s.subject_id
    INNER JOIN staff st ON cr.teacher_id = st.employee_id 
      AND cr.school_id = st.school_id
      AND st.status = 'Active'
    WHERE cr.recording_id = ? AND cr.school_id = ?
  `;
  
  db.query(sql, [recording_id, school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching recording:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    if (result.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Recording not found' 
      });
    }
    
    const recording = result[0];
    recording.date = recording.date ? new Date(recording.date).toISOString().split('T')[0] : null;
    
    res.json({ success: true, data: recording });
  });
});

// 10. CREATE QUIZ - WITH SCHOOL ID
// 10. CREATE QUIZ - WITH SCHOOL ID (FIXED)
// 10. CREATE QUIZ - WITH SCHOOL ID (FIXED)
app.post('/erp/quizzes', async (req, res) => {
  const {
    title, subject_id, teacher_id, description, date, start_time, end_time,
    duration_minutes, total_marks, total_questions, passing_marks,
    class_id, section_id, session_id, status, created_by, school_id
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const formattedDate = date ? new Date(date).toISOString().split('T')[0] : null;
  
  if (!title || !subject_id || !formattedDate) {
    return res.status(400).json({ 
      success: false, 
      message: 'Title, Subject and Date are required' 
    });
  }
  
  try {
    const quiz_id = await generateQuizId(db);
    
    // ✅ FIXED: Added created_by to the column list and VALUES
    const sql = `
      INSERT INTO quizzes 
      (quiz_id, title, subject_id, teacher_id, description, date, start_time, end_time,
       duration_minutes, total_marks, total_questions, passing_marks, class_id, section_id,
       session_id, school_id, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      quiz_id, 
      title, 
      subject_id, 
      teacher_id || null, 
      description || null, 
      formattedDate, 
      start_time || null, 
      end_time || null,
      duration_minutes || 30, 
      total_marks || 20, 
      total_questions || 10, 
      passing_marks || 10, 
      class_id || null, 
      section_id || null, 
      session_id || null, 
      school_id || 1, 
      status || 'scheduled', 
      currentDateTime, 
      created_by || 'admin'  
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ 
        success: true, 
        message: 'Quiz scheduled successfully', 
        data: { id: result.insertId, quiz_id } 
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 11. UPDATE QUIZ - WITH SCHOOL ID
app.put('/erp/quizzes/:quiz_id', (req, res) => {
  const { quiz_id } = req.params;
  const {
    title, subject_id, teacher_id, description, date, start_time, end_time,
    duration_minutes, total_marks, total_questions, passing_marks,
    class_id, section_id, session_id, status, updated_by, school_id
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const formattedDate = date ? new Date(date).toISOString().split('T')[0] : null;
  
  let sql = `
    UPDATE quizzes 
    SET title = ?, subject_id = ?, teacher_id = ?, description = ?, date = ?,
        start_time = ?, end_time = ?, duration_minutes = ?, total_marks = ?,
        total_questions = ?, passing_marks = ?, class_id = ?, section_id = ?,
        session_id = ?, status = ?, updated_at = ?, updated_by = ?
  `;
  const params = [
    title, subject_id, teacher_id, description, formattedDate, start_time, end_time,
    duration_minutes, total_marks, total_questions, passing_marks,
    class_id, section_id, session_id, status, currentDateTime, updated_by || 'admin'
  ];
  
  if (school_id) {
    sql += ' WHERE quiz_id = ? AND school_id = ?';
    params.push(quiz_id, school_id);
  } else {
    sql += ' WHERE quiz_id = ?';
    params.push(quiz_id);
  }
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Quiz not found or you do not have permission' 
      });
    }
    res.json({ success: true, message: 'Quiz updated successfully' });
  });
});

// 12. DELETE QUIZ - WITH SCHOOL ID
app.delete('/erp/quizzes/:quiz_id', (req, res) => {
  const { quiz_id } = req.params;
  const { school_id } = req.query;
  
  let sql = "DELETE FROM quizzes WHERE quiz_id = ?";
  const params = [quiz_id];
  
  if (school_id) {
    sql += " AND school_id = ?";
    params.push(school_id);
  }
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Quiz not found or you do not have permission' 
      });
    }
    res.json({ success: true, message: 'Quiz deleted successfully' });
  });
});

console.log('✅ Online Class APIs with School ID filter loaded');

// =============================================
// 4. CLASS STATS
// =============================================
app.get('/erp/class-stats', (req, res) => {
  const sql = `
    SELECT 
      (SELECT COUNT(*) FROM live_classes) as totalClasses,
      (SELECT COUNT(*) FROM class_attendance WHERE attendance_status = 'Present') as attendedClasses,
      (SELECT COUNT(*) FROM live_classes WHERE date >= CURDATE() AND status != 'completed') as upcomingClasses,
      (SELECT COUNT(*) FROM class_recordings WHERE status = 'Active') as totalRecordings
  `;
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    const attendanceRate = result[0].totalClasses > 0 ? Math.round((result[0].attendedClasses / result[0].totalClasses) * 100) : 0;
    res.json({ success: true, data: { ...result[0], attendanceRate } });
  });
});

// GET upcoming classes
app.get('/erp/upcoming-classes', (req, res) => {
  const sql = `
    SELECT lc.*, s.subject_name, CONCAT(st.first_name, ' ', st.last_name) as teacher_name
    FROM live_classes lc
    LEFT JOIN master_subjects s ON lc.subject_id = s.subject_id
    LEFT JOIN staff st ON lc.teacher_id = st.employee_id
    WHERE lc.status = 'scheduled' AND lc.date >= CURDATE()
    ORDER BY lc.date, lc.start_time
    LIMIT 10
  `;
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    const formatted = result.map(r => ({
      ...r,
      date: r.date ? new Date(r.date).toISOString().split('T')[0] : null
    }));
    res.json({ success: true, data: formatted });
  });
});


console.log('✅ Online Class Dashboard APIs with Quiz and Date fix loaded');

console.log('✅ All APIs loaded successfully');

// =============================================
// SESSION FEE REPORT API (Full Session - No Month/Year)
// =============================================
// =============================================
// SESSION FEE REPORT - FIXED (No sr.father_name)
// =============================================
app.get('/erp/fee-session-report', (req, res) => {
  const { class_id, section_id, session_id, school_id } = req.query;

  console.log('📊 Session Fee Report Request:', { class_id, section_id, session_id, school_id });

  if (!class_id || !section_id || !session_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Class, Section and Session are required' 
    });
  }

  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }

  // ✅ FIXED: Removed sr.father_name - using spd.father_name instead
  const sql = `
    SELECT 
      sr.student_id,
      sr.student_name,
      sr.father_name,
      sr.joining_date,
      sr.registration_id,
      sr.admission_No,
      spd.father_name as father_name,
      spd.mother_name,
      sd.class_roll_number,
      cm.class_name,
      sm.section_name,
      sess.session_name,
      COALESCE(SUM(fd.regular_fee), 0) as regular_fee,
      COALESCE(SUM(fd.add_on_fee), 0) as add_on_fee,
      COALESCE(SUM(fd.total_fee), 0) as total_fee,
      COALESCE(SUM(fd.paid_fee), 0) as paid_fee,
      COALESCE(SUM(fd.due_fee), 0) as due_fee,
      CASE 
        WHEN COALESCE(SUM(fd.due_fee), 0) <= 0 AND COALESCE(SUM(fd.paid_fee), 0) > 0 THEN 'Paid'
        WHEN COALESCE(SUM(fd.paid_fee), 0) > 0 AND COALESCE(SUM(fd.due_fee), 0) > 0 THEN 'Partial'
        WHEN COALESCE(SUM(fd.paid_fee), 0) = 0 AND COALESCE(SUM(fd.due_fee), 0) > 0 THEN 'Not Paid'
        ELSE 'Not Paid'
      END as status
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id AND sr.school_id = sd.school_id
    LEFT JOIN student_parent_details spd ON sr.student_id = spd.student_id AND sr.school_id = spd.school_id
    LEFT JOIN class_master cm ON sd.class_id = cm.class_id
    LEFT JOIN section_master sm ON sd.section_id = sm.section_id
    LEFT JOIN master_session sess ON sd.session_id = sess.session_id
    LEFT JOIN fee_due fd ON sr.student_id = fd.student_id 
      AND fd.class_id = sd.class_id 
      AND fd.section_id = sd.section_id 
      AND fd.session_id = sd.session_id
    WHERE sd.class_id = ? 
      AND sd.section_id = ? 
      AND sd.session_id = ?
      AND sr.school_id = ?
      AND sr.status = 'Active'
      AND sd.status = 'Active'
    GROUP BY sr.student_id, sr.student_name, sr.joining_date, sr.registration_id, sr.admission_No,
             spd.father_name, spd.mother_name, sd.class_roll_number, 
             cm.class_name, sm.section_name, sess.session_name
    ORDER BY sd.class_roll_number ASC
  `;

  const params = [class_id, section_id, session_id, school_id];

  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('❌ Error fetching session report:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }

    console.log(`✅ Found ${result.length} students for session report`);
    res.json({ success: true, data: result });
  });
});

console.log('✅ Session Fee Report API loaded');


// =============================================
// STAFF MONTHLY ATTENDANCE REPORT
// =============================================
app.get('/erp/staff-monthly-attendance-report', (req, res) => {
  const { month, year, employee_id } = req.query;
  
  // If month/year not provided, use current month
  const reportMonth = month || new Date().getMonth() + 1;
  const reportYear = year || new Date().getFullYear();
  
  let sql = `
    SELECT 
      s.employee_id,
      s.first_name,
      s.last_name,
      CONCAT(s.first_name, ' ', s.last_name) as employee_name,
      s.department_id,
      sd.department_name,
      sdes.designation_name,
      s.basic_salary,
      -- Attendance counts for the month
      COUNT(DISTINCT ea.date) as total_days,
      SUM(CASE WHEN ea.attendance_status = 'present' THEN 1 ELSE 0 END) as present_days,
      SUM(CASE WHEN ea.attendance_status = 'absent' THEN 1 ELSE 0 END) as absent_days,
      SUM(CASE WHEN ea.attendance_status = 'late' THEN 1 ELSE 0 END) as late_days,
      SUM(CASE WHEN ea.attendance_status = 'half-day' THEN 1 ELSE 0 END) as half_days,
      -- Working days calculation
      (COUNT(DISTINCT ea.date) - SUM(CASE WHEN ea.attendance_status = 'absent' THEN 1 ELSE 0 END)) as working_days,
      -- Attendance percentage
      ROUND(
        (SUM(CASE WHEN ea.attendance_status = 'present' THEN 1 ELSE 0 END) / 
        NULLIF(COUNT(DISTINCT ea.date), 0)) * 100, 2
      ) as attendance_percentage
    FROM staff s
    LEFT JOIN staff_departments_master sd ON s.department_id = sd.department_id
    LEFT JOIN staff_designation_master sdes ON s.designation_id = sdes.designation_id
    LEFT JOIN employee_attendance ea ON s.employee_id = ea.employee_id 
      AND MONTH(ea.date) = ? 
      AND YEAR(ea.date) = ?
    WHERE s.status = 'Active'
  `;
  
  let params = [reportMonth, reportYear];
  
  // Filter by specific employee if provided
  if (employee_id && employee_id !== '') {
    sql += ` AND s.employee_id = ?`;
    params.push(employee_id);
  }
  
  sql += ` GROUP BY s.employee_id, s.first_name, s.last_name, s.department_id, 
           sd.department_name, sdes.designation_name, s.basic_salary
           ORDER BY s.first_name ASC`;
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching staff attendance report:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    // Calculate summary
    const summary = {
      total_staff: result.length,
      total_present: result.reduce((sum, r) => sum + (r.present_days || 0), 0),
      total_absent: result.reduce((sum, r) => sum + (r.absent_days || 0), 0),
      total_late: result.reduce((sum, r) => sum + (r.late_days || 0), 0),
      total_half_day: result.reduce((sum, r) => sum + (r.half_days || 0), 0),
      avg_attendance: result.length > 0 
        ? (result.reduce((sum, r) => sum + (r.attendance_percentage || 0), 0) / result.length).toFixed(2)
        : 0
    };
    
    res.json({
      success: true,
      data: result,
      summary: summary,
      filters: { month: reportMonth, year: reportYear, employee_id: employee_id || null }
    });
  });
});


// =============================================
// STAFF MONTHLY ATTENDANCE REPORT
// =============================================
app.get('/erp/staff-monthly-attendance-report', (req, res) => {
  const { month, year, employee_id } = req.query;
  
  // If month/year not provided, use current month
  const reportMonth = month || new Date().getMonth() + 1;
  const reportYear = year || new Date().getFullYear();
  
  let sql = `
    SELECT 
      s.employee_id,
      s.first_name,
      s.last_name,
      CONCAT(s.first_name, ' ', s.last_name) as employee_name,
      s.department_id,
      sd.department_name,
      sdes.designation_name,
      s.basic_salary,
      -- Attendance counts for the month
      COUNT(DISTINCT ea.date) as total_days,
      SUM(CASE WHEN ea.attendance_status = 'present' THEN 1 ELSE 0 END) as present_days,
      SUM(CASE WHEN ea.attendance_status = 'absent' THEN 1 ELSE 0 END) as absent_days,
      SUM(CASE WHEN ea.attendance_status = 'late' THEN 1 ELSE 0 END) as late_days,
      SUM(CASE WHEN ea.attendance_status = 'half-day' THEN 1 ELSE 0 END) as half_days,
      -- Working days calculation
      (COUNT(DISTINCT ea.date) - SUM(CASE WHEN ea.attendance_status = 'absent' THEN 1 ELSE 0 END)) as working_days,
      -- Attendance percentage
      ROUND(
        (SUM(CASE WHEN ea.attendance_status = 'present' THEN 1 ELSE 0 END) / 
        NULLIF(COUNT(DISTINCT ea.date), 0)) * 100, 2
      ) as attendance_percentage
    FROM staff s
    LEFT JOIN staff_departments_master sd ON s.department_id = sd.department_id
    LEFT JOIN staff_designation_master sdes ON s.designation_id = sdes.designation_id
    LEFT JOIN employee_attendance ea ON s.employee_id = ea.employee_id 
      AND MONTH(ea.date) = ? 
      AND YEAR(ea.date) = ?
    WHERE s.status = 'Active'
  `;
  
  let params = [reportMonth, reportYear];
  
  // Filter by specific employee if provided
  if (employee_id && employee_id !== '') {
    sql += ` AND s.employee_id = ?`;
    params.push(employee_id);
  }
  
  sql += ` GROUP BY s.employee_id, s.first_name, s.last_name, s.department_id, 
           sd.department_name, sdes.designation_name, s.basic_salary
           ORDER BY s.first_name ASC`;
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching staff attendance report:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    // Calculate summary
    const summary = {
      total_staff: result.length,
      total_present: result.reduce((sum, r) => sum + (r.present_days || 0), 0),
      total_absent: result.reduce((sum, r) => sum + (r.absent_days || 0), 0),
      total_late: result.reduce((sum, r) => sum + (r.late_days || 0), 0),
      total_half_day: result.reduce((sum, r) => sum + (r.half_days || 0), 0),
      avg_attendance: result.length > 0 
        ? (result.reduce((sum, r) => sum + (r.attendance_percentage || 0), 0) / result.length).toFixed(2)
        : 0
    };
    
    res.json({
      success: true,
      data: result,
      summary: summary,
      filters: { month: reportMonth, year: reportYear, employee_id: employee_id || null }
    });
  });
});


// =============================================
// GET ALL SCHOOL STAFF BY ROLES (Principal, Vice Principal, Manager)
// =============================================
app.get('/erp/school-staff-by-roles', (req, res) => {
  // Principal (ROL0003), Vice Principal (ROL0005), Manager (ROL0004)
  const sql = `
    SELECT 
      s.employee_id,
      s.first_name,
      s.last_name,
      CONCAT(s.first_name, ' ', s.last_name) as full_name,
      s.mobile,
      s.email,
      s.designation_id,
      sd.designation_name,
      s.role_id,
      r.role as role_name,
      s.profile_photo,
      s.status
    FROM staff s
    LEFT JOIN staff_designation_master sd ON s.designation_id = sd.designation_id
    LEFT JOIN role_master r ON s.role_id = r.role_id
    WHERE s.role_id IN ('ROL0003', 'ROL0004', 'ROL0005') 
      AND s.status = 'Active'
    ORDER BY 
      CASE 
        WHEN s.role_id = 'ROL0003' THEN 1 
        WHEN s.role_id = 'ROL0004' THEN 2 
        WHEN s.role_id = 'ROL0005' THEN 3 
        ELSE 4 
      END
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching school staff:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching school staff',
        error: err.message
      });
    }
    
    let principal = null;
    let vicePrincipal = null;
    let manager = null;
    
    result.forEach(staff => {
      if (staff.role_id === 'ROL0003') {
        principal = staff;
      } else if (staff.role_id === 'ROL0004') {
        manager = staff;
      } else if (staff.role_id === 'ROL0005') {
        vicePrincipal = staff;
      }
    });
    
    res.json({
      success: true,
      data: {
        principal: principal,
        vicePrincipal: vicePrincipal,
        manager: manager,
        allStaff: result
      }
    });
  });
});

// =============================================
// AUTO UPDATE SCHOOL PROFILE FROM STAFF ROLES
// =============================================
app.post('/erp/auto-update-school-profile', async (req, res) => {
  const currentDateTime = getCurrentDateTime();
  
  try {
    // Fetch Principal (ROL0003), Vice Principal (ROL0005), Manager (ROL0004)
    const staffSql = `
      SELECT 
        employee_id,
        first_name,
        last_name,
        CONCAT(first_name, ' ', last_name) as full_name,
        mobile,
        role_id
      FROM staff 
      WHERE role_id IN ('ROL0003', 'ROL0004', 'ROL0005') AND status = 'Active'
    `;
    
    const staffResult = await new Promise((resolve, reject) => {
      db.query(staffSql, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    let principalName = null;
    let principalMobile = null;
    let vicePrincipalName = null;
    let managementName = null;
    let managementMobile = null;
    
    staffResult.forEach(staff => {
      if (staff.role_id === 'ROL0003') {
        principalName = staff.full_name;
        principalMobile = staff.mobile;
      } else if (staff.role_id === 'ROL0004') {
        managementName = staff.full_name;
        managementMobile = staff.mobile;
      } else if (staff.role_id === 'ROL0005') {
        vicePrincipalName = staff.full_name;
      }
    });
    
    // Update school_registration
    const updateSql = `
      UPDATE school_registration 
      SET 
        principal_name = ?,
        principal_mobile = ?,
        vice_principal_name = ?,
        management_name = ?,
        management_mobile = ?,
        updated_at = ?,
        updated_by = 'auto-sync'
      WHERE id = (SELECT id FROM (SELECT id FROM school_registration LIMIT 1) AS temp)
    `;
    
    await new Promise((resolve, reject) => {
      db.query(updateSql, [
        principalName, 
        principalMobile, 
        vicePrincipalName, 
        managementName, 
        managementMobile, 
        currentDateTime
      ], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    res.json({
      success: true,
      message: 'School profile auto-updated successfully',
      data: {
        principal_name: principalName,
        principal_mobile: principalMobile,
        vice_principal_name: vicePrincipalName,
        management_name: managementName,
        management_mobile: managementMobile
      }
    });
    
  } catch (error) {
    console.error('Error auto-updating school profile:', error);
    res.status(500).json({
      success: false,
      message: 'Error auto-updating school profile',
      error: error.message
    });
  }
});


//today working my 

// =========================
// QUALIFICATION MASTER API
// =========================

// GET all qualifications
app.get('/erp/qualifications', function (req, res) {
  const sql = "SELECT * FROM master_qualification ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching qualifications:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching qualifications',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// GET single qualification by ID
app.get('/erp/qualifications/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM master_qualification WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      console.error('Error fetching qualification:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching qualification',
        error: err.message
      });
    }
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Qualification not found'
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// POST - Create new qualification with unique ID
app.post('/erp/qualifications', async function (req, res) {
  const {
    school_id,
    qualification_name,
    status,
    created_by
  } = req.body;
  
  // Validation
  if (!qualification_name || !qualification_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Qualification name is required'
    });
  }
  
  try {
    // Generate unique qualification ID (QLF0001, QLF0002, etc.)
    const qualification_id = await generateQualificationId(db);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_qualification
      (school_id, master_qualification_id, qualification_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, qualification_id, qualification_name.trim(), status || 'Active', currentDateTime, created_by || 'admin'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err.message
          });
        }
        
        res.json({
          success: true,
          message: 'Qualification added successfully',
          data: {
            id: result.insertId,
            master_qualification_id: qualification_id,
            qualification_name: qualification_name
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// Helper function to generate Qualification ID
async function generateQualificationId(db) {
  return new Promise((resolve, reject) => {
    const sql = "SELECT master_qualification_id FROM master_qualification ORDER BY id DESC LIMIT 1";
    
    db.query(sql, (err, result) => {
      if (err) {
        reject(err);
        return;
      }
      
      let nextNumber = 1;
      if (result && result.length > 0 && result[0].master_qualification_id) {
        const lastId = result[0].master_qualification_id;
        const match = lastId.match(/^QLF(\d+)$/);
        if (match) {
          nextNumber = parseInt(match[1]) + 1;
        }
      }
      
      const paddedNumber = nextNumber.toString().padStart(4, '0');
      resolve(`QLF${paddedNumber}`);
    });
  });
}

// PUT - Update qualification
app.put('/erp/qualifications/:id', function (req, res) {
  const id = req.params.id;
  const {
    qualification_name,
    status,
    updated_by
  } = req.body;
  
  // Validation
  if (!qualification_name || !qualification_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Qualification name is required'
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_qualification
    SET
      qualification_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [qualification_name.trim(), status || 'Active', updated_by || 'admin', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err.message
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Qualification not found'
        });
      }
      
      res.json({
        success: true,
        message: 'Qualification updated successfully',
        data: result
      });
    }
  );
});

// DELETE - Delete qualification
// =============================================
// QUALIFICATION DELETE - WITH SCHOOL ID (FIXED)
// =============================================
// =============================================
// QUALIFICATION DELETE - SIMPLIFIED (WORKING)
// =============================================
app.delete('/erp/qualifications/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  const currentDateTime = getCurrentDateTime();

  console.log('🗑️ Deleting qualification:', { id, school_id });

  // Check if qualification exists
  const checkSql = "SELECT * FROM master_qualification WHERE id = ?";
  db.query(checkSql, [id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking qualification',
        error: err.message
      });
    }

    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Qualification not found'
      });
    }

    // ✅ SOFT DELETE - Update status to Inactive
    const deleteSql = `
      UPDATE master_qualification 
      SET status = 'Inactive', 
          updated_at = ?, 
          updated_by = 'admin' 
      WHERE id = ?
    `;

    db.query(deleteSql, [currentDateTime, id], (err, result) => {
      if (err) {
        console.error('❌ Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err.message
        });
      }

      console.log('✅ Qualification deleted successfully, ID:', id);
      res.json({
        success: true,
        message: 'Qualification deleted successfully'
      });
    });
  });
});

// GET qualification summary with counts
app.get('/erp/qualifications-summary', function (req, res) {
  const sql = `
    SELECT 
      COUNT(*) as total_qualifications,
      SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_qualifications,
      SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) as inactive_qualifications
    FROM master_qualification
  `;
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching qualification summary:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching summary',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result[0] || { total_qualifications: 0, active_qualifications: 0, inactive_qualifications: 0 }
    });
  });
});

console.log('✅ Qualification Master APIs loaded successfully');


// =========================
// OCCUPATION MASTER API
// =========================

// GET all occupations
app.get('/erp/occupations', function (req, res) {
  const sql = "SELECT * FROM master_occupation ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching occupations:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching occupations',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// GET single occupation by ID
app.get('/erp/occupations/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM master_occupation WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error fetching occupation',
        error: err.message
      });
    }
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Occupation not found'
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// POST - Create new occupation with unique ID
app.post('/erp/occupations', async function (req, res) {
  const {
    school_id,
    occupation_name,
    status,
    created_by
  } = req.body;
  
  if (!occupation_name || !occupation_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Occupation name is required'
    });
  }
  
  try {
    const occupation_id = await generateOccupationId(db);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_occupation
      (school_id, master_occupation_id, occupation_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, occupation_id, occupation_name.trim(), status || 'Active', currentDateTime, created_by || 'admin'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err.message
          });
        }
        
        res.json({
          success: true,
          message: 'Occupation added successfully',
          data: {
            id: result.insertId,
            master_occupation_id: occupation_id,
            occupation_name: occupation_name
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// Helper function to generate Occupation ID
async function generateOccupationId(db) {
  return new Promise((resolve, reject) => {
    const sql = "SELECT master_occupation_id FROM master_occupation ORDER BY id DESC LIMIT 1";
    
    db.query(sql, (err, result) => {
      if (err) {
        reject(err);
        return;
      }
      
      let nextNumber = 1;
      if (result && result.length > 0 && result[0].master_occupation_id) {
        const lastId = result[0].master_occupation_id;
        const match = lastId.match(/^OCC(\d+)$/);
        if (match) {
          nextNumber = parseInt(match[1]) + 1;
        }
      }
      
      const paddedNumber = nextNumber.toString().padStart(4, '0');
      resolve(`OCC${paddedNumber}`);
    });
  });
}

// PUT - Update occupation
app.put('/erp/occupations/:id', function (req, res) {
  const id = req.params.id;
  const {
    occupation_name,
    status,
    updated_by
  } = req.body;
  
  if (!occupation_name || !occupation_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Occupation name is required'
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_occupation
    SET
      occupation_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [occupation_name.trim(), status || 'Active', updated_by || 'admin', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err.message
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Occupation not found'
        });
      }
      
      res.json({
        success: true,
        message: 'Occupation updated successfully'
      });
    }
  );
});

// DELETE - Delete occupation

// =============================================
// OCCUPATION DELETE - WITH SCHOOL ID (FIXED)
// =============================================
// =============================================
// OCCUPATION DELETE - FIXED (No occupation_id in staff table)
// =============================================
// =============================================
// OCCUPATION DELETE - SIMPLE VERSION
// =============================================
// =============================================
// OCCUPATION DELETE - WITH SCHOOL ID (FIXED)
// =============================================
// =============================================
// OCCUPATION DELETE - CLEAN VERSION
// =============================================
app.delete('/erp/occupations/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  const currentDateTime = getCurrentDateTime();

  console.log('🗑️ Deleting occupation:', { id, school_id });

  // Check if occupation exists
  const checkSql = "SELECT * FROM master_occupation WHERE id = ?";
  db.query(checkSql, [id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking occupation',
        error: err.message
      });
    }

    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Occupation not found'
      });
    }

    // ✅ SOFT DELETE - Update status to Inactive
    const deleteSql = `
      UPDATE master_occupation 
      SET status = 'Inactive', 
          updated_at = ?, 
          updated_by = 'admin' 
      WHERE id = ?
    `;

    db.query(deleteSql, [currentDateTime, id], (err, result) => {
      if (err) {
        console.error('❌ Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err.message
        });
      }

      console.log('✅ Occupation deleted successfully, ID:', id);
      res.json({
        success: true,
        message: 'Occupation deleted successfully'
      });
    });
  });
});

// GET occupation summary with counts
app.get('/erp/occupations-summary', function (req, res) {
  const sql = `
    SELECT 
      COUNT(*) as total_occupations,
      SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_occupations,
      SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) as inactive_occupations
    FROM master_occupation
  `;
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching occupation summary:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching summary',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result[0] || { total_occupations: 0, active_occupations: 0, inactive_occupations: 0 }
    });
  });
});

console.log('✅ Occupation Master APIs loaded successfully');

// =========================
// GUARDIAN RELATION MASTER API
// =========================

// GET all guardian relations
app.get('/erp/guardian-relations', function (req, res) {
  const sql = "SELECT * FROM master_gardian_relatation ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching guardian relations:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching guardian relations',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// GET single guardian relation by ID
app.get('/erp/guardian-relations/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM master_gardian_relatation WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error fetching guardian relation',
        error: err.message
      });
    }
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Guardian relation not found'
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// POST - Create new guardian relation with unique ID
app.post('/erp/guardian-relations', async function (req, res) {
  const {
    school_id,
    gardian_relatation_name,
    status,
    created_by
  } = req.body;
  
  if (!gardian_relatation_name || !gardian_relatation_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Guardian relation name is required'
    });
  }
  
  try {
    const relation_id = await generateGuardianRelationId(db);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_gardian_relatation
      (school_id, master_gardian_relatation_id, gardian_relatation_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, relation_id, gardian_relatation_name.trim(), status || 'Active', currentDateTime, created_by || 'admin'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err.message
          });
        }
        
        res.json({
          success: true,
          message: 'Guardian relation added successfully',
          data: {
            id: result.insertId,
            master_gardian_relatation_id: relation_id,
            gardian_relatation_name: gardian_relatation_name
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// Helper function to generate Guardian Relation ID
async function generateGuardianRelationId(db) {
  return new Promise((resolve, reject) => {
    const sql = "SELECT master_gardian_relatation_id FROM master_gardian_relatation ORDER BY id DESC LIMIT 1";
    
    db.query(sql, (err, result) => {
      if (err) {
        reject(err);
        return;
      }
      
      let nextNumber = 1;
      if (result && result.length > 0 && result[0].master_gardian_relatation_id) {
        const lastId = result[0].master_gardian_relatation_id;
        const match = lastId.match(/^GRL(\d+)$/);
        if (match) {
          nextNumber = parseInt(match[1]) + 1;
        }
      }
      
      const paddedNumber = nextNumber.toString().padStart(4, '0');
      resolve(`GRL${paddedNumber}`);
    });
  });
}

// PUT - Update guardian relation
app.put('/erp/guardian-relations/:id', function (req, res) {
  const id = req.params.id;
  const {
    gardian_relatation_name,
    status,
    updated_by
  } = req.body;
  
  if (!gardian_relatation_name || !gardian_relatation_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Guardian relation name is required'
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_gardian_relatation
    SET
      gardian_relatation_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [gardian_relatation_name.trim(), status || 'Active', updated_by || 'admin', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err.message
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Guardian relation not found'
        });
      }
      
      res.json({
        success: true,
        message: 'Guardian relation updated successfully'
      });
    }
  );
});

// DELETE - Delete guardian relation
// =============================================
// GUARDIAN RELATION DELETE - FIXED
// =============================================
app.delete('/erp/guardian-relations/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  const currentDateTime = getCurrentDateTime();

  console.log('🗑️ Deleting guardian relation:', { id, school_id });

  // Check if guardian relation exists
  const checkSql = "SELECT * FROM master_gardian_relatation WHERE id = ?";
  db.query(checkSql, [id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking guardian relation',
        error: err.message
      });
    }

    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Guardian relation not found'
      });
    }

    // Check if used in student registration
    const checkStudentSql = "SELECT COUNT(*) as count FROM student_registration WHERE guardian_relation_id = ? OR guardian_relation = ?";
    db.query(checkStudentSql, [id, id], (err, studentResult) => {
      if (err) {
        console.error('❌ Student check error:', err);
        // If column doesn't exist, skip check
        if (err.code === 'ER_BAD_FIELD_ERROR') {
          console.log('⚠️ Student table does not have guardian relation column, skipping check');
          proceedDelete();
        } else {
          return res.status(500).json({
            success: false,
            message: 'Error checking student usage',
            error: err.message
          });
        }
      } else {
        if (studentResult && studentResult[0] && studentResult[0].count > 0) {
          return res.status(400).json({
            success: false,
            message: `Cannot delete: This guardian relation is used by ${studentResult[0].count} student(s)`
          });
        }
        proceedDelete();
      }
    });

    function proceedDelete() {
      // ✅ SOFT DELETE - Update status to Inactive
      const deleteSql = `
        UPDATE master_gardian_relatation 
        SET status = 'Inactive', 
            updated_at = ?, 
            updated_by = 'admin' 
        WHERE id = ?
      `;

      db.query(deleteSql, [currentDateTime, id], (err, result) => {
        if (err) {
          console.error('❌ Delete error:', err);
          return res.status(500).json({
            success: false,
            message: 'Delete failed',
            error: err.message
          });
        }

        console.log('✅ Guardian relation deleted successfully, ID:', id);
        res.json({
          success: true,
          message: 'Guardian relation deleted successfully'
        });
      });
    }
  });
});

// GET guardian relation summary with counts
app.get('/erp/guardian-relations-summary', function (req, res) {
  const sql = `
    SELECT 
      COUNT(*) as total_relations,
      SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_relations,
      SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) as inactive_relations
    FROM master_gardian_relatation
  `;
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching guardian relation summary:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching summary',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result[0] || { total_relations: 0, active_relations: 0, inactive_relations: 0 }
    });
  });
});

console.log('✅ Guardian Relation Master APIs loaded successfully');

// =========================
// FEE NAME MASTER API
// =========================

// GET all fee names
// GET FEE NAMES MASTER (For Dropdown)
// =============================================
app.get('/erp/fee-names', (req, res) => {
  const sql = "SELECT * FROM master_fee_name WHERE status = 'Active' ORDER BY fee_name";
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching fee names:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});



// GET single fee name by ID
app.get('/erp/fee-names/:id', function (req, res) {
  const id = req.params.id;
  const sql = "SELECT * FROM master_fee_name WHERE id = ?";
  
  db.query(sql, [id], function (err, result) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error fetching fee name',
        error: err.message
      });
    }
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Fee name not found'
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// Helper function to generate Fee Name ID
async function generateFeeNameId(db) {
  return new Promise((resolve, reject) => {
    const sql = "SELECT fee_name_id FROM master_fee_name ORDER BY id DESC LIMIT 1";
    
    db.query(sql, (err, result) => {
      if (err) {
        reject(err);
        return;
      }
      
      let nextNumber = 1;
      if (result && result.length > 0 && result[0].fee_name_id) {
        const lastId = result[0].fee_name_id;
        const match = lastId.match(/^FN(\d+)$/);
        if (match) {
          nextNumber = parseInt(match[1]) + 1;
        }
      }
      
      const paddedNumber = nextNumber.toString().padStart(4, '0');
      resolve(`FN${paddedNumber}`);
    });
  });
}

// POST - Create new fee name
app.post('/erp/fee-names', async function (req, res) {
  const {
    school_id,
    fee_name,
    status,
    created_by
  } = req.body;
  
  if (!fee_name || !fee_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Fee name is required'
    });
  }
  
  try {
    const fee_name_id = await generateFeeNameId(db);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_fee_name
      (school_id, fee_name_id, fee_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, fee_name_id, fee_name.trim(), status || 'Active', currentDateTime, created_by || 'admin'],
      function (err, result) {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({
            success: false,
            message: 'Insert failed',
            error: err.message
          });
        }
        
        res.json({
          success: true,
          message: 'Fee name added successfully',
          data: {
            id: result.insertId,
            fee_name_id: fee_name_id,
            fee_name: fee_name
          }
        });
      }
    );
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// PUT - Update fee name
app.put('/erp/fee-names/:id', function (req, res) {
  const id = req.params.id;
  const {
    fee_name,
    status,
    updated_by
  } = req.body;
  
  if (!fee_name || !fee_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Fee name is required'
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_fee_name
    SET
      fee_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [fee_name.trim(), status || 'Active', updated_by || 'admin', currentDateTime, id],
    function (err, result) {
      if (err) {
        console.error('Update error:', err);
        return res.status(500).json({
          success: false,
          message: 'Update failed',
          error: err.message
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Fee name not found'
        });
      }
      
      res.json({
        success: true,
        message: 'Fee name updated successfully'
      });
    }
  );
});

// DELETE - Delete fee name
app.delete('/erp/fee-names/:id', function (req, res) {
  const id = req.params.id;
  
  // Check if this fee name is used in fee_structure
  const checkSql = "SELECT COUNT(*) as count FROM master_fee_structure WHERE fee_name = ?";
  db.query(checkSql, [id], function (err, checkResult) {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error checking fee name usage',
        error: err.message
      });
    }
    
    if (checkResult && checkResult[0] && checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This fee name is used by ${checkResult[0].count} fee structure(s)`
      });
    }
    
    const deleteSql = "DELETE FROM master_fee_name WHERE id = ?";
    db.query(deleteSql, [id], function (err, result) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err.message
        });
      }
      
      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Fee name not found'
        });
      }
      
      res.json({
        success: true,
        message: 'Fee name deleted successfully'
      });
    });
  });
});

// GET fee name summary with counts
app.get('/erp/fee-names-summary', function (req, res) {
  const sql = `
    SELECT 
      COUNT(*) as total_fee_names,
      SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_fee_names,
      SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) as inactive_fee_names
    FROM master_fee_name
  `;
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching fee name summary:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching summary',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result[0] || { total_fee_names: 0, active_fee_names: 0, inactive_fee_names: 0 }
    });
  });
});

console.log('✅ Fee Name Master APIs loaded successfully');




// 21/07-2026 todaY WORK

// =============================================
// SUPER ADMIN - GENERATE ID
// =============================================
const generateAdminId = async (db) => {
    return new Promise((resolve, reject) => {
        const sql = "SELECT admin_id FROM super_admin ORDER BY id DESC LIMIT 1";
        db.query(sql, (err, result) => {
            if (err) return reject(err);
            let newId = 'ADMIN001';
            if (result.length > 0 && result[0].admin_id) {
                const match = result[0].admin_id.match(/\d+/);
                if (match) newId = `ADMIN${(parseInt(match[0]) + 1).toString().padStart(3, '0')}`;
            }
            resolve(newId);
        });
    });
};

// =============================================
// GENERATE SCHOOL ID
// =============================================
const generateSchoolId = async (db) => {
    return new Promise((resolve, reject) => {
        const sql = "SELECT school_id FROM school_registration ORDER BY id DESC LIMIT 1";
        db.query(sql, (err, result) => {
            if (err) return reject(err);
            let newId = 'SCH00001';
            if (result.length > 0 && result[0].school_id) {
                const match = result[0].school_id.match(/\d+/);
                if (match) newId = `SCH${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
            }
            resolve(newId);
        });
    });
};

// =============================================
// GENERATE SCHOOL REGISTRATION ID
// =============================================
const generateSchoolRegistrationId = async (db) => {
    return new Promise((resolve, reject) => {
        const sql = "SELECT registration_id FROM school_registration ORDER BY id DESC LIMIT 1";
        db.query(sql, (err, result) => {
            if (err) return reject(err);
            let newId = 'SCHREG00001';
            if (result.length > 0 && result[0].registration_id) {
                const match = result[0].registration_id.match(/\d+/);
                if (match) newId = `SCHREG${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
            }
            resolve(newId);
        });
    });
};


// =============================================
// 1. SUPER ADMIN LOGIN
// =============================================
app.post('/erp/super-admin/login', (req, res) => {
    const { email, password } = req.body || {};

    if (!email || !password) {
        return res.status(400).json({
            success: false,
            message: 'Email and password are required'
        });
    }

    if (!JWT_SECRET || Buffer.byteLength(JWT_SECRET) < 32) {
        return res.status(503).json({
            success: false,
            message: 'Authentication is not configured'
        });
    }

    const sql = "SELECT id, admin_id, username, email, phone, password, profile_photo, status FROM super_admin WHERE email = ? AND status = 'Active'";

    db.query(sql, [email], async (err, result) => {
        if (err) {
            console.error('Super administrator login database operation failed');
            return res.status(500).json({
                success: false,
                message: 'Login failed',
                error: 'Internal server error'
            });
        }

        if (result.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const admin = result[0];

        const passwordIsHashed = isBcryptHash(admin.password);
        let passwordMatches;
        try {
            passwordMatches = passwordIsHashed
                ? await bcrypt.compare(password, admin.password)
                : password === admin.password;
        } catch (verificationError) {
            console.error('Super administrator password verification failed');
            return res.status(500).json({
                success: false,
                message: 'Login failed',
                error: 'Internal server error'
            });
        }

        if (!passwordMatches) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        if (!passwordIsHashed) {
            let upgradedPassword;
            try {
                upgradedPassword = await bcrypt.hash(password, 12);
            } catch (hashError) {
                console.error('Super administrator password migration failed');
                return res.status(500).json({
                    success: false,
                    message: 'Login failed',
                    error: 'Internal server error'
                });
            }
            db.query(
                'UPDATE super_admin SET password = ? WHERE id = ? AND password = ?',
                [upgradedPassword, admin.id, admin.password],
                (migrationError, migrationResult) => {
                    if (migrationError || migrationResult.affectedRows !== 1) {
                        console.error('Super administrator password migration failed');
                        return res.status(500).json({
                            success: false,
                            message: 'Login failed',
                            error: 'Internal server error'
                        });
                    }
                    return sendSuperAdminLoginResponse(admin, res);
                }
            );
            return;
        }

        return sendSuperAdminLoginResponse(admin, res);
    });
});

function sendSuperAdminLoginResponse(admin, res) {
        const token = jwt.sign({
            is_super_admin: true,
            role_id: 'SUPER_ADMIN',
            role_name: 'super_admin',
            permissions: ['*']
        }, JWT_SECRET, {
            algorithm: 'HS256',
            subject: String(admin.id),
            issuer: JWT_ISSUER,
            audience: JWT_AUDIENCE,
            expiresIn: '1h'
        });
        setAuthenticationCookie(res, token);

        res.json({
            success: true,
            message: 'Login successful',
            token: token,
            user: {
                id: admin.id,
                admin_id: admin.admin_id,
                username: admin.username,
                email: admin.email,
                phone: admin.phone,
                role: 'super_admin',
                role_name: 'Super Admin',
                profile_photo: admin.profile_photo,
                status: admin.status,
                permissions: ['*'] // ✅ Super Admin - All permissions
            }
        });
}

// =============================================
// =============================================
// 2. REGISTER NEW SCHOOL - COMPLETE FIXED
// =============================================
// =============================================
// REGISTER NEW SCHOOL - COMPLETE FIXED
// =============================================
// =============================================
// REGISTER NEW SCHOOL - COMPLETE FIXED
// =============================================
app.post('/erp/schools/register', withUploadValidation(upload.any()), async (req, res) => {
    try {
        // ✅ Parse data
        let data = {};
        if (req.body && typeof req.body === 'object') {
            for (const key in req.body) {
                const value = req.body[key];
                if (typeof value === 'string' && (value.startsWith('{') || value.startsWith('['))) {
                    try {
                        const parsed = JSON.parse(value);
                        if (typeof parsed === 'object') {
                            data = { ...data, ...parsed };
                        }
                    } catch (e) {
                        data[key] = value;
                    }
                } else {
                    data[key] = value;
                }
            }
        }

        if (Object.keys(data).length === 0) {
            data = req.body;
        }

        console.log('📝 Raw Data Keys:', Object.keys(data));

        // ✅ EXTRACT FIELDS
        const school_name = data.school_name ? String(data.school_name).trim() : null;
        const short_name = data.short_name ? String(data.short_name).trim() : null;
        const school_type = data.school_type ? String(data.school_type).trim() : null;
        const board = data.board ? String(data.board).trim() : null;
        const medium = data.medium ? String(data.medium).trim() : null;
        const email = data.email ? String(data.email).trim() : null;
        const alternate_email = data.alternate_email ? String(data.alternate_email).trim() : null;
        const password = data.password ? String(data.password).trim() : '';
        const website = data.website ? String(data.website).trim() : null;
        const address = data.address ? String(data.address).trim() : null;
        const city = data.city ? String(data.city).trim() : null;
        const state = data.state ? String(data.state).trim() : null;
        const district = data.district ? String(data.district).trim() : null;
        const country = data.country ? String(data.country).trim() : 'India';
        const principal_name = data.principal_name ? String(data.principal_name).trim() : null;
        const vice_principal_name = data.vice_principal_name ? String(data.vice_principal_name).trim() : null;
        const management_name = data.management_name ? String(data.management_name).trim() : null;
        const director_name = data.director_name ? String(data.director_name).trim() : null;
        const status = data.status ? String(data.status).trim() : 'Active';
        const permissions = data.permissions || '';
        const created_by = data.created_by ? String(data.created_by).trim() : 'super_admin';
        const established_date = data.established_date ? String(data.established_date).trim() : null;

        // ✅ PHONE NUMBERS
        const mobile = data.mobile ? String(data.mobile).trim() : null;
        const phone = data.phone ? String(data.phone).trim() : null;
        const alternate_mobile = data.alternate_mobile ? String(data.alternate_mobile).trim() : null;
        const principal_mobile = data.principal_mobile ? String(data.principal_mobile).trim() : null;
        const vice_principal_mobile = data.vice_principal_mobile ? String(data.vice_principal_mobile).trim() : null;
        const management_mobile = data.management_mobile ? String(data.management_mobile).trim() : null;
        const director_mobile = data.director_mobile ? String(data.director_mobile).trim() : null;
        const pincode = data.pincode ? String(data.pincode).trim() : null;
        const established_year = data.established_year ? String(data.established_year).trim() : null;

        console.log('✅ Cleaned Data:');
        console.log('  mobile:', mobile);
        console.log('  phone:', phone);
        console.log('  principal_mobile:', principal_mobile);
        console.log('  pincode:', pincode);
        console.log('  established_year:', established_year);

        // ✅ VALIDATION
        if (!school_name) {
            return res.status(400).json({ success: false, message: 'School name is required' });
        }
        if (!email) {
            return res.status(400).json({ success: false, message: 'Email is required' });
        }
        if (!password || password.trim() === '') {
            return res.status(400).json({ success: false, message: 'Password is required' });
        }

        // ✅ CHECK DUPLICATE EMAIL
        const checkEmailSql = "SELECT id FROM school_registration WHERE email = ?";
        const emailExists = await new Promise((resolve, reject) => {
            db.query(checkEmailSql, [email], (err, result) => {
                if (err) reject(err);
                else resolve(result.length > 0);
            });
        });

        if (emailExists) {
            return res.status(400).json({
                success: false,
                message: 'Email already registered. Please use a different email.'
            });
        }

        // ✅ GENERATE IDs
        const school_id = await generateSchoolId(db);
        const registration_id = await generateSchoolRegistrationId(db);
        const school_code = data.school_code || school_id;

        // ✅ PERMISSIONS
        let permissionsText = '';
        if (permissions) {
            try {
                if (typeof permissions === 'string') {
                    permissionsText = permissions;
                } else if (Array.isArray(permissions)) {
                    permissionsText = permissions.join(',');
                } else {
                    permissionsText = JSON.stringify(permissions);
                }
            } catch (e) {
                permissionsText = '';
            }
        }

        const currentDateTime = getCurrentDateTime();

        // ✅ INSERT INTO DATABASE
        const sql = `
            INSERT INTO school_registration 
            (school_id, registration_id, school_name, short_name, school_code, 
             email, await bcrypt.hash(password, 12), alternate_email,
             phone, mobile, alternate_mobile,
             website, address, city, district, state, country, pincode,
             school_type, board, medium, established_year, established_date,
             principal_name, principal_mobile,
             vice_principal_name, vice_principal_mobile,
             management_name, management_mobile,
             director_name, director_mobile,
             permissions, status, created_at, created_by) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        const values = [
            school_id, registration_id, school_name, short_name, school_code,
            email, password, alternate_email,
            phone, mobile, alternate_mobile,
            website, address, city, district, state, country, pincode,
            school_type, board, medium, established_year, established_date,
            principal_name, principal_mobile,
            vice_principal_name, vice_principal_mobile,
            management_name, management_mobile,
            director_name, director_mobile,
            permissionsText, status, currentDateTime, created_by
        ];

        const result = await new Promise((resolve, reject) => {
            db.query(sql, values, (err, result) => {
                if (err) {
                    console.error('❌ Insert error:', err);
                    reject(err);
                } else {
                    console.log('✅ School inserted successfully, ID:', result.insertId);
                    resolve(result);
                }
            });
        });

        // ✅ ===========================================
        // ✅ UPLOAD FILES TO app/uploads/schools/ (FIXED PATH)
        // ✅ ===========================================
        const files = req.files || [];
        
        // ✅ Create school folder - app/uploads/schools/ (FIXED)
        const schoolFolder = path.join(__dirname, 'app', 'uploads', 'schools', school_id);
        if (!fs.existsSync(schoolFolder)) {
            fs.mkdirSync(schoolFolder, { recursive: true });
            console.log(`📁 Folder created: ${schoolFolder}`);
        }

        // ✅ ===========================================
        // ✅ 1. UPLOAD SCHOOL LOGO (FIXED PATH)
        // ✅ ===========================================
        const logoFile = files.find(f => f.fieldname === 'school_logo');
        if (logoFile) {
            const ext = path.extname(logoFile.originalname);
            const logoFileName = `school_logo${ext}`;
            const targetPath = path.join(schoolFolder, logoFileName);
            
            if (logoFile.path && fs.existsSync(logoFile.path)) {
                fs.renameSync(logoFile.path, targetPath);
                // ✅ FIXED: /app/uploads/ se start
                const logoUrl = `/app/uploads/schools/${school_id}/${logoFileName}`;
                
                await new Promise((resolve, reject) => {
                    db.query(
                        "UPDATE school_registration SET school_logo_url = ? WHERE school_id = ?",
                        [logoUrl, school_id],
                        (err) => {
                            if (err) reject(err);
                            else {
                                console.log(`✅ Logo uploaded: ${logoUrl}`);
                                resolve();
                            }
                        }
                    );
                });
            }
        }

        // ✅ ===========================================
        // ✅ 2. UPLOAD SCHOOL DOCUMENTS (FIXED PATH)
        // ✅ ===========================================
        const documentFiles = files.filter(f => f.fieldname && f.fieldname.startsWith('document_'));
        
        for (let i = 0; i < documentFiles.length; i++) {
            const file = documentFiles[i];
            
            // ✅ Get document type
            let document_type_id = null;
            let document_type_name = null;
            
            for (const key in req.body) {
                if (key.startsWith('document_type_id_') && req.body[key]) {
                    document_type_id = req.body[key];
                    const index = key.replace('document_type_id_', '');
                    if (req.body[`document_type_name_${index}`]) {
                        document_type_name = req.body[`document_type_name_${index}`];
                    }
                    break;
                }
            }

            const ext = path.extname(file.originalname);
            const timestamp = Date.now();
            const docFileName = `doc_${timestamp}_${file.originalname}`;
            const targetPath = path.join(schoolFolder, docFileName);

            if (file.path && fs.existsSync(file.path)) {
                fs.renameSync(file.path, targetPath);
            }

            // ✅ FIXED: /app/uploads/schools/ se start
            const documentUrl = `/app/uploads/schools/${school_id}/${docFileName}`;
            
            await new Promise((resolve, reject) => {
                db.query(
                    `INSERT INTO school_documents 
                    (school_id, document_type, document_type_id, document_name, document_file, status, created_at, created_by) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        school_id,
                        document_type_name || 'Document',
                        document_type_id || null,
                        file.originalname,
                        documentUrl,
                        'Active',
                        currentDateTime,
                        created_by || 'super_admin'
                    ],
                    (err) => {
                        if (err) {
                            console.error(`❌ Document ${i+1} insert error:`, err);
                            reject(err);
                        } else {
                            console.log(`✅ Document ${i+1} uploaded: ${docFileName}`);
                            resolve();
                        }
                    }
                );
            });
        }

        // ✅ SUCCESS RESPONSE
        res.json({
            success: true,
            message: 'School registered successfully!',
            data: {
                id: result.insertId,
                school_id: school_id,
                registration_id: registration_id,
                school_code: school_code,
                email: email,
                school_folder: `/app/uploads/schools/${school_id}/`
            }
        });

    } catch (error) {
        console.error('❌ Error registering school:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to register school',
            error: error.message
        });
    }
});
// =============================================
// GET SCHOOL DOCUMENTS
// =============================================
app.get('/erp/school-documents/:school_id', (req, res) => {
    const { school_id } = req.params;

    const sql = "SELECT * FROM school_documents WHERE school_id = ? AND status = 'Active' ORDER BY id DESC";

    db.query(sql, [school_id], (err, result) => {
        if (err) {
            console.error('Error fetching school documents:', err);
            return res.status(500).json({
                success: false,
                message: 'Error fetching documents',
                error: err.message
            });
        }
        res.json({
            success: true,
            data: result || []
        });
    });
});

// =============================================
// DELETE SCHOOL DOCUMENT
// =============================================
app.delete('/erp/school-documents/:id', (req, res) => {
    const { id } = req.params;

    // Get document info
    const getSql = "SELECT document_file FROM school_documents WHERE id = ?";
    db.query(getSql, [id], (err, result) => {
        if (err) {
            console.error('Error fetching document:', err);
            return res.status(500).json({
                success: false,
                message: 'Error fetching document',
                error: err.message
            });
        }

        if (result.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Document not found'
            });
        }

        // Delete file from server
        const filePath = path.join(__dirname, result[0].document_file);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            console.log('🗑️ Document file deleted:', filePath);
        }

        // Soft delete from database
        const deleteSql = "UPDATE school_documents SET status = 'Inactive' WHERE id = ?";
        db.query(deleteSql, [id], (err) => {
            if (err) {
                console.error('Error deleting document:', err);
                return res.status(500).json({
                    success: false,
                    message: 'Error deleting document',
                    error: err.message
                });
            }
            res.json({
                success: true,
                message: 'Document deleted successfully'
            });
        });
    });
});

// =============================================
// GET ALL SCHOOLS - FIXED
// =============================================
// server.js - GET /erp/schools

app.get('/erp/schools', (req, res) => {
    const sql = `
        SELECT 
            id, school_id, registration_id, school_name, school_code, 
            email, phone, address, city, state, country, pincode,
            school_type, board, medium, established_year, established_date,
            principal_name, principal_mobile, 
            vice_principal_name, vice_principal_mobile,
            management_name, management_mobile, 
            director_name, director_mobile,
            website, status, permissions, school_logo_url,
            short_name, district, alternate_email, alternate_mobile,
            mobile,  -- ✅ ADD THIS LINE
            DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') as created_at,
            created_by, 
            DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i') as updated_at,
            updated_by
        FROM school_registration 
        ORDER BY id DESC
    `;

    db.query(sql, (err, result) => {
        if (err) {
            console.error('Error fetching schools:', err);
            return res.status(500).json({
                success: false,
                message: 'Error fetching schools',
                error: err.message
            });
        }

        const schools = result.map(school => {
            let perms = [];
            if (school.permissions && typeof school.permissions === 'string') {
                perms = school.permissions.split(',').filter(p => p && p.trim() !== '');
            }
            return { 
                ...school, 
                permissions: perms,
                established_year: school.established_year ? String(school.established_year) : '',
                pincode: school.pincode || '',
                city: school.city || '',
                district: school.district || '',
                address: school.address || '',
                phone: school.phone || '',
                mobile: school.mobile || '',  // ✅ ADD THIS
                alternate_mobile: school.alternate_mobile || '',
                alternate_email: school.alternate_email || '',
                short_name: school.short_name || '',
                established_date: school.established_date || '',
                vice_principal_mobile: school.vice_principal_mobile || '',
                director_mobile: school.director_mobile || '',
                status: school.status || 'Active'
            };
        });

        res.json({ success: true, data: schools });
    });
});

// server.js - GET /erp/schools/:school_id

app.get('/erp/schools/:school_id', (req, res) => {
    const { school_id } = req.params;

    const sql = `
        SELECT 
            id, school_id, registration_id, school_name, short_name, school_code, 
            email, phone, address, city, state, country, pincode,
            school_type, board, medium, established_year, established_date,
            principal_name, principal_mobile, 
            vice_principal_name, vice_principal_mobile,
            management_name, management_mobile, 
            director_name, director_mobile,
            website, status, permissions, school_logo_url,
            alternate_email, alternate_mobile, district,
            mobile, 
            DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') as created_at,
            created_by, 
            DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i') as updated_at,
            updated_by
        FROM school_registration 
        WHERE school_id = ?
    `;

    db.query(sql, [school_id], (err, result) => {
        if (err) {
            console.error('Error fetching school:', err);
            return res.status(500).json({
                success: false,
                message: 'Error fetching school',
                error: err.message
            });
        }

        if (result.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'School not found'
            });
        }

        const school = result[0];
        
        let perms = [];
        if (school.permissions && typeof school.permissions === 'string') {
            perms = school.permissions.split(',').filter(p => p && p.trim() !== '');
        }

        // ✅ FIX: Clean all fields
        const schoolData = {
            ...school,
            permissions: perms,
            established_year: school.established_year ? String(school.established_year) : '',
            pincode: school.pincode || '',
            city: school.city || '',
            district: school.district || '',
            address: school.address || '',
            phone: school.phone || '',
            mobile: school.mobile || '',  // ✅ FIX: Ensure mobile is never null
            alternate_mobile: school.alternate_mobile || '',
            alternate_email: school.alternate_email || '',
            short_name: school.short_name || '',
            established_date: school.established_date || '',
            vice_principal_mobile: school.vice_principal_mobile || '',
            director_mobile: school.director_mobile || '',
            school_logo_url: school.school_logo_url || '',
            status: school.status || 'Active'
        };

        console.log('📤 Sending school data:');
        console.log('  mobile:', schoolData.mobile);
        console.log('  phone:', schoolData.phone);

        res.json({
            success: true,
            data: schoolData
        }); 
    });
});

// =============================================
// 5. DELETE SCHOOL
// =============================================
app.delete('/erp/schools/:school_id', (req, res) => {
    const { school_id } = req.params;
    const currentDateTime = getCurrentDateTime();

    const sql = "UPDATE school_registration SET status = 'Inactive', updated_at = ? WHERE school_id = ?";

    db.query(sql, [currentDateTime, school_id], (err, result) => {
        if (err) {
            console.error('Error deleting school:', err);
            return res.status(500).json({
                success: false,
                message: 'Delete failed',
                error: err.message
            });
        }

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'School not found'
            });
        }

        res.json({
            success: true,
            message: 'School deleted successfully'
        });
    });
});


// =============================================
// 8. SCHOOL LOGIN
// =============================================
app.post('/erp/schools/login', (req, res) => {
    const { email, password } = req.body || {};

    if (!email || !password) {
        return res.status(400).json({
            success: false,
            message: 'Email and password are required'
        });
    }

    if (!JWT_SECRET || Buffer.byteLength(JWT_SECRET) < 32) {
        return res.status(503).json({
            success: false,
            message: 'Authentication is not configured'
        });
    }

    const sql = `
        SELECT 
            id, school_id, registration_id, school_name, email, password,
            phone, address, city, state, country, pincode,
            school_type, board, medium, status, permissions,
            principal_name, principal_mobile,
            vice_principal_name, vice_principal_mobile,
            management_name, management_mobile,
            director_name, director_mobile,
            school_logo_url
        FROM school_registration 
        WHERE email = ? AND status = 'Active'
    `;

    db.query(sql, [email], async (err, result) => {
        if (err) {
            console.error('School login database operation failed');
            return res.status(500).json({
                success: false,
                message: 'Login failed',
                error: 'Internal server error'
            });
        }

        if (result.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        let school;
        try {
            for (const candidate of result) {
                const passwordMatches = isBcryptHash(candidate.password)
                    ? await bcrypt.compare(password, candidate.password)
                    : password === candidate.password;
                if (passwordMatches) {
                    school = candidate;
                    break;
                }
            }
        } catch (verificationError) {
            console.error('School password verification failed');
            return res.status(500).json({
                success: false,
                message: 'Login failed',
                error: 'Internal server error'
            });
        }

        if (!school) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        if (!isBcryptHash(school.password)) {
            try {
                const upgradedPassword = await bcrypt.hash(password, 12);
                await new Promise((resolve, reject) => {
                    db.query(
                        'UPDATE school_registration SET password = ? WHERE id = ? AND password = ?',
                        [upgradedPassword, school.id, school.password],
                        (migrationError, migrationResult) => {
                            if (migrationError) return reject(migrationError);
                            if (migrationResult.affectedRows !== 1) {
                                return reject(new Error('Password migration did not update the expected account'));
                            }
                            return resolve();
                        }
                    );
                });
            } catch (migrationError) {
                console.error('School password migration failed');
                return res.status(500).json({
                    success: false,
                    message: 'Login failed',
                    error: 'Internal server error'
                });
            }
        }

        // ✅ Clean permissions - remove master-data and invalid entries
        let perms = [];
        if (school.permissions && typeof school.permissions === 'string') {
            perms = school.permissions
                .split(',')
                .filter(p => {
                    const clean = p && p.trim() !== '';
                    return clean && p !== 'master-data' && p !== '[]';
                });
        }

        const token = jwt.sign({
            is_school_admin: true,
            school_id: school.school_id,
            role_id: 'SCHOOL_ADMIN',
            role_name: 'school',
            permissions: perms
        }, JWT_SECRET, {
            algorithm: 'HS256',
            subject: String(school.id),
            issuer: JWT_ISSUER,
            audience: JWT_AUDIENCE,
            expiresIn: '1h'
        });
        setAuthenticationCookie(res, token);

        res.json({
            success: true,
            message: 'Login successful',
            token: token,
            user: {
                id: school.id,
                school_id: school.school_id,
                registration_id: school.registration_id,
                school_name: school.school_name,
                email: school.email,
                phone: school.phone,
                address: school.address,
                city: school.city,
                state: school.state,
                country: school.country,
                school_type: school.school_type,
                board: school.board,
                medium: school.medium,
                principal_name: school.principal_name,
                principal_mobile: school.principal_mobile,
                role: 'school',
                role_name: 'School Admin',
                status: school.status,
                permissions: perms,
                school_logo_url: school.school_logo_url
            }
        });
    });
});


console.log('✅ School APIs loaded successfully');

// server.js - GET /erp/schools/:school_id

app.get('/erp/schools/:school_id', (req, res) => {
    const { school_id } = req.params;

    const sql = `
        SELECT 
            id, school_id, registration_id, school_name, short_name, school_code, 
            email, phone, address, city, state, country, pincode,
            school_type, board, medium, established_year, established_date,
            principal_name, principal_mobile, 
            vice_principal_name, vice_principal_mobile,
            management_name, management_mobile, 
            director_name, director_mobile,
            website, status, permissions, school_logo_url,
            alternate_email, alternate_mobile, district,
            mobile,  
            DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') as created_at,
            created_by, 
            DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i') as updated_at,
            updated_by
        FROM school_registration 
        WHERE school_id = ?
    `;

    db.query(sql, [school_id], (err, result) => {
        if (err) {
            console.error('Error fetching school:', err);
            return res.status(500).json({
                success: false,
                message: 'Error fetching school',
                error: err.message
            });
        }

        if (result.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'School not found'
            });
        }

        const school = result[0];
        
        let perms = [];
        if (school.permissions && typeof school.permissions === 'string') {
            perms = school.permissions.split(',').filter(p => p && p.trim() !== '');
        }

        // ✅ FIX: Ensure mobile is included and never null
        const schoolData = {
            ...school,
            permissions: perms,
            established_year: school.established_year ? String(school.established_year) : '',
            pincode: school.pincode || '',
            city: school.city || '',
            district: school.district || '',
            address: school.address || '',
            phone: school.phone || '',
            mobile: school.mobile || '',  // ✅ CRITICAL FIX
            alternate_mobile: school.alternate_mobile || '',
            alternate_email: school.alternate_email || '',
            short_name: school.short_name || '',
            established_date: school.established_date || '',
            vice_principal_mobile: school.vice_principal_mobile || '',
            director_mobile: school.director_mobile || '',
            school_logo_url: school.school_logo_url || '',
            status: school.status || 'Active'
        };

        console.log('📤 Sending school data:');
        console.log('  mobile:', schoolData.mobile);
        console.log('  phone:', schoolData.phone);
        console.log('  established_year:', schoolData.established_year);
        console.log('  pincode:', schoolData.pincode);

        res.json({
            success: true,
            data: schoolData
        }); 
    });
});
// =============================================
// UPDATE SCHOOL - FIXED
// =============================================
// =============================================
// UPDATE SCHOOL - COMPLETE FIX
// =============================================
// =============================================
// UPDATE SCHOOL - FIXED with CORRECT PATH
// =============================================
// =============================================
// UPDATE SCHOOL - FIXED LOGO REMOVE
// =============================================
app.put('/erp/schools/:school_id', withUploadValidation(upload.any()), async (req, res) => {
    const { school_id } = req.params;
    const currentDateTime = getCurrentDateTime();

    try {
        // Parse data
        let data = {};
        if (req.body && typeof req.body === 'object') {
            for (const key in req.body) {
                const value = req.body[key];
                if (typeof value === 'string' && (value.startsWith('{') || value.startsWith('['))) {
                    try {
                        const parsed = JSON.parse(value);
                        if (typeof parsed === 'object') {
                            data = { ...data, ...parsed };
                        }
                    } catch (e) {
                        data[key] = value;
                    }
                } else {
                    data[key] = value;
                }
            }
        }

        if (Object.keys(data).length === 0) {
            data = req.body;
        }

        console.log('📝 Update School Data:', JSON.stringify(data, null, 2));

        // Check if school exists
        const checkSql = "SELECT id, school_logo_url, created_by FROM school_registration WHERE school_id = ?";
        const existingSchool = await new Promise((resolve, reject) => {
            db.query(checkSql, [school_id], (err, result) => {
                if (err) reject(err);
                else resolve(result[0]);
            });
        });

        if (!existingSchool) {
            return res.status(404).json({
                success: false,
                message: 'School not found'
            });
        }

        let logoPath = existingSchool.school_logo_url;

        // ✅ ✅ ✅ CRITICAL FIX: Handle logo removal
        if (data.remove_logo === 'true') {
            console.log('🗑️ Logo removal flag detected!');
            
            // Delete old logo file
            if (existingSchool.school_logo_url) {
                const oldPath = path.join(__dirname, existingSchool.school_logo_url);
                console.log('🗑️ Deleting old logo:', oldPath);
                if (fs.existsSync(oldPath)) {
                    fs.unlinkSync(oldPath);
                    console.log('🗑️ Old logo file deleted');
                }
            }
            logoPath = null; // ✅ Clear logo
            console.log('✅ Logo set to null');
        }

        // Handle logo upload
        const files = req.files || [];
        const logoFile = files.find(f => f.fieldname === 'school_logo');
        
        if (logoFile) {
            console.log('📤 New logo uploaded:', logoFile.originalname);
            
            // Delete old logo if exists
            if (existingSchool.school_logo_url && data.remove_logo !== 'true') {
                const oldPath = path.join(__dirname, existingSchool.school_logo_url);
                if (fs.existsSync(oldPath)) {
                    fs.unlinkSync(oldPath);
                    console.log('🗑️ Old logo deleted');
                }
            }
            
            const schoolFolder = path.join(__dirname, 'app', 'uploads', 'schools', school_id);
            if (!fs.existsSync(schoolFolder)) {
                fs.mkdirSync(schoolFolder, { recursive: true });
            }
            
            const ext = path.extname(logoFile.originalname);
            const logoFileName = `school_logo${ext}`;
            const targetPath = path.join(schoolFolder, logoFileName);
            
            if (logoFile.path && fs.existsSync(logoFile.path)) {
                fs.renameSync(logoFile.path, targetPath);
                logoPath = `/app/uploads/schools/${school_id}/${logoFileName}`;
                console.log('✅ New logo saved:', logoPath);
            }
        }

        // ✅ Clean fields
        const cleanString = (value) => {
            if (!value) return null;
            if (typeof value === 'string') {
                if (value.startsWith('string:')) {
                    value = value.substring(7);
                }
                value = value.replace(/\\r\\n/g, '\n').replace(/\\"/g, '"');
                value = value.trim();
                return value || null;
            }
            return value;
        };

        // ✅ Build update query
        const updateFields = [];
        const updateParams = [];

        const addField = (fieldName, value) => {
            if (value !== undefined) {
                updateFields.push(`${fieldName} = ?`);
                updateParams.push(value);
            }
        };

        addField('school_name', data.school_name || '');
        addField('short_name', data.short_name || null);
        addField('school_code', data.school_code || school_id);
        addField('email', data.email || '');
        addField('phone', data.phone || null);
        addField('alternate_email', data.alternate_email || null);
        addField('mobile', data.mobile || null);
        addField('alternate_mobile', data.alternate_mobile || null);
        addField('address', cleanString(data.address));
        addField('city', cleanString(data.city));
        addField('state', cleanString(data.state));
        addField('district', cleanString(data.district));
        addField('country', data.country || 'India');
        addField('pincode', cleanString(data.pincode));
        addField('school_type', cleanString(data.school_type));
        addField('board', cleanString(data.board));
        addField('medium', cleanString(data.medium));
        addField('established_year', data.established_year || null);
        addField('established_date', data.established_date || null);
        addField('principal_name', cleanString(data.principal_name));
        addField('principal_mobile', cleanString(data.principal_mobile));
        addField('vice_principal_name', cleanString(data.vice_principal_name));
        addField('vice_principal_mobile', cleanString(data.vice_principal_mobile));
        addField('management_name', cleanString(data.management_name));
        addField('management_mobile', cleanString(data.management_mobile));
        addField('director_name', cleanString(data.director_name));
        addField('director_mobile', cleanString(data.director_mobile));
        addField('website', cleanString(data.website));
        addField('school_logo_url', logoPath); // ✅ Will be null if removed
        addField('status', data.status || 'Active');
        addField('updated_at', currentDateTime);
        addField('updated_by', data.updated_by || 'super_admin');

        if (data.password && data.password.trim() !== '') {
            addField('password', data.password);
        }

        const sql = `UPDATE school_registration SET ${updateFields.join(', ')} WHERE school_id = ?`;
        updateParams.push(school_id);

        console.log('📝 Final SQL:', sql);
        console.log('📝 Logo Path being saved:', logoPath);

        const result = await new Promise((resolve, reject) => {
            db.query(sql, updateParams, (err, result) => {
                if (err) {
                    console.error('❌ Update error:', err);
                    reject(err);
                } else {
                    console.log('✅ School updated successfully:', school_id);
                    resolve(result);
                }
            });
        });

        res.json({
            success: true,
            message: 'School profile updated successfully',
            data: {
                school_id,
                logo_path: logoPath,
                updated: result.affectedRows > 0
            }
        });

    } catch (error) {
        console.error('❌ Error updating school:', error);
        res.status(500).json({
            success: false,
            message: 'Update failed: ' + error.message,
            error: error.message
        });
    }
});
// =============================================
// 10. CHECK SCHOOL EMAIL AVAILABILITY
// =============================================
app.get('/erp/schools/check-email', (req, res) => {
    const { email } = req.query;

    if (!email) {
        return res.status(400).json({
            success: false,
            message: 'Email is required'
        });
    }

    const sql = "SELECT id FROM school_registration WHERE email = ?";

    db.query(sql, [email], (err, result) => {
        if (err) {
            console.error('Error checking email:', err);
            return res.status(500).json({
                success: false,
                message: 'Error checking email',
                error: err.message
            });
        }

        res.json({
            success: true,
            available: result.length === 0
        });
    });
});

// =============================================
// 11. GET SCHOOL STATS (Super Admin Dashboard)
// =============================================
app.get('/erp/schools/stats', (req, res) => {
    const sql = `
        SELECT 
            COUNT(*) as total_schools,
            SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_schools,
            SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) as inactive_schools,
            SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) as today_registered
        FROM school_registration
    `;

    db.query(sql, (err, result) => {
        if (err) {
            console.error('Error fetching school stats:', err);
            return res.status(500).json({
                success: false,
                message: 'Error fetching stats',
                error: err.message
            });
        }

        res.json({
            success: true,
            data: result[0] || { total_schools: 0, active_schools: 0, inactive_schools: 0, today_registered: 0 }
        });
    });
});


// =============================================
// UPDATE SCHOOL - COMPLETE FIXED
// =============================================
app.put('/erp/schools/:school_id', withUploadValidation(upload.any()), async (req, res) => {
    const { school_id } = req.params;
    const currentDateTime = getCurrentDateTime();

    try {
        let data = {};
        
        // Parse incoming data
        if (req.body && typeof req.body === 'object') {
            for (const key in req.body) {
                if (req.body[key] && typeof req.body[key] === 'string') {
                    try {
                        const parsed = JSON.parse(req.body[key]);
                        if (typeof parsed === 'object') {
                            data = { ...data, ...parsed };
                        }
                    } catch (e) {
                        data[key] = req.body[key];
                    }
                } else {
                    data[key] = req.body[key];
                }
            }
        }

        if (Object.keys(data).length === 0) {
            data = req.body;
        }

        console.log('📝 Update School Raw Data:', JSON.stringify(data, null, 2));

        // ✅ CLEAN DATA FUNCTION
        const cleanString = (value) => {
            if (!value) return null;
            if (typeof value === 'string') {
                // Remove "string:" prefix if present
                if (value.startsWith('string:')) {
                    value = value.substring(7);
                }
                // Remove extra escaped characters
                value = value.replace(/\\r\\n/g, '\n').replace(/\\"/g, '"');
                // Trim
                value = value.trim();
                return value || null;
            }
            return value;
        };

        // Check if school exists
        const checkSql = "SELECT id, school_logo_url, created_by FROM school_registration WHERE school_id = ?";
        const existingSchool = await new Promise((resolve, reject) => {
            db.query(checkSql, [school_id], (err, result) => {
                if (err) {
                    console.error('Check error:', err);
                    reject(err);
                } else {
                    resolve(result[0]);
                }
            });
        });

        if (!existingSchool) {
            return res.status(404).json({
                success: false,
                message: 'School not found'
            });
        }

        let logoPath = existingSchool.school_logo_url;

        // Handle logo upload
        const files = req.files || [];
        const logoFile = files.find(f => f.fieldname === 'school_logo');
        
        if (logoFile) {
            const schoolFolder = path.join(__dirname, 'uploads', 'schools', school_id);
            if (!fs.existsSync(schoolFolder)) {
                fs.mkdirSync(schoolFolder, { recursive: true });
            }
            
            if (existingSchool.school_logo_url) {
                const oldPath = path.join(__dirname, existingSchool.school_logo_url);
                if (fs.existsSync(oldPath)) {
                    fs.unlinkSync(oldPath);
                }
            }
            
            const ext = path.extname(logoFile.originalname);
            const logoFileName = `school_logo${ext}`;
            const targetPath = path.join(schoolFolder, logoFileName);
            
            if (logoFile.path && fs.existsSync(logoFile.path)) {
                fs.renameSync(logoFile.path, targetPath);
                logoPath = `/app/uploads/schools/${school_id}/${logoFileName}`;
            }
        }

        // ✅ EXTRACT AND CLEAN ALL DATA
        const school_name = data.school_name || '';
        const short_name = data.short_name || '';
        const school_code = data.school_code || school_id;
        const email = data.email || '';
        const password = data.password || '';
        const phone = data.phone || '';
        const alternate_email = data.alternate_email || '';
        const mobile = data.mobile || '';
        const alternate_mobile = data.alternate_mobile || '';
        const address = cleanString(data.address);
        const city = cleanString(data.city);
        const state = cleanString(data.state);
        const district = cleanString(data.district);
        const country = data.country || 'India';
        const pincode = cleanString(data.pincode);
        const school_type = cleanString(data.school_type);
        const board = cleanString(data.board);
        const medium = cleanString(data.medium);
        
        // ✅ CRITICAL FIX: Handle established_year
        let established_year = data.established_year;
        console.log('📝 Raw established_year:', established_year, 'Type:', typeof established_year);
        
        // If it's empty string, null, undefined, or "null" -> set to null
        if (established_year === '' || established_year === null || established_year === undefined || established_year === 'null' || established_year === 'undefined') {
            established_year = null;
        } else {
            // Try to convert to number and back to string to clean it
            const num = parseInt(established_year);
            if (!isNaN(num) && num > 0) {
                established_year = num.toString();
            } else {
                established_year = null;
            }
        }
        console.log('📝 Cleaned established_year:', established_year);

        // ✅ CRITICAL FIX: Handle established_date
        let established_date = data.established_date;
        console.log('📝 Raw established_date:', established_date);
        
        if (established_date === '' || established_date === null || established_date === undefined || established_date === 'null') {
            established_date = null;
        } else {
            // Try to format as YYYY-MM-DD
            try {
                const d = new Date(established_date);
                if (!isNaN(d.getTime())) {
                    established_date = d.toISOString().split('T')[0];
                } else {
                    established_date = null;
                }
            } catch (e) {
                established_date = null;
            }
        }
        console.log('📝 Cleaned established_date:', established_date);

        const principal_name = cleanString(data.principal_name);
        const principal_mobile = cleanString(data.principal_mobile);
        const vice_principal_name = cleanString(data.vice_principal_name);
        const vice_principal_mobile = cleanString(data.vice_principal_mobile);
        const management_name = cleanString(data.management_name);
        const management_mobile = cleanString(data.management_mobile);
        const director_name = cleanString(data.director_name);
        const director_mobile = cleanString(data.director_mobile);
        const website = cleanString(data.website);
        const status = data.status || 'Active';
        const updated_by = data.updated_by || 'super_admin';

        // Convert permissions
        let permissionsText = null;
        if (data.permissions) {
            try {
                if (typeof data.permissions === 'string') {
                    permissionsText = data.permissions;
                } else if (Array.isArray(data.permissions)) {
                    permissionsText = data.permissions.join(',');
                } else {
                    permissionsText = JSON.stringify(data.permissions);
                }
            } catch (e) {
                permissionsText = null;
            }
        }

        console.log('📝 Final data for update:');
        console.log('  established_year:', established_year);
        console.log('  established_date:', established_date);
        console.log('  city:', city);
        console.log('  district:', district);

        // ✅ BUILD UPDATE QUERY - WITHOUT USING `undefined`
        const updateFields = [];
        const updateParams = [];

        // Helper to add field if value is not null
        const addField = (fieldName, value) => {
            if (value !== undefined) {
                updateFields.push(`${fieldName} = ?`);
                updateParams.push(value);
            }
        };

        addField('school_name', school_name || '');
        addField('short_name', short_name || null);
        addField('school_code', school_code || school_id);
        addField('email', email || '');
        addField('phone', phone || null);
        addField('alternate_email', alternate_email || null);
        addField('mobile', mobile || null);
        addField('alternate_mobile', alternate_mobile || null);
        addField('address', address || null);
        addField('city', city || null);
        addField('state', state || null);
        addField('district', district || null);
        addField('country', country || 'India');
        addField('pincode', pincode || null);
        addField('school_type', school_type || null);
        addField('board', board || null);
        addField('medium', medium || null);
        addField('established_year', established_year);
        addField('established_date', established_date);
        addField('principal_name', principal_name || null);
        addField('principal_mobile', principal_mobile || null);
        addField('vice_principal_name', vice_principal_name || null);
        addField('vice_principal_mobile', vice_principal_mobile || null);
        addField('management_name', management_name || null);
        addField('management_mobile', management_mobile || null);
        addField('director_name', director_name || null);
        addField('director_mobile', director_mobile || null);
        addField('website', website || null);
        addField('school_logo_url', logoPath);
        addField('permissions', permissionsText);
        addField('status', status || 'Active');
        addField('updated_at', currentDateTime);
        addField('updated_by', updated_by || 'super_admin');

        // Only update password if provided
        if (password && password.trim() !== '') {
            addField('password', await bcrypt.hash(password, 12));
            console.log('🔑 Updating password');
        }

        // ✅ FINAL QUERY
        const sql = `UPDATE school_registration SET ${updateFields.join(', ')} WHERE school_id = ?`;
        updateParams.push(school_id);

        console.log('📝 SQL Query:', sql);

        const result = await new Promise((resolve, reject) => {
            db.query(sql, updateParams, (err, result) => {
                if (err) {
                    console.error('❌ Update error:', err);
                    reject(err);
                } else {
                    console.log('✅ School updated successfully:', school_id);
                    resolve(result);
                }
            });
        });

        res.json({
            success: true,
            message: 'School updated successfully',
            data: { 
                school_id,
                logo_path: logoPath,
                updated: result.affectedRows > 0,
                established_year: established_year,
                established_date: established_date
            }
        });

    } catch (error) {
        console.error('❌ Error updating school:', error);
        res.status(500).json({
            success: false,
            message: 'Update failed: ' + error.message,
            error: error.message
        });
    }
});


console.log('✅ Super Admin & School Registration APIs loaded successfully');



// =============================================
// SCHOOL DOCUMENT TYPE MASTER API
// =============================================

// Helper: Generate School Document Type ID
const generateSchoolDocTypeId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT document_type_id FROM master_school_document_type ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'SDT0001';
      if (result.length > 0 && result[0].document_type_id) {
        const match = result[0].document_type_id.match(/\d+/);
        if (match) newId = `SDT${(parseInt(match[0]) + 1).toString().padStart(4, '0')}`;
      }
      resolve(newId);
    });
  });
};

// 1. GET ALL SCHOOL DOCUMENT TYPES
app.get('/erp/master-school-document-types', (req, res) => {
  const sql = "SELECT * FROM master_school_document_type ORDER BY id DESC";
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching school document types:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result
    });
  });
});

// 2. GET SINGLE SCHOOL DOCUMENT TYPE
app.get('/erp/master-school-document-types/:id', (req, res) => {
  const { id } = req.params;
  const sql = "SELECT * FROM master_school_document_type WHERE id = ?";
  
  db.query(sql, [id], (err, result) => {
    if (err) {
      console.error('Error fetching school document type:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err.message
      });
    }
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Document type not found'
      });
    }
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// 3. POST - CREATE NEW SCHOOL DOCUMENT TYPE
app.post('/erp/master-school-document-types', async (req, res) => {
  const {
    school_id,
    document_type_name,
    status,
    created_by
  } = req.body;

  if (!document_type_name || !document_type_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Document type name is required'
    });
  }

  try {
    const document_type_id = await generateSchoolDocTypeId(db);
    const currentDateTime = getCurrentDateTime();

    const sql = `
      INSERT INTO master_school_document_type 
      (school_id, document_type_id, document_type_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;

    db.query(sql, [
      school_id || 1,
      document_type_id,
      document_type_name.trim(),
      status || 'Active',
      currentDateTime,
      created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({
          success: false,
          message: 'Insert failed',
          error: err.message
        });
      }

      res.json({
        success: true,
        message: 'School document type added successfully',
        data: {
          id: result.insertId,
          document_type_id: document_type_id,
          document_type_name: document_type_name
        }
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// 4. PUT - UPDATE SCHOOL DOCUMENT TYPE
app.put('/erp/master-school-document-types/:id', (req, res) => {
  const { id } = req.params;
  const {
    document_type_name,
    status,
    updated_by
  } = req.body;

  if (!document_type_name || !document_type_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Document type name is required'
    });
  }

  const currentDateTime = getCurrentDateTime();

  const sql = `
    UPDATE master_school_document_type 
    SET 
      document_type_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;

  db.query(sql, [
    document_type_name.trim(),
    status || 'Active',
    updated_by || 'admin',
    currentDateTime,
    id
  ], (err, result) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({
        success: false,
        message: 'Update failed',
        error: err.message
      });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Document type not found'
      });
    }

    res.json({
      success: true,
      message: 'School document type updated successfully'
    });
  });
});

// 5. DELETE - DELETE SCHOOL DOCUMENT TYPE
app.delete('/erp/master-school-document-types/:id', (req, res) => {
  const { id } = req.params;

  // Check if this document type is used in school_documents table
  const checkSql = "SELECT COUNT(*) as count FROM school_documents WHERE document_type = ?";
  db.query(checkSql, [id], (err, checkResult) => {
    if (err) {
      console.error('Error checking usage:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking usage',
        error: err.message
      });
    }

    if (checkResult[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This document type is used by ${checkResult[0].count} document(s)`
      });
    }

    const deleteSql = "DELETE FROM master_school_document_type WHERE id = ?";
    db.query(deleteSql, [id], (err, result) => {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({
          success: false,
          message: 'Delete failed',
          error: err.message
        });
      }

      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'Document type not found'
        });
      }

      res.json({
        success: true,
        message: 'School document type deleted successfully'
      });
    });
  });
});

console.log('✅ Master School Document Type APIs loaded successfully');

// =============================================
// UPDATE SCHOOL PERMISSIONS - FIXED
// =============================================
app.put('/erp/schools/:school_id/permissions', async (req, res) => {
    const { school_id } = req.params;
    const { permissions, updated_by } = req.body;
    const currentDateTime = getCurrentDateTime();

    console.log('📝 Update Permissions Request:');
    console.log('  school_id:', school_id);
    console.log('  permissions:', permissions);
    console.log('  updated_by:', updated_by);

    // Validation
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }

    if (!permissions || !Array.isArray(permissions)) {
        return res.status(400).json({
            success: false,
            message: 'Permissions must be an array'
        });
    }

    try {
        // Check if school exists
        const checkSql = "SELECT id FROM school_registration WHERE school_id = ?";
        const schoolExists = await new Promise((resolve, reject) => {
            db.query(checkSql, [school_id], (err, result) => {
                if (err) reject(err);
                else resolve(result.length > 0);
            });
        });

        if (!schoolExists) {
            return res.status(404).json({
                success: false,
                message: 'School not found'
            });
        }

        // ✅ Clean permissions - remove master-data and invalid entries
        const cleanPermissions = permissions
            .filter(id => id !== 'master-data' && id !== '[]' && id !== '' && id)
            .filter(id => id && id.trim() !== '');

        // ✅ Convert permissions array to TEXT string (comma separated)
        const permissionsText = cleanPermissions.join(',');

        // Update permissions in database
        const sql = `
            UPDATE school_registration 
            SET 
                permissions = ?,
                updated_at = ?,
                updated_by = ?
            WHERE school_id = ?
        `;

        const result = await new Promise((resolve, reject) => {
            db.query(sql, [permissionsText, currentDateTime, updated_by || 'super_admin', school_id], (err, result) => {
                if (err) {
                    console.error('Update error:', err);
                    reject(err);
                } else {
                    console.log('✅ Permissions updated for school:', school_id);
                    console.log('📝 New permissions:', permissionsText);
                    resolve(result);
                }
            });
        });

        res.json({
            success: true,
            message: 'Permissions updated successfully',
            data: {
                school_id: school_id,
                permissions: cleanPermissions,
                updated_at: currentDateTime
            }
        });

    } catch (error) {
        console.error('Error updating permissions:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update permissions',
            error: error.message
        });
    }
});
// =============================================
// GET SCHOOL PERMISSIONS
// =============================================
// =============================================
// GET SCHOOL PERMISSIONS - FIXED
// =============================================
app.get('/erp/schools/:school_id/permissions', async (req, res) => {
    const { school_id } = req.params;

    console.log('📝 Get Permissions Request for school:', school_id);

    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }

    try {
        const sql = "SELECT permissions FROM school_registration WHERE school_id = ?";
        
        const result = await new Promise((resolve, reject) => {
            db.query(sql, [school_id], (err, result) => {
                if (err) {
                    console.error('Error fetching permissions:', err);
                    reject(err);
                } else {
                    resolve(result);
                }
            });
        });

        if (result.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'School not found'
            });
        }

        // ✅ Parse permissions TEXT to array
        let permissions = [];
        if (result[0].permissions && typeof result[0].permissions === 'string') {
            // ✅ Clean permissions - remove master-data and empty values
            permissions = result[0].permissions
                .split(',')
                .filter(p => p && p.trim() !== '' && p !== 'master-data' && p !== '[]');
        }

        console.log('📝 Current permissions from DB:', permissions);

        res.json({
            success: true,
            data: {
                school_id: school_id,
                permissions: permissions
            }
        });

    } catch (error) {
        console.error('Error fetching permissions:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch permissions',
            error: error.message
        });
    }
});


// =============================================
// UPDATE STAFF PERMISSIONS - API
// =============================================
app.put('/erp/staff/:id/permissions', async (req, res) => {
    const staffId = req.params.id;
    const { school_id } = req.query;
    const { permissions, updated_by } = req.body;

    console.log('📝 Update Staff Permissions Request:');
    console.log('  staffId:', staffId);
    console.log('  school_id:', school_id);
    console.log('  permissions:', permissions);
    console.log('  updated_by:', updated_by);

    // ✅ VALIDATE school_id
    if (!school_id) {
        return res.status(400).json({
            success: false,
            message: 'School ID is required'
        });
    }

    // ✅ VALIDATE staffId
    if (!staffId) {
        return res.status(400).json({
            success: false,
            message: 'Staff ID is required'
        });
    }

    // ✅ VALIDATE permissions
    if (!permissions || !Array.isArray(permissions)) {
        return res.status(400).json({
            success: false,
            message: 'Permissions must be an array'
        });
    }

    try {
        // ✅ Check if staff exists and belongs to this school
        const checkSql = "SELECT id, employee_id FROM staff WHERE id = ? AND school_id = ?";
        const staffResult = await new Promise((resolve, reject) => {
            db.query(checkSql, [staffId, school_id], (err, result) => {
                if (err) {
                    console.error('❌ Check error:', err);
                    reject(err);
                } else {
                    resolve(result);
                }
            });
        });

        if (staffResult.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Staff not found for this school'
            });
        }

        const currentDateTime = getCurrentDateTime();

        // ✅ Clean permissions - remove invalid entries
        const cleanPermissions = permissions
            .filter(id => id !== 'master-data' && id !== '[]' && id !== '' && id)
            .filter(id => id && id.trim() !== '');

        // ✅ Convert to JSON string for storage
        const permissionsJSON = JSON.stringify(cleanPermissions);

        // ✅ Update staff access_permission
        const updateSql = `
            UPDATE staff 
            SET access_permission = ?,
                updated_at = ?,
                updated_by = ?
            WHERE id = ? AND school_id = ?
        `;

        const updateResult = await new Promise((resolve, reject) => {
            db.query(updateSql, [
                permissionsJSON,
                currentDateTime,
                updated_by || 'admin',
                staffId,
                school_id
            ], (err, result) => {
                if (err) {
                    console.error('❌ Update error:', err);
                    reject(err);
                } else {
                    resolve(result);
                }
            });
        });

        console.log('✅ Staff permissions updated successfully:', staffId);

        res.json({
            success: true,
            message: 'Staff permissions updated successfully',
            data: {
                staff_id: staffId,
                permissions: cleanPermissions,
                updated_at: currentDateTime
            }
        });

    } catch (error) {
        console.error('❌ Error updating staff permissions:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update permissions',
            error: error.message
        });
    }
});

// =============================================
// GET STUDENT FEE BREAKDOWN - COMPLETE FIXED
// =============================================

// =============================================
// STUDENT FEE BREAKDOWN V2 - WITH TRANSPORT FEE
// =============================================
app.get('/erp/student-fee-breakdown-v2/:student_id', (req, res) => {
  const { student_id } = req.params;
  const { class_id, section_id, session_id, month, school_id } = req.query;

  console.log('📊 Fee Breakdown V2 Request:', { student_id, class_id, section_id, session_id, month, school_id });

  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }

  // ✅ STEP 1: Get student details with transport info
  const studentSql = `
    SELECT 
      sr.joining_date,
      sd.transport_required,
      sd.distance_range,
      sd.transport_type_id
    FROM student_registration sr
    LEFT JOIN student_details sd ON sr.student_id = sd.student_id AND sr.school_id = sd.school_id
    WHERE sr.student_id = ? AND sr.school_id = ?
  `;

  db.query(studentSql, [student_id, school_id], (err, studentResult) => {
    if (err) {
      console.error('Error fetching student:', err);
      return res.status(500).json({ success: false, error: err.message });
    }

    if (studentResult.length === 0) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }

    const student = studentResult[0];
    const joiningDate = student.joining_date;
    const transportRequired = student.transport_required === 'Yes';
    const distanceRange = student.distance_range || '';
    const currentMonth = new Date().getMonth();
    const requestedMonthIndex = allMonths.indexOf(month);
    const joinMonth = joiningDate ? new Date(joiningDate).getMonth() : 0;

    // ✅ If joined after this month, no fees
    if (joinMonth > requestedMonthIndex) {
      return res.json({
        success: true,
        data: {
          student_id: student_id,
          fees: [],
          summary: {
            total_amount: 0,
            total_paid: 0,
            total_due: 0,
            previous_due: 0,
            total_advance: 0,
            total_discount: 0,
            total_late_fine: 0,
            transport_fee: 0,
            payment_status: 'Not Applicable (Joined after this month)',
            due_breakdown: []
          }
        }
      });
    }

    // ✅ STEP 2: Get regular fees
    const regularSql = `
      SELECT 
        fs.fee_structure_id,
        fs.fee_name_id,
        fn.fee_name,
        fs.amount,
        fs.fee_plan_id,
        fp.fee_name as plan_name
      FROM master_fee_structure fs
      LEFT JOIN master_fee_name fn ON fs.fee_name_id = fn.fee_name_id
      LEFT JOIN master_fee_plans fp ON fs.fee_plan_id = fp.fee_plan_id
      WHERE fs.class_id = ? AND fs.school_id = ? AND fs.status = 'Active'
    `;

    db.query(regularSql, [class_id, school_id], (err, regularFees) => {
      if (err) {
        console.error('Error fetching regular fees:', err);
        return res.status(500).json({ success: false, error: err.message });
      }

      // ✅ STEP 3: Get add-on fees
      const addOnSql = `
        SELECT 
          af.add_on_fee_id,
          af.fee_name_id,
          fn.fee_name,
          af.amount,
          af.month
        FROM master_add_on_fee af
        LEFT JOIN master_fee_name fn ON af.fee_name_id = fn.fee_name_id
        WHERE af.class_id = ? AND af.month = ? AND af.school_id = ? AND af.status = 'Active'
      `;

      db.query(addOnSql, [class_id, month, school_id], (err, addOnFees) => {
        if (err) {
          console.error('Error fetching add-on fees:', err);
          return res.status(500).json({ success: false, error: err.message });
        }

        let allFees = [];
        let totalAmount = 0;
        let transportFeeAmount = 0;

        // ✅ Add regular fees
        regularFees.forEach(fee => {
          const amount = parseFloat(fee.amount) || 0;
          allFees.push({
            fee_structure_id: fee.fee_structure_id,
            fee_name_id: fee.fee_name_id,
            fee_name: fee.fee_name,
            fee_type: 'regular',
            amount: amount,
            paid_amount: 0,
            due_amount: amount,
            is_paid: false,
            plan_name: fee.plan_name
          });
          totalAmount += amount;
        });

        // ✅ Add add-on fees
        addOnFees.forEach(fee => {
          const amount = parseFloat(fee.amount) || 0;
          allFees.push({
            add_on_fee_id: fee.add_on_fee_id,
            fee_name_id: fee.fee_name_id,
            fee_name: fee.fee_name,
            fee_type: 'add_on',
            amount: amount,
            paid_amount: 0,
            due_amount: amount,
            is_paid: false,
            month: fee.month
          });
          totalAmount += amount;
        });

        // ✅ STEP 4: GET TRANSPORT FEE
        let transportFeeFromAPI = 0;

        if (transportRequired && distanceRange) {
          const transportSql = `
            SELECT amount 
            FROM transport_fee_master 
            WHERE distance_range = ? AND school_id = ? AND status = 'Active'
            LIMIT 1
          `;

          db.query(transportSql, [distanceRange, school_id], (err, transportResult) => {
            if (err) {
              console.error('Error fetching transport fee:', err);
            } else if (transportResult.length > 0) {
              transportFeeFromAPI = parseFloat(transportResult[0].amount) || 0;
              transportFeeAmount = transportFeeFromAPI;
              totalAmount += transportFeeFromAPI;

              // Add transport fee to fees list
              allFees.push({
                fee_structure_id: 'transport_fee',
                fee_name_id: 'transport_fee',
                fee_name: `Transport Fee (${distanceRange})`,
                fee_type: 'transport',
                amount: transportFeeFromAPI,
                paid_amount: 0,
                due_amount: transportFeeFromAPI,
                is_paid: false,
                distance_range: distanceRange
              });
            }

            // ✅ STEP 5: Get payments
            getPaymentsAndFinalize();
          });
        } else {
          // No transport fee
          getPaymentsAndFinalize();
        }

        // ✅ STEP 5: Get payments and finalize
        function getPaymentsAndFinalize() {
          const paymentsSql = `
            SELECT 
              month,
              COALESCE(SUM(paid_amount), 0) as paid_amount,
              COALESCE(SUM(discount_amount), 0) as discount_amount,
              COALESCE(SUM(late_fine_amount), 0) as late_fine_amount,
              COALESCE(SUM(advance_amount), 0) as advance_amount,
              COALESCE(SUM(previous_due), 0) as previous_due
            FROM fee_payments
            WHERE student_id = ? 
              AND class_id = ? 
              AND section_id = ? 
              AND session_id = ? 
              AND status = 'Active'
            GROUP BY month
          `;

          db.query(paymentsSql, [student_id, class_id, section_id, session_id], (err, payments) => {
            if (err) {
              console.error('Error fetching payments:', err);
              return res.status(500).json({ success: false, error: err.message });
            }

            // ✅ STEP 6: Calculate total paid and due
            let totalPaidAllMonths = 0;
            let totalDiscountAllMonths = 0;
            let totalLateFineAllMonths = 0;
            let totalAdvanceFromDB = 0;
            let previousDueTotal = 0;
            let dueBreakdown = [];

            payments.forEach(p => {
              totalPaidAllMonths += parseFloat(p.paid_amount) || 0;
              totalDiscountAllMonths += parseFloat(p.discount_amount) || 0;
              totalLateFineAllMonths += parseFloat(p.late_fine_amount) || 0;
              totalAdvanceFromDB += parseFloat(p.advance_amount) || 0;
            });

            // ✅ Calculate previous due
            for (let m = joinMonth; m < requestedMonthIndex; m++) {
              const monthName = allMonths[m];
              const payment = payments.find(p => p.month === monthName);
              
              let monthPaid = 0;
              let monthDiscount = 0;
              let monthLateFine = 0;
              
              if (payment) {
                monthPaid = parseFloat(payment.paid_amount) || 0;
                monthDiscount = parseFloat(payment.discount_amount) || 0;
                monthLateFine = parseFloat(payment.late_fine_amount) || 0;
              }

              const monthTotal = totalAmount; // Includes transport
              const monthNetPayable = monthTotal - monthDiscount + monthLateFine;
              const monthDue = monthNetPayable - monthPaid;

              if (monthDue > 0) {
                previousDueTotal += monthDue;
                dueBreakdown.push({
                  month: monthName,
                  amount: monthDue
                });
              }
            }

            // ✅ Current month values
            const currentMonthPayment = payments.find(p => p.month === month);
            let totalPaidCurrentMonth = 0;
            let totalDiscountCurrentMonth = 0;
            let totalLateFineCurrentMonth = 0;
            
            if (currentMonthPayment) {
              totalPaidCurrentMonth = parseFloat(currentMonthPayment.paid_amount) || 0;
              totalDiscountCurrentMonth = parseFloat(currentMonthPayment.discount_amount) || 0;
              totalLateFineCurrentMonth = parseFloat(currentMonthPayment.late_fine_amount) || 0;
            }

            // ✅ Calculate final advance
            let finalAdvance = 0;
            const totalFeeAllMonths = totalAmount * (requestedMonthIndex - joinMonth + 1);
            if (totalPaidAllMonths > totalFeeAllMonths) {
              finalAdvance = totalPaidAllMonths - totalFeeAllMonths;
            }
            if (totalAdvanceFromDB > 0 && finalAdvance === 0) {
              finalAdvance = totalAdvanceFromDB;
            }

            // ✅ Current month due
            const currentMonthNetPayable = totalAmount - totalDiscountCurrentMonth + totalLateFineCurrentMonth;
            let currentMonthDue = currentMonthNetPayable - totalPaidCurrentMonth - finalAdvance + previousDueTotal;
            if (currentMonthDue < 0) currentMonthDue = 0;

            // ✅ Payment status
            let paymentStatus = 'Not Paid';
            if (requestedMonthIndex > currentMonth) {
              paymentStatus = 'Future Month';
            } else if (currentMonthDue <= 0 && totalPaidCurrentMonth > 0) {
              paymentStatus = 'Paid';
            } else if (totalPaidCurrentMonth > 0) {
              paymentStatus = 'Partial';
            }

            console.log('📊 Final Summary:');
            console.log('  Total Amount:', totalAmount);
            console.log('  Transport Fee:', transportFeeAmount);
            console.log('  Total Paid:', totalPaidCurrentMonth);
            console.log('  Previous Due:', previousDueTotal);
            console.log('  Advance:', finalAdvance);
            console.log('  Current Due:', currentMonthDue);
            console.log('  Status:', paymentStatus);

            // ✅ FINAL RESPONSE
            res.json({
              success: true,
              data: {
                student_id: student_id,
                class_id: class_id,
                section_id: section_id,
                session_id: session_id,
                month: month,
                joining_date: joiningDate,
                fees: allFees,
                summary: {
                  total_amount: totalAmount - transportFeeAmount, // Regular + Add-on
                  total_paid: totalPaidCurrentMonth,
                  total_due: currentMonthDue,
                  previous_due: previousDueTotal,
                  total_advance: finalAdvance,
                  total_discount: totalDiscountCurrentMonth,
                  total_late_fine: totalLateFineCurrentMonth,
                  transport_fee: transportFeeAmount,
                  payment_status: paymentStatus,
                  due_breakdown: dueBreakdown
                }
              }
            });
          });
        }
      });
    });
  });
});


// =============================================
// ADMIT CARD API - WITH SCHOOL ID (COMPLETE FIXED)
// =============================================

// =============================================
// 1. GET STUDENTS FOR ADMIT CARD
// =============================================
app.get('/erp/admit-card-students', (req, res) => {
  const { class_id, section_id, session_id, school_id } = req.query;
  
  console.log('📊 Fetching students for admit card:', { class_id, section_id, session_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!class_id || !section_id || !session_id) {
    return res.status(400).json({
      success: false,
      message: 'Class, Section and Session are required'
    });
  }
  
  const sql = `
    SELECT 
      sr.student_id,
      sr.student_name,
      sr.mobile_number,
      sr.admission_No,
      sr.registration_id,
      sr.email,
      sr.address,
      sr.dob,
      sd.class_roll_number,
      sd.class_id,
      sd.section_id,
      sd.session_id,
      spd.father_name,
      spd.mother_name,
      spd.guardian_name,
      spd.guardian_phone,
      spd.parent_mobile_number
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id 
      AND sr.school_id = sd.school_id
    LEFT JOIN student_parent_details spd ON sr.student_id = spd.student_id 
      AND sr.school_id = spd.school_id
    WHERE sd.class_id = ? 
      AND sd.section_id = ? 
      AND sd.session_id = ?
      AND sr.school_id = ?
      AND sr.status = 'Active'
      AND sd.status = 'Active'
    ORDER BY sd.class_roll_number ASC
  `;
  
  const params = [class_id, section_id, session_id, school_id];
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('❌ Error fetching students:', err);
      return res.status(500).json({
        success: false,
        error: err.message
      });
    }
    
    console.log(`✅ Found ${result.length} students for admit card`);
    res.json({
      success: true,
      data: result
    });
  });
});

// =============================================
// 2. GET EXAM SUBJECTS FOR ADMIT CARD (FIXED)
// =============================================
app.get('/erp/admit-card-subjects', (req, res) => {
  const { exam_id, school_id } = req.query;
  
  console.log('📊 Fetching exam subjects for admit card:', { exam_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!exam_id) {
    return res.status(400).json({
      success: false,
      message: 'Exam ID is required'
    });
  }
  
  // ✅ FIXED: Removed subject_code
  const sql = `
    SELECT 
      es.id,
      es.exam_id,
      es.subject_id,
      es.total_marks,
      es.passing_marks,
      s.subject_name
    FROM exam_subjects es
    INNER JOIN master_subjects s ON es.subject_id = s.subject_id
    WHERE es.exam_id = ? AND es.school_id = ?
    ORDER BY s.subject_name ASC
  `;
  
  db.query(sql, [exam_id, school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching exam subjects:', err);
      return res.status(500).json({
        success: false,
        error: err.message
      });
    }
    
    console.log(`✅ Found ${result.length} subjects for admit card`);
    res.json({
      success: true,
      data: result
    });
  });
});

// =============================================
// 3. GET EXAM DETAILS FOR ADMIT CARD
// =============================================
app.get('/erp/admit-card-exam-details/:exam_id', (req, res) => {
  const { exam_id } = req.params;
  const { school_id } = req.query;
  
  console.log('📊 Fetching exam details for admit card:', { exam_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      e.*,
      cm.class_name,
      sm.section_name,
      sess.session_name
    FROM exam_master e
    LEFT JOIN class_master cm ON e.class_id = cm.class_id
    LEFT JOIN section_master sm ON e.section_id = sm.section_id
    LEFT JOIN master_session sess ON e.session_id = sess.session_id
    WHERE e.id = ? AND e.school_id = ?
  `;
  
  db.query(sql, [exam_id, school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching exam details:', err);
      return res.status(500).json({
        success: false,
        error: err.message
      });
    }
    
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Exam not found'
      });
    }
    
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// =============================================
// 4. GET SINGLE STUDENT DETAILS FOR ADMIT CARD
// =============================================
app.get('/erp/admit-card-student/:student_id', (req, res) => {
  const { student_id } = req.params;
  const { school_id } = req.query;
  
  console.log('📊 Fetching student details for admit card:', { student_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      sr.*,
      sd.class_roll_number,
      sd.class_id,
      sd.section_id,
      sd.session_id,
      spd.father_name,
      spd.mother_name,
      spd.guardian_name,
      spd.guardian_phone,
      spd.parent_mobile_number,
      spd.father_occupation,
      spd.mother_occupation
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id 
      AND sr.school_id = sd.school_id
    LEFT JOIN student_parent_details spd ON sr.student_id = spd.student_id 
      AND sr.school_id = spd.school_id
    WHERE sr.student_id = ? AND sr.school_id = ?
  `;
  
  db.query(sql, [student_id, school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching student:', err);
      return res.status(500).json({
        success: false,
        error: err.message
      });
    }
    
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Student not found'
      });
    }
    
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// =============================================
// 5. GET SCHOOL PROFILE FOR ADMIT CARD
// =============================================
app.get('/erp/admit-card-school-profile', (req, res) => {
  const { school_id } = req.query;
  
  console.log('📊 Fetching school profile for admit card:', { school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      school_name,
      school_code,
      address,
      city,
      district,
      state,
      pincode,
      country,
      mobile,
      email,
      website,
      school_logo_url,
      principal_name,
      principal_mobile
    FROM school_registration
    WHERE school_id = ?
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching school profile:', err);
      return res.status(500).json({
        success: false,
        error: err.message
      });
    }
    
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'School not found'
      });
    }
    
    res.json({
      success: true,
      data: result[0]
    });
  });
});

// =============================================
// 6. GET COMPLETE ADMIT CARD DATA
// =============================================
app.get('/erp/admit-card-data/:student_id', (req, res) => {
  const { student_id } = req.params;
  const { exam_id, school_id } = req.query;
  
  console.log('📊 Fetching admit card data:', { student_id, exam_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!exam_id) {
    return res.status(400).json({
      success: false,
      message: 'Exam ID is required'
    });
  }
  
  // Get student details
  const studentSql = `
    SELECT 
      sr.*,
      sd.class_roll_number,
      sd.class_id,
      sd.section_id,
      sd.session_id,
      spd.father_name,
      spd.mother_name,
      spd.guardian_name,
      spd.guardian_phone,
      spd.parent_mobile_number
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id 
      AND sr.school_id = sd.school_id
    LEFT JOIN student_parent_details spd ON sr.student_id = spd.student_id 
      AND sr.school_id = spd.school_id
    WHERE sr.student_id = ? AND sr.school_id = ?
  `;
  
  db.query(studentSql, [student_id, school_id], (err, studentResult) => {
    if (err) {
      console.error('❌ Error fetching student:', err);
      return res.status(500).json({
        success: false,
        error: err.message
      });
    }
    
    if (studentResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Student not found'
      });
    }
    
    // Get exam details
    const examSql = `
      SELECT 
        e.*,
        cm.class_name,
        sm.section_name,
        sess.session_name
      FROM exam_master e
      LEFT JOIN class_master cm ON e.class_id = cm.class_id
      LEFT JOIN section_master sm ON e.section_id = sm.section_id
      LEFT JOIN master_session sess ON e.session_id = sess.session_id
      WHERE e.id = ? AND e.school_id = ?
    `;
    
    db.query(examSql, [exam_id, school_id], (err, examResult) => {
      if (err) {
        console.error('❌ Error fetching exam:', err);
        return res.status(500).json({
          success: false,
          error: err.message
        });
      }
      
      if (examResult.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Exam not found'
        });
      }
      
      // Get exam subjects
      const subjectSql = `
        SELECT s.subject_name
        FROM exam_subjects es
        INNER JOIN master_subjects s ON es.subject_id = s.subject_id
        WHERE es.exam_id = ? AND es.school_id = ?
        ORDER BY s.subject_name ASC
      `;
      
      db.query(subjectSql, [exam_id, school_id], (err, subjectResult) => {
        if (err) {
          console.error('❌ Error fetching subjects:', err);
          return res.status(500).json({
            success: false,
            error: err.message
          });
        }
        
        // Get school profile
        const schoolSql = `
          SELECT school_name, address, city, state, pincode, mobile, email, school_logo_url
          FROM school_registration
          WHERE school_id = ?
        `;
        
        db.query(schoolSql, [school_id], (err, schoolResult) => {
          if (err) {
            console.error('❌ Error fetching school:', err);
            return res.status(500).json({
              success: false,
              error: err.message
            });
          }
          
          res.json({
            success: true,
            data: {
              student: studentResult[0],
              exam: examResult[0],
              subjects: subjectResult || [],
              school: schoolResult[0] || null
            }
          });
        });
      });
    });
  });
});

// =============================================
// 7. BULK ADMIT CARD DATA
// =============================================
app.post('/erp/admit-card/bulk', async (req, res) => {
  const { class_id, section_id, session_id, exam_id, school_id } = req.body;
  
  console.log('📊 Generating bulk admit cards:', { class_id, section_id, session_id, exam_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  try {
    // Get students
    const studentSql = `
      SELECT 
        sr.student_id,
        sr.student_name,
        sr.admission_No,
        sr.registration_id,
        sd.class_roll_number,
        spd.father_name,
        spd.mother_name
      FROM student_registration sr
      INNER JOIN student_details sd ON sr.student_id = sd.student_id 
        AND sr.school_id = sd.school_id
      LEFT JOIN student_parent_details spd ON sr.student_id = spd.student_id 
        AND sr.school_id = spd.school_id
      WHERE sd.class_id = ? 
        AND sd.section_id = ? 
        AND sd.session_id = ?
        AND sr.school_id = ?
        AND sr.status = 'Active'
      ORDER BY sd.class_roll_number ASC
    `;
    
    const students = await new Promise((resolve, reject) => {
      db.query(studentSql, [class_id, section_id, session_id, school_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    // Get exam details
    const examSql = `
      SELECT e.*, GROUP_CONCAT(s.subject_name SEPARATOR ', ') as subjects
      FROM exam_master e
      LEFT JOIN exam_subjects es ON e.id = es.exam_id
      LEFT JOIN master_subjects s ON es.subject_id = s.subject_id
      WHERE e.id = ? AND e.school_id = ?
      GROUP BY e.id
    `;
    
    const examDetails = await new Promise((resolve, reject) => {
      db.query(examSql, [exam_id, school_id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });
    
    // Get school profile
    const schoolSql = `
      SELECT school_name, address, city, state, pincode, mobile, email, school_logo_url
      FROM school_registration
      WHERE school_id = ?
    `;
    
    const schoolProfile = await new Promise((resolve, reject) => {
      db.query(schoolSql, [school_id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });
    
    res.json({
      success: true,
      data: {
        students: students,
        exam: examDetails,
        school: schoolProfile,
        count: students.length
      }
    });
    
  } catch (error) {
    console.error('❌ Error generating bulk admit cards:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

console.log('✅ Admit Card APIs loaded successfully');


// =============================================
// EXAM RESULT ENTRY API - WITH SCHOOL ID
// =============================================

// =============================================
// 1. GET STUDENTS FOR RESULT ENTRY - WITH SCHOOL ID
// =============================================
// =============================================
// =============================================
// GET STUDENTS FOR RESULT ENTRY - WITH SCHOOL ID (COMPLETE FIX)
// =============================================
// =============================================
// GET STUDENTS FOR RESULT ENTRY - WITH SCHOOL ID (FIXED)
// =============================================
app.get('/erp/exam-students', (req, res) => {
  const { class_id, section_id, session_id, school_id } = req.query;
  
  console.log('📊 ========================================');
  console.log('📊 Fetching exam students:');
  console.log('📊 class_id:', class_id);
  console.log('📊 section_id:', section_id);
  console.log('📊 session_id:', session_id);
  console.log('📊 school_id:', school_id);
  console.log('📊 ========================================');
  
  // ✅ VALIDATE
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!class_id || !section_id || !session_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Class, Section and Session are required' 
    });
  }
  
  // ✅ FIXED: Removed father_name, mother_name from sr (they are in spd)
  const sql = `
    SELECT 
      sr.student_id,
      sr.student_name,
      sr.mobile_number,
      sr.admission_No,
      sr.registration_id,
      sr.email,
      sr.school_id,
      sd.class_roll_number,
      sd.class_id,
      sd.section_id,
      sd.session_id,
      spd.father_name,
      spd.mother_name,
      spd.parent_mobile_number,
      spd.guardian_name,
      spd.guardian_phone
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id 
      AND sr.school_id = sd.school_id
    LEFT JOIN student_parent_details spd ON sr.student_id = spd.student_id 
      AND sr.school_id = spd.school_id
    WHERE sd.class_id = ? 
      AND sd.section_id = ? 
      AND sd.session_id = ?
      AND sr.school_id = ?
      AND sr.status = 'Active'
      AND sd.status = 'Active'
    ORDER BY sd.class_roll_number ASC
  `;
  
  const params = [class_id, section_id, session_id, school_id];
  
  console.log('📝 SQL Query:', sql);
  console.log('📝 Params:', params);
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('❌ Error fetching students:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    console.log(`✅ Found ${result.length} students`);
    console.log('📊 Students:', JSON.stringify(result, null, 2));
    
    res.json({ 
      success: true, 
      data: result 
    });
  });
});

// =============================================
// 2. GET EXAM RESULTS - WITH SCHOOL ID
// =============================================
// =============================================
// EXAM RESULTS - WITH SCHOOL ID FILTER
// =============================================
app.get('/erp/exam-results', (req, res) => {
  const { exam_id, school_id } = req.query;
  
  console.log('📊 Fetching exam results:', { exam_id, school_id });
  
  let sql = `
    SELECT 
      r.*,
      s.subject_name,
      sr.student_name,
      sd.class_roll_number,
      cm.class_name,
      sm.section_name,
      em.exam_name
    FROM result_master r
    LEFT JOIN master_subjects s ON r.subject_id = s.subject_id
    LEFT JOIN student_registration sr ON r.student_id = sr.student_id
    LEFT JOIN student_details sd ON r.student_id = sd.student_id
    LEFT JOIN class_master cm ON sd.class_id = cm.class_id
    LEFT JOIN section_master sm ON sd.section_id = sm.section_id
    LEFT JOIN exam_master em ON r.exam_id = em.exam_id
    WHERE 1=1
  `;
  const params = [];
  
  // ✅ ADD exam_id filter
  if (exam_id && exam_id !== 'undefined' && exam_id !== 'null' && exam_id !== '') {
    sql += " AND r.exam_id = ?";
    params.push(exam_id);
  }
  
  // ✅ ADD school_id filter
  if (school_id && school_id !== 'undefined' && school_id !== 'null' && school_id !== '') {
    sql += " AND r.school_id = ?";
    params.push(school_id);
  } else {
    // ✅ If no school_id, return empty array (security)
    return res.json({ success: true, data: [] });
  }
  
  sql += " ORDER BY r.id DESC";
  
  console.log('📝 SQL:', sql);
  console.log('📝 Params:', params);
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    // ✅ Group results by student
    const grouped = {};
    result.forEach(row => {
      if (!grouped[row.student_id]) {
        grouped[row.student_id] = {
          student_id: row.student_id,
          student_name: row.student_name,
          class_roll_number: row.class_roll_number,
          class_name: row.class_name,
          section_name: row.section_name,
          exam_name: row.exam_name,
          total_marks: 0,
          obtained_marks: 0,
          subjects: []
        };
      }
      grouped[row.student_id].subjects.push({
        subject_name: row.subject_name,
        total_marks: row.total_marks,
        obtained_marks: row.obtained_marks,
        percentage: row.percentage,
        grade: row.grade,
        status: row.subject_status
      });
      grouped[row.student_id].total_marks += parseFloat(row.total_marks) || 0;
      grouped[row.student_id].obtained_marks += parseFloat(row.obtained_marks) || 0;
    });
    
    // ✅ Calculate overall percentage and result
    Object.values(grouped).forEach(student => {
      student.percentage = student.total_marks > 0 ? 
        ((student.obtained_marks / student.total_marks) * 100).toFixed(2) : 0;
      student.result_status = student.subjects.some(s => s.status === 'Fail') ? 'Fail' : 'Pass';
      // Calculate grade
      const percentage = parseFloat(student.percentage);
      if (percentage >= 85) student.grade = 'A';
      else if (percentage >= 70) student.grade = 'B';
      else if (percentage >= 50) student.grade = 'C';
      else if (percentage >= 35) student.grade = 'D';
      else student.grade = 'F';
    });
    
    console.log(`✅ Found ${Object.keys(grouped).length} students for exam:`, exam_id);
    res.json({ success: true, data: Object.values(grouped) });
  });
});

// =============================================
// 3. SAVE STUDENT RESULT - WITH SCHOOL ID
// =============================================
app.post('/erp/save-result', (req, res) => {
  const { 
    exam_id, 
    student_id, 
    subject_id, 
    obtained_marks, 
    total_marks, 
    passing_marks, 
    created_by,
    school_id 
  } = req.body;
  
  console.log('📝 Saving result:', { exam_id, student_id, subject_id, school_id });
  
  // ✅ VALIDATE school_id
  if (!school_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'School ID is required' 
    });
  }
  
  if (!exam_id || !student_id || !subject_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Missing required fields' 
    });
  }
  
  // ✅ Check if exam belongs to this school
  const checkExamSql = "SELECT id FROM exam_master WHERE id = ? AND school_id = ?";
  db.query(checkExamSql, [exam_id, school_id], (err, examResult) => {
    if (err) {
      console.error('❌ Exam check error:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    if (examResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Exam not found for this school'
      });
    }
    
    const currentDateTime = getCurrentDateTime();
    const percentage = (obtained_marks / total_marks) * 100;
    const subject_status = obtained_marks >= passing_marks ? 'Pass' : 'Fail';
    
    // Get grade from grade_master
    const gradeSql = "SELECT grade FROM grade_master WHERE ? BETWEEN min_marks AND max_marks AND status = 'Active' LIMIT 1";
    db.query(gradeSql, [percentage], (err, gradeResult) => {
      if (err) {
        console.error('❌ Error fetching grade:', err);
        return res.status(500).json({ 
          success: false, 
          error: err.message 
        });
      }
      const grade = gradeResult?.length > 0 ? gradeResult[0].grade : 'N/A';
      
      // ✅ Check if result exists
      const checkSql = "SELECT id FROM result_master WHERE exam_id = ? AND student_id = ? AND subject_id = ? AND school_id = ?";
      db.query(checkSql, [exam_id, student_id, subject_id, school_id], (err, result) => {
        if (err) {
          console.error('❌ Check error:', err);
          return res.status(500).json({ 
            success: false, 
            error: err.message 
          });
        }
        
        if (result.length > 0) {
          // ✅ UPDATE existing result
          const updateSql = `
            UPDATE result_master 
            SET obtained_marks = ?, 
                percentage = ?, 
                grade = ?, 
                subject_status = ?, 
                updated_by = ?, 
                updated_at = ?
            WHERE id = ? AND school_id = ?
          `;
          db.query(updateSql, [
            obtained_marks, 
            percentage.toFixed(2), 
            grade, 
            subject_status, 
            created_by || 'admin', 
            currentDateTime, 
            result[0].id,
            school_id
          ], (err) => {
            if (err) {
              console.error('❌ Update error:', err);
              return res.status(500).json({ 
                success: false, 
                error: err.message 
              });
            }
            console.log('✅ Result updated successfully');
            res.json({ 
              success: true, 
              message: 'Result updated successfully' 
            });
          });
        } else {
          // ✅ INSERT new result
          const result_id = `RES${Date.now()}${Math.floor(Math.random() * 1000)}`;
          const insertSql = `
            INSERT INTO result_master 
            (result_id, exam_id, student_id, subject_id, school_id, total_marks, 
             obtained_marks, percentage, grade, subject_status, created_at, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `;
          db.query(insertSql, [
            result_id, 
            exam_id, 
            student_id, 
            subject_id, 
            school_id,
            total_marks, 
            obtained_marks, 
            percentage.toFixed(2), 
            grade, 
            subject_status, 
            currentDateTime, 
            created_by || 'admin'
          ], (err) => {
            if (err) {
              console.error('❌ Insert error:', err);
              return res.status(500).json({ 
                success: false, 
                error: err.message 
              });
            }
            console.log('✅ Result saved successfully');
            res.json({ 
              success: true, 
              message: 'Result saved successfully' 
            });
          });
        }
      });
    });
  });
});

// =============================================
// 4. GET STUDENT MARKSHEET - WITH SCHOOL ID
// =============================================
app.get('/erp/student-marksheet', (req, res) => {
  const { exam_id, student_id, school_id } = req.query;
  
  console.log('📊 Fetching marksheet:', { exam_id, student_id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!exam_id || !student_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Exam ID and Student ID are required' 
    });
  }
  
  const sql = `
    SELECT 
      r.*,
      s.subject_name,
      sr.student_name,
      sd.class_roll_number,
      cm.class_name,
      sm.section_name,
      em.exam_name
    FROM result_master r
    LEFT JOIN master_subjects s ON r.subject_id = s.subject_id
    LEFT JOIN student_registration sr ON r.student_id = sr.student_id
    LEFT JOIN student_details sd ON r.student_id = sd.student_id
    LEFT JOIN class_master cm ON sd.class_id = cm.class_id
    LEFT JOIN section_master sm ON sd.section_id = sm.section_id
    LEFT JOIN exam_master em ON r.exam_id = em.exam_id
    WHERE r.exam_id = ? AND r.student_id = ? AND r.school_id = ?
  `;
  
  db.query(sql, [exam_id, student_id, school_id], (err, result) => {
    if (err) {
      console.error('❌ Error fetching student marksheet:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    
    if (result.length === 0) {
      return res.json({ 
        success: true, 
        data: null, 
        message: 'No results found' 
      });
    }
    
    const studentInfo = {
      student_name: result[0].student_name,
      student_id: student_id,
      class_roll_number: result[0].class_roll_number,
      class_name: result[0].class_name,
      section_name: result[0].section_name,
      exam_name: result[0].exam_name,
      total_marks: 0,
      obtained_marks: 0,
      subjects: []
    };
    
    result.forEach(row => {
      studentInfo.subjects.push({
        subject_name: row.subject_name,
        total_marks: row.total_marks,
        obtained_marks: row.obtained_marks,
        percentage: row.percentage,
        grade: row.grade,
        status: row.subject_status
      });
      studentInfo.total_marks += parseFloat(row.total_marks) || 0;
      studentInfo.obtained_marks += parseFloat(row.obtained_marks) || 0;
    });
    
    studentInfo.percentage = studentInfo.total_marks > 0 ? 
      ((studentInfo.obtained_marks / studentInfo.total_marks) * 100).toFixed(2) : 0;
    studentInfo.result = studentInfo.subjects.some(s => s.status === 'Fail') ? 'Fail' : 'Pass';
    studentInfo.grade = studentInfo.subjects[0]?.grade || 'N/A';
    
    console.log('✅ Marksheet generated for student:', student_id);
    res.json({ success: true, data: studentInfo });
  });
});

console.log('✅ Exam Result Entry APIs with School ID loaded');


// =============================================
// SAVE BULK PAYMENT - COMPLETE FIXED V2
// =============================================

// =============================================
// SAVE BULK PAYMENT V2 - WITH TRANSPORT FEE SUPPORT
// =============================================
app.post('/erp/save-bulk-payment-v2', async (req, res) => {
  const { 
    student_id, class_id, section_id, session_id, month, school_id,
    payment_date, payment_method, receipt_number,
    transaction_id, remarks, created_by,
    total_amount,
    discount_amount,
    late_fine_amount,
    net_amount
  } = req.body;

  console.log('📊 Save Bulk Payment V2:', { 
    student_id, month, total_amount, discount_amount, late_fine_amount
  });

  const currentDateTime = getCurrentDateTime();
  const year = new Date().getFullYear();
  const finalReceiptNumber = receipt_number || `RCPT${Date.now()}`;

  if (!student_id || !total_amount || total_amount <= 0 || !payment_method) {
    return res.status(400).json({ 
      success: false, 
      message: 'Student ID, valid amount and payment method are required' 
    });
  }

  try {
    const payment_id = await generateMasterId(db, 'fee_payments', 'PAY', 'payment_id');

    // ✅ GET TOTAL FEE FOR THIS MONTH (Regular + Add-on)
    const regularFeeSql = `
      SELECT COALESCE(SUM(CAST(amount AS DECIMAL(10,2))), 0) as total 
      FROM master_fee_structure 
      WHERE class_id = ? AND school_id = ? AND status = 'Active'
    `;

    const regularResult = await new Promise((resolve, reject) => {
      db.query(regularFeeSql, [class_id, school_id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });
    const regularFee = parseFloat(regularResult?.total || 0);

    // ✅ GET ADD-ON FEE FOR THIS MONTH
    const addOnFeeSql = `
      SELECT COALESCE(SUM(CAST(amount AS DECIMAL(10,2))), 0) as total 
      FROM master_add_on_fee 
      WHERE class_id = ? AND month = ? AND school_id = ? AND status = 'Active'
    `;

    const addOnResult = await new Promise((resolve, reject) => {
      db.query(addOnFeeSql, [class_id, month, school_id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });
    const addOnFee = parseFloat(addOnResult?.total || 0);

    // ✅ GET TRANSPORT FEE FOR THIS STUDENT
    let transportFee = 0;
    const transportSql = `
      SELECT sd.distance_range, tf.amount 
      FROM student_details sd
      LEFT JOIN transport_fee_master tf ON sd.distance_range = tf.distance_range 
        AND tf.school_id = sd.school_id AND tf.status = 'Active'
      WHERE sd.student_id = ? AND sd.school_id = ? AND sd.transport_required = 'Yes'
    `;

    const transportResult = await new Promise((resolve, reject) => {
      db.query(transportSql, [student_id, school_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    if (transportResult.length > 0) {
      transportFee = parseFloat(transportResult[0].amount) || 0;
    }

    // ✅ TOTAL FEE = Regular + Add-on + Transport
    const totalFee = regularFee + addOnFee + transportFee;

    console.log('💰 Fee Breakdown:');
    console.log('  Regular Fee:', regularFee);
    console.log('  Add-On Fee:', addOnFee);
    console.log('  Transport Fee:', transportFee);
    console.log('  Total Fee:', totalFee);

    // ✅ GET PREVIOUS PAID FOR THIS MONTH
    const getPreviousPaidSql = `
      SELECT 
        COALESCE(SUM(CAST(paid_amount AS DECIMAL(10,2))), 0) as total_paid,
        COALESCE(SUM(CAST(discount_amount AS DECIMAL(10,2))), 0) as total_discount,
        COALESCE(SUM(CAST(late_fine_amount AS DECIMAL(10,2))), 0) as total_late_fine,
        COALESCE(SUM(CAST(advance_amount AS DECIMAL(10,2))), 0) as total_advance
      FROM fee_payments 
      WHERE student_id = ? 
        AND class_id = ? 
        AND section_id = ? 
        AND session_id = ? 
        AND month = ? 
        AND status = 'Active'
    `;

    const previousResult = await new Promise((resolve, reject) => {
      db.query(getPreviousPaidSql, [student_id, class_id, section_id, session_id, month], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });

    const previousPaid = parseFloat(previousResult?.total_paid || 0);
    const previousDiscount = parseFloat(previousResult?.total_discount || 0);
    const previousLateFine = parseFloat(previousResult?.total_late_fine || 0);
    const previousAdvance = parseFloat(previousResult?.total_advance || 0);

    // ✅ CALCULATE
    const discount = parseFloat(discount_amount) || 0;
    const lateFine = parseFloat(late_fine_amount) || 0;
    const paidAmount = parseFloat(total_amount) || 0;
    
    const totalPaidSoFar = previousPaid + paidAmount;
    const totalDiscountSoFar = previousDiscount + discount;
    const totalLateFineSoFar = previousLateFine + lateFine;
    
    // ✅ Net Payable = Total Fee - Discount + Late Fine
    const netPayable = totalFee - totalDiscountSoFar + totalLateFineSoFar;
    
    // ✅ Determine advance and due
    let finalAdvance = 0;
    let finalDue = 0;
    
    if (totalPaidSoFar > netPayable) {
      finalAdvance = totalPaidSoFar - netPayable;
    } else if (totalPaidSoFar < netPayable) {
      finalDue = netPayable - totalPaidSoFar;
    }

    // ✅ Status
    let status = 'Partial';
    if (finalDue <= 0 && finalAdvance === 0) {
      status = 'Paid';
    } else if (finalAdvance > 0) {
      status = 'Advance';
    } else if (totalPaidSoFar > 0) {
      status = 'Partial';
    } else {
      status = 'Not Paid';
    }

    console.log('📊 Payment Summary:');
    console.log('  Total Fee:', totalFee);
    console.log('  Transport Fee:', transportFee);
    console.log('  Paid Amount:', paidAmount);
    console.log('  Total Paid:', totalPaidSoFar);
    console.log('  Discount:', discount);
    console.log('  Late Fine:', lateFine);
    console.log('  Final Advance:', finalAdvance);
    console.log('  Final Due:', finalDue);
    console.log('  Status:', status);

    // ✅ INSERT INTO fee_payments
    const insertSql = `
      INSERT INTO fee_payments 
      (payment_id, student_id, class_id, section_id, session_id, school_id, month, year,
       paid_amount, discount_amount, advance_amount, late_fine_amount, transport_fee,
       payment_date, payment_method, receipt_number, 
       transaction_id, remarks, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    await new Promise((resolve, reject) => {
      db.query(insertSql, [
        payment_id, 
        student_id, 
        class_id || null, 
        section_id || null, 
        session_id || null, 
        school_id || null,
        month || null, 
        year,
        paidAmount,
        discount,
        finalAdvance,
        lateFine,
        transportFee,
        payment_date || currentDateTime.split(' ')[0], 
        payment_method,
        finalReceiptNumber, 
        transaction_id || null, 
        remarks || null,
        status, 
        currentDateTime, 
        created_by || 'admin'
      ], (err) => {
        if (err) {
          console.error('❌ Insert error:', err);
          reject(err);
        } else {
          console.log('✅ Payment inserted');
          resolve();
        }
      });
    });

    // ✅ UPDATE OR INSERT INTO fee_due
    const checkDueSql = `
      SELECT id FROM fee_due 
      WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? AND month = ?
    `;

    const existingDue = await new Promise((resolve, reject) => {
      db.query(checkDueSql, [student_id, class_id, section_id, session_id, month], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });

    if (existingDue) {
      await new Promise((resolve, reject) => {
        db.query(
          `UPDATE fee_due 
           SET total_fee = ?, paid_fee = ?, due_fee = ?, status = ?,
               discount_applied = ?, advance_applied = ?, late_fine_applied = ?,
               transport_fee_applied = ?,
               updated_at = ?, updated_by = ?
           WHERE id = ?`,
          [
            totalFee, 
            totalPaidSoFar, 
            finalDue, 
            status,
            totalDiscountSoFar,
            finalAdvance,
            totalLateFineSoFar,
            transportFee, 
            currentDateTime, 
            created_by || 'admin', 
            existingDue.id
          ],
          (err) => {
            if (err) {
              console.error('❌ Update fee_due error:', err);
              reject(err);
            } else {
              console.log('✅ fee_due updated');
              resolve();
            }
          }
        );
      });
    } else {
      const due_id = `DUE${Date.now()}`;
      await new Promise((resolve, reject) => {
        db.query(
          `INSERT INTO fee_due 
          (due_id, student_id, class_id, section_id, session_id, month, year, school_id,
           total_fee, paid_fee, due_fee, status, 
           discount_applied, advance_applied, late_fine_applied, transport_fee_applied,
           created_at, created_by) 
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            due_id, 
            student_id, 
            class_id, 
            section_id, 
            session_id, 
            month || null, 
            year,
            school_id || null,
            totalFee, 
            totalPaidSoFar, 
            finalDue, 
            status,
            totalDiscountSoFar,
            finalAdvance,
            totalLateFineSoFar,
            transportFee, // ✅ NEW: transport_fee_applied
            currentDateTime, 
            created_by || 'admin'
          ],
          (err) => {
            if (err) {
              console.error('❌ Insert fee_due error:', err);
              reject(err);
            } else {
              console.log('✅ fee_due inserted');
              resolve();
            }
          }
        );
      });
    }

    res.json({ 
      success: true, 
      message: 'Payment recorded successfully', 
      data: { 
        receipt_number: finalReceiptNumber,
        payment_id: payment_id,
        total_fee: totalFee,
        transport_fee: transportFee,
        total_paid: totalPaidSoFar,
        final_due: finalDue,
        final_advance: finalAdvance,
        discount: totalDiscountSoFar,
        late_fine: totalLateFineSoFar,
        payment_status: status
      }
    });

  } catch (error) {
    console.error('❌ Error saving payment:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to record payment',
      error: error.message 
    });
  }
});



// =============================================
// MASTER TRANSPORT FEE API - WITH AMOUNT
// =============================================

// Generate Transport Fee ID
const generateTransportFeeId = async (db, school_id) => {
  return new Promise((resolve, reject) => {
    const sql = `
      SELECT transport_fee_id FROM transport_fee_master 
      WHERE school_id = ? 
      ORDER BY id DESC LIMIT 1
    `;
    
    db.query(sql, [school_id], (err, result) => {
      if (err) return reject(err);
      let newId = 'TF0001';
      if (result.length > 0 && result[0].transport_fee_id) {
        const match = result[0].transport_fee_id.match(/\d+/);
        if (match) newId = `TF${(parseInt(match[0]) + 1).toString().padStart(4, '0')}`;
      }
      resolve(newId);
    });
  });
};

// =============================================
// 1. GET ALL TRANSPORT FEES - SCHOOL WISE
// =============================================
app.get('/erp/transport-fees', (req, res) => {
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      id,
      school_id,
      transport_fee_id,
      transport_fee_name,
      distance_range,
      amount,
      status,
      created_at,
      updated_at,
      created_by,
      updated_by
    FROM transport_fee_master 
    WHERE school_id = ? 
    ORDER BY id DESC
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('Error fetching transport fees:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching transport fees',
        error: err.message
      });
    }
    res.json({ success: true, data: result });
  });
});

// =============================================
// 2. GET SINGLE TRANSPORT FEE
// =============================================
app.get('/erp/transport-fees/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      id,
      school_id,
      transport_fee_id,
      transport_fee_name,
      distance_range,
      amount,
      status,
      created_at,
      updated_at,
      created_by,
      updated_by
    FROM transport_fee_master 
    WHERE id = ? AND school_id = ?
  `;
  
  db.query(sql, [id, school_id], (err, result) => {
    if (err) {
      console.error('Error fetching transport fee:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching transport fee',
        error: err.message
      });
    }
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Transport fee not found'
      });
    }
    res.json({ success: true, data: result[0] });
  });
});

// =============================================
// 3. CREATE TRANSPORT FEE - SCHOOL WISE
// =============================================
app.post('/erp/transport-fees', async (req, res) => {
  console.log('📥 POST Request Body:', req.body);
  
  const {
    school_id,
    transport_fee_name,
    distance_range,
    amount,
    status,
    created_by
  } = req.body;
  
  // ✅ Validation
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!transport_fee_name || !transport_fee_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Transport fee name is required'
    });
  }
  
  if (!distance_range || !distance_range.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Distance range is required'
    });
  }
  
  if (!amount || amount.trim() === '' || parseFloat(amount) <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Valid amount is required'
    });
  }
  
  try {
    const transport_fee_id = await generateTransportFeeId(db, school_id);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO transport_fee_master 
      (school_id, transport_fee_id, transport_fee_name, distance_range, amount, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      school_id,
      transport_fee_id,
      transport_fee_name.trim(),
      distance_range.trim(),
      amount.trim(),
      status || 'Active',
      currentDateTime,
      created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({
          success: false,
          message: 'Failed to create transport fee',
          error: err.message
        });
      }
      
      res.json({
        success: true,
        message: 'Transport fee added successfully',
        data: {
          id: result.insertId,
          transport_fee_id: transport_fee_id,
          transport_fee_name: transport_fee_name,
          distance_range: distance_range,
          amount: amount
        }
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// =============================================
// 4. UPDATE TRANSPORT FEE - SCHOOL WISE
// =============================================
app.put('/erp/transport-fees/:id', (req, res) => {
  const { id } = req.params;
  console.log('🔵 PUT Request - ID:', id);
  console.log('📥 PUT Request Body:', req.body);
  
  const {
    school_id,
    transport_fee_name,
    distance_range,
    amount,
    status,
    updated_by
  } = req.body;
  
  // ✅ Validation
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  if (!transport_fee_name || !transport_fee_name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Transport fee name is required'
    });
  }
  
  if (!distance_range || !distance_range.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Distance range is required'
    });
  }
  
  if (!amount || amount.trim() === '' || parseFloat(amount) <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Valid amount is required'
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE transport_fee_master 
    SET 
      transport_fee_name = ?,
      distance_range = ?,
      amount = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ? AND school_id = ?
  `;
  
  db.query(sql, [
    transport_fee_name.trim(),
    distance_range.trim(),
    amount.trim(),
    status || 'Active',
    updated_by || 'admin',
    currentDateTime,
    id,
    school_id
  ], (err, result) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to update transport fee',
        error: err.message
      });
    }
    
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Transport fee not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Transport fee updated successfully'
    });
  });
});

// =============================================
// 5. DELETE TRANSPORT FEE - SCHOOL WISE
// =============================================
// =============================================
// 5. DELETE TRANSPORT FEE - SCHOOL WISE (FIXED)
// =============================================
app.delete('/erp/transport-fees/:id', (req, res) => {
  const { id } = req.params;
  const { school_id } = req.query;
  
  console.log('🗑️ Deleting transport fee:', { id, school_id });
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  // ✅ Check if transport fee exists and belongs to this school
  const checkSql = "SELECT id FROM transport_fee_master WHERE id = ? AND school_id = ?";
  db.query(checkSql, [id, school_id], (err, checkResult) => {
    if (err) {
      console.error('❌ Check error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error checking transport fee',
        error: err.message
      });
    }
    
    if (checkResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Transport fee not found for this school'
      });
    }
    
    // ✅ Check if transport fee is used in student_details
    const checkUsageSql = "SELECT COUNT(*) as count FROM student_details WHERE distance_range = (SELECT distance_range FROM transport_fee_master WHERE id = ?) AND school_id = ?";
    db.query(checkUsageSql, [id, school_id], (err, usageResult) => {
      if (err) {
        console.error('❌ Usage check error:', err);
        // Allow deletion even if check fails
      }
      
      // If used by students, show warning but still allow delete (optional)
      if (usageResult && usageResult[0] && usageResult[0].count > 0) {
        console.log(`⚠️ Warning: This transport fee is used by ${usageResult[0].count} student(s)`);
        // Uncomment below to block deletion
        // return res.status(400).json({
        //   success: false,
        //   message: `Cannot delete: This transport fee is used by ${usageResult[0].count} student(s)`
        // });
      }
      
      // ✅ DELETE from transport_fee_master
      const deleteSql = "DELETE FROM transport_fee_master WHERE id = ? AND school_id = ?";
      db.query(deleteSql, [id, school_id], (err, result) => {
        if (err) {
          console.error('❌ Delete error:', err);
          return res.status(500).json({
            success: false,
            message: 'Failed to delete transport fee',
            error: err.message
          });
        }
        
        if (result.affectedRows === 0) {
          return res.status(404).json({
            success: false,
            message: 'Transport fee not found'
          });
        }
        
        console.log('✅ Transport fee deleted successfully, ID:', id);
        res.json({
          success: true,
          message: 'Transport fee deleted successfully'
        });
      });
    });
  });
});

// =============================================
// 6. GET TRANSPORT FEE SUMMARY
// =============================================
app.get('/erp/transport-fees-summary', (req, res) => {
  const { school_id } = req.query;
  
  if (!school_id) {
    return res.status(400).json({
      success: false,
      message: 'School ID is required'
    });
  }
  
  const sql = `
    SELECT 
      COUNT(*) as total_fees,
      SUM(CAST(amount AS DECIMAL(10,2))) as total_amount,
      SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_fees,
      SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) as inactive_fees
    FROM transport_fee_master
    WHERE school_id = ?
  `;
  
  db.query(sql, [school_id], (err, result) => {
    if (err) {
      console.error('Error fetching summary:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching summary',
        error: err.message
      });
    }
    res.json({
      success: true,
      data: result[0] || { 
        total_fees: 0, 
        total_amount: 0,
        active_fees: 0, 
        inactive_fees: 0 
      }
    });
  });
});

console.log('✅ Transport Fee Master APIs with Amount loaded successfully');






app.listen(PORT,  (req, res) => {
  console.log(`Server is listening on port ${PORT}`);
});  

//WOKING
