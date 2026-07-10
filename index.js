const express = require('express');
const mysql = require('mysql');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const PORT = 3009;
const app = express();

app.use(express.json());

app.use(express.urlencoded({ extended: true }));
app.use(cors());
app.use('/uploads', express.static('uploads'));

// MySQL Connection
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'maniaedu_erp'
});

db.connect(function (err) {
  if (err) {
    console.error('❌ Database connection failed:', err);
    return;
  }
  console.log('✅ MySQL Connected');
});

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    // Save to temp folder first
    const tempPath = path.join(__dirname, 'uploads', 'temp');
    if (!fs.existsSync(tempPath)) {
      fs.mkdirSync(tempPath, { recursive: true });
    }
    cb(null, tempPath);
  },
  filename: function (req, file, cb) {
    const timestamp = Date.now();
    const ext = path.extname(file.originalname);
    // Use original filename to avoid issues
    const uniqueName = `${timestamp}_${file.originalname}`;
    cb(null, uniqueName);
  }
});


const upload = multer({ 
  storage: storage, 
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf', 'image/gif'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPEG, PNG, PDF, GIF are allowed.'));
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



// =========================
// STUDENT REGISTRATION ID FUNCTIONS
// =========================
const generateStudentId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT student_id FROM student_registration ORDER BY id DESC LIMIT 1";
    db.query(sql, function (err, result) {
      if (err) return reject(err);
      
      let newId = 'STU00001';
      if (result.length > 0 && result[0].student_id) {
        const lastId = result[0].student_id;
        const numMatch = lastId.match(/\d+/);
        if (numMatch) {
          const lastNum = parseInt(numMatch[0]);
          const nextNum = lastNum + 1;
          newId = `STU${nextNum.toString().padStart(5, '0')}`;
        }
      }
      resolve(newId);
    });
  });
};

const generateRegistrationId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT registration_id FROM student_registration ORDER BY id DESC LIMIT 1";
    db.query(sql, function (err, result) {
      if (err) return reject(err);
      
      let newId = 'REG00001';
      if (result.length > 0 && result[0].registration_id) {
        const lastId = result[0].registration_id;
        const numMatch = lastId.match(/\d+/);
        if (numMatch) {
          const lastNum = parseInt(numMatch[0]);
          const nextNum = lastNum + 1;
          newId = `REG${nextNum.toString().padStart(5, '0')}`;
        }
      }
      resolve(newId);
    });
  });
};

const generateAdmissionNo = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT admission_No FROM student_registration ORDER BY id DESC LIMIT 1";
    db.query(sql, function (err, result) {
      if (err) return reject(err);
      
      let newId = 'ADM00001';
      if (result.length > 0 && result[0].admission_No) {
        const lastId = result[0].admission_No;
        const numMatch = lastId.match(/\d+/);
        if (numMatch) {
          const lastNum = parseInt(numMatch[0]);
          const nextNum = lastNum + 1;
          newId = `ADM${nextNum.toString().padStart(5, '0')}`;
        }
      }
      resolve(newId);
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
    const galleryDir = path.join(__dirname, 'uploads', 'gallery');
    if (!fs.existsSync(galleryDir)) {
      fs.mkdirSync(galleryDir, { recursive: true });
    }
    cb(null, galleryDir);
  },
  filename: function (req, file, cb) {
    const timestamp = Date.now();
    const ext = path.extname(file.originalname);
    cb(null, `gallery_${timestamp}${ext}`);
  }
});

const galleryUpload = multer({
  storage: galleryStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/gif', 'image/webp', 'video/mp4'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only images and MP4 videos are allowed'));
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

// 1. GET ALL GALLERY ITEMS
app.get('/api/gallery', (req, res) => {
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
app.get('/api/gallery/:gallery_id', (req, res) => {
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
app.post('/api/gallery', galleryUpload.single('media'), async (req, res) => {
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
app.put('/api/gallery/:gallery_id', galleryUpload.single('media'), (req, res) => {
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
app.delete('/api/gallery/:gallery_id', (req, res) => {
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
app.get('/api/gallery/stats', (req, res) => {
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
app.get('/api/gallery/featured', (req, res) => {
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
app.get('/api/gallery/recent', (req, res) => {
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

// GET generated IDs for student (WITHOUT folder creation)
app.get('/generate-ids', async function (req, res) {
  try {
    // Get next student ID
    let student_id = 'STU00001';
    const studentSql = "SELECT student_id FROM student_registration ORDER BY id DESC LIMIT 1";
    const studentResult = await new Promise((resolve, reject) => {
      db.query(studentSql, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    if (studentResult.length > 0 && studentResult[0].student_id) {
      const lastId = studentResult[0].student_id;
      const numMatch = lastId.match(/\d+/);
      if (numMatch) {
        const lastNum = parseInt(numMatch[0]);
        const nextNum = lastNum + 1;
        student_id = `STU${nextNum.toString().padStart(5, '0')}`;
      }
    }
    
    // Get next registration ID
    let registration_id = 'REG00001';
    const regSql = "SELECT registration_id FROM student_registration ORDER BY id DESC LIMIT 1";
    const regResult = await new Promise((resolve, reject) => {
      db.query(regSql, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    if (regResult.length > 0 && regResult[0].registration_id) {
      const lastId = regResult[0].registration_id;
      const numMatch = lastId.match(/\d+/);
      if (numMatch) {
        const lastNum = parseInt(numMatch[0]);
        const nextNum = lastNum + 1;
        registration_id = `REG${nextNum.toString().padStart(5, '0')}`;
      }
    }
    
    // Get next admission number
    let admission_no = 'ADM00001';
    const admSql = "SELECT admission_No FROM student_registration ORDER BY id DESC LIMIT 1";
    const admResult = await new Promise((resolve, reject) => {
      db.query(admSql, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    if (admResult.length > 0 && admResult[0].admission_No) {
      const lastId = admResult[0].admission_No;
      const numMatch = lastId.match(/\d+/);
      if (numMatch) {
        const lastNum = parseInt(numMatch[0]);
        const nextNum = lastNum + 1;
        admission_no = `ADM${nextNum.toString().padStart(5, '0')}`;
      }
    }
    
    // ❌ REMOVED folder creation code
    
    res.json({
      success: true,
      data: { 
        student_id, 
        registration_id, 
        admission_no,
        folder_created: false
      }
    });
  } catch (error) {
    console.error('Error generating IDs:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating IDs',
      error: error
    });
  }
});

// =========================
// STUDENT REGISTRATION API (With IDs for route, transport_type, hostel, previous_class)
// =========================
// POST - Create new student (Complete data - Separated for both tables)
// POST - Create new student (Save to BOTH tables)
app.post('/students', upload.single('avatar'), async function (req, res) {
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

// GET all students with complete data (for list and edit both)
app.get('/students', function (req, res) {
  const sql = `
    SELECT 
      sr.*,
      sd.class_id,
      sd.section_id,
      sd.session_id,
      sd.class_roll_number,
      sd.student_image_url,
      cm.class_name,
      sm.section_name,
      g.gender as gender_name,
      bg.bloodgroup_name as blood_group_name 
    FROM student_registration sr
    LEFT JOIN student_details sd ON sr.student_id = sd.student_id
    LEFT JOIN class_master cm ON sd.class_id = cm.class_id
    LEFT JOIN section_master sm ON sd.section_id = sm.section_id
    LEFT JOIN master_genders g ON sr.gender_id = g.gender_id
    LEFT JOIN master_blood_groups bg ON sr.bloodgroup_id = bg.bloodgroup_id
    ORDER BY sr.id DESC
  `;
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching students:', err);
      return res.status(500).json({ success: false, message: 'Error fetching students', error: err });
    }
    res.json({ success: true, data: result });
  });
});

// DELETE - Delete student from both tables

// =========================
// =========================
// COMPLETE STUDENT REGISTRATION WITH DOCUMENTS
// =========================
app.post('/students-with-documents', upload.any(), async function (req, res) {
  const data = JSON.parse(req.body.student_data);
  const files = req.files;
  const currentDateTime = getCurrentDateTime();
  
  try {
    // Generate IDs
    const student_id = await generateStudentId(db);
    const registration_id = await generateRegistrationId(db);
    const admission_no = await generateAdmissionNo(db);
    
    // Create student folder
    const studentFolder = path.join(__dirname, 'uploads', 'students', student_id);
    if (!fs.existsSync(studentFolder)) {
      fs.mkdirSync(studentFolder, { recursive: true });
    }
    
    // Process profile image
    let imagePath = null;
    let profileImageFile = files ? files.find(f => f.fieldname === 'avatar') : null;
    
    if (profileImageFile) {
      const ext = path.extname(profileImageFile.originalname);
      const profileImageName = `profile_${student_id}${ext}`;
      const targetPath = path.join(studentFolder, profileImageName);
      
      if (profileImageFile.path && fs.existsSync(profileImageFile.path)) {
        fs.renameSync(profileImageFile.path, targetPath);
        imagePath = `/uploads/students/${student_id}/${profileImageName}`;
      }
    }
    
    // ========== INSERT INTO student_registration ==========
    const registrationData = {
      school_id: data.school_id || 1,
      registration_id: registration_id,
      student_id: student_id,
      student_name: data.student_name,
      email: data.email || null,
      religion_id: data.religion_id || null,
      category_id: data.category_id || null,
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
      father_name: data.father_name,
      mother_name: data.mother_name || '',
      guardian_name: data.guardian_name || '',
      guardian_phone: data.guardian_phone || '',
      admission_No: admission_no,
      joining_date: data.joining_date || new Date().toISOString().split('T')[0],
      previous_class_id: data.previous_class_id || '',
      previous_year_id: data.previous_year_id || '',
      status: data.status || 'Active',
      created_by: data.created_by || '1',
      created_at: currentDateTime,
      studimg_url: imagePath
    };
    
    Object.keys(registrationData).forEach(key => {
      if (registrationData[key] === undefined) delete registrationData[key];
    });
    
    await new Promise((resolve, reject) => {
      db.query("INSERT INTO student_registration SET ?", registrationData, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    // ========== INSERT INTO student_details ==========
    const feeDetailsJSON = data.fee_details || null;
    const detailsData = {
      school_id: data.school_id || 1,
      student_id: student_id,
      class_id: data.class_id || null,
      section_id: data.section_id || '',
      session_id: data.session_id || '',
      class_roll_number: data.class_roll_number || '',
      student_image_url: imagePath,
      hostel_required: data.hostel_required === 'Yes' ? 'Yes' : 'No',
      transport_required: data.transport_required === 'Yes' ? 'Yes' : 'No',
      transport_type_id: data.transport_type_id || '',
      route_id: data.route_id || '',
      bus_no: data.bus_no || '',
      hostel_id: data.hostel_id || '',
      fee_plan_id: data.fee_plan_id || null,
      course_id: data.course_id || null,
      passing_year_id: data.passing_year_id || null,
      grade_id: data.grade_id || null,
      fee_details: typeof feeDetailsJSON === 'string' ? feeDetailsJSON : JSON.stringify(feeDetailsJSON),
      status: data.status || 'Active',
      created_at: currentDateTime,
      created_by: data.created_by || '1'
    };
    
    Object.keys(detailsData).forEach(key => {
      if (detailsData[key] === undefined) delete detailsData[key];
    });
    
    await new Promise((resolve, reject) => {
      db.query("INSERT INTO student_details SET ?", detailsData, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    // ========== INSERT DOCUMENTS ==========
    const documentFiles = files ? files.filter(f => f.fieldname !== 'avatar') : [];
    
    if (documentFiles.length > 0) {
      console.log(`Saving ${documentFiles.length} documents for student ${student_id}`);
      
      for (let i = 0; i < documentFiles.length; i++) {
        const file = documentFiles[i];
        
        // Get document_type_id from request body
        let document_type_id = 'DT0011';
        for (const key in req.body) {
          if (key.startsWith('document_type_id_') && req.body[key]) {
            document_type_id = req.body[key];
            break;
          }
        }
        
        // Get document_type_name
        let document_type_name = file.originalname;
        for (const key in req.body) {
          if (key.startsWith('document_type_name_') && req.body[key]) {
            document_type_name = req.body[key];
            break;
          }
        }
        
        // Generate document ID and filename
        const document_id = await generateMasterId(db, 'student_documents', 'DOC', 'document_id');
        const ext = path.extname(file.originalname);
        const timestamp = Date.now();
        const documentFileName = `doc_${student_id}_${timestamp}${ext}`;
        const targetPath = path.join(studentFolder, documentFileName);
        
        if (file.path && fs.existsSync(file.path)) {
          fs.renameSync(file.path, targetPath);
          console.log(`Document saved: ${documentFileName}`);
        }
        
        const documentUrl = `/uploads/students/${student_id}/${documentFileName}`;
        
        const docData = {
          document_id: document_id,
          student_id: student_id,
          document_type_id: document_type_id,
          document_name_url: documentUrl,
          status: 'Active',
          created_at: currentDateTime,
          created_by: data.created_by || '1'
        };
        
        await new Promise((resolve, reject) => {
          db.query("INSERT INTO student_documents SET ?", docData, (err, result) => {
            if (err) {
              console.error('Document insert error:', err);
              reject(err);
            } else {
              console.log(`Document inserted with ID: ${result.insertId}`);
              resolve(result);
            }
          });
        });
      }
    }
    
    res.json({
      success: true,
      message: 'Student registered successfully',
      data: {
        student_id: student_id,
        registration_id: registration_id,
        admission_no: admission_no,
        profile_image: imagePath
      }
    });
    
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({
      success: false,
      message: 'Registration failed',
      error: error.message
    });
  }
});
// DOCUMENT TYPE MASTER API
// =========================

// GET all document types
app.get('/document-types', function (req, res) {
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
app.get('/document-types/:id', function (req, res) {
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
app.post('/document-types', async function (req, res) {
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
app.put('/document-types/:id', function (req, res) {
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
app.delete('/document-types/:id', function (req, res) {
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


// GET STUDENT COMPLETE DETAILS WITH JOINS
// =========================
app.get('/student-complete-details/:student_id', async function (req, res) {
  const student_id = req.params.student_id;
  
  try {
    const sql = `
      SELECT 
        sr.*,
        sr.email,
        sr.religion_id,
        sr.category_id,
        sd.fee_plan_id,
        sd.course_id,
        sd.passing_year_id,
        sd.grade_id,
        sd.class_id,
        sd.section_id,
        sd.session_id,
        sd.class_roll_number,
        sd.hostel_required,
        sd.transport_required,
        sd.hostel_id,
        sd.hostel_room_no,
        sd.route_id,
        sd.transport_type_id,
        sd.bus_no,
        sd.fee_details,
        sd.student_image_url,
        sd.state_id,
        sd.district_id,
        cm.class_name,
        sm.section_name,
        sess.session_name,
        g.gender as gender_name,
        bg.bloodgroup_name,
        r.religions as religion_name,
        c.categories as category_name,
        crs.courses_name as course_name,
        gr.grade as grade_name,
        py.paasing_year as passing_year,
        pc.previous_class_name,
        pyn.previous_year_name,
        h.hostel_name,
        tt.transport_type,
        tr.route_name,
        fp.fee_name as fee_plan_name,
        st.state_name,
        dist.district_name
      FROM student_registration sr
      LEFT JOIN student_details sd ON sr.student_id = sd.student_id
      LEFT JOIN class_master cm ON sd.class_id = cm.class_id
      LEFT JOIN section_master sm ON sd.section_id = sm.section_id
      LEFT JOIN master_session sess ON sd.session_id = sess.session_id
      LEFT JOIN master_genders g ON sr.gender_id = g.gender_id
      LEFT JOIN master_blood_groups bg ON sr.bloodgroup_id = bg.bloodgroup_id
      LEFT JOIN master_religions r ON sr.religion_id = r.religion_id
      LEFT JOIN master_categories c ON sr.category_id = c.category_id
      LEFT JOIN master_courses crs ON sd.course_id = crs.course_id
      LEFT JOIN grade_master gr ON sd.grade_id = gr.grade_id
      LEFT JOIN passing_year py ON sd.passing_year_id = py.passing_year_id
      LEFT JOIN previous_class pc ON sr.previous_class_id = pc.previous_class_id
      LEFT JOIN master_previous_years pyn ON sr.previous_year_id = pyn.previous_year_id
      LEFT JOIN master_hostels h ON sd.hostel_id = h.hostel_id
      LEFT JOIN master_transport_type tt ON sd.transport_type_id = tt.transport_type_id
      LEFT JOIN master_transport_route tr ON sd.route_id = tr.route_id
      LEFT JOIN master_fee_plans fp ON sd.fee_plan_id = fp.fee_plan_id
      LEFT JOIN master_state st ON sd.state_id = st.state_id
      LEFT JOIN master_district dist ON sd.district_id = dist.district_id
      WHERE sr.student_id = ?
    `;
    
    const result = await new Promise((resolve, reject) => {
      db.query(sql, [student_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    const docSql = `SELECT * FROM student_documents WHERE student_id = ? ORDER BY id DESC`;
    const documents = await new Promise((resolve, reject) => {
      db.query(docSql, [student_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    res.json({
      success: true,
      data: result[0] || null,
      documents: documents
    });
    
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching student details',
      error: error.message
    });
  }
});


// =========================
// UPDATE STUDENT COMPLETE DETAILS (PUT)
// =========================
app.put('/students/:student_id', upload.any(), async function (req, res) {
  const student_id = req.params.student_id;
  let data;
  
  console.log('PUT Request received for student:', student_id);
  
  if (req.body.student_data) {
    data = JSON.parse(req.body.student_data);
  } else {
    data = req.body;
  }
  
  const files = req.files;
  const currentDateTime = getCurrentDateTime();
  
  try {
    const checkSql = "SELECT * FROM student_registration WHERE student_id = ?";
    const checkResult = await new Promise((resolve, reject) => {
      db.query(checkSql, [student_id], (err, result) => {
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
    
    let imagePath = checkResult[0].studimg_url;
    let profileImageFile = files ? files.find(f => f.fieldname === 'avatar') : null;
    
    if (profileImageFile) {
      const studentFolder = path.join(__dirname, 'uploads', 'students', student_id);
      if (!fs.existsSync(studentFolder)) {
        fs.mkdirSync(studentFolder, { recursive: true });
      }
      const ext = path.extname(profileImageFile.originalname);
      const profileImageName = `profile_${student_id}${ext}`;
      const targetPath = path.join(studentFolder, profileImageName);
      
      if (profileImageFile.path && fs.existsSync(profileImageFile.path)) {
        fs.renameSync(profileImageFile.path, targetPath);
        imagePath = `/uploads/students/${student_id}/${profileImageName}`;
        console.log('Profile image updated:', imagePath);
      }
    }
    
    // UPDATE student_registration
    const registrationData = {
      student_name: data.student_name,
      email: data.email || null,
      religion_id: data.religion_id || null,
      category_id: data.category_id || null,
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
      father_name: data.father_name,
      mother_name: data.mother_name || '',
      guardian_name: data.guardian_name || '',
      guardian_phone: data.guardian_phone || '',
      joining_date: data.joining_date || new Date().toISOString().split('T')[0],
      previous_class_id: data.previous_class_id || '',
      previous_year_id: data.previous_year_id || '',
      status: data.status || 'Active',
      updated_by: data.updated_by || 'admin',
      updated_at: currentDateTime,
      studimg_url: imagePath
    };
    
    Object.keys(registrationData).forEach(key => {
      if (registrationData[key] === undefined) delete registrationData[key];
    });
    
    await new Promise((resolve, reject) => {
      db.query("UPDATE student_registration SET ? WHERE student_id = ?", [registrationData, student_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    // UPDATE student_details - UPDATED WITH STATE AND DISTRICT
    const feeDetailsJSON = data.fee_details || null;
    const detailsData = {
      class_id: data.class_id || null,
      section_id: data.section_id || '',
      session_id: data.session_id || '',
      class_roll_number: data.class_roll_number || '',
      student_image_url: imagePath,
      hostel_required: data.hostel_required === 'Yes' ? 'Yes' : 'No',
      transport_required: data.transport_required === 'Yes' ? 'Yes' : 'No',
      transport_type_id: data.transport_type_id || '',
      route_id: data.route_id || '',
      bus_no: data.bus_no || '',
      hostel_id: data.hostel_id || '',
      fee_plan_id: data.fee_plan_id || null,
      course_id: data.course_id || null,
      passing_year_id: data.passing_year_id || null,
      grade_id: data.grade_id || null,
      fee_details: typeof feeDetailsJSON === 'string' ? feeDetailsJSON : JSON.stringify(feeDetailsJSON),
      state_id: data.state_id || null,
      district_id: data.district_id || null,
      status: data.status || 'Active',
      updated_by: data.updated_by || 'admin',
      updated_at: currentDateTime
    };
    
    Object.keys(detailsData).forEach(key => {
      if (detailsData[key] === undefined) delete detailsData[key];
    });
    
    const checkDetailsSql = "SELECT * FROM student_details WHERE student_id = ?";
    const detailsExist = await new Promise((resolve, reject) => {
      db.query(checkDetailsSql, [student_id], (err, result) => {
        if (err) reject(err);
        else resolve(result.length > 0);
      });
    });
    
    if (detailsExist) {
      await new Promise((resolve, reject) => {
        db.query("UPDATE student_details SET ? WHERE student_id = ?", [detailsData, student_id], (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
      console.log('student_details updated successfully');
    } else {
      detailsData.student_id = student_id;
      detailsData.created_at = currentDateTime;
      detailsData.created_by = data.created_by || 'admin';
      await new Promise((resolve, reject) => {
        db.query("INSERT INTO student_details SET ?", [detailsData], (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
      console.log('student_details created successfully');
    }
    
    // Handle Documents
    const documentFiles = files ? files.filter(f => f.fieldname !== 'avatar') : [];
    
    if (documentFiles.length > 0) {
      console.log(`Processing ${documentFiles.length} new documents...`);
      
      for (let i = 0; i < documentFiles.length; i++) {
        const file = documentFiles[i];
        
        let document_type_id = 'DT0011';
        for (const key in req.body) {
          if (key.startsWith('document_type_id_') && req.body[key]) {
            document_type_id = req.body[key];
            break;
          }
        }
        
        const studentFolder = path.join(__dirname, 'uploads', 'students', student_id);
        if (!fs.existsSync(studentFolder)) {
          fs.mkdirSync(studentFolder, { recursive: true });
        }
        
        const docNumber = await getNextDocumentNumber(db, student_id);
        const ext = path.extname(file.originalname);
        const documentFileName = `doc_${student_id}_${docNumber}${ext}`;
        const targetPath = path.join(studentFolder, documentFileName);
        
        if (file.path && fs.existsSync(file.path)) {
          fs.renameSync(file.path, targetPath);
          console.log(`Document saved: ${documentFileName}`);
        }
        
        const documentUrl = `/uploads/students/${student_id}/${documentFileName}`;
        const document_id = await generateMasterId(db, 'student_documents', 'DOC', 'document_id');
        
        const docData = {
          document_id: document_id,
          student_id: student_id,
          document_type_id: document_type_id,
          document_name_url: documentUrl,
          status: 'Active',
          created_at: currentDateTime,
          created_by: data.created_by || 'admin'
        };
        
        await new Promise((resolve, reject) => {
          db.query("INSERT INTO student_documents SET ?", docData, (err, result) => {
            if (err) {
              console.error('Document insert error:', err);
              reject(err);
            } else {
              console.log(`Document inserted with ID: ${result.insertId}`);
              resolve(result);
            }
          });
        });
      }
    }
    
    res.json({
      success: true,
      message: 'Student updated successfully',
      data: { student_id: student_id }
    });
    
  } catch (error) {
    console.error('Error updating student:', error);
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
app.get('/districts-by-state/:state_id', (req, res) => {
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
app.delete('/students/:student_id', async function (req, res) {
  const student_id = req.params.student_id;
  
  try {
    // Check if student exists
    const checkSql = "SELECT * FROM student_registration WHERE student_id = ?";
    const checkResult = await new Promise((resolve, reject) => {
      db.query(checkSql, [student_id], (err, result) => {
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
    
    // Delete student folder and files
    const studentFolder = path.join(__dirname, 'uploads', 'students', student_id);
    if (fs.existsSync(studentFolder)) {
      fs.rmSync(studentFolder, { recursive: true, force: true });
      console.log('Deleted folder:', studentFolder);
    }
    
    // Delete from student_documents
    await new Promise((resolve, reject) => {
      db.query("DELETE FROM student_documents WHERE student_id = ?", [student_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    // Delete from student_details
    await new Promise((resolve, reject) => {
      db.query("DELETE FROM student_details WHERE student_id = ?", [student_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    // Delete from student_registration
    await new Promise((resolve, reject) => {
      db.query("DELETE FROM student_registration WHERE student_id = ?", [student_id], (err, result) => {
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


// DELETE student document
app.delete('/student-documents/:doc_id', async function (req, res) {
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

// =========================
// GET STUDENTS FOR PROMOTION
// =========================
app.get('/promotion/students', async function (req, res) {
  const { class_id, section_id } = req.query;
  
  let sql = `
    SELECT 
      sr.student_id,
      sr.student_name,
      sr.father_name,
      sr.mother_name,
      sr.admission_No,
      sd.class_id,
      sd.section_id,
      sd.session_id,
      sd.class_roll_number,
      sd.course_id,
      sd.passing_year_id,
      sd.grade_id,
      sd.fee_plan_id,
      cm.class_name,
      sm.section_name,
      sess.session_name,
      crs.courses_name,
      gr.grade as grade_name,
      py.paasing_year as passing_year,
      fp.fee_name as fee_plan_name
    FROM student_registration sr
    LEFT JOIN student_details sd ON sr.student_id = sd.student_id
    LEFT JOIN class_master cm ON sd.class_id = cm.class_id
    LEFT JOIN section_master sm ON sd.section_id = sm.section_id
    LEFT JOIN master_session sess ON sd.session_id = sess.session_id
    LEFT JOIN master_courses crs ON sd.course_id = crs.course_id
    LEFT JOIN grade_master gr ON sd.grade_id = gr.grade_id
    LEFT JOIN passing_year py ON sd.passing_year_id = py.passing_year_id
    LEFT JOIN master_fee_plans fp ON sd.fee_plan_id = fp.fee_plan_id
    WHERE sr.status = 'Active'
  `;
  
  const params = [];
  if (class_id) {
    sql += ` AND sd.class_id = ?`;
    params.push(class_id);
  }
  if (section_id) {
    sql += ` AND sd.section_id = ?`;
    params.push(section_id);
  }
  
  sql += ` ORDER BY sr.student_name`;
  
  db.query(sql, params, function(err, result) {
    if (err) {
      console.error('Error fetching promotion students:', err);
      return res.status(500).json({ success: false, message: 'Error fetching students', error: err });
    }
    res.json({ success: true, data: result });
  });
});

// =========================
// PROMOTE STUDENTS
// =========================
// PROMOTE STUDENTS (UPDATE student_details AND LOG)
// =========================
app.post('/promotion/promote', async function (req, res) {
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

app.get('/get-next-roll-number', (req, res) => {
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
app.get('/check-roll-number-exists', (req, res) => {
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
app.post('/validate-promotion-roll-numbers', (req, res) => {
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
app.get('/promotion-history-data', (req, res) => {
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
      sr.student_name
    FROM student_details_log l
    LEFT JOIN student_registration sr ON l.student_id = sr.student_id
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
app.get('/genders', function (req, res) {
  const sql = "SELECT * FROM master_genders ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/genders', async function (req, res) {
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

app.put('/genders/:id', function (req, res) {
  const id = req.params.id;
  const { gender, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_genders SET gender = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [gender, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Gender updated successfully' });
  });
});

app.delete('/genders/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_genders WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Gender deleted successfully' });
  });
});

// 2. BLOOD GROUPS MASTER
app.get('/blood-groups', function (req, res) {
  const sql = "SELECT * FROM master_blood_groups ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching blood groups', error: err });
    res.json(result);
  });
});

app.post('/blood-groups', async function (req, res) {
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

app.put('/blood-groups/:id', function (req, res) {
  const id = req.params.id;
  const { bloodgroup_name, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_blood_groups SET bloodgroup_name = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [bloodgroup_name, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Blood group updated successfully' });
  });
});

app.delete('/blood-groups/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_blood_groups WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Blood group deleted successfully' });
  });
});

// 3. CLASS MASTER
app.get('/class-master', function (req, res) {
  const sql = "SELECT * FROM class_master ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json({ success: true, data: result });
  });
});

app.post('/class-master', async function (req, res) {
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

app.put('/class-master/:id', function (req, res) {
  const id = req.params.id;
  const { class_name, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE class_master SET class_name = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [class_name, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Class updated successfully' });
  });
});

app.delete('/class-master/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM class_master WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Class deleted successfully' });
  });
});

// 4. SECTIONS MASTER
app.get('/sections', function (req, res) {
  const sql = "SELECT * FROM section_master ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/sections', async function (req, res) {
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

app.put('/sections/:id', function (req, res) {
  const id = req.params.id;
  const { section_name, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE section_master SET section_name = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [section_name, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Section updated successfully' });
  });
});

app.delete('/sections/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM section_master WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Section deleted successfully' });
  });
});

// 5. SESSIONS MASTER
app.get('/session', function (req, res) {
  const sql = "SELECT * FROM master_session ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Fetch failed', error: err });
    res.json({ message: 'Data fetched successfully', data: result });
  });
});

app.post('/session', async function (req, res) {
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

app.put('/session/:id', function (req, res) {
  const id = req.params.id;
  const { session_name, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_session SET session_name = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [session_name, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Session updated successfully' });
  });
});

app.delete('/session/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_session WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Session deleted successfully' });
  });
});

app.get('/fee-plans', (req, res) => {
  const sql = "SELECT * FROM master_fee_plans WHERE status = 'Active' ORDER BY fee_name";
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching fee plans:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});


app.post('/fee-plans', async function (req, res) {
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

app.put('/fee-plans/:id', function (req, res) {
  const id = req.params.id;
  const { fee_name, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_fee_plans SET fee_name = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [fee_name, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Fee plan updated successfully' });
  });
});

app.delete('/fee-plans/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_fee_plans WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Fee plan deleted successfully' });
  });
});

// 7. RELIGIONS MASTER
app.get('/religions', function (req, res) {
  const sql = "SELECT * FROM master_religions ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/religions', async function (req, res) {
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

app.put('/religions/:id', function (req, res) {
  const id = req.params.id;
  const { religions, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_religions SET religions = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [religions, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Religion updated successfully' });
  });
});

app.delete('/religions/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_religions WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Religion deleted successfully' });
  });
});

// 8. CATEGORIES MASTER
app.get('/api/master_categories', function (req, res) {
  const sql = "SELECT * FROM master_categories ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ success: false, message: 'GET Error', error: err });
    res.json({ success: true, data: result });
  });
});

app.post('/api/master_categories', async function (req, res) {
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

app.put('/api/master_categories/:id', function (req, res) {
  const id = req.params.id;
  const { categories, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_categories SET categories = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [categories, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ success: false, message: 'PUT Error', error: err });
    res.json({ success: true, message: 'Category updated successfully' });
  });
});

app.delete('/api/master_categories/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_categories WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ success: false, message: 'DELETE Error', error: err });
    res.json({ success: true, message: 'Category deleted successfully' });
  });
});

// 9. COURSES MASTER
app.get('/courses', function (req, res) {
  const sql = "SELECT * FROM master_courses ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/courses', async function (req, res) {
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

app.put('/courses/:id', function (req, res) {
  const id = req.params.id;
  const { courses_name, duration, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_courses SET courses_name = ?, duration = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [courses_name, duration, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Course updated successfully' });
  });
});

app.delete('/courses/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_courses WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Course deleted successfully' });
  });
});

// 10. GRADES MASTER
app.get('/grades', function (req, res) {
  const sql = "SELECT * FROM grade_master ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/grades', async function (req, res) {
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

app.put('/grades/:id', function (req, res) {
  const id = req.params.id;
  const { min_marks, max_marks, grade, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE grade_master SET min_marks = ?, max_marks = ?, grade = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [min_marks, max_marks, grade, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Grade updated successfully' });
  });
});

app.delete('/grades/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM grade_master WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Grade deleted successfully' });
  });
});

// 11. PASSING YEARS MASTER
app.get('/passing-years', function (req, res) {
  const sql = "SELECT * FROM passing_year ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/passing-years', async function (req, res) {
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

app.put('/passing-years/:id', function (req, res) {
  const id = req.params.id;
  const { paasing_year, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE passing_year SET paasing_year = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [paasing_year, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Passing year updated successfully' });
  });
});

app.delete('/passing-years/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM passing_year WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Passing year deleted successfully' });
  });
});

// 12. HOSTELS MASTER
app.get('/hostels', function (req, res) {
  const sql = "SELECT * FROM master_hostels ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching hostels', error: err });
    res.json(result);
  });
});

app.post('/hostels', async function (req, res) {
  const { school_id, hostel_name, capacity, status, created_by } = req.body;
  try {
    const hostel_id = await generateMasterId(db, 'master_hostels', 'HOS', 'hostel_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO master_hostels (school_id, hostel_id, hostel_name, capacity, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    db.query(sql, [school_id, hostel_id, hostel_name, capacity, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Hostel added successfully', data: { id: result.insertId, hostel_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/hostels/:id', function (req, res) {
  const id = req.params.id;
  const { hostel_name, capacity, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_hostels SET hostel_name = ?, capacity = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [hostel_name, capacity, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Hostel updated successfully' });
  });
});

app.delete('/hostels/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_hostels WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Hostel deleted successfully' });
  });
});

// 13. TRANSPORT ROUTE MASTER (Saves route_id)
app.get('/transport-route', function (req, res) {
  const sql = "SELECT * FROM master_transport_route ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Data fetch failed', error: err });
    res.json({ message: 'Data fetched successfully', data: result });
  });
});

app.post('/transport-route', async function (req, res) {
  const { route_name, bus_no, pickup_point, monthly_fee, status, created_by } = req.body;
  try {
    const route_id = await generateMasterId(db, 'master_transport_route', 'RT', 'route_id');
    const currentDateTime = getCurrentDateTime();
    const sql = `INSERT INTO master_transport_route (route_id, route_name, bus_no, pickup_point, monthly_fee, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
    db.query(sql, [route_id, route_name, bus_no, pickup_point, monthly_fee, status || 'Active', currentDateTime, created_by || '1'], function (err, result) {
      if (err) return res.status(500).json({ message: 'Insert failed', error: err });
      res.json({ success: true, message: 'Route added successfully', data: { id: result.insertId, route_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error });
  }
});

app.put('/transport-route/:id', function (req, res) {
  const id = req.params.id;
  const { route_name, bus_no, pickup_point, monthly_fee, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_transport_route SET route_name = ?, bus_no = ?, pickup_point = ?, monthly_fee = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [route_name, bus_no, pickup_point, monthly_fee, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Route updated successfully' });
  });
});

app.delete('/transport-route/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_transport_route WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Route deleted successfully' });
  });
});

// 14. TRANSPORT TYPES MASTER (Saves transport_type_id)
app.get('/transport-types', function (req, res) {
  const sql = "SELECT * FROM master_transport_type ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) return res.status(500).json({ message: 'Error fetching data', error: err });
    res.json(result);
  });
});

app.post('/transport-types', async function (req, res) {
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

app.put('/transport-types/:id', function (req, res) {
  const id = req.params.id;
  const { transport_type, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const sql = `UPDATE master_transport_type SET transport_type = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?`;
  db.query(sql, [transport_type, status, updated_by, currentDateTime, id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Update failed', error: err });
    res.json({ success: true, message: 'Transport type updated successfully' });
  });
});

app.delete('/transport-types/:id', function (req, res) {
  const id = req.params.id;
  const sql = "DELETE FROM master_transport_type WHERE id = ?";
  db.query(sql, [id], function (err, result) {
    if (err) return res.status(500).json({ message: 'Delete failed', error: err });
    res.json({ success: true, message: 'Transport type deleted successfully' });
  });
});

// 15. FEE STRUCTURE MASTER (Saves fee_structure_id)
app.get('/fee-structure', function (req, res) {
  const sql = `
    SELECT fs.*, cm.class_name 
    FROM master_fee_structure fs
    LEFT JOIN class_master cm ON fs.class_id = cm.class_id
    ORDER BY fs.id DESC
  `;
  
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

app.get('/fee-structure/class/:class_id', function (req, res) {
  const class_id = req.params.class_id;
  const sql = "SELECT * FROM master_fee_structure WHERE class_id = ? AND status = 'Active'";
  
  db.query(sql, [class_id], function (err, result) {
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

app.post('/fee-structure', async function (req, res) {
  const {
    class_id,
    fee_name,
    fee_type,
    amount,
    description,
    status,
    created_by
  } = req.body;
  
  try {
    const fee_structure_id = await generateMasterId(db, 'master_fee_structure', 'FS', 'fee_structure_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_fee_structure
      (fee_structure_id, class_id, fee_name, fee_type, amount, description, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [fee_structure_id, class_id, fee_name, fee_type, amount, description, status || 'Active', currentDateTime, created_by || '1'],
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
          message: 'Fee structure added successfully',
          data: {
            id: result.insertId,
            fee_structure_id: fee_structure_id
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

app.put('/fee-structure/:id', function (req, res) {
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

app.delete('/fee-structure/:id', function (req, res) {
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
app.get('/previous-class', function (req, res) {
  const sql = "SELECT * FROM previous_class ORDER BY id DESC";
  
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

app.get('/previous-class/:id', function (req, res) {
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

app.post('/previous-class', async function (req, res) {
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

app.put('/previous-class/:id', function (req, res) {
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

app.delete('/previous-class/:id', function (req, res) {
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
app.get('/previous-years', function (req, res) {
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
app.get('/previous-years/:id', function (req, res) {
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
app.post('/previous-years', async function (req, res) {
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
app.put('/previous-years/:id', function (req, res) {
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
app.delete('/previous-years/:id', function (req, res) {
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
app.get('/school-types', function (req, res) {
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
app.post('/school-types', async function (req, res) {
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
app.put('/school-types/:id', function (req, res) {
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
app.delete('/school-types/:id', function (req, res) {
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
app.get('/boards', function (req, res) {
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
app.post('/boards', function (req, res) {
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
app.put('/boards/:id', function (req, res) {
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
app.delete('/boards/:id', function (req, res) {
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
app.get('/mediums', function (req, res) {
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
app.post('/mediums', async function (req, res) {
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
app.put('/mediums/:id', function (req, res) {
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
app.delete('/mediums/:id', function (req, res) {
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
app.get('/states', function (req, res) {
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
app.get('/states/:id', function (req, res) {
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
app.post('/states', function (req, res) {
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
app.put('/states/:id', function (req, res) {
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
app.delete('/states/:id', function (req, res) {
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
app.get('/districts', function (req, res) {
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
app.post('/districts', function (req, res) {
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
app.put('/districts/:id', function (req, res) {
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
app.delete('/districts/:id', function (req, res) {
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

app.get('/school-profile', function (req, res) {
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
app.post('/school-profile', upload.single('school_logo'), async function (req, res) {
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
app.get('/roles', function (req, res) {
  const sql = "SELECT * FROM role_master ORDER BY id DESC";
  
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

// POST - Create new role
app.post('/roles', async function (req, res) {
  const {
    school_id,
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
      [school_id || 1, role_id, role, status || 'Active', currentDateTime, created_by || 'admin'],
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
app.put('/roles/:id', function (req, res) {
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
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [role, status, updated_by || 'admin', currentDateTime, id],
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
app.delete('/roles/:id', function (req, res) {
  const id = req.params.id;
  
  // Check if role is being used
  const checkSql = "SELECT COUNT(*) as count FROM login WHERE role_id = ?";
  db.query(checkSql, [id], function (err, checkResult) {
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
    
    const sql = "DELETE FROM role_master WHERE id = ?";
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
app.get('/login', function (req, res) {
  const sql = "SELECT * FROM login ORDER BY id DESC";
  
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

// POST - Create new user
app.post('/login', async function (req, res) {
  const {
    school_id,
    email,
    password,
    role_id,
    status,
    created_by
  } = req.body;
  
  try {
    const login_id = await generateMasterId(db, 'login', 'LOG', 'login_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO login
      (school_id, login_id, email, password, role_id, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, login_id, email, password, role_id, status || 'Active', currentDateTime, created_by || 'admin'],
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
app.put('/login/:id', function (req, res) {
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
    params.push(password);
  }
  
  sql += ` WHERE id = ?`;
  params.push(id);
  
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
app.delete('/login/:id', function (req, res) {
  const id = req.params.id;
  
  const sql = "DELETE FROM login WHERE id = ?";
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
app.get('/staff-departments', function (req, res) {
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
app.get('/staff-departments/:id', function (req, res) {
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
app.post('/staff-departments', async function (req, res) {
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
app.put('/staff-departments/:id', function (req, res) {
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
app.delete('/staff-departments/:id', function (req, res) {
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
app.get('/staff-designations', function (req, res) {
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
app.get('/staff-designations/:id', function (req, res) {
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
app.post('/staff-designations', async function (req, res) {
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
app.put('/staff-designations/:id', function (req, res) {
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
app.delete('/staff-designations/:id', function (req, res) {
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
app.get('/staff-document-types', function (req, res) {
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
app.get('/staff-document-types/:id', function (req, res) {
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
app.post('/staff-document-types', async function (req, res) {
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
app.put('/staff-document-types/:id', function (req, res) {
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
app.delete('/staff-document-types/:id', function (req, res) {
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
// STAFF ID GENERATION
// =========================
const generateEmployeeId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT employee_id FROM staff ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'EMP00001';
      if (result.length > 0 && result[0].employee_id) {
        const match = result[0].employee_id.match(/\d+/);
        if (match) newId = `EMP${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

const generateStaffRegistrationId = async (db) => {
  return new Promise((resolve, reject) => {
    const sql = "SELECT registration_id FROM staff ORDER BY id DESC LIMIT 1";
    db.query(sql, (err, result) => {
      if (err) return reject(err);
      let newId = 'STAFFREG00001';
      if (result.length > 0 && result[0].registration_id) {
        const match = result[0].registration_id.match(/\d+/);
        if (match) newId = `STAFFREG${(parseInt(match[0]) + 1).toString().padStart(5, '0')}`;
      }
      resolve(newId);
    });
  });
};

app.get('/generate-staff-ids', async (req, res) => {
  try {
    const employee_id = await generateEmployeeId(db);
    const registration_id = await generateStaffRegistrationId(db);
    res.json({ success: true, data: { employee_id, registration_id } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =========================
// DISTRICTS BY STATE API
// =========================
app.get('/districts/by-state/:stateId', (req, res) => {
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
app.post('/login/authenticate', (req, res) => {
  const { email, password } = req.body;
  
  console.log('Login attempt:', { email, password });
  
  const sql = `
    SELECT 
      s.id,
      s.employee_id,
      s.email,
      s.first_name,
      s.last_name,
      s.role_id,
      s.access_permission,
      s.status,
      s.profile_photo,
      r.role as role_name
    FROM staff s
    LEFT JOIN role_master r ON s.role_id = r.role_id
    WHERE s.email = ? AND s.password = ? AND s.status = 'Active'
  `;
  
  db.query(sql, [email, password], (err, result) => {
    if (err) {
      console.error('Login error:', err);
      return res.status(500).json({
        success: false,
        message: 'Login failed',
        error: err.message
      });
    }
    
    console.log('Query result:', result);
    
    if (result.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }
    
    const user = result[0];
    const token = `token_${Date.now()}_${user.id}`;
    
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
    
    console.log('User role_name:', user.role_name);
    console.log('User permissions:', permissions);
    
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
app.get('/staff', (req, res) => {
  const sql = `SELECT 
      s.*,
      d.department_name,
      des.designation_name,
      st.state_name,
      dist.district_name,
      r.role as role_name
    FROM staff s 
    LEFT JOIN staff_departments_master d ON s.department_id = d.department_id
    LEFT JOIN staff_designation_master des ON s.designation_id = des.designation_id
    LEFT JOIN master_state st ON s.state_id = st.state_id
    LEFT JOIN master_district dist ON s.district_id = dist.district_id
    LEFT JOIN role_master r ON s.role_id = r.role_id
    ORDER BY s.id DESC`;
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    const safeResult = result.map(staff => {
      delete staff.password;
      return staff;
    });
    res.json({ success: true, data: safeResult });
  });
});

// =============================================
// 4. GET SINGLE STAFF (WITH SUBJECTS)
// =============================================
app.get('/staff/:id', async (req, res) => {
  const id = req.params.id;
  
  try {
    const staffSql = `SELECT 
        s.*,
        d.department_name,
        des.designation_name,
        st.state_name,
        dist.district_name,
        r.role as role_name
      FROM staff s 
      LEFT JOIN staff_departments_master d ON s.department_id = d.department_id
      LEFT JOIN staff_designation_master des ON s.designation_id = des.designation_id
      LEFT JOIN master_state st ON s.state_id = st.state_id
      LEFT JOIN master_district dist ON s.district_id = dist.district_id
      LEFT JOIN role_master r ON s.role_id = r.role_id
      WHERE s.id = ?`;
    
    const staffResult = await new Promise((resolve, reject) => {
      db.query(staffSql, [id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    if (staffResult.length === 0) {
      return res.status(404).json({ success: false, message: 'Staff not found' });
    }
    
    delete staffResult[0].password;
    
    // Parse subject_id to get subject names
    let subjects = [];
    if (staffResult[0].subject_id) {
      try {
        const subjectIds = JSON.parse(staffResult[0].subject_id);
        if (subjectIds.length > 0) {
          const placeholders = subjectIds.map(() => '?').join(',');
          const subjectSql = `SELECT subject_id, subject_name FROM master_subjects WHERE subject_id IN (${placeholders})`;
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
    
    const docSql = "SELECT * FROM staff_document WHERE employee_id = ? ORDER BY id DESC";
    const documents = await new Promise((resolve, reject) => {
      db.query(docSql, [staffResult[0].employee_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    res.json({ 
      success: true, 
      data: staffResult[0],
      documents: documents,
      subjects: subjects  // ✅ ADD THIS - Send subjects separately
    });
    
  } catch (error) {
    console.error('Error fetching staff:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});


app.post('/staff', upload.any(), async (req, res) => {
  try {
    const data = JSON.parse(req.body.staff_data);
    const currentDateTime = getCurrentDateTime();
    const employee_id = await generateEmployeeId(db);
    const registration_id = await generateStaffRegistrationId(db);
    
    let photoPath = null;
    const photoFile = req.files?.find(f => f.fieldname === 'profile_photo');
    if (photoFile) {
      const staffDir = path.join(__dirname, 'uploads', 'staff', employee_id);
      if (!fs.existsSync(staffDir)) fs.mkdirSync(staffDir, { recursive: true });
      const ext = path.extname(photoFile.originalname);
      const filename = `profile_${employee_id}${ext}`;
      fs.renameSync(photoFile.path, path.join(staffDir, filename));
      photoPath = `/uploads/staff/${employee_id}/${filename}`;
    }

    const staffData = {
      school_id: 1,
      employee_id: employee_id,
      registration_id: registration_id,
      first_name: data.first_name,
      last_name: data.last_name,
      gender: data.gender,
      dob: data.dob,
      blood_group: data.blood_group,
      mobile: data.mobile,
      email: data.email,
      password: data.password,
      address: data.address,
      city: data.city,
      state_id: data.state_id,
      district_id: data.district_id,
      pincode: data.pincode,
      department_id: data.department_id,
      designation_id: data.designation_id,
      joining_date: data.joining_date,
      role_id: data.role_id,
      subject_id: data.subject_id || null,  // ✅ ADD THIS LINE - Save subjects as JSON
      basic_salary: data.basic_salary || 0,
      profile_photo: photoPath,
      status: data.status || 'Active',
      created_at: currentDateTime,
      created_by: data.created_by || 'admin'
    };

    const result = await new Promise((resolve, reject) => {
      db.query("INSERT INTO staff SET ?", staffData, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    // Staff Log
    const logData = { 
      school_id: staffData.school_id,
      employee_id: staffData.employee_id,
      registration_id: staffData.registration_id,
      first_name: staffData.first_name,
      last_name: staffData.last_name,
      gender: staffData.gender,
      dob: staffData.dob,
      blood_group: staffData.blood_group,
      mobile: staffData.mobile,
      email: staffData.email,
      password: staffData.password,
      address: staffData.address,
      city: staffData.city,
      state_id: staffData.state_id,
      district_id: staffData.district_id,
      pincode: staffData.pincode,
      department_id: staffData.department_id,
      designation_id: staffData.designation_id,
      joining_date: staffData.joining_date,
      role_id: staffData.role_id,
      subject_id: staffData.subject_id,  // ✅ ADD THIS LINE
      basic_salary: staffData.basic_salary,
      profile_photo: staffData.profile_photo,
      status: staffData.status,
      created_at: currentDateTime,
      created_by: data.created_by || 'admin',
      action: 'INSERT'
    };
    
    await new Promise((resolve, reject) => {
      db.query("INSERT INTO staff_log SET ?", logData, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    // Documents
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
      
      const staffDir = path.join(__dirname, 'uploads', 'staff', employee_id, 'documents');
      if (!fs.existsSync(staffDir)) fs.mkdirSync(staffDir, { recursive: true });
      const ext = path.extname(file.originalname);
      const filename = `${document_type_id}_${Date.now()}${ext}`;
      fs.renameSync(file.path, path.join(staffDir, filename));
      const docUrl = `/uploads/staff/${employee_id}/documents/${filename}`;
      
      await new Promise((resolve, reject) => {
        db.query("INSERT INTO staff_document (employee_id, document_type_id, document_name_url, created_at, created_by) VALUES (?, ?, ?, ?, ?)",
          [employee_id, document_type_id, docUrl, currentDateTime, data.created_by || 'admin'],
          (err) => {
            if (err) reject(err);
            else resolve();
          });
      });
    }

    res.json({ 
      success: true, 
      message: 'Staff registered successfully', 
      data: { 
        id: result.insertId, 
        employee_id, 
        registration_id 
      } 
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});


app.put('/staff/:id', upload.any(), async (req, res) => {
  try {
    const data = JSON.parse(req.body.staff_data);
    const currentDateTime = getCurrentDateTime();
    
    console.log('=========================================');
    console.log('🔵 PUT Request received for staff ID:', req.params.id);
    console.log('🔵 Received data from frontend:', JSON.stringify(data, null, 2));
    console.log('🔵 access_permission received:', data.access_permission);
    console.log('=========================================');
    
    const getExistingSql = "SELECT * FROM staff WHERE id = ?";
    const existingStaff = await new Promise((resolve, reject) => {
      db.query(getExistingSql, [req.params.id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });
    
    if (!existingStaff) {
      return res.status(404).json({ success: false, message: 'Staff not found' });
    }
    
    let photoPath = existingStaff.profile_photo;
    const photoFile = req.files?.find(f => f.fieldname === 'profile_photo');
    if (photoFile) {
      const staffDir = path.join(__dirname, 'uploads', 'staff', existingStaff.employee_id);
      if (!fs.existsSync(staffDir)) fs.mkdirSync(staffDir, { recursive: true });
      const ext = path.extname(photoFile.originalname);
      const filename = `profile_${existingStaff.employee_id}${ext}`;
      fs.renameSync(photoFile.path, path.join(staffDir, filename));
      photoPath = `/uploads/staff/${existingStaff.employee_id}/${filename}`;
    }

    const updateData = {
      first_name: data.first_name,
      last_name: data.last_name,
      gender: data.gender,
      dob: data.dob,
      blood_group: data.blood_group,
      mobile: data.mobile,
      email: data.email,
      address: data.address,
      city: data.city,
      state_id: data.state_id,
      district_id: data.district_id,
      pincode: data.pincode,
      department_id: data.department_id,
      designation_id: data.designation_id,
      joining_date: data.joining_date,
      role_id: data.role_id,
      subject_id: data.subject_id || null,
      access_permission: data.access_permission || null,  // ✅ CRITICAL LINE
      basic_salary: data.basic_salary || 0,
      profile_photo: photoPath,
      status: data.status || 'Active',
      updated_at: currentDateTime,
      updated_by: data.updated_by || 'admin'
    };
    
    console.log('🟡 Update data being saved:', JSON.stringify(updateData, null, 2));
    console.log('🟡 access_permission being saved:', updateData.access_permission);
    
    // Only update password if provided
    if (data.password && data.password.trim() !== '') {
      updateData.password = data.password;
    }

    await new Promise((resolve, reject) => {
      db.query("UPDATE staff SET ? WHERE id = ?", [updateData, req.params.id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    console.log('🟢 Staff updated successfully in database');

    // Staff Log
    const logData = { 
      school_id: existingStaff.school_id,
      employee_id: existingStaff.employee_id,
      registration_id: existingStaff.registration_id,
      first_name: updateData.first_name,
      last_name: updateData.last_name,
      gender: updateData.gender,
      dob: updateData.dob,
      blood_group: updateData.blood_group,
      mobile: updateData.mobile,
      email: updateData.email,
      password: updateData.password || existingStaff.password,
      address: updateData.address,
      city: updateData.city,
      state_id: updateData.state_id,
      district_id: updateData.district_id,
      pincode: updateData.pincode,
      department_id: updateData.department_id,
      designation_id: updateData.designation_id,
      joining_date: updateData.joining_date,
      role_id: updateData.role_id,
      subject_id: updateData.subject_id,
      access_permission: updateData.access_permission,  // ✅ CRITICAL LINE
      basic_salary: updateData.basic_salary,
      profile_photo: updateData.profile_photo,
      status: updateData.status,
      created_at: existingStaff.created_at,
      updated_at: currentDateTime,
      created_by: existingStaff.created_by,
      updated_by: data.updated_by || 'admin',
      action: 'UPDATE'
    };
    
    await new Promise((resolve, reject) => {
      db.query("INSERT INTO staff_log SET ?", logData, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    console.log('✅ Staff update completed successfully');
    res.json({ success: true, message: 'Staff updated successfully' });
  } catch (error) {
    console.error('🔴 Error in PUT route:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});




app.delete('/staff/:id', async (req, res) => {
  try {
    const getSql = "SELECT * FROM staff WHERE id = ?";
    const staff = await new Promise((resolve, reject) => {
      db.query(getSql, [req.params.id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });
    
    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff not found' });
    }
    
    const currentDateTime = getCurrentDateTime();
    
    // Insert into staff_log before delete
    const logData = { 
      school_id: staff.school_id,
      employee_id: staff.employee_id,
      registration_id: staff.registration_id,
      first_name: staff.first_name,
      last_name: staff.last_name,
      gender: staff.gender,
      dob: staff.dob,
      blood_group: staff.blood_group,
      mobile: staff.mobile,
      email: staff.email,
      password: staff.password,
      address: staff.address,
      city: staff.city,
      state_id: staff.state_id,
      district_id: staff.district_id,
      pincode: staff.pincode,
      department_id: staff.department_id,
      designation_id: staff.designation_id,
      joining_date: staff.joining_date,
      role_id: staff.role_id,
      basic_salary: staff.basic_salary,
      profile_photo: staff.profile_photo,
      status: staff.status,
      created_at: staff.created_at,
      updated_at: currentDateTime,
      created_by: staff.created_by,
      action: 'DELETE'
    };
    
    await new Promise((resolve, reject) => {
      db.query("INSERT INTO staff_log SET ?", logData, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    // Delete staff folder and files
    const staffFolder = path.join(__dirname, 'uploads', 'staff', staff.employee_id);
    if (fs.existsSync(staffFolder)) {
      fs.rmSync(staffFolder, { recursive: true, force: true });
    }
    
    // Delete documents
    await new Promise((resolve, reject) => {
      db.query("DELETE FROM staff_document WHERE employee_id = ?", [staff.employee_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    // Delete staff
    await new Promise((resolve, reject) => {
      db.query("DELETE FROM staff WHERE id = ?", [req.params.id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    res.json({ success: true, message: 'Staff deleted successfully' });
  } catch (error) {
    console.error('Error deleting staff:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

app.delete('/staff-document/:id', async (req, res) => {
  const id = req.params.id;
  
  try {
    const getSql = "SELECT document_name_url, employee_id FROM staff_document WHERE id = ?";
    const docInfo = await new Promise((resolve, reject) => {
      db.query(getSql, [id], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });
    
    if (docInfo) {
      const filePath = path.join(__dirname, docInfo.document_name_url);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      
      const deleteSql = "DELETE FROM staff_document WHERE id = ?";
      await new Promise((resolve, reject) => {
        db.query(deleteSql, [id], (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
    }
    
    res.json({ success: true, message: 'Document deleted successfully' });
  } catch (error) {
    console.error('Error deleting document:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});


app.get('/generate-staff-ids', async (req, res) => {
  try {
    const employee_id = await generateEmployeeId(db);
    const registration_id = await generateStaffRegistrationId(db);
    res.json({ success: true, data: { employee_id, registration_id } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});



// =============================================
// GET SINGLE STAFF (With Access Permission)
// =============================================
app.get('/staff/:id', async (req, res) => {
  const id = req.params.id;
  
  try {
    const staffSql = `SELECT 
        s.*,
        d.department_name,
        des.designation_name,
        st.state_name,
        dist.district_name,
        r.role as role_name
      FROM staff s 
      LEFT JOIN staff_departments_master d ON s.department_id = d.department_id
      LEFT JOIN staff_designation_master des ON s.designation_id = des.designation_id
      LEFT JOIN master_state st ON s.state_id = st.state_id
      LEFT JOIN master_district dist ON s.district_id = dist.district_id
      LEFT JOIN role_master r ON s.role_id = r.role_id
      WHERE s.id = ?`;
    
    const staffResult = await new Promise((resolve, reject) => {
      db.query(staffSql, [id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    if (staffResult.length === 0) {
      return res.status(404).json({ success: false, message: 'Staff not found' });
    }
    
    delete staffResult[0].password;
    
    // Parse access_permission JSON
    if (staffResult[0].access_permission) {
      try {
        staffResult[0].access_permission = JSON.parse(staffResult[0].access_permission);
      } catch(e) {
        staffResult[0].access_permission = [];
      }
    } else {
      staffResult[0].access_permission = [];
    }
    
    const docSql = "SELECT * FROM staff_document WHERE employee_id = ? ORDER BY id DESC";
    const documents = await new Promise((resolve, reject) => {
      db.query(docSql, [staffResult[0].employee_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    res.json({ 
      success: true, 
      data: staffResult[0],
      documents: documents 
    });
    
  } catch (error) {
    console.error('Error fetching staff:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});




// =========================
// STAFF ATTENDANCE API - WITH UPDATE TRACKING (ONLY ONE VERSION)
// =========================

// GET staff attendance for a specific date
app.get('/staff-attendance', (req, res) => {
  const { date } = req.query;
  
  let sql = "SELECT * FROM employee_attendance";
  let params = [];
  
  if (date) {
    sql += " WHERE date = ?";
    params = [date];
  }
  
  sql += " ORDER BY id DESC";
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching attendance:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// POST save staff attendance for a date - ONLY ONE VERSION
app.post('/staff-attendance/save', async (req, res) => {
  const { attendance_list, date } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  console.log('Received attendance save request:', { date, count: attendance_list?.length });
  
  if (!attendance_list || attendance_list.length === 0) {
    return res.status(400).json({ success: false, message: 'No attendance data provided' });
  }
  
  try {
    let insertedCount = 0;
    let updatedCount = 0;
    
    for (const record of attendance_list) {
      if (!record.employee_id) {
        console.error('Skipping record with null employee_id:', record);
        continue;
      }
      
      // Check if attendance already exists
      const checkSql = "SELECT id, attendance_status, check_in_time FROM employee_attendance WHERE employee_id = ? AND date = ?";
      const existingRecord = await new Promise((resolve, reject) => {
        db.query(checkSql, [record.employee_id, date], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });
      
      if (existingRecord) {
        // UPDATE existing record - preserve check-in time if already set
        let check_in_time = existingRecord.check_in_time;
        let attendance_status = existingRecord.attendance_status;
        
        if (existingRecord.check_in_time && existingRecord.check_in_time !== '') {
          check_in_time = existingRecord.check_in_time;
          attendance_status = existingRecord.attendance_status;
          console.log(`Check-in already exists for ${record.employee_id}, only updating check-out time`);
        } else {
          check_in_time = record.check_in_time || null;
          attendance_status = record.attendance_status;
          console.log(`First time save for ${record.employee_id}, updating all fields`);
        }
        
        const updateData = {
          attendance_status: attendance_status,
          check_in_time: check_in_time,
          check_out_time: record.check_out_time || null,
          month: record.month,
          year: record.year,
          status: record.status || 'Active',
          updated_at: currentDateTime,
          updated_by: 'admin'
        };
        
        await new Promise((resolve, reject) => {
          db.query("UPDATE employee_attendance SET ? WHERE employee_id = ? AND date = ?", 
            [updateData, record.employee_id, date], 
            (err, result) => {
              if (err) reject(err);
              else {
                updatedCount++;
                resolve(result);
              }
            });
        });
        console.log(`Updated attendance for ${record.employee_id}`);
      } else {
        // INSERT new record
        const attendance_id = await generateMasterId(db, 'employee_attendance', 'ATT', 'attendance_id');
        
        const insertData = {
          attendance_id: attendance_id,
          employee_id: record.employee_id,
          attendance_status: record.attendance_status,
          date: record.date,
          month: record.month || null,
          year: record.year || null,
          check_in_time: record.check_in_time || null,
          check_out_time: record.check_out_time || null,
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
        console.log(`Inserted new attendance for ${record.employee_id}`);
      }
    }
    
    console.log(`Summary: ${insertedCount} inserted, ${updatedCount} updated`);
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


// POST save staff attendance for a date - WITH UPDATE TRACKING
app.post('/staff-attendance/save', async (req, res) => {
  const { attendance_list, date } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  console.log('Received attendance save request:', { date, count: attendance_list?.length });
  
  if (!attendance_list || attendance_list.length === 0) {
    return res.status(400).json({ success: false, message: 'No attendance data provided' });
  }
  
  try {
    let insertedCount = 0;
    let updatedCount = 0;
    
    for (const record of attendance_list) {
      if (!record.employee_id) {
        console.error('Skipping record with null employee_id:', record);
        continue;
      }
      
      // Check if attendance already exists for this employee on this date
      const checkSql = "SELECT id, attendance_status, check_in_time FROM employee_attendance WHERE employee_id = ? AND date = ?";
      const existingRecord = await new Promise((resolve, reject) => {
        db.query(checkSql, [record.employee_id, date], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });
      
      if (existingRecord) {
        // UPDATE existing record
        let check_in_time = existingRecord.check_in_time;
        let attendance_status = existingRecord.attendance_status;
        
        // Check if check-in time is already set
        if (existingRecord.check_in_time && existingRecord.check_in_time !== '') {
          // Check-in time already exists, only allow check-out time update
          // Keep existing check_in_time and attendance_status
          check_in_time = existingRecord.check_in_time;
          attendance_status = existingRecord.attendance_status;
          console.log(`Check-in already exists for ${record.employee_id}, only updating check-out time`);
        } else {
          // First time save - allow all fields
          check_in_time = record.check_in_time || null;
          attendance_status = record.attendance_status;
          console.log(`First time save for ${record.employee_id}, updating all fields`);
        }
        
        const updateData = {
          attendance_status: attendance_status,
          check_in_time: check_in_time,
          check_out_time: record.check_out_time || null,
          month: record.month,
          year: record.year,
          status: record.status || 'Active',
          updated_at: currentDateTime,  // ✅ This will update on every save
          updated_by: 'admin'
        };
        
        await new Promise((resolve, reject) => {
          db.query("UPDATE employee_attendance SET ? WHERE employee_id = ? AND date = ?", 
            [updateData, record.employee_id, date], 
            (err, result) => {
              if (err) reject(err);
              else {
                updatedCount++;
                resolve(result);
              }
            });
        });
        console.log(`Updated attendance for ${record.employee_id}`);
      } else {
        // INSERT new record
        const attendance_id = await generateMasterId(db, 'employee_attendance', 'ATT', 'attendance_id');
        
        const insertData = {
          attendance_id: attendance_id,
          employee_id: record.employee_id,
          attendance_status: record.attendance_status,
          date: record.date,
          month: record.month || null,
          year: record.year || null,
          check_in_time: record.check_in_time || null,
          check_out_time: record.check_out_time || null,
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
        console.log(`Inserted new attendance for ${record.employee_id}`);
      }
    }
    
    console.log(`Summary: ${insertedCount} inserted, ${updatedCount} updated`);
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

// =========================
// STAFF ATTENDANCE REPORT API
// =========================

app.get('/staff-attendance-report', (req, res) => {
  const { month, year } = req.query;
  
  if (!month || !year) {
    return res.status(400).json({ success: false, message: 'Month and year required' });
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
    LEFT JOIN staff_departments_master sd ON s.department_id = sd.id
    LEFT JOIN staff_designation_master sdes ON s.designation_id = sdes.id
    WHERE s.status = 'Active'
    GROUP BY s.employee_id, s.first_name, s.last_name, sd.department_name, sdes.designation_name
    ORDER BY s.employee_id
  `;
  
  db.query(sql, [month, year], (err, result) => {
    if (err) {
      console.error('Error generating report:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});




// =========================
// COMPLETE STAFF HOLIDAY API WITH JSON FORMAT
// =========================

// GET all holiday records with employee names
app.get('/staff-holidays', (req, res) => {
  const sql = `
    SELECT h.*, CONCAT(s.first_name, ' ', s.last_name) as employee_name 
    FROM holiday h
    LEFT JOIN staff s ON h.employee_id = s.employee_id
    ORDER BY h.year DESC, h.month DESC, h.id DESC
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching holidays:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    const parsedResult = result.map(record => {
      if (record.working_day_name) {
        try {
          record.working_day_names = JSON.parse(record.working_day_name);
        } catch(e) {
          record.working_day_names = record.working_day_name;
        }
      }
      return record;
    });
    
    res.json({ success: true, data: parsedResult });
  });
});

// GET holiday data by employee, year, month
app.get('/staff-holiday', (req, res) => {
  const { employee_id, year, month } = req.query;
  
  let sql = "SELECT * FROM holiday WHERE 1=1";
  let params = [];
  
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
      return res.status(500).json({ success: false, error: err.message });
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

// POST - Create or Update holiday record
app.post('/staff-holiday/save', async (req, res) => {
  const {
    id,
    employee_id,
    year,
    month,
    working_day,
    holiday,
    extra_holiday,
    total_day,
    working_day_names
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  if (!employee_id) {
    return res.status(400).json({ success: false, message: 'Employee ID required' });
  }
  
  try {
    let workingDayNameJSON = null;
    if (working_day_names && Array.isArray(working_day_names)) {
      workingDayNameJSON = JSON.stringify(working_day_names);
    } else if (working_day_names && typeof working_day_names === 'string') {
      workingDayNameJSON = working_day_names;
    } else {
      workingDayNameJSON = JSON.stringify([]);
    }
    
    if (id) {
      const updateData = {
        working_day: working_day || 0,
        holiday: holiday || 0,
        extra_holiday: extra_holiday || 0,
        total_day: total_day || 0,
        working_day_name: workingDayNameJSON,
        updated_at: currentDateTime,
        update_by: 'admin'
      };
      
      await new Promise((resolve, reject) => {
        db.query("UPDATE holiday SET ? WHERE id = ?", [updateData, id], (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
      
      res.json({ success: true, message: 'Holiday settings updated successfully' });
    } else {
      const checkSql = "SELECT id FROM holiday WHERE employee_id = ? AND year = ? AND month = ?";
      const existing = await new Promise((resolve, reject) => {
        db.query(checkSql, [employee_id, year, month], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });
      
      if (existing) {
        const updateData = {
          working_day: working_day || 0,
          holiday: holiday || 0,
          extra_holiday: extra_holiday || 0,
          total_day: total_day || 0,
          working_day_name: workingDayNameJSON,
          updated_at: currentDateTime,
          update_by: 'admin'
        };
        
        await new Promise((resolve, reject) => {
          db.query("UPDATE holiday SET ? WHERE id = ?", [updateData, existing.id], (err, result) => {
            if (err) reject(err);
            else resolve(result);
          });
        });
        
        res.json({ success: true, message: 'Holiday settings updated successfully' });
      } else {
        const insertData = {
          employee_id: employee_id,
          year: year,
          month: month,
          working_day: working_day || 0,
          holiday: holiday || 0,
          extra_holiday: extra_holiday || 0,
          total_day: total_day || 0,
          working_day_name: workingDayNameJSON,
          created_at: currentDateTime,
          created_by: 'admin'
        };
        
        await new Promise((resolve, reject) => {
          db.query("INSERT INTO holiday SET ?", insertData, (err, result) => {
            if (err) reject(err);
            else resolve(result);
          });
        });
        
        res.json({ success: true, message: 'Holiday settings saved successfully' });
      }
    }
  } catch (error) {
    console.error('Error saving holiday:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE holiday record
app.delete('/staff-holiday/:id', (req, res) => {
  const { id } = req.params;
  
  const sql = "DELETE FROM holiday WHERE id = ?";
  
  db.query(sql, [id], (err, result) => {
    if (err) {
      console.error('Error deleting holiday:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    res.json({ success: true, message: 'Holiday record deleted successfully' });
  });
});



// =========================
// STAFF ATTENDANCE SUMMARY API
// =========================
app.get('/staff-attendance-summary', (req, res) => {
  const { employee_id, year, month } = req.query;
  
  const sql = `
    SELECT 
      COUNT(CASE WHEN attendance_status = 'present' THEN 1 END) as present,
      COUNT(CASE WHEN attendance_status = 'absent' THEN 1 END) as absent,
      COUNT(CASE WHEN attendance_status = 'late' THEN 1 END) as late,
      COUNT(CASE WHEN attendance_status = 'half-day' THEN 1 END) as half_day
    FROM employee_attendance
    WHERE employee_id = ? 
      AND YEAR(date) = ? 
      AND MONTH(date) = ?
  `;
  
  db.query(sql, [employee_id, year, month], (err, result) => {
    if (err) {
      console.error('Error fetching attendance summary:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result[0] });
  });
});

// =========================
// STAFF SALARY CRUD API
// =========================

// GET all salary records
// =========================
// STAFF SALARY CRUD API - UPDATED WITH ADVANCE DEDUCTION
// =========================

// GET all salary records
app.get('/staff-salaries', (req, res) => {
  const sql = `
    SELECT s.*, CONCAT(st.first_name, ' ', st.last_name) as employee_name
    FROM employee_salary s
    LEFT JOIN staff st ON s.employee_id = st.employee_id
    ORDER BY s.year DESC, s.month DESC, s.id DESC
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching salaries:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// GET single salary record
app.get('/staff-salary', (req, res) => {
  const { employee_id, year, month } = req.query;
  
  const sql = "SELECT * FROM employee_salary WHERE employee_id = ? AND year = ? AND month = ?";
  
  db.query(sql, [employee_id, year, month], (err, result) => {
    if (err) {
      console.error('Error fetching salary:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result[0] });
  });
});

// POST - Save salary record (UPDATED with advance fields)
app.post('/staff-salary/save', async (req, res) => {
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
    advance_deducted,  // ✅ NEW FIELD
    net_payable,       // ✅ NEW FIELD
    remarks
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const salary_id = await generateMasterId(db, 'employee_salary', 'SAL', 'salary_id');
  
  if (id) {
    // Update existing
    const updateData = {
      basic_salary: basic_salary || 0,
      incentive: incentive || 0,
      overtime: overtime || 0,
      hra: hra || 0,
      ca: ca || 0,
      mda: mda || 0,
      total_days: total_days || 0,
      working_days: working_days || 0,
      present_days: present_days || 0,
      absent_days: absent_days || 0,
      half_days: half_days || 0,
      official_holidays: official_holidays || 0,
      extra_holidays: extra_holidays || 0,
      per_day_salary: per_day_salary || 0,
      total_salary: total_salary || 0,
      advance_deducted: advance_deducted || 0,  // ✅ NEW
      net_payable: net_payable || total_salary || 0,  // ✅ NEW
      remarks: remarks || null,
      updated_at: currentDateTime,
      updated_by: 'admin'
    };
    
    db.query("UPDATE employee_salary SET ? WHERE id = ?", [updateData, id], (err) => {
      if (err) {
        console.error('Error updating salary:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Salary updated successfully' });
    });
  } else {
    // Check if exists
    const checkSql = "SELECT id FROM employee_salary WHERE employee_id = ? AND year = ? AND month = ?";
    db.query(checkSql, [employee_id, year, month], (err, result) => {
      if (err) {
        return res.status(500).json({ success: false, error: err.message });
      }
      
      if (result.length > 0) {
        // Update existing
        const updateData = {
          basic_salary: basic_salary || 0,
          incentive: incentive || 0,
          overtime: overtime || 0,
          hra: hra || 0,
          ca: ca || 0,
          mda: mda || 0,
          total_days: total_days || 0,
          working_days: working_days || 0,
          present_days: present_days || 0,
          absent_days: absent_days || 0,
          half_days: half_days || 0,
          official_holidays: official_holidays || 0,
          extra_holidays: extra_holidays || 0,
          per_day_salary: per_day_salary || 0,
          total_salary: total_salary || 0,
          advance_deducted: advance_deducted || 0,  // ✅ NEW
          net_payable: net_payable || total_salary || 0,  // ✅ NEW
          remarks: remarks || null,
          updated_at: currentDateTime,
          updated_by: 'admin'
        };
        
        db.query("UPDATE employee_salary SET ? WHERE id = ?", [updateData, result[0].id], (err) => {
          if (err) {
            console.error('Error updating salary:', err);
            return res.status(500).json({ success: false, error: err.message });
          }
          res.json({ success: true, message: 'Salary updated successfully' });
        });
      } else {
        // Insert new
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
          working_days: working_days || 0,
          present_days: present_days || 0,
          absent_days: absent_days || 0,
          half_days: half_days || 0,
          official_holidays: official_holidays || 0,
          extra_holidays: extra_holidays || 0,
          per_day_salary: per_day_salary || 0,
          total_salary: total_salary || 0,
          advance_deducted: advance_deducted || 0,  // ✅ NEW
          net_payable: net_payable || total_salary || 0,  // ✅ NEW
          remarks: remarks || null,
          status: 'Active',
          created_at: currentDateTime,
          created_by: 'admin'
        };
        
        db.query("INSERT INTO employee_salary SET ?", insertData, (err, result) => {
          if (err) {
            console.error('Error inserting salary:', err);
            return res.status(500).json({ success: false, error: err.message });
          }
          res.json({ success: true, message: 'Salary saved successfully', data: { id: result.insertId } });
        });
      }
    });
  }
});

// DELETE salary record
app.delete('/staff-salary/:id', (req, res) => {
  const { id } = req.params;
  
  db.query("DELETE FROM employee_salary WHERE id = ?", [id], (err) => {
    if (err) {
      console.error('Error deleting salary:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, message: 'Salary record deleted successfully' });
  });
});


// =========================
// STAFF PAYMENTS API - COMPLETE
// =========================

// GET all staff payments (with optional employee_id filter)
app.get('/staff-payments', (req, res) => {
  const { employee_id } = req.query;
  
  let sql = `
    SELECT * FROM staff_payment 
    WHERE status = 'active' OR status IS NULL
  `;
  let params = [];
  
  if (employee_id) {
    sql += ` AND employee_id = ?`;
    params.push(employee_id);
  }
  
  sql += ` ORDER BY id DESC`;
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching staff payments:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// GET single payment by ID
app.get('/staff-payments/:id', (req, res) => {
  const { id } = req.params;
  
  const sql = "SELECT * FROM staff_payment WHERE id = ?";
  
  db.query(sql, [id], (err, result) => {
    if (err) {
      console.error('Error fetching payment:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (result.length === 0) {
      return res.status(404).json({ success: false, message: 'Payment not found' });
    }
    res.json({ success: true, data: result[0] });
  });
});

// POST - Create new staff payment
app.post('/staff-payments', async (req, res) => {
  const {
    payment_id,
    employee_id,
    amount,
    advance,
    mode_of_payment,
    remarks,
    payment_date,
    transaction_id,
    created_by,
    status
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  if (!employee_id || !amount || !mode_of_payment) {
    return res.status(400).json({ 
      success: false, 
      message: 'Employee ID, amount and mode of payment are required' 
    });
  }
  
  const query = `
    INSERT INTO staff_payment 
    (payment_id, employee_id, amount, advance, mode_of_payment, remarks, 
     payment_date, transaction_id, created_by, created_at, status) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)
  `;
  
  db.query(query, [
    payment_id, employee_id, amount, advance || 0, mode_of_payment, 
    remarks || null, payment_date || currentDateTime.split(' ')[0], 
    transaction_id || null, created_by || 'admin', status || 'active'
  ], (err, result) => {
    if (err) {
      console.error('Error creating payment:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ 
      success: true, 
      message: 'Payment created successfully', 
      data: { id: result.insertId, payment_id } 
    });
  });
});

// PUT - Update payment
app.put('/staff-payments/:id', (req, res) => {
  const { id } = req.params;
  const {
    payment_id,
    employee_id,
    amount,
    advance,
    mode_of_payment,
    remarks,
    payment_date,
    transaction_id,
    updated_by,
    status
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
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
    WHERE id = ?
  `;
  
  db.query(query, [
    payment_id, employee_id, amount, advance || 0, mode_of_payment, 
    remarks || null, payment_date, transaction_id || null, 
    updated_by || 'admin', status || 'active', id
  ], (err, result) => {
    if (err) {
      console.error('Error updating payment:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Payment not found' });
    }
    res.json({ success: true, message: 'Payment updated successfully' });
  });
});

// DELETE payment
app.delete('/staff-payments/:id', (req, res) => {
  const { id } = req.params;
  
  const query = "DELETE FROM staff_payment WHERE id = ?";
  
  db.query(query, [id], (err, result) => {
    if (err) {
      console.error('Error deleting payment:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Payment not found' });
    }
    res.json({ success: true, message: 'Payment deleted successfully' });
  });
});

// =============================================
// STAFF SALARY VS PAYMENT REPORT API
// =============================================

// =============================================
// FIXED: STAFF SALARY VS PAYMENT REPORT API
// =============================================

// =============================================
// FIXED: STAFF SALARY VS PAYMENT REPORT API
// =============================================

app.get('/staff-salary-payment-report', (req, res) => {
  const { year, month, employee_id } = req.query;
  
  const reportYear = year || new Date().getFullYear();
  const reportMonth = month || new Date().getMonth() + 1;
  
  console.log('Generating report for:', { reportYear, reportMonth, employee_id });
  
  // FIX: Use let instead of const for salarySql
  let salarySql = `
    SELECT 
      s.employee_id,
      s.first_name,
      s.last_name,
      s.department_id,
      s.basic_salary as staff_basic_salary,
      sd.department_name,
      sdes.designation_name,
      -- Salary data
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
    WHERE s.status = 'Active'
  `;
  
  let salaryParams = [reportYear, reportMonth];
  
  if (employee_id && employee_id !== '') {
    salarySql += ` AND s.employee_id = ?`;
    salaryParams.push(employee_id);
  }
  
  db.query(salarySql, salaryParams, async (err, salaryResult) => {
    if (err) {
      console.error('Error fetching salary:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    console.log('Salary result count:', salaryResult.length);
    
    // Process each staff member
    const processedData = [];
    
    for (const staff of salaryResult) {
      // Get all payments for this staff
      const paymentSql = `
        SELECT 
          COALESCE(SUM(CAST(amount AS DECIMAL(10,2))), 0) as total_paid,
          COALESCE(SUM(CAST(advance AS DECIMAL(10,2))), 0) as total_advance_paid,
          COUNT(id) as payment_count
        FROM staff_payment 
        WHERE employee_id = ? AND (status = 'active' OR status IS NULL)
      `;
      
      const paymentResult = await new Promise((resolve, reject) => {
        db.query(paymentSql, [staff.employee_id], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });
      
      // Calculate values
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
app.get('/subjects', (req, res) => {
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
app.get('/subjects/:id', (req, res) => {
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
app.get('/subjects/by-department/:department_id', (req, res) => {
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
app.post('/subjects', async (req, res) => {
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
app.put('/subjects/:id', (req, res) => {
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
app.delete('/subjects/:id', (req, res) => {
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
app.get('/subjects-summary', (req, res) => {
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

// GET all teacher class assignments
app.get('/teacher-class-assignments', (req, res) => {
  const sql = `
    SELECT tca.*, CONCAT(s.first_name, ' ', s.last_name) as teacher_name
    FROM teacher_class_assign tca
    LEFT JOIN staff s ON tca.employee_id = s.employee_id
    ORDER BY tca.id DESC
  `;
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result });
  });
});

// POST - Save teacher class assignment
app.post('/teacher-class-assign/save', async (req, res) => {
  const { teacher_assign_id, class_id, department_id, section_id, session_id, subject_ids, employee_id, role_id } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  try {
    const subjectIdsJSON = JSON.stringify(subject_ids || []);
    
    if (teacher_assign_id) {
      // Update existing
      const updateData = {
        class_id, department_id, section_id, session_id,
        subject_id: subjectIdsJSON, employee_id, role_id,
        updated_at: currentDateTime, updated_by: 'admin'
      };
      db.query("UPDATE teacher_class_assign SET ? WHERE teacher_assign_id = ?", [updateData, teacher_assign_id], (err) => {
        if (err) return res.status(500).json({ success: false, error: err });
        res.json({ success: true, message: 'Assignment updated successfully' });
      });
    } else {
      // Insert new
      const newId = await generateTeacherAssignId(db);
      const insertData = {
        teacher_assign_id: newId, class_id, department_id, section_id, session_id,
        subject_id: subjectIdsJSON, employee_id, role_id,
        created_at: currentDateTime, created_by: 'admin'
      };
      db.query("INSERT INTO teacher_class_assign SET ?", insertData, (err, result) => {
        if (err) return res.status(500).json({ success: false, error: err });
        res.json({ success: true, message: 'Assignment saved successfully', data: { id: result.insertId, teacher_assign_id: newId } });
      });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE teacher class assignment
app.delete('/teacher-class-assign/:id', (req, res) => {
  const { id } = req.params;
  db.query("DELETE FROM teacher_class_assign WHERE id = ?", [id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, message: 'Assignment deleted successfully' });
  });
});



// =========================
// CLASS ROOM MASTER API
// =========================

app.get('/class-rooms', (req, res) => {
  const sql = "SELECT * FROM master_class_room ORDER BY id DESC";
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result });
  });
});

// POST - Create new class room
app.post('/class-rooms', async function (req, res) {
  const {
    school_id,
    room_name,
    capacity,
    status,
    created_by
  } = req.body;
  
  try {
    const class_room_id = await generateMasterId(db, 'master_class_room', 'RM', 'class_room_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_class_room
      (school_id, class_room_id, room_name, capacity, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, class_room_id, room_name, capacity, status || 'Active', currentDateTime, created_by || '1'],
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
          message: 'Class room added successfully',
          data: {
            id: result.insertId,
            class_room_id: class_room_id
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

// PUT - Update class room
app.put('/class-rooms/:id', function (req, res) {
  const id = req.params.id;
  const {
    room_name,
    capacity,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_class_room
    SET
      room_name = ?,
      capacity = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [room_name, capacity, status, updated_by || '1', currentDateTime, id],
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
        message: 'Class room updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete class room
app.delete('/class-rooms/:id', function (req, res) {
  const id = req.params.id;
  
  const sql = "DELETE FROM master_class_room WHERE id = ?";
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
      message: 'Class room deleted successfully',
      result
    });
  });
});




// =========================
// PERIOD MASTER API
// =========================

// GET all periods
app.get('/periods', function (req, res) {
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
app.post('/periods', async function (req, res) {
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
app.put('/periods/:id', function (req, res) {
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
app.delete('/periods/:id', function (req, res) {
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

// GET all timetable entries
app.get('/class-timetable', (req, res) => {
  const sql = "SELECT * FROM class_timetable ORDER BY id DESC";
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching timetable:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// GET single timetable entry by ID
app.get('/class-timetable/:id', (req, res) => {
  const { id } = req.params;
  const sql = "SELECT * FROM class_timetable WHERE id = ?";
  db.query(sql, [id], (err, result) => {
    if (err) {
      console.error('Error fetching timetable entry:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result[0] });
  });
});

// POST - Save timetable entry (Create or Update) - FIXED
app.post('/class-timetable/save', async (req, res) => {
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
    role_id 
  } = req.body;
  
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
      // UPDATE existing entry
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
      };
      
      db.query("UPDATE class_timetable SET ? WHERE id = ?", [updateData, id], (err, result) => {
        if (err) {
          console.error('🔴 Update error:', err);
          return res.status(500).json({ success: false, error: err.message });
        }
        console.log('🟢 Update successful');
        res.json({ success: true, message: 'Timetable updated successfully' });
      });
    } else {
      // INSERT new entry
      console.log('🟡 Creating new entry');
      
      const timetable_id = await generateTimetableId(db);
      
      const insertData = { 
        timetable_id: timetable_id,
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

// DELETE timetable entry
app.delete('/class-timetable/:id', (req, res) => {
  const { id } = req.params;
  
  console.log('🔵 Deleting entry with ID:', id);
  
  db.query("DELETE FROM class_timetable WHERE id = ?", [id], (err, result) => {
    if (err) {
      console.error('🔴 Delete error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    console.log('🟢 Delete successful');
    res.json({ success: true, message: 'Timetable entry deleted successfully' });
  });
});

// GET timetable entries by class
app.get('/class-timetable/by-class/:class_id', (req, res) => {
  const { class_id } = req.params;
  const sql = "SELECT * FROM class_timetable WHERE class_id = ? ORDER BY FIELD(day_name, 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'), start_time";
  
  db.query(sql, [class_id], (err, result) => {
    if (err) {
      console.error('Error fetching timetable by class:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// GET timetable entries by teacher
app.get('/class-timetable/by-teacher/:employee_id', (req, res) => {
  const { employee_id } = req.params;
  const sql = "SELECT * FROM class_timetable WHERE employee_id = ? ORDER BY day_name, start_time";
  
  db.query(sql, [employee_id], (err, result) => {
    if (err) {
      console.error('Error fetching timetable by teacher:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// GET timetable entries by day
app.get('/class-timetable/by-day/:day_name', (req, res) => {
  const { day_name } = req.params;
  const sql = "SELECT * FROM class_timetable WHERE day_name = ? ORDER BY start_time";
  
  db.query(sql, [day_name], (err, result) => {
    if (err) {
      console.error('Error fetching timetable by day:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

//attandanced

// =============================================
// STUDENT ATTENDANCE API
// =============================================

// GET students by class, section, session, subject
app.get('/students-for-attendance', (req, res) => {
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
app.get('/student-attendance-by-date', (req, res) => {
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
app.post('/student-attendance/save', async (req, res) => {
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
app.get('/teacher-attendance-classes', (req, res) => {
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
app.get('/attendance-summary', (req, res) => {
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
app.get('/teacher-assigned-classes', (req, res) => {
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
app.get('/attendance-students', (req, res) => {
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
app.get('/attendance-by-date', (req, res) => {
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
app.post('/save-attendance', async (req, res) => {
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


app.get('/all-classes', (req, res) => {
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

app.get('/admin-attendance-students', (req, res) => {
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
    res.json({ success: true, data: result });
  });
});


// =============================================
app.get('/attendance-by-date-session', (req, res) => {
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
app.post('/save-attendance-session', async (req, res) => {
  const { 
    attendance_list, 
    class_id, 
    section_id, 
    session_id, 
    date,
    session_type 
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  if (!attendance_list || attendance_list.length === 0) {
    return res.status(400).json({ success: false, message: 'No attendance data provided' });
  }
  
  console.log(`Saving ${session_type} attendance for date: ${date}, class: ${class_id}, section: ${section_id}`);
  
  try {
    let insertedCount = 0;
    let updatedCount = 0;
    
    for (const record of attendance_list) {
      if (!record.student_id) continue;
      
      // Check if attendance already exists for this session_type
      const checkSql = `
        SELECT id FROM student_attendance 
        WHERE student_id = ? 
          AND date = ? 
          AND class_id = ? 
          AND section_id = ? 
          AND session_id = ? 
          AND session_type = ?
      `;
      
      const existing = await new Promise((resolve, reject) => {
        db.query(checkSql, [
          record.student_id, date, class_id, section_id, session_id, session_type || 'morning'
        ], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });
      
      if (existing) {
        // Update existing - ONLY for this session_type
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
        // Insert new
        const attendance_id = await generateMasterId(db, 'student_attendance', 'ATT', 'attendance_id');
        const month = new Date(date).getMonth() + 1;
        const year = new Date(date).getFullYear();
        
        await new Promise((resolve, reject) => {
          db.query(
            `INSERT INTO student_attendance 
            (attendance_id, student_id, class_id, section_id, session_id, 
             attendance_status, date, month, year, session_type, created_at, created_by) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              attendance_id, record.student_id, class_id, section_id, session_id,
              record.status, date, month, year, session_type || 'morning', currentDateTime, 'admin'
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
    
    console.log(`Saved: ${insertedCount} new, ${updatedCount} updated for ${session_type}`);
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
// ATTENDANCE REPORT API - COMPLETE
// =============================================

// 1. DAY WISE ATTENDANCE REPORT
app.get('/attendance-report-day', (req, res) => {
  const { class_id, section_id, session_id, date, session_type } = req.query;
  
  if (!class_id || !section_id || !session_id || !date) {
    return res.status(400).json({ success: false, message: 'Missing required parameters' });
  }
  
  const sql = `
    SELECT 
      sr.student_id,
      sr.student_name,
      sr.father_name,
      sd.class_roll_number,
      a.attendance_status,
      a.session_type,
      a.date
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id
    LEFT JOIN student_attendance a ON sr.student_id = a.student_id 
      AND a.date = ?
      AND a.class_id = ?
      AND a.section_id = ?
      AND a.session_id = ?
      AND a.session_type = ?
    WHERE sd.class_id = ? 
      AND sd.section_id = ? 
      AND sd.session_id = ?
      AND sr.status = 'Active'
    ORDER BY sd.class_roll_number ASC
  `;
  
  db.query(sql, [
    date, class_id, section_id, session_id, session_type || 'morning',
    class_id, section_id, session_id
  ], (err, result) => {
    if (err) {
      console.error('Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    const stats = {
      total: result.length,
      present: result.filter(r => r.attendance_status === 'present').length,
      absent: result.filter(r => r.attendance_status === 'absent').length,
      late: result.filter(r => r.attendance_status === 'late').length,
      half_day: result.filter(r => r.attendance_status === 'half-day').length,
      not_marked: result.filter(r => !r.attendance_status).length
    };
    
    res.json({ success: true, data: result, stats });
  });
});

// 2. MONTH WISE ATTENDANCE REPORT
app.get('/attendance-report-month', (req, res) => {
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
app.get('/attendance-report-year', (req, res) => {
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
app.get('/attendance-years', (req, res) => {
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
app.get('/attendance-months', (req, res) => {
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
app.get('/fee-structures', (req, res) => {
  const sql = `
    SELECT fs.*, cm.class_name, fp.fee_name as plan_name
    FROM master_fee_structure fs
    LEFT JOIN class_master cm ON fs.class_id = cm.class_id
    LEFT JOIN master_fee_plans fp ON fs.fee_plan_id = fp.fee_plan_id
    ORDER BY cm.class_name, fs.fee_name
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching fee structures:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// GET fee structure by class
app.get('/fee-structures/by-class/:class_id', (req, res) => {
  const { class_id } = req.params;
  
  const sql = `
    SELECT fs.*, cm.class_name, fp.fee_name as plan_name
    FROM master_fee_structure fs
    LEFT JOIN class_master cm ON fs.class_id = cm.class_id
    LEFT JOIN master_fee_plans fp ON fs.fee_plan_id = fp.fee_plan_id
    WHERE fs.class_id = ? AND fs.status = 'Active'
    ORDER BY fs.fee_name
  `;
  
  db.query(sql, [class_id], (err, result) => {
    if (err) {
      console.error('Error fetching fee structures:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// GET single fee structure
app.get('/fee-structures/:id', (req, res) => {
  const { id } = req.params;
  
  const sql = `
    SELECT fs.*, cm.class_name, fp.fee_name as plan_name
    FROM master_fee_structure fs
    LEFT JOIN class_master cm ON fs.class_id = cm.class_id
    LEFT JOIN master_fee_plans fp ON fs.fee_plan_id = fp.fee_plan_id
    WHERE fs.id = ?
  `;
  
  db.query(sql, [id], (err, result) => {
    if (err) {
      console.error('Error fetching fee structure:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result[0] });
  });
});

// POST - Create new fee structure
app.post('/fee-structures', async (req, res) => {
  const { class_id, fee_name, fee_plan_id, amount, description, status, created_by } = req.body;
  
  if (!class_id || !fee_name || !fee_plan_id || !amount) {
    return res.status(400).json({ success: false, message: 'Missing required fields' });
  }
  
  try {
    const fee_structure_id = await generateMasterId(db, 'master_fee_structure', 'FS', 'fee_structure_id');
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO master_fee_structure 
      (fee_structure_id, class_id, fee_name, fee_plan_id, amount, description, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      fee_structure_id, class_id, fee_name, fee_plan_id, amount, description || '', 
      status || 'Active', currentDateTime, created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Fee structure added successfully', data: { id: result.insertId, fee_structure_id } });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// PUT - Update fee structure
app.put('/fee-structures/:id', (req, res) => {
  const { id } = req.params;
  const { class_id, fee_name, fee_plan_id, amount, description, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_fee_structure 
    SET class_id = ?, fee_name = ?, fee_plan_id = ?, amount = ?, description = ?, 
        status = ?, updated_by = ?, updated_at = ?
    WHERE id = ?
  `;
  
  db.query(sql, [class_id, fee_name, fee_plan_id, amount, description, status, updated_by || 'admin', currentDateTime, id], (err, result) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, message: 'Fee structure updated successfully' });
  });
});

// DELETE - Delete fee structure
app.delete('/fee-structures/:id', (req, res) => {
  const { id } = req.params;
  
  const sql = "DELETE FROM master_fee_structure WHERE id = ?";
  
  db.query(sql, [id], (err, result) => {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, message: 'Fee structure deleted successfully' });
  });
});



// =============================================
// FEE COLLECTION API ENDPOINTS
// =============================================

// GET payment methods
app.get('/payment-methods', (req, res) => {
  const sql = "SELECT * FROM payment_methods WHERE status = 'Active'";
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result });
  });
});

// GET student payments history
app.get('/student-payments/:student_id', (req, res) => {
  const { student_id } = req.params;
  const sql = "SELECT * FROM fee_payments WHERE student_id = ? ORDER BY payment_date DESC";
  db.query(sql, [student_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result });
  });
});

// GET student due details
app.get('/student-due/:student_id', (req, res) => {
  const { student_id } = req.params;
  const sql = "SELECT * FROM fee_due WHERE student_id = ?";
  db.query(sql, [student_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result[0] });
  });
});

// POST - Collect fee payment
app.post('/collect-fee', async (req, res) => {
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
app.get('/add-on-fees', function (req, res) {
  const sql = `
    SELECT af.*, cm.class_name
    FROM master_add_on_fee af
    LEFT JOIN class_master cm ON af.class_id = cm.class_id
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
app.get('/add-on-fees/by-class/:class_id', function (req, res) {
  const { class_id } = req.params;
  
  const sql = `
    SELECT af.*, cm.class_name
    FROM master_add_on_fee af
    LEFT JOIN class_master cm ON af.class_id = cm.class_id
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
app.get('/add-on-fees/:id', function (req, res) {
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
app.post('/add-on-fees', async function (req, res) {
  const {
    school_id,
    class_id,
    month,
    fee_name,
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
  if (!fee_name) {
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
      (school_id, add_on_fee_id, class_id, month, fee_name, amount, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, add_on_fee_id, class_id, month, fee_name, amount, status || 'Active', currentDateTime, created_by || '1'],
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
app.put('/add-on-fees/:id', function (req, res) {
  const { id } = req.params;
  const {
    class_id,
    month,
    fee_name,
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
      fee_name = ?,
      amount = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [class_id, month, fee_name, amount, status, updated_by || '1', currentDateTime, id],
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
app.delete('/add-on-fees/:id', function (req, res) {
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
app.get('/add-on-fees/by-month/:month', function (req, res) {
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
app.get('/student-payment-by-month', (req, res) => {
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
app.post('/save-monthly-payment', async (req, res) => {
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
app.get('/fee-due-report', (req, res) => {
  const { class_id, section_id, session_id, month } = req.query;
  
  // ✅ UPDATED: Include class_id in the query
  const sql = `
    SELECT 
      fd.*,
      sr.student_name,
      sr.father_name,
      sd.class_roll_number,
      cm.class_name,
      sm.section_name
    FROM fee_due fd
    INNER JOIN student_registration sr ON fd.student_id = sr.student_id
    LEFT JOIN student_details sd ON fd.student_id = sd.student_id
    LEFT JOIN class_master cm ON fd.class_id = cm.class_id
    LEFT JOIN section_master sm ON fd.section_id = sm.section_id
    WHERE fd.class_id = ? AND fd.section_id = ? AND fd.session_id = ? AND fd.month = ?
    ORDER BY sd.class_roll_number ASC
  `;
  
  db.query(sql, [class_id, section_id, session_id, month], (err, result) => {
    if (err) {
      console.error('Error fetching due report:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});
// ============================================  =
// STUDENTS WITH FEE API (For Fee Collection)
// =============================================

// GET all students with their fee structure
app.get('/students-with-fee', (req, res) => {
  const { class_id, section_id, session_id } = req.query;
  
  let sql = `
    SELECT 
      sr.student_id,
      sr.student_name,
      sr.father_name,
      sd.class_roll_number,
      sd.class_id,
      sd.section_id,
      sd.session_id,
      cm.class_name,
      sm.section_name,
      sess.session_name
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id
    LEFT JOIN class_master cm ON sd.class_id = cm.class_id
    LEFT JOIN section_master sm ON sd.section_id = sm.section_id
    LEFT JOIN master_session sess ON sd.session_id = sess.session_id
    WHERE sr.status = 'Active'
  `;
  
  const params = [];
  if (class_id) {
    sql += ` AND sd.class_id = ?`;
    params.push(class_id);
  }
  if (section_id) {
    sql += ` AND sd.section_id = ?`;
    params.push(section_id);
  }
  if (session_id) {
    sql += ` AND sd.session_id = ?`;
    params.push(session_id);
  }
  
  sql += ` ORDER BY sd.class_roll_number ASC`;
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching students:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// =============================================
// CLASS FEE STRUCTURE API (For Fee Collection)
// =============================================

// GET fee structure for a class
// GET fee structure for a class - FIXED
app.get('/class-fee-structure', (req, res) => {
  const { class_id } = req.query;
  
  const sql = `
    SELECT fs.*, fp.fee_name as plan_name
    FROM master_fee_structure fs
    LEFT JOIN master_fee_plans fp ON fs.fee_plan_id = fp.fee_plan_id
    WHERE fs.class_id = ? AND fs.status = 'Active'
    ORDER BY fs.fee_name
  `;
  
  db.query(sql, [class_id], (err, result) => {
    if (err) {
      console.error('Error fetching fee structure:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    console.log('Fee structure for class', class_id, ':', result.length, 'fees found');
    res.json({ success: true, data: result });
  });
});

// =============================================
// STUDENT FEE SUMMARY API (For Fee Collection)
// =============================================

// GET student fee summary (Regular + Add-On)
app.get('/student-fee-summary/:student_id', (req, res) => {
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

// GET payment history for a student by month
app.get('/student-payment-history/:student_id', (req, res) => {
  const { student_id } = req.params;
  const { class_id, section_id, session_id, month } = req.query;
  
  let sql = `
    SELECT * FROM fee_payments
    WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ?
  `;
  let params = [student_id, class_id, section_id, session_id];
  
  if (month) {
    sql += ` AND month = ?`;
    params.push(month);
  }
  
  sql += ` ORDER BY payment_date DESC`;
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching payment history:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});


// GET RECEIPT BY RECEIPT NUMBER (from fee_payments & school_registration)
// =============================================
app.get('/receipt/:receipt_number', (req, res) => {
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
app.get('/regular-fees', (req, res) => {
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
app.get('/add-on-fees-by-month', (req, res) => {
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

// GET student fee breakdown - FIXED
// =============================================
// STUDENT FEE BREAKDOWN - COMPLETE SESSION
// =============================================
app.get('/student-fee-breakdown/:student_id', (req, res) => {
  const { student_id } = req.params;
  const { class_id, section_id, session_id, month } = req.query;
  
  // ✅ Step 1: Get student admission date and details
  const studentSql = `
    SELECT sr.student_id, sr.student_name, sr.admission_No, sr.joining_date,
           sd.class_id, sd.section_id, sd.session_id
    FROM student_registration sr
    LEFT JOIN student_details sd ON sr.student_id = sd.student_id
    WHERE sr.student_id = ? AND sr.status = 'Active'
  `;
  
  db.query(studentSql, [student_id], (err, studentResult) => {
    if (err) {
      console.error('Error fetching student:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    if (!studentResult || studentResult.length === 0) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }
    
    const student = studentResult[0];
    const joiningDate = student.joining_date || new Date().toISOString().split('T')[0];
    const joiningMonth = new Date(joiningDate).getMonth(); // 0-11
    const currentMonth = new Date().getMonth();
    
    // ✅ Step 2: Get all months from joining date to current month
    const monthsList = [];
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    
    for (let m = joiningMonth; m <= currentMonth; m++) {
      monthsList.push(monthNames[m]);
    }
    
    // If specific month requested, only that month
    const targetMonths = month && month !== 'All' ? [month] : monthsList;
    
    // ✅ Step 3: Get regular fees for the class
    const regularSql = `
      SELECT fs.*, fp.fee_name as plan_name
      FROM master_fee_structure fs
      LEFT JOIN master_fee_plans fp ON fs.fee_plan_id = fp.fee_plan_id
      WHERE fs.class_id = ? AND fs.status = 'Active'
      ORDER BY fs.fee_name
    `;
    
    db.query(regularSql, [class_id], (err, regularFees) => {
      if (err) {
        console.error('Error fetching regular fees:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      // ✅ Step 4: Get add-on fees for all months (class-wise)
      const placeholders = targetMonths.map(() => '?').join(',');
      const addOnSql = `
        SELECT * FROM master_add_on_fee 
        WHERE class_id = ? AND month IN (${placeholders}) AND status = 'Active'
      `;
      
      db.query(addOnSql, [class_id, ...targetMonths], (err, addOnFees) => {
        if (err) {
          console.error('Error fetching add-on fees:', err);
          return res.status(500).json({ success: false, error: err.message });
        }
        
        // ✅ Step 5: Get all payments for this student
        const paidSql = `
          SELECT fee_name, fee_type, month, SUM(CAST(paid_amount AS DECIMAL(10,2))) as paid_amount
          FROM fee_payments
          WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? 
          AND month IN (${placeholders}) AND status = 'Active'
          GROUP BY fee_name, fee_type, month
        `;
        
        db.query(paidSql, [student_id, class_id, section_id, session_id, ...targetMonths], (err, paidResults) => {
          if (err) {
            console.error('Error fetching paid amounts:', err);
            return res.status(500).json({ success: false, error: err.message });
          }
          
          // Create paid map with month key
          const paidMap = {};
          paidResults.forEach(p => {
            const key = `${p.month}|${p.fee_type}|${p.fee_name}`;
            paidMap[key] = parseFloat(p.paid_amount) || 0;
          });
          
          let allFees = [];
          let totalAmount = 0;
          let totalPaid = 0;
          
          // ✅ Step 6: Calculate fees for each month
          targetMonths.forEach(monthName => {
            // Regular fees for this month
            regularFees.forEach(fee => {
              const key = `${monthName}|regular|${fee.fee_name}`;
              const paidAmount = paidMap[key] || 0;
              const totalAmountFee = parseFloat(fee.amount) || 0;
              
              allFees.push({
                id: fee.id,
                fee_structure_id: fee.fee_structure_id,
                fee_name: fee.fee_name,
                fee_type: 'regular',
                month: monthName,
                plan_name: fee.plan_name,
                amount: totalAmountFee,
                paid_amount: paidAmount,
                due_amount: totalAmountFee - paidAmount,
                is_paid: paidAmount >= totalAmountFee
              });
              
              totalAmount += totalAmountFee;
              totalPaid += paidAmount;
            });
            
            // Add-on fees for this month
            const monthAddOns = addOnFees.filter(f => f.month === monthName);
            monthAddOns.forEach(fee => {
              const key = `${monthName}|add_on|${fee.fee_name}`;
              const paidAmount = paidMap[key] || 0;
              const totalAmountFee = parseFloat(fee.amount) || 0;
              
              allFees.push({
                id: fee.id,
                add_on_fee_id: fee.add_on_fee_id,
                fee_name: fee.fee_name,
                fee_type: 'add_on',
                month: monthName,
                amount: totalAmountFee,
                paid_amount: paidAmount,
                due_amount: totalAmountFee - paidAmount,
                is_paid: paidAmount >= totalAmountFee
              });
              
              totalAmount += totalAmountFee;
              totalPaid += paidAmount;
            });
          });
          
          const totalDue = totalAmount - totalPaid;
          
          // ✅ Step 7: Group by month for summary
          const monthSummary = {};
          targetMonths.forEach(monthName => {
            const monthFees = allFees.filter(f => f.month === monthName);
            const monthTotal = monthFees.reduce((sum, f) => sum + f.amount, 0);
            const monthPaid = monthFees.reduce((sum, f) => sum + f.paid_amount, 0);
            const monthDue = monthTotal - monthPaid;
            
            monthSummary[monthName] = {
              total: monthTotal,
              paid: monthPaid,
              due: monthDue,
              status: monthDue <= 0 ? 'Paid' : monthPaid > 0 ? 'Partial' : 'Not Paid'
            };
          });
          
          res.json({
            success: true,
            data: {
              student_id: student.student_id,
              student_name: student.student_name,
              class_id: class_id,
              section_id: section_id,
              session_id: session_id,
              joining_date: joiningDate,
              months: targetMonths,
              month_summary: monthSummary,
              fees: allFees,
              summary: {
                total_amount: totalAmount,
                total_paid: totalPaid,
                total_due: totalDue,
                payment_status: totalDue <= 0 ? 'Paid' : totalPaid > 0 ? 'Partial' : 'Not Paid'
              }
            }
          });
        });
      });
    });
  });
});
// =============================================
// NEW API 4: SAVE BULK PAYMENT

// =============================================
// SAVE BULK PAYMENT - COMPLETELY FIXED
// =============================================
app.post('/save-bulk-payment', async (req, res) => {
  const { 
    student_id, class_id, section_id, session_id, month,
    payments, payment_date, payment_method, receipt_number,
    transaction_id, remarks, created_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const year = new Date().getFullYear();
  const finalReceiptNumber = receipt_number || `RCPT${Date.now()}`;
  
  if (!student_id || !payments || payments.length === 0) {
    return res.status(400).json({ success: false, message: 'No payment data provided' });
  }
  
  try {
    // Step 1: Insert all payments into fee_payments
    for (const payment of payments) {
      if (!payment.paid_amount || payment.paid_amount <= 0) continue;
      
      const payment_id = await generateMasterId(db, 'fee_payments', 'PAY', 'payment_id');
      
      const sql = `
        INSERT INTO fee_payments 
        (payment_id, student_id, class_id, section_id, session_id, month, year,
         fee_type, fee_name, fee_structure_id, add_on_fee_id, amount, paid_amount, 
         payment_date, payment_method, receipt_number, transaction_id, remarks, 
         status, created_at, created_by) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      await new Promise((resolve, reject) => {
        db.query(sql, [
          payment_id, student_id, class_id, section_id, session_id, month, year,
          payment.fee_type, payment.fee_name, payment.fee_structure_id || null, payment.add_on_fee_id || null,
          payment.amount, payment.paid_amount, payment_date, payment_method,
          finalReceiptNumber, transaction_id || null, remarks || null,
          'Active', currentDateTime, created_by || 'admin'
        ], (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }
    
    // Step 2: Calculate totals from fee_payments table
    const getTotals = () => {
      return new Promise((resolve, reject) => {
        const totalSql = `
          SELECT 
            COALESCE(SUM(CAST(paid_amount AS DECIMAL(10,2))), 0) as total_paid
          FROM fee_payments
          WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? 
            AND month = ? AND status = 'Active'
        `;
        
        db.query(totalSql, [student_id, class_id, section_id, session_id, month], (err, result) => {
          if (err) reject(err);
          else resolve(result[0]);
        });
      });
    };
    
    const totals = await getTotals();
    const totalPaid = parseFloat(totals.total_paid || 0);
    
    // ✅ UPDATED: Get regular fee total from fee_structure with class_id
    const getRegularTotal = () => {
      return new Promise((resolve, reject) => {
        const regularSql = `
          SELECT COALESCE(SUM(CAST(amount AS DECIMAL(10,2))), 0) as total 
          FROM master_fee_structure 
          WHERE class_id = ? AND status = 'Active'
        `;
        db.query(regularSql, [class_id], (err, result) => {
          if (err) reject(err);
          else resolve(parseFloat(result[0]?.total || 0));
        });
      });
    };
    
    // ✅ UPDATED: Get add-on fee total for month AND class
    const getAddOnTotal = () => {
      return new Promise((resolve, reject) => {
        const addOnSql = `
          SELECT COALESCE(SUM(CAST(amount AS DECIMAL(10,2))), 0) as total 
          FROM master_add_on_fee 
          WHERE class_id = ? AND month = ? AND status = 'Active'
        `;
        db.query(addOnSql, [class_id, month], (err, result) => {
          if (err) reject(err);
          else resolve(parseFloat(result[0]?.total || 0));
        });
      });
    };
    
    const regularTotal = await getRegularTotal();
    const addOnTotal = await getAddOnTotal();
    const totalFee = regularTotal + addOnTotal;
    const dueAmount = totalFee - totalPaid;
    const status = dueAmount <= 0 ? 'Paid' : totalPaid > 0 ? 'Partial' : 'Not Paid';
    
    // Step 5: Update or Insert into fee_due
    const checkSql = "SELECT id FROM fee_due WHERE student_id = ? AND class_id = ? AND section_id = ? AND session_id = ? AND month = ?";
    
    const existingDue = await new Promise((resolve, reject) => {
      db.query(checkSql, [student_id, class_id, section_id, session_id, month], (err, result) => {
        if (err) reject(err);
        else resolve(result[0]);
      });
    });
    
    if (existingDue) {
      // Update existing
      const updateSql = `
        UPDATE fee_due 
        SET regular_fee = ?, add_on_fee = ?, total_fee = ?, 
            paid_fee = ?, due_fee = ?, status = ?, updated_at = ?
        WHERE id = ?
      `;
      await new Promise((resolve, reject) => {
        db.query(updateSql, [regularTotal, addOnTotal, totalFee, totalPaid, dueAmount, status, currentDateTime, existingDue.id], (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    } else {
      // Insert new
      const due_id = `DUE${Date.now()}`;
      const insertSql = `
        INSERT INTO fee_due 
        (due_id, student_id, class_id, section_id, session_id, month, 
         regular_fee, add_on_fee, total_fee, paid_fee, due_fee, status, 
         created_at, created_by) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      await new Promise((resolve, reject) => {
        db.query(insertSql, [
          due_id, student_id, class_id, section_id, session_id, month,
          regularTotal, addOnTotal, totalFee, totalPaid, dueAmount, status,
          currentDateTime, created_by || 'admin'
        ], (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }
    
    res.json({ 
      success: true, 
      message: 'Payment recorded successfully', 
      data: { 
        receipt_number: finalReceiptNumber,
        total_paid: totalPaid,
        total_due: dueAmount
      }
    });
  } catch (error) {
    console.error('Error saving bulk payment:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// MASTER ADD-ON FEE TABLE - Ensure columns exist
// =============================================



// GET promotion history from student_details_log
app.get('/promotion-history', async (req, res) => {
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
app.get('/student-details-log', async (req, res) => {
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

// 1. GET all exams
app.get('/exams', (req, res) => {
  const sql = `
    SELECT 
      e.id,
      e.class_id,
      e.section_id,
      e.session_id,
      e.exam_name,
      e.academic_year,
      e.start_date,
      e.end_date,
      e.status,
      e.created_at,
      cm.class_name,
      sm.section_name,
      sess.session_name
    FROM exam_master e
    LEFT JOIN class_master cm ON e.class_id = cm.class_id
    LEFT JOIN section_master sm ON e.section_id = sm.section_id
    LEFT JOIN master_session sess ON e.session_id = sess.session_id
    ORDER BY e.id DESC
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching exams:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// 2. GET exam by ID
app.get('/exams/:id', (req, res) => {
  const { id } = req.params;
  const sql = "SELECT * FROM exam_master WHERE id = ?";
  db.query(sql, [id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result[0] });
  });
});

// 3. POST - Create new exam
app.post('/exams', (req, res) => {
  const { school_id, class_id, section_id, session_id, exam_name, academic_year, start_date, end_date, status, created_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    INSERT INTO exam_master 
    (school_id, class_id, section_id, session_id, exam_name, academic_year, start_date, end_date, status, created_at, created_by) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  
  db.query(sql, [school_id || 1, class_id, section_id, session_id, exam_name, academic_year, start_date, end_date, status || 'Active', currentDateTime, created_by || 'admin'], (err, result) => {
    if (err) {
      console.error('Insert error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, message: 'Exam created successfully', data: { id: result.insertId } });
  });
});

// 4. PUT - Update exam
app.put('/exams/:id', (req, res) => {
  const { id } = req.params;
  const { class_id, section_id, session_id, exam_name, academic_year, start_date, end_date, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE exam_master 
    SET class_id = ?, section_id = ?, session_id = ?, exam_name = ?, academic_year = ?, 
        start_date = ?, end_date = ?, status = ?, updated_by = ?, updated_at = ?
    WHERE id = ?
  `;
  
  db.query(sql, [class_id, section_id, session_id, exam_name, academic_year, start_date, end_date, status, updated_by || 'admin', currentDateTime, id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Exam updated successfully' });
  });
});

// 5. DELETE - Delete exam
app.delete('/exams/:id', (req, res) => {
  const { id } = req.params;
  
  // First delete related subjects
  db.query("DELETE FROM exam_subjects WHERE exam_id IN (SELECT exam_id FROM exam_master WHERE id = ?) OR exam_id = ?", [id, id], (err) => {
    if (err) console.error('Error deleting exam subjects:', err);
    
    db.query("DELETE FROM exam_master WHERE id = ?", [id], (err, result) => {
      if (err) return res.status(500).json({ success: false, error: err.message });
      res.json({ success: true, message: 'Exam deleted successfully' });
    });
  });
});

// 6. GET subjects for an exam
app.get('/exam-subjects', (req, res) => {
  const { exam_id } = req.query;
  
  let sql = `
    SELECT es.*, s.subject_name, s.subject_id
    FROM exam_subjects es
    LEFT JOIN master_subjects s ON es.subject_id = s.subject_id
    WHERE 1=1
  `;
  let params = [];
  
  if (exam_id) {
    sql += " AND es.exam_id = ?";
    params.push(exam_id);
  }
  
  sql += " ORDER BY s.subject_name";
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching exam subjects:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// 7. POST - Add subject to exam
app.post('/exam-subjects', (req, res) => {
  const { exam_id, subject_id, total_marks, passing_marks, created_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  if (!exam_id || !subject_id || !total_marks || !passing_marks) {
    return res.status(400).json({ success: false, message: 'Missing required fields' });
  }
  
  // Check if already exists
  const checkSql = "SELECT id FROM exam_subjects WHERE exam_id = ? AND subject_id = ?";
  db.query(checkSql, [exam_id, subject_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    
    if (result.length > 0) {
      return res.status(400).json({ success: false, message: 'Subject already added to this exam' });
    }
    
    const sql = `
      INSERT INTO exam_subjects (exam_id, subject_id, total_marks, passing_marks, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [exam_id, subject_id, total_marks, passing_marks, currentDateTime, created_by || 'admin'], (err, result) => {
      if (err) return res.status(500).json({ success: false, error: err.message });
      res.json({ success: true, message: 'Subject added to exam', data: { id: result.insertId } });
    });
  });
});

// 8. DELETE - Remove subject from exam
app.delete('/exam-subjects/:id', (req, res) => {
  const { id } = req.params;
  const sql = "DELETE FROM exam_subjects WHERE id = ?";
  
  db.query(sql, [id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Subject removed from exam' });
  });
});

// 9. GET students for result entry
app.get('/exam-students', (req, res) => {
  const { class_id, section_id, session_id } = req.query;
  
  if (!class_id || !section_id || !session_id) {
    return res.status(400).json({ success: false, message: 'Class, Section and Session are required' });
  }
  
  const sql = `
    SELECT 
      sr.student_id,
      sr.student_name,
      sr.father_name,
      sd.class_roll_number
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id
    WHERE sd.class_id = ? AND sd.section_id = ? AND sd.session_id = ? AND sr.status = 'Active'
    ORDER BY sd.class_roll_number ASC
  `;
  
  db.query(sql, [class_id, section_id, session_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// 10. GET results for an exam
app.get('/exam-results', (req, res) => {
  const { exam_id } = req.query;
  
  if (!exam_id) {
    return res.status(400).json({ success: false, message: 'Exam ID is required' });
  }
  
  const sql = `
    SELECT 
      r.*,
      s.subject_name,
      sr.student_name,
      sd.class_roll_number
    FROM result_master r
    LEFT JOIN master_subjects s ON r.subject_id = s.subject_id
    LEFT JOIN student_registration sr ON r.student_id = sr.student_id
    LEFT JOIN student_details sd ON r.student_id = sd.student_id
    WHERE r.exam_id = ?
  `;
  
  db.query(sql, [exam_id], (err, result) => {
    if (err) {
      console.error('Error fetching exam results:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    // Group by student
    const grouped = {};
    result.forEach(row => {
      if (!grouped[row.student_id]) {
        grouped[row.student_id] = {
          student_id: row.student_id,
          student_name: row.student_name,
          class_roll_number: row.class_roll_number,
          total_marks: 0,
          obtained_marks: 0,
          subjects: []
        };
      }
      grouped[row.student_id].subjects.push({
        subject_id: row.subject_id,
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
    
    // Calculate overall percentage and result
    Object.values(grouped).forEach(student => {
      student.percentage = student.total_marks > 0 ? ((student.obtained_marks / student.total_marks) * 100).toFixed(2) : 0;
      student.result_status = student.subjects.some(s => s.status === 'Fail') ? 'Fail' : 'Pass';
    });
    
    res.json({ success: true, data: Object.values(grouped) });
  });
});

// 11. POST - Save student result (FIXED - NO AWAIT)
app.post('/save-result', (req, res) => {
  const { exam_id, student_id, subject_id, obtained_marks, total_marks, passing_marks, created_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  if (!exam_id || !student_id || !subject_id) {
    return res.status(400).json({ success: false, message: 'Missing required fields' });
  }
  
  const percentage = (obtained_marks / total_marks) * 100;
  const subject_status = obtained_marks >= passing_marks ? 'Pass' : 'Fail';
  
  // Get grade from grade_master
  const gradeSql = "SELECT grade FROM grade_master WHERE ? BETWEEN min_marks AND max_marks AND status = 'Active' LIMIT 1";
  db.query(gradeSql, [percentage], (err, gradeResult) => {
    if (err) {
      console.error('Error fetching grade:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    const grade = gradeResult?.length > 0 ? gradeResult[0].grade : 'N/A';
    
    const checkSql = "SELECT id FROM result_master WHERE exam_id = ? AND student_id = ? AND subject_id = ?";
    db.query(checkSql, [exam_id, student_id, subject_id], (err, result) => {
      if (err) return res.status(500).json({ success: false, error: err.message });
      
      if (result.length > 0) {
        const updateSql = `
          UPDATE result_master 
          SET obtained_marks = ?, percentage = ?, grade = ?, subject_status = ?, updated_by = ?, updated_at = ?
          WHERE id = ?
        `;
        db.query(updateSql, [obtained_marks, percentage.toFixed(2), grade, subject_status, created_by || 'admin', currentDateTime, result[0].id], (err) => {
          if (err) return res.status(500).json({ success: false, error: err.message });
          res.json({ success: true, message: 'Result updated successfully' });
        });
      } else {
        // Generate result_id without await - use synchronous approach
        const result_id = `RES${Date.now()}${Math.floor(Math.random() * 1000)}`;
        const insertSql = `
          INSERT INTO result_master 
          (result_id, exam_id, student_id, subject_id, total_marks, obtained_marks, percentage, grade, subject_status, created_at, created_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        db.query(insertSql, [result_id, exam_id, student_id, subject_id, total_marks, obtained_marks, percentage.toFixed(2), grade, subject_status, currentDateTime, created_by || 'admin'], (err) => {
          if (err) return res.status(500).json({ success: false, error: err.message });
          res.json({ success: true, message: 'Result saved successfully' });
        });
      }
    });
  });
});

// 12. GET student marksheet (individual)
app.get('/student-marksheet', (req, res) => {
  const { exam_id, student_id } = req.query;
  
  if (!exam_id || !student_id) {
    return res.status(400).json({ success: false, message: 'Exam ID and Student ID are required' });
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
    WHERE r.exam_id = ? AND r.student_id = ?
  `;
  
  db.query(sql, [exam_id, student_id], (err, result) => {
    if (err) {
      console.error('Error fetching student marksheet:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    if (result.length === 0) {
      return res.json({ success: true, data: null, message: 'No results found' });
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
    
    studentInfo.percentage = studentInfo.total_marks > 0 ? ((studentInfo.obtained_marks / studentInfo.total_marks) * 100).toFixed(2) : 0;
    studentInfo.result = studentInfo.subjects.some(s => s.status === 'Fail') ? 'Fail' : 'Pass';
    studentInfo.grade = studentInfo.subjects[0]?.grade || 'N/A';
    
    res.json({ success: true, data: studentInfo });
  });
});

// =============================================
// EXAM SCHEDULE API
// =============================================

// 1. GET exam schedule with filters
app.get('/exam-schedule', (req, res) => {
  const { exam_id, class_id, section_id } = req.query;
  
  let sql = `
    SELECT 
      es.*,
      s.subject_name,
      cm.class_name,
      sm.section_name,
      cr.room_name as classroom_name
    FROM exam_schedule es
    LEFT JOIN master_subjects s ON es.subject_id = s.subject_id
    LEFT JOIN class_master cm ON es.class_id = cm.class_id
    LEFT JOIN section_master sm ON es.section_id = sm.section_id
    LEFT JOIN master_class_room cr ON es.room_id = cr.class_room_id
    WHERE 1=1
  `;
  let params = [];
  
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
  
  sql += " ORDER BY es.exam_date, es.start_time";
  
  db.query(sql, params, (err, result) => {
    if (err) {
      console.error('Error fetching exam schedule:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// 2. POST - Create new exam schedule
app.post('/exam-schedule', (req, res) => {
  const { 
    exam_id, class_id, section_id, subject_id, 
    exam_date, start_time, end_time, room_id, room_name, created_by 
  } = req.body;
  
  if (!exam_id || !subject_id || !exam_date || !start_time || !end_time) {
    return res.status(400).json({ 
      success: false, 
      message: 'Missing required fields: exam_id, subject_id, exam_date, start_time, end_time' 
    });
  }
  
  const currentDateTime = getCurrentDateTime();
  const schedule_id = `SCH${Date.now()}${Math.floor(Math.random() * 1000)}`;
  
  const sql = `
    INSERT INTO exam_schedule 
    (schedule_id, exam_id, class_id, section_id, subject_id, exam_date, 
     start_time, end_time, room_id, room_name, status, created_at, created_by) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  
  db.query(sql, [
    schedule_id, exam_id, class_id || null, section_id || null, subject_id, 
    exam_date, start_time, end_time, room_id || null, room_name || null,
    'Active', currentDateTime, created_by || 'admin'
  ], (err, result) => {
    if (err) {
      console.error('Error creating exam schedule:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ 
      success: true, 
      message: 'Exam schedule added successfully',
      data: { id: result.insertId, schedule_id: schedule_id }
    });
  });
});

// 3. DELETE - Delete exam schedule
app.delete('/exam-schedule/:id', (req, res) => {
  const { id } = req.params;
  const sql = "DELETE FROM exam_schedule WHERE id = ?";
  
  db.query(sql, [id], (err, result) => {
    if (err) {
      console.error('Error deleting exam schedule:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, message: 'Exam schedule deleted successfully' });
  });
});




// GET all authors
app.get('/authors', function (req, res) {
  const sql = "SELECT * FROM master_author ORDER BY id DESC";
  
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

// POST - Create new author
app.post('/authors', async function (req, res) {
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
app.put('/authors/:id', function (req, res) {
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
app.delete('/authors/:id', function (req, res) {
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
app.get('/publishers', function (req, res) {
  const sql = "SELECT * FROM master_publisher ORDER BY id DESC";
  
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

// POST - Create new publisher
app.post('/publishers', async function (req, res) {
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
app.put('/publishers/:id', function (req, res) {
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
app.delete('/publishers/:id', function (req, res) {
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
app.get('/editions', function (req, res) {
  const sql = "SELECT * FROM master_edition ORDER BY id DESC";
  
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

// POST - Create new edition
app.post('/editions', async function (req, res) {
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
app.put('/editions/:id', function (req, res) {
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
app.delete('/editions/:id', function (req, res) {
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
app.get('/locations', function (req, res) {
  const sql = "SELECT * FROM master_location ORDER BY id DESC";
  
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

// POST - Create new location
app.post('/locations', async function (req, res) {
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
app.put('/locations/:id', function (req, res) {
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
app.delete('/locations/:id', function (req, res) {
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
app.get('/class-racks', function (req, res) {
  const sql = "SELECT * FROM class_rack_no ORDER BY id DESC";
  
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

// POST - Create new rack number
app.post('/class-racks', async function (req, res) {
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
app.put('/class-racks/:id', function (req, res) {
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
app.delete('/class-racks/:id', function (req, res) {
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
app.get('/fines', function (req, res) {
  const sql = "SELECT * FROM master_fine ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching fines:', err);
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

// POST - Create new fine
app.post('/fines', async function (req, res) {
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
app.put('/fines/:id', function (req, res) {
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
app.delete('/fines/:id', function (req, res) {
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
app.get('/library-categories', function (req, res) {
  const sql = "SELECT * FROM library_categories ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching library categories:', err);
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

// GET single library category
app.get('/library-categories/:id', function (req, res) {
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
app.post('/library-categories', async function (req, res) {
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
app.put('/library-categories/:id', function (req, res) {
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
app.delete('/library-categories/:id', function (req, res) {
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

app.get('/library-issued-books', async (req, res) => {
  const sql = `
    SELECT 
      ib.*,
      b.title as book_title,
      b.book_id as book_code,
      sr.student_name,
      cm.class_name,
      sm.section_name,
      sess.session_name,
      mf.fine_name
    FROM library_issued_books ib
    LEFT JOIN master_library_books b ON ib.book_id = b.book_id
    LEFT JOIN student_registration sr ON ib.student_id = sr.student_id
    LEFT JOIN class_master cm ON ib.class_id = cm.class_id
    LEFT JOIN section_master sm ON ib.section_id = sm.section_id
    LEFT JOIN master_session sess ON ib.session_id = sess.session_id
    LEFT JOIN master_fine mf ON ib.fine_id = mf.fine_id
    ORDER BY ib.id DESC
  `;
  
  db.query(sql, async (err, result) => {
    if (err) {
      console.error('Error fetching issued books:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    
    const fineAmountPerDay = await getActiveFineAmount(db);
    
    const processedResults = result.map(book => {
      if (book.status === 'Issued' && !book.return_date) {
        const due = new Date(book.due_date);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        due.setHours(0, 0, 0, 0);
        
        let daysOverdue = 0;
        let fineAmount = 0;
        
        if (today > due) {
          daysOverdue = Math.ceil((today - due) / (1000 * 60 * 60 * 24));
          fineAmount = daysOverdue * fineAmountPerDay;
        }
        
        return {
          ...book,
          days_overdue: daysOverdue,
          fine_amount: fineAmount,
          fine_paid: book.fine_paid || 'No'
        };
      }
      return book;
    });
    
    res.json({ success: true, data: processedResults });
  });
});

// =============================================
// ISSUE BOOK
// =============================================

app.post('/library-issue-book', async (req, res) => {
  const { book_id, student_id, class_id, section_id, session_id, issue_date, due_date, created_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  console.log('Issue Book Request:', { book_id, student_id, class_id, section_id, session_id, issue_date, due_date });
  
  if (!book_id || !student_id || !class_id || !section_id || !session_id || !issue_date || !due_date) {
    return res.status(400).json({ 
      success: false, 
      message: 'Missing required fields' 
    });
  }
  
  const checkSql = "SELECT available_copies FROM master_library_books WHERE book_id = ?";
  db.query(checkSql, [book_id], async (err, bookResult) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    if (bookResult.length === 0) return res.status(404).json({ success: false, message: 'Book not found' });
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
        issue_id, book_id, 1, session_id, student_id, class_id, section_id,
        issue_date, due_date, 'Issued', fine_id, 'No',
        currentDateTime, created_by || 'admin'
      ], (err, result) => {
        if (err) {
          console.error('Insert error:', err);
          return res.status(500).json({ success: false, error: err.message });
        }
        
        const updateSql = "UPDATE master_library_books SET available_copies = available_copies - 1, issued_copies = issued_copies + 1 WHERE book_id = ?";
        db.query(updateSql, [book_id]);
        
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

app.post('/library-return-book', (req, res) => {
  const { issue_id, book_id } = req.body;
  const currentDateTime = getCurrentDateTime();
  const returnDate = currentDateTime.split(' ')[0];
  
  console.log('Return Book Request:', { issue_id, book_id, returnDate });
  
  if (!issue_id || !book_id) {
    return res.status(400).json({ success: false, message: 'Issue ID and Book ID are required' });
  }
  
  const getIssueSql = "SELECT due_date FROM library_issued_books WHERE id = ?";
  db.query(getIssueSql, [issue_id], async (err, issueResult) => {
    if (err) {
      console.error('Error fetching issue:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (issueResult.length === 0) {
      return res.status(404).json({ success: false, message: 'Issue record not found' });
    }
    
    const dueDate = issueResult[0].due_date;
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
    
    const updateSql = `
      UPDATE library_issued_books 
      SET return_date = ?, status = ?, days_overdue = ?, fine_amount = ? 
      WHERE id = ?
    `;
    
    db.query(updateSql, [returnDate, 'Returned', daysOverdue, fineAmount, issue_id], (err, result) => {
      if (err) {
        console.error('Error updating return:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      const updateBookSql = "UPDATE master_library_books SET available_copies = available_copies + 1, issued_copies = issued_copies - 1 WHERE book_id = ?";
      db.query(updateBookSql, [book_id], (err) => {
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
// GET ALL FINE PAYMENTS
// =============================================

app.get('/library-fine-payments', (req, res) => {
  const sql = `
    SELECT fp.*, sr.student_name, b.title as book_title
    FROM library_fine_payments fp
    LEFT JOIN student_registration sr ON fp.student_id = sr.student_id
    LEFT JOIN master_library_books b ON fp.book_id = b.book_id
    ORDER BY fp.id DESC
  `;
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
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

app.get('/library-books', (req, res) => {
  const sql = `
    SELECT 
      b.*,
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
    ORDER BY b.id DESC
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching books:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

app.post('/library-books', async (req, res) => {
  const { 
    title, author_id, publisher_id, category_id, edition_id, 
    total_copies, available_copies, location_id, rack_no_id, price, 
    created_by 
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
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
      book_id, 1, title, author_id || null, publisher_id || null, category_id, edition_id || null,
      total_copies, finalAvailableCopies, issued_copies, 
      location_id || null, rack_no_id || null, price || null,
      'Active', currentDateTime.split(' ')[0], currentDateTime, created_by || 'admin'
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

app.put('/library-books/:id', (req, res) => {
  const { id } = req.params;
  const { 
    title, author_id, publisher_id, category_id, edition_id, 
    total_copies, available_copies, location_id, rack_no_id, price, 
    status, updated_by 
  } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE master_library_books 
    SET title = ?, author_id = ?, publisher_id = ?, category_id = ?, edition_id = ?, 
        total_copies = ?, available_copies = ?, location_id = ?, rack_no_id = ?, 
        price = ?, status = ?, updated_at = ?, updated_by = ?
    WHERE id = ?
  `;
  
  db.query(sql, [
    title, author_id || null, publisher_id || null, category_id, edition_id || null,
    total_copies, available_copies, location_id || null, rack_no_id || null, price || null,
    status || 'Active', currentDateTime, updated_by || 'admin', id
  ], (err) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, message: 'Book updated successfully' });
  });
});

app.delete('/library-books/:id', (req, res) => {
  const { id } = req.params;
  
  const checkSql = "SELECT COUNT(*) as count FROM library_issued_books WHERE book_id = (SELECT book_id FROM master_library_books WHERE id = ?)";
  db.query(checkSql, [id], (err, result) => {
    if (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
    
    if (result[0].count > 0) {
      return res.status(400).json({ 
        success: false, 
        message: `Cannot delete: This book is issued to ${result[0].count} student(s)` 
      });
    }
    
    const sql = "DELETE FROM master_library_books WHERE id = ?";
    db.query(sql, [id], (err) => {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Book deleted successfully' });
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

app.get('/library-card-requests', (req, res) => {
  const sql = `
    SELECT cr.*, sr.student_name, cm.class_name, sess.session_name
    FROM library_card_requests cr
    LEFT JOIN student_registration sr ON cr.student_id = sr.student_id
    LEFT JOIN class_master cm ON cr.class_id = cm.class_id
    LEFT JOIN master_session sess ON cr.session_id = sess.session_id
    ORDER BY cr.id DESC
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching card requests:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

app.post('/library-card-requests', async (req, res) => {
  const { student_id, class_id, session_id, card_fee, payment_mode, created_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  console.log('Card request data:', req.body);
  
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
      (request_id, student_id, class_id, session_id, card_fee, fee_paid, payment_date, 
       payment_mode, receipt_number, card_status, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      request_id, student_id, class_id, session_id || null, card_fee || '100', 'Yes', currentDateTime.split(' ')[0],
      payment_mode || 'cash', receipt_number, 'Pending', 'Active', currentDateTime, created_by || 'admin'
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

app.put('/library-card-requests/:id/status', (req, res) => {
  const { id } = req.params;
  const { card_status } = req.body;
  const currentDateTime = getCurrentDateTime();
  const expiryDate = new Date();
  expiryDate.setFullYear(expiryDate.getFullYear() + 1);
  
  const sql = `
    UPDATE library_card_requests 
    SET card_status = ?, card_issued_date = ?, card_expiry_date = ?, updated_at = ?
    WHERE id = ?
  `;
  
  db.query(sql, [card_status, currentDateTime.split(' ')[0], expiryDate.toISOString().split('T')[0], currentDateTime, id], (err) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, message: `Card ${card_status} successfully` });
  });
});

// =============================================
// PAY FINE - SINGLE CORRECT API
// =============================================

app.post('/library-pay-fine', async (req, res) => {
  const { issue_id, book_id, student_id, fine_amount, paid_amount, payment_method, created_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  const paymentDate = currentDateTime.split(' ')[0];
  
  console.log('Pay Fine Request:', { 
    issue_id, book_id, student_id, fine_amount, paid_amount, payment_method 
  });
  
  // Validation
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
       payment_method, receipt_number, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      payment_id, issue_id, book_id, student_id, fine_amount || paid_amount, paid_amount, paymentDate,
      payment_method, receipt_number, 'Paid', currentDateTime, created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      // Update issued book - mark fine as paid
      const updateIssueSql = "UPDATE library_issued_books SET fine_paid = 'Yes' WHERE id = ?";
      db.query(updateIssueSql, [issue_id], (err) => {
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



// =========================
// EXPENSE HEAD MASTER API
// =========================

// GET all expense heads
app.get('/expense-heads', function (req, res) {
  const sql = "SELECT * FROM expense_head ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching expense heads:', err);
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

// GET single expense head
app.get('/expense-heads/:id', function (req, res) {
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
app.post('/expense-heads', async function (req, res) {
  const {
    school_id,
    expense_head_name,
    status,
    created_by
  } = req.body;
  
  try {
    const expense_head_id = await generateExpenseHeadId(db);
    const currentDateTime = getCurrentDateTime();
    
    const sql = `
      INSERT INTO expense_head
      (school_id, expense_head_id, expense_head_name, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    db.query(
      sql,
      [school_id || 1, expense_head_id, expense_head_name, status || 'Active', currentDateTime, created_by || '1'],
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
          message: 'Expense head added successfully',
          data: {
            id: result.insertId,
            expense_head_id: expense_head_id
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

// PUT - Update expense head
app.put('/expense-heads/:id', function (req, res) {
  const id = req.params.id;
  const {
    expense_head_name,
    status,
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE expense_head
    SET
      expense_head_name = ?,
      status = ?,
      updated_by = ?,
      updated_at = ?
    WHERE id = ?
  `;
  
  db.query(
    sql,
    [expense_head_name, status, updated_by || '1', currentDateTime, id],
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
        message: 'Expense head updated successfully',
        result
      });
    }
  );
});

// DELETE - Delete expense head
app.delete('/expense-heads/:id', function (req, res) {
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


// GET all expenses with joins
app.get('/expenses', (req, res) => {
  const sql = `
    SELECT e.*, eh.expense_head_name
    FROM expenses e
    LEFT JOIN expense_head eh ON e.expense_head_id = eh.expense_head_id
    ORDER BY e.id DESC
  `;
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result });
  });
});

// POST - Create expense
app.post('/expenses', async (req, res) => {
  const { expense_head_id, expense_date, amount, description, session_id, month, year, status, created_by } = req.body;
  const expense_id = `EXP${Date.now()}`;
  const currentDateTime = getCurrentDateTime();
  
  const sql = `INSERT INTO expenses (expense_id, school_id, expense_head_id, expense_date, amount, description, session_id, month, year, status, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
  
  db.query(sql, [expense_id, 1, expense_head_id, expense_date, amount, description, session_id, month, year, status || 'Active', currentDateTime, created_by || 'admin'], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, message: 'Expense added', data: { id: result.insertId, expense_id } });
  });
});

// PUT - Update expense
app.put('/expenses/:id', (req, res) => {
  const { id } = req.params;
  const { expense_head_id, expense_date, amount, description, session_id, month, year, status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  const sql = `UPDATE expenses SET expense_head_id = ?, expense_date = ?, amount = ?, description = ?, session_id = ?, month = ?, year = ?, status = ?, updated_at = ?, updated_by = ? WHERE id = ?`;
  
  db.query(sql, [expense_head_id, expense_date, amount, description, session_id, month, year, status, currentDateTime, updated_by || 'admin', id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, message: 'Expense updated' });
  });
});

// DELETE - Delete expense
app.delete('/expenses/:id', (req, res) => {
  const { id } = req.params;
  db.query("DELETE FROM expenses WHERE id = ?", [id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, message: 'Expense deleted' });
  });
});


// Add this to your server.js

// Get attendance summary for all students
app.get('/attendance-summary-all', (req, res) => {
  const sql = `
    SELECT 
      COUNT(CASE WHEN attendance_status = 'present' THEN 1 END) as present,
      COUNT(*) as total
    FROM student_attendance
    WHERE date >= DATE_SUB(NOW(), INTERVAL 30 DAY)
  `;
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result[0] });
  });
});

// Get all fee payments
app.get('/fee-payments', (req, res) => {
  const sql = "SELECT * FROM fee_payments ORDER BY id DESC";
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err });
    res.json({ success: true, data: result });
  });
});


// EVENT TYPE MASTER API
app.get('/event-types', function (req, res) {
  const sql = "SELECT * FROM master_event_type ORDER BY id DESC";
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching event types:', err);
      return res.status(500).json({
        success: false,
        message: 'Error fetching data',
        error: err.message
      });
    }
    res.json({ success: true, data: result || [] });
  });
});

app.get('/event-types/:id', function (req, res) {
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
    res.json({ success: true, data: result[0] || null });
  });
});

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
app.get('/api/events', (req, res) => {
  console.log('Fetching all events...');
  
  const sql = `
    SELECT e.*, et.event_name as event_type_name 
    FROM event_master e
    LEFT JOIN master_event_type et ON e.event_type_id = et.event_type_id
    WHERE e.status = 'Active' 
    ORDER BY e.id DESC
  `;
  
  db.query(sql, (err, result) => {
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
// =============================================
const eventImageStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const eventImageDir = path.join(__dirname, 'uploads', 'events');
    if (!fs.existsSync(eventImageDir)) {
      fs.mkdirSync(eventImageDir, { recursive: true });
    }
    cb(null, eventImageDir);
  },
  filename: function (req, file, cb) {
    const timestamp = Date.now();
    const ext = path.extname(file.originalname);
    const uniqueName = `event_img_${timestamp}${ext}`;
    cb(null, uniqueName);
  }
});

const eventUpload = multer({
  storage: eventImageStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/gif', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// =============================================
// CREATE EVENT (WITH IMAGE UPLOAD)
// =============================================
app.post('/api/events', eventUpload.single('event_image'), async (req, res) => {
  console.log('📥 Request body:', req.body);
  console.log('📸 Uploaded file:', req.file);
  
  let event_name, event_type_id, description, venue, start_date, end_date,
      start_time, end_time, organizer, coordinator, contact, total_seats,
      fee, event_status, featured, created_by;
  
  // Multer parses form data, req.body will have all fields
  if (req.body) {
    event_name = req.body.event_name;
    event_type_id = req.body.event_type_id;
    description = req.body.description;
    venue = req.body.venue;
    start_date = req.body.start_date;
    end_date = req.body.end_date;
    start_time = req.body.start_time;
    end_time = req.body.end_time;
    organizer = req.body.organizer;
    coordinator = req.body.coordinator;
    contact = req.body.contact;
    total_seats = req.body.total_seats;
    fee = req.body.fee;
    event_status = req.body.event_status;
    featured = req.body.featured;
    created_by = req.body.created_by;
  }
  
  const currentDateTime = getCurrentDateTime();
  let image_url = null;
  
  if (req.file) {
    image_url = `/uploads/events/${req.file.filename}`;
    console.log('Image uploaded:', image_url);
  }
  
  if (!event_name) {
    return res.status(400).json({ success: false, message: 'Event name is required' });
  }
  if (!event_type_id) {
    return res.status(400).json({ success: false, message: 'Event type is required' });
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
      event_id, '1', event_name, event_type_id, description || '', venue || '',
      start_date || '', end_date || '', start_time || '', end_time || '',
      organizer || '', coordinator || '', contact || '', total_seats || '0',
      fee || '0', event_status || 'Upcoming', featured || 'No', image_url,
      'Active', currentDateTime, created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Event created successfully', data: { id: result.insertId, event_id, image_url } });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// UPDATE EVENT (WITH IMAGE UPLOAD)
// =============================================
app.put('/api/events/:event_id', eventUpload.single('event_image'), (req, res) => {
  const { event_id } = req.params;
  
  let event_name, event_type_id, description, venue, start_date, end_date,
      start_time, end_time, organizer, coordinator, contact, total_seats,
      fee, event_status, featured, status, updated_by, existing_image;
  
  if (req.body) {
    event_name = req.body.event_name;
    event_type_id = req.body.event_type_id;
    description = req.body.description;
    venue = req.body.venue;
    start_date = req.body.start_date;
    end_date = req.body.end_date;
    start_time = req.body.start_time;
    end_time = req.body.end_time;
    organizer = req.body.organizer;
    coordinator = req.body.coordinator;
    contact = req.body.contact;
    total_seats = req.body.total_seats;
    fee = req.body.fee;
    event_status = req.body.event_status;
    featured = req.body.featured;
    status = req.body.status;
    updated_by = req.body.updated_by;
    existing_image = req.body.existing_image;
  }
  
  const currentDateTime = getCurrentDateTime();
  let image_url = existing_image || null;
  
  if (req.file) {
    image_url = `/uploads/events/${req.file.filename}`;
    console.log('New image uploaded:', image_url);
    
    if (existing_image && existing_image !== image_url) {
      const oldImagePath = path.join(__dirname, existing_image);
      if (fs.existsSync(oldImagePath)) {
        fs.unlinkSync(oldImagePath);
        console.log('Old image deleted:', oldImagePath);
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
    WHERE event_id = ?
  `;
  
  db.query(sql, [
    event_name, event_type_id, description, venue,
    start_date, end_date, start_time, end_time,
    organizer, coordinator, contact, total_seats,
    fee, event_status, featured, image_url,
    status || 'Active', currentDateTime, updated_by || 'admin', event_id
  ], (err, result) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, message: 'Event updated successfully', data: { image_url } });
  });
});

// 5. DELETE EVENT
app.delete('/api/events/:event_id', (req, res) => {
  const { event_id } = req.params;
  const currentDateTime = getCurrentDateTime();
  db.query("UPDATE event_master SET status = 'Inactive', updated_at = ? WHERE event_id = ?", [currentDateTime, event_id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Event deleted successfully' });
  });
});

// 6. ADD AGENDA ITEM
app.post('/api/events/agenda', async (req, res) => {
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
app.delete('/api/events/agenda/:agenda_id', (req, res) => {
  const { agenda_id } = req.params;
  const currentDateTime = getCurrentDateTime();
  db.query("UPDATE event_agenda SET status = 'Inactive', updated_at = ? WHERE agenda_id = ?", [currentDateTime, agenda_id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Agenda deleted successfully' });
  });
});

// 8. GET REGISTRATIONS FOR EVENT
app.get('/api/events/:event_id/registrations', (req, res) => {
  const { event_id } = req.params;
  const sql = `SELECT er.*, sr.student_name, sd.class_roll_number as roll_no, cm.class_name, sm.section_name, sess.session_name FROM event_registrations er LEFT JOIN student_registration sr ON er.student_id = sr.student_id LEFT JOIN student_details sd ON er.student_id = sd.student_id LEFT JOIN class_master cm ON er.class_id = cm.class_id LEFT JOIN section_master sm ON er.section_id = sm.section_id LEFT JOIN master_session sess ON er.session_id = sess.session_id WHERE er.event_id = ? AND er.status = 'Active' ORDER BY er.id DESC`;
  db.query(sql, [event_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result || [] });
  });
});

// 9. ADD REGISTRATION
app.post('/api/events/register', async (req, res) => {
  const { event_id, student_id, class_id, section_id, session_id, payment_status, created_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  if (!event_id || !student_id || !class_id || !section_id || !session_id) {
    return res.status(400).json({ 
      success: false, 
      message: 'Event ID, Student ID, Class, Section and Session are required' 
    });
  }
  
  // Check for duplicate registration
  const checkDuplicateSql = "SELECT id FROM event_registrations WHERE event_id = ? AND student_id = ? AND status = 'Active'";
  
  db.query(checkDuplicateSql, [event_id, student_id], async (err, duplicateResult) => {
    if (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
    
    if (duplicateResult && duplicateResult.length > 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'Student already registered for this event' 
      });
    }
    
    try {
      const event_registration_id = await generateEventRegistrationId(db);
      const qr_code = `${event_id}-${student_id}-${Date.now()}`;
      
      // Generate receipt number if payment_status is 'Paid'
      let receipt_number = null;
      if (payment_status === 'Paid') {
        receipt_number = await generateEventReceiptNumber(db);
      }
      
      const registration_status = payment_status === 'Paid' ? 'Confirmed' : 'Pending';
      const registration_date = currentDateTime.split(' ')[0];
      
      // Get student details
      const studentSql = "SELECT student_name, mobile_number FROM student_registration WHERE student_id = ?";
      
      db.query(studentSql, [student_id], (err, studentResult) => {
        if (err) {
          return res.status(500).json({ success: false, error: err.message });
        }
        
        const studentName = studentResult?.[0]?.student_name || '';
        const mobile = studentResult?.[0]?.mobile_number || '';
        
        const sql = `
          INSERT INTO event_registrations 
          (event_registration_id, event_id, school_id, student_id, class_id, section_id, 
           session_id, mobile, registration_date, payment_status, registration_status, 
           qr_code, receipt_number, status, created_at, created_by) 
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        db.query(sql, [
          event_registration_id, event_id, '1', student_id, class_id, section_id, 
          session_id, mobile, registration_date, payment_status || 'Pending', 
          registration_status, qr_code, receipt_number, 'Active', 
          currentDateTime, created_by || 'admin'
        ], (err, result) => {
          if (err) {
            console.error('Insert error:', err);
            return res.status(500).json({ success: false, error: err.message });
          }
          
          // If payment_status is 'Paid', also create payment record
          if (payment_status === 'Paid') {
            // Get event fee
            db.query("SELECT fee FROM event_master WHERE event_id = ?", [event_id], (err, eventResult) => {
              if (!err && eventResult && eventResult.length > 0) {
                const eventFee = eventResult[0].fee;
                
                // Create payment record
                const payment_id = `EPAY${Date.now()}`;
                const insertPaymentSql = `
                  INSERT INTO event_payments 
                  (payment_id, event_id, student_id, class_id, section_id, session_id, 
                   registration_id, amount, payment_mode, receipt_number, payment_date, 
                   payment_status, status, created_at, created_by) 
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `;
                
                db.query(insertPaymentSql, [
                  payment_id, event_id, student_id, class_id, section_id, session_id,
                  event_registration_id, eventFee, 'cash', receipt_number,
                  registration_date, 'Paid', 'Active', currentDateTime, created_by || 'admin'
                ], (err) => {
                  if (err) console.error('Error creating payment record:', err);
                });
              }
            });
          }
          
          res.json({ 
            success: true, 
            message: 'Registration successful', 
            data: { 
              id: result.insertId, 
              event_registration_id, 
              qr_code,
              receipt_number: receipt_number
            } 
          });
        });
      });
    } catch (error) {
      console.error('Server error:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });
});
// 10. UPDATE REGISTRATION
app.put('/api/events/registrations/:event_registration_id', (req, res) => {
  const { event_registration_id } = req.params;
  const { payment_status, registration_status, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  db.query("UPDATE event_registrations SET payment_status = ?, registration_status = ?, updated_at = ?, updated_by = ? WHERE event_registration_id = ?", [payment_status, registration_status, currentDateTime, updated_by || 'admin', event_registration_id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Registration updated successfully' });
  });
});

// 11. DELETE REGISTRATION
app.delete('/api/events/registrations/:event_registration_id', (req, res) => {
  const { event_registration_id } = req.params;
  const currentDateTime = getCurrentDateTime();
  db.query("UPDATE event_registrations SET status = 'Inactive', updated_at = ? WHERE event_registration_id = ?", [currentDateTime, event_registration_id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Registration deleted successfully' });
  });
});

// 12. GET DASHBOARD STATS
app.get('/api/events/stats', (req, res) => {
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
app.get('/api/events/:event_id/fee-details', (req, res) => {
  const { event_id } = req.params;
  db.query("SELECT event_id, event_name, fee, total_seats FROM event_master WHERE event_id = ? AND status = 'Active'", [event_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    if (!result || result.length === 0) return res.status(404).json({ success: false, message: 'Event not found' });
    res.json({ success: true, data: result[0] });
  });
});

// GET ALL PAYMENTS FOR AN EVENT
app.get('/api/events/:event_id/payments', (req, res) => {
  const { event_id } = req.params;
  const sql = `SELECT ep.*, sr.student_name, cm.class_name, sm.section_name FROM event_payments ep LEFT JOIN student_registration sr ON ep.student_id = sr.student_id LEFT JOIN class_master cm ON ep.class_id = cm.class_id LEFT JOIN section_master sm ON ep.section_id = sm.section_id WHERE ep.event_id = ? AND ep.status = 'Active' ORDER BY ep.id DESC`;
  db.query(sql, [event_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result || [] });
  });
});

// GET SINGLE PAYMENT BY RECEIPT NUMBER
app.get('/api/event-payments/receipt/:receipt_number', (req, res) => {
  const { receipt_number } = req.params;
  const sql = `SELECT ep.*, sr.student_name, sr.father_name, sr.mobile_number, cm.class_name, sm.section_name, sess.session_name, em.event_name, em.fee as event_fee, sch.school_name, sch.address as school_address, sch.mobile as school_phone, sch.email as school_email, sch.school_logo_url FROM event_payments ep LEFT JOIN student_registration sr ON ep.student_id = sr.student_id LEFT JOIN class_master cm ON ep.class_id = cm.class_id LEFT JOIN section_master sm ON ep.section_id = sm.section_id LEFT JOIN master_session sess ON ep.session_id = sess.session_id LEFT JOIN event_master em ON ep.event_id = em.event_id LEFT JOIN school_registration sch ON sch.id = 1 WHERE ep.receipt_number = ? AND ep.status = 'Active'`;
  db.query(sql, [receipt_number], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    if (!result || result.length === 0) return res.status(404).json({ success: false, message: 'Receipt not found' });
    res.json({ success: true, data: result[0] });
  });
});

// COLLECT EVENT FEE PAYMENT
// =============================================
// COLLECT EVENT FEE PAYMENT - FIXED with receipt_number save
// =============================================
app.post('/api/events/collect-fee', async (req, res) => {
  const { 
    event_id, 
    student_id, 
    class_id, 
    section_id, 
    session_id,
    registration_id,
    amount,
    payment_mode,
    transaction_id,
    remarks,
    created_by 
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const payment_date = currentDateTime.split(' ')[0];
  
  // Validation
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
    // Verify event exists
    const eventResult = await new Promise((resolve, reject) => {
      db.query("SELECT event_id, event_name, fee FROM event_master WHERE event_id = ? AND status = 'Active'", [event_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    if (!eventResult || eventResult.length === 0) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }
    
    // Verify student exists
    const studentResult = await new Promise((resolve, reject) => {
      db.query("SELECT student_name FROM student_registration WHERE student_id = ? AND status = 'Active'", [student_id], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
    
    if (!studentResult || studentResult.length === 0) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }
    
    // Generate payment ID and receipt number
    const payment_id = await generateEventPaymentId(db);
    const receipt_number = await generateEventReceiptNumber(db);
    
    // Insert into event_payments table
    const insertSql = `
      INSERT INTO event_payments 
      (payment_id, event_id, student_id, class_id, section_id, session_id, 
       registration_id, amount, payment_mode, transaction_id, receipt_number,
       payment_date, payment_status, remarks, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(insertSql, [
      payment_id, event_id, student_id, class_id || null, section_id || null, session_id || null,
      registration_id || null, amount, payment_mode, transaction_id || null, receipt_number,
      payment_date, 'Paid', remarks || null, 'Active', currentDateTime, created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert payment error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      // ✅ CRITICAL FIX: Update registration table with receipt_number
      if (registration_id) {
        const updateRegSql = `UPDATE event_registrations 
          SET payment_status = 'Paid', 
              registration_status = 'Confirmed', 
              receipt_number = ?,
              updated_at = ?,
              updated_by = ?
          WHERE event_registration_id = ?`;
        
        db.query(updateRegSql, [receipt_number, currentDateTime, created_by || 'admin', registration_id], (err, updateResult) => {
          if (err) {
            console.error('Error updating registration with receipt:', err);
          } else {
            console.log('✅ Receipt number saved to registration:', receipt_number);
            console.log('✅ Registration updated:', updateResult);
          }
        });
      } else {
        // If registration_id not provided, try to find and update by student_id and event_id
        const findRegSql = `SELECT event_registration_id FROM event_registrations 
          WHERE event_id = ? AND student_id = ? AND status = 'Active' 
          ORDER BY id DESC LIMIT 1`;
        
        db.query(findRegSql, [event_id, student_id], (err, regResult) => {
          if (err) {
            console.error('Error finding registration:', err);
          } else if (regResult && regResult.length > 0) {
            const foundRegId = regResult[0].event_registration_id;
            const updateRegSql = `UPDATE event_registrations 
              SET payment_status = 'Paid', 
                  registration_status = 'Confirmed', 
                  receipt_number = ?,
                  updated_at = ?,
                  updated_by = ?
              WHERE event_registration_id = ?`;
            
            db.query(updateRegSql, [receipt_number, currentDateTime, created_by || 'admin', foundRegId], (err) => {
              if (err) {
                console.error('Error updating registration with receipt:', err);
              } else {
                console.log('✅ Receipt number saved to registration (found by student):', receipt_number);
              }
            });
          }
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
          payment_mode
        } 
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET STUDENT PAYMENT HISTORY
app.get('/api/student-event-payments/:student_id', (req, res) => {
  const { student_id } = req.params;
  const sql = `SELECT ep.*, em.event_name, em.fee as event_fee FROM event_payments ep LEFT JOIN event_master em ON ep.event_id = em.event_id WHERE ep.student_id = ? AND ep.status = 'Active' ORDER BY ep.id DESC`;
  db.query(sql, [student_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result || [] });
  });
});

// GET EVENT PAYMENT SUMMARY
app.get('/api/events/:event_id/payment-summary', (req, res) => {
  const { event_id } = req.params;
  const sql = `SELECT COUNT(*) as total_payments, SUM(CAST(amount AS DECIMAL(10,2))) as total_amount, COUNT(DISTINCT student_id) as unique_students FROM event_payments WHERE event_id = ? AND status = 'Active'`;
  db.query(sql, [event_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result?.[0] || { total_payments: 0, total_amount: 0, unique_students: 0 } });
  });
});

// =============================================
// GET SINGLE EVENT WITH AGENDA (FIXED)
// =============================================
app.get('/api/events/:event_id', (req, res) => {
  const { event_id } = req.params;
  
  console.log('Fetching event details for:', event_id);
  
  // First check if event exists
  const checkSql = "SELECT * FROM event_master WHERE event_id = ? AND status = 'Active'";
  
  db.query(checkSql, [event_id], (err, eventResult) => {
    if (err) {
      console.error('Database error:', err);
      return res.status(500).json({ 
        success: false, 
        message: 'Database error', 
        error: err.message 
      });
    }
    
    console.log('Event query result:', eventResult);
    
    if (!eventResult || eventResult.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Event not found' 
      });
    }
    
    const event = eventResult[0];
    
    // Get agenda items
    const agendaSql = "SELECT * FROM event_agenda WHERE event_id = ? AND status = 'Active' ORDER BY agenda_time";
    
    db.query(agendaSql, [event_id], (err, agendaResult) => {
      if (err) {
        console.error('Agenda fetch error:', err);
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

// GET all visitor purposes
app.get('/visitor-purposes', function (req, res) {
  const sql = "SELECT * FROM visitor_purpose_master ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching visitor purposes:', err);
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

// GET single visitor purpose
app.get('/visitor-purposes/:id', function (req, res) {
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
app.post('/visitor-purposes', async function (req, res) {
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
app.put('/visitor-purposes/:id', function (req, res) {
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
app.delete('/visitor-purposes/:id', function (req, res) {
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
app.get('/api/staff-members', (req, res) => {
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
app.get('/api/designations', (req, res) => {
  const sql = "SELECT designation_id, designation_name FROM staff_designation_master WHERE status = 'Active' ORDER BY designation_name";
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// =============================================
// 3. GET ALL VISITOR PURPOSES
// =============================================
app.get('/api/visitor-purposes', (req, res) => {
  const sql = "SELECT * FROM visitor_purpose_master WHERE status = 'Active' ORDER BY purpose_name";
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// =============================================
// 4. GET ALL DEPARTMENTS
// =============================================
app.get('/staff-departments', (req, res) => {
  const sql = "SELECT * FROM staff_departments_master ORDER BY department_name";
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// =============================================
// 5. GET ALL VISITORS
// =============================================
app.get('/api/visitors', (req, res) => {
  const sql = "SELECT * FROM visitors WHERE status = 'Active' ORDER BY id DESC";
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// =============================================
// 6. CHECK IN VISITOR
// =============================================
app.post('/api/visitors/checkin', async (req, res) => {
  const { 
    visitor_name, phone, email, purpose_id, whome_to_meet, 
    department_id, vehicle_no, address, id_card_issued, remarks, created_by 
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  if (!visitor_name || !phone || !purpose_id) {
    return res.status(400).json({ success: false, message: 'Name, phone and purpose are required' });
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

// =============================================
// 7. CHECK OUT VISITOR
// =============================================
app.put('/api/visitors/checkout/:visitor_id', (req, res) => {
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

// =============================================
// 8. UPDATE VISITOR
// =============================================
app.put('/api/visitors/:visitor_id', (req, res) => {
  const { visitor_id } = req.params;
  const { 
    visitor_name, phone, email, purpose_id, whome_to_meet, department_id, 
    vehicle_no, address, id_card_issued, remarks, updated_by 
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE visitors 
    SET visitor_name = ?, phone = ?, email = ?, purpose_id = ?, whome_to_meet = ?,
        department_id = ?, vehicle_no = ?, address = ?, id_card_issued = ?, remarks = ?,
        updated_at = ?, updated_by = ?
    WHERE visitor_id = ?
  `;
  
  db.query(sql, [
    visitor_name, phone, email, purpose_id, whome_to_meet, department_id, 
    vehicle_no, address, id_card_issued, remarks, currentDateTime, 
    updated_by || 'admin', visitor_id
  ], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Visitor updated successfully' });
  });
});

// =============================================
// 9. DELETE VISITOR
// =============================================
app.delete('/api/visitors/:visitor_id', (req, res) => {
  const { visitor_id } = req.params;
  const currentDateTime = getCurrentDateTime();
  
  const sql = "UPDATE visitors SET status = 'Inactive', updated_at = ? WHERE visitor_id = ?";
  
  db.query(sql, [currentDateTime, visitor_id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Visitor deleted successfully' });
  });
});

// =============================================
// 10. GET STAFF BY DEPARTMENT
// =============================================
app.get('/api/staff-by-department/:department_id', (req, res) => {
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

// 1. GET ALL STAFF MEMBERS
app.get('/api/staff-members', (req, res) => {
  const sql = `
    SELECT 
      s.employee_id, 
      s.first_name, 
      s.last_name, 
      s.designation_id, 
      s.department_id,
      d.designation_name,
      CONCAT(s.first_name, ' ', s.last_name) as full_name
    FROM staff s
    LEFT JOIN staff_designation_master d ON s.designation_id = d.designation_id
    WHERE s.status = 'Active'
    ORDER BY s.first_name
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching staff:', err);
      return res.status(500).json({ success: false, error: err.message, data: [] });
    }
    res.json({ success: true, data: result || [] });
  });
});

// 2. GET ALL VISITOR PURPOSES
app.get('/api/visitor-purposes', (req, res) => {
  const sql = "SELECT * FROM visitor_purpose_master WHERE status = 'Active' ORDER BY purpose_name";
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// 3. GET ALL DEPARTMENTS
app.get('/staff-departments', (req, res) => {
  const sql = "SELECT * FROM staff_departments_master ORDER BY department_name";
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// 4. GET ALL VISITORS
app.get('/api/visitors', (req, res) => {
  const sql = "SELECT * FROM visitors WHERE status = 'Active' ORDER BY id DESC";
  
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result });
  });
});

// 5. CHECK IN VISITOR (using renamed function)
app.post('/api/visitors/checkin', async (req, res) => {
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
app.put('/api/visitors/checkout/:visitor_id', (req, res) => {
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
app.put('/api/visitors/:visitor_id', (req, res) => {
  const { visitor_id } = req.params;
  const { visitor_name, phone, email, purpose_id, whome_to_meet, department_id, vehicle_no, address, id_card_issued, remarks, updated_by } = req.body;
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE visitors 
    SET visitor_name = ?, phone = ?, email = ?, purpose_id = ?, whome_to_meet = ?,
        department_id = ?, vehicle_no = ?, address = ?, id_card_issued = ?, remarks = ?,
        updated_at = ?, updated_by = ?
    WHERE visitor_id = ?
  `;
  
  db.query(sql, [
    visitor_name, phone, email, purpose_id, whome_to_meet, department_id, 
    vehicle_no, address, id_card_issued, remarks, currentDateTime, 
    updated_by || 'admin', visitor_id
  ], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Visitor updated successfully' });
  });
});

// 8. DELETE VISITOR
app.delete('/api/visitors/:visitor_id', (req, res) => {
  const { visitor_id } = req.params;
  const currentDateTime = getCurrentDateTime();
  
  const sql = "UPDATE visitors SET status = 'Inactive', updated_at = ? WHERE visitor_id = ?";
  
  db.query(sql, [currentDateTime, visitor_id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Visitor deleted successfully' });
  });
});

console.log('✅ Visitor Management APIs loaded successfully');



// GET ALL STAFF MEMBERS
app.get('/api/staff-members', (req, res) => {
  const sql = `
    SELECT 
      s.employee_id, 
      s.first_name, 
      s.last_name, 
      s.designation_id, 
      s.department_id,
      d.designation_name,
      CONCAT(s.first_name, ' ', s.last_name) as full_name
    FROM staff s
    LEFT JOIN staff_designation_master d ON s.designation_id = d.designation_id
    WHERE s.status = 'Active'
    ORDER BY s.first_name
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching staff:', err);
      return res.status(500).json({ success: false, error: err.message, data: [] });
    }
    console.log('Staff members found:', result.length);
    res.json({ success: true, data: result || [] });
  });
});


// =========================
// HOLIDAY TYPE MASTER API
// =========================

// GET all holiday types
app.get('/holiday-types', function (req, res) {
  const sql = "SELECT * FROM master_holiday_type ORDER BY id DESC";
  
  db.query(sql, function (err, result) {
    if (err) {
      console.error('Error fetching holiday types:', err);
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

// GET single holiday type
app.get('/holiday-types/:id', function (req, res) {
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
app.post('/holiday-types', async function (req, res) {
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
app.put('/holiday-types/:id', function (req, res) {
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
app.delete('/holiday-types/:id', function (req, res) {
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
app.get('/api/holidays', (req, res) => {
  const sql = `
    SELECT h.*, t.holiday_type_name, t.color_code 
    FROM master_holiday h
    LEFT JOIN master_holiday_type t ON h.holiday_type_id = t.holiday_type_id
    WHERE h.status = 'Active'
    ORDER BY h.holiday_date ASC
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching holidays:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result });
  });
});

// =============================================
// 2. GET SINGLE HOLIDAY
// =============================================
app.get('/api/holidays/:id', (req, res) => {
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
app.post('/api/holidays', async (req, res) => {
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
    created_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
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
      (holiday_id, holiday_name, holiday_date, holiday_type_id, description, 
       applicable_for, session_id, year, is_optional, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      holiday_id, holiday_name, holiday_date, holiday_type_id, description || null,
      applicable_for || 'All', session_id || null, holidayYear, is_optional || 'No',
      status || 'Active', currentDateTime, created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ 
        success: true, 
        message: 'Holiday added successfully', 
        data: { id: result.insertId, holiday_id } 
      });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// 4. UPDATE HOLIDAY
// =============================================
app.put('/api/holidays/:id', (req, res) => {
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
    updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const holidayYear = year || (holiday_date ? new Date(holiday_date).getFullYear() : null);
  
  const sql = `
    UPDATE master_holiday 
    SET holiday_name = ?, holiday_date = ?, holiday_type_id = ?, description = ?,
        applicable_for = ?, session_id = ?, year = ?, is_optional = ?,
        status = ?, updated_at = ?, updated_by = ?
    WHERE id = ?
  `;
  
  db.query(sql, [
    holiday_name, holiday_date, holiday_type_id, description,
    applicable_for, session_id, holidayYear, is_optional,
    status, currentDateTime, updated_by || 'admin', id
  ], (err, result) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, message: 'Holiday updated successfully' });
  });
});

// =============================================
// 5. DELETE HOLIDAY (Soft Delete)
// =============================================
app.delete('/api/holidays/:id', (req, res) => {
  const { id } = req.params;
  const currentDateTime = getCurrentDateTime();
  
  const sql = "UPDATE master_holiday SET status = 'Inactive', updated_at = ? WHERE id = ?";
  
  db.query(sql, [currentDateTime, id], (err, result) => {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, message: 'Holiday deleted successfully' });
  });
});

// =============================================
// 6. CHECK IF DATE IS HOLIDAY
// =============================================
app.get('/api/holiday-check', (req, res) => {
  const { date } = req.query;
  
  if (!date) {
    return res.status(400).json({ success: false, message: 'Date is required' });
  }
  
  const sql = `
    SELECT h.*, t.holiday_type_name, t.color_code 
    FROM master_holiday h
    LEFT JOIN master_holiday_type t ON h.holiday_type_id = t.holiday_type_id
    WHERE h.holiday_date = ? AND h.status = 'Active'
  `;
  
  db.query(sql, [date], (err, result) => {
    if (err) {
      console.error('Error checking holiday:', err);
      return res.status(500).json({ success: false, error: err.message });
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
      res.json({ success: true, data: { is_holiday: false } });
    }
  });
});

// =============================================
// 7. GET HOLIDAYS BY YEAR
// =============================================
app.get('/api/holidays-by-year', (req, res) => {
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
app.get('/api/holidays-by-type/:type_id', (req, res) => {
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
app.get('/api/holiday-summary', (req, res) => {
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

// Check if date is holiday (Already in your backend)
app.get('/api/holiday-check', (req, res) => {
  const { date } = req.query;
  const sql = "SELECT * FROM master_holiday WHERE holiday_date = ? AND status = 'Active'";
  db.query(sql, [date], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    if (result.length > 0) {
      res.json({ 
        success: true, 
        data: { 
          is_holiday: true, 
          holiday_name: result[0].holiday_name,
          holiday_type: result[0].holiday_type_id,
          description: result[0].description
        } 
      });
    } else {
      res.json({ success: true, data: { is_holiday: false } });
    }
  });
});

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
app.get('/staff-bank-details/:employee_id', (req, res) => {
  const { employee_id } = req.params;
  const sql = "SELECT * FROM staff_bank_details WHERE employee_id = ? AND status = 'Active'";
  
  db.query(sql, [employee_id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, data: result[0] || null });
  });
});

// POST - Save bank details
app.post('/staff-bank-details', async (req, res) => {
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
app.delete('/staff-bank-details/:employee_id', (req, res) => {
  const { employee_id } = req.params;
  const currentDateTime = getCurrentDateTime();
  const sql = "UPDATE staff_bank_details SET status = 'Inactive', updated_at = ? WHERE employee_id = ?";
  db.query(sql, [currentDateTime, employee_id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Bank details deleted successfully' });
  });
});




// =============================================
// NOTICE BOARD APIS WITH EMAIL (SPAM FIX)
// =============================================

const nodemailer = require('nodemailer');

// ✅ Email Configuration - YOUR APP PASSWORD
const emailTransporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: 'kushmaniagot@gmail.com',
    pass: 'rrix obsy cavq pnao'
  }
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

// ✅ IMPROVED: Send email with better headers to avoid spam
const sendEmailNotification = async (to, title, description, notice_id) => {
  const subject = `📢 New Notice: ${title}`;
  const noticeLink = `http://192.168.0.108:5173/notices/${notice_id}`;
  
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
          <h2 class="notice-title">📢 ${title}</h2>
          <div class="notice-description">
            ${description.replace(/\n/g, '<br>')}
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
      'X-Priority': '3',
      'X-Mailer': 'School ERP System',
      'X-Organization': 'School Management System',
      'List-Unsubscribe': `<http://192.168.0.108:5173/unsubscribe>`,
      'Feedback-ID': 'school-erp:notifications'
    },
    priority: 'normal'
  };
  
  try {
    const info = await emailTransporter.sendMail(mailOptions);
    console.log(`📧 Email sent to: ${to} | MessageId: ${info.messageId}`);
    return true;
  } catch (error) {
    console.error(`❌ Failed to send email to ${to}:`, error.message);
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
app.get('/api/notices', (req, res) => {
  const sql = `
    SELECT n.*, 
           CONCAT(s.first_name, ' ', s.last_name) as creator_name
    FROM notice_board n
    LEFT JOIN staff s ON n.created_by = s.employee_id
    WHERE n.status = 'Active'
    ORDER BY n.is_pinned DESC, n.created_at DESC
  `;
  
  db.query(sql, (err, result) => {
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
app.post('/api/notices', async (req, res) => {
  const {
    title, description, notice_type, target_audience, role_id,
    department_id, class_id, section_id, session_id, specific_user_id,
    priority, send_email, is_pinned, start_date, end_date, attachment_url,
    created_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  if (!title || !description) {
    return res.status(400).json({ success: false, message: 'Title and description are required' });
  }
  
  try {
    const notice_id = await generateNoticeId(db);
    
    const sql = `
      INSERT INTO notice_board 
      (notice_id, title, description, notice_type, target_audience, role_id,
       department_id, class_id, section_id, session_id, specific_user_id,
       priority, send_email, is_pinned, start_date, end_date, attachment_url,
       status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      notice_id, title, description, notice_type || 'General',
      target_audience || 'All', role_id || null, department_id || null,
      class_id || null, section_id || null, session_id || null, specific_user_id || null,
      priority || 'Normal', send_email || 'No', is_pinned || 'No',
      start_date || null, end_date || null, attachment_url || null,
      'Active', currentDateTime, created_by || 'admin'
    ], async (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      
      console.log(`✅ Notice created: ${notice_id}`);
      
      // Send email notifications if send_email is Yes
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
      
      res.json({ success: true, message: 'Notice created successfully', data: { id: result.insertId, notice_id } });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// 3. UPDATE NOTICE
// =============================================
app.put('/api/notices/:notice_id', (req, res) => {
  const { notice_id } = req.params;
  const {
    title, description, notice_type, target_audience, role_id,
    department_id, class_id, section_id, session_id, specific_user_id,
    priority, send_email, is_pinned, start_date, end_date, attachment_url,
    status, updated_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  
  const sql = `
    UPDATE notice_board 
    SET title = ?, description = ?, notice_type = ?, target_audience = ?,
        role_id = ?, department_id = ?, class_id = ?, section_id = ?,
        session_id = ?, specific_user_id = ?, priority = ?, send_email = ?,
        is_pinned = ?, start_date = ?, end_date = ?, attachment_url = ?,
        status = ?, updated_at = ?, updated_by = ?
    WHERE notice_id = ?
  `;
  
  db.query(sql, [
    title, description, notice_type, target_audience,
    role_id, department_id, class_id, section_id, session_id, specific_user_id,
    priority, send_email, is_pinned, start_date, end_date,
    attachment_url, status, currentDateTime, updated_by || 'admin',
    notice_id
  ], (err) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, message: 'Notice updated successfully' });
  });
});

// =============================================
// 4. DELETE NOTICE
// =============================================
app.delete('/api/notices/:notice_id', (req, res) => {
  const { notice_id } = req.params;
  const currentDateTime = getCurrentDateTime();
  
  const sql = "UPDATE notice_board SET status = 'Inactive', updated_at = ? WHERE notice_id = ?";
  
  db.query(sql, [currentDateTime, notice_id], (err) => {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, message: 'Notice deleted successfully' });
  });
});

// =============================================
// 5. GET NOTICE STATS
// =============================================
app.get('/api/notices/stats', (req, res) => {
  const sql = `
    SELECT 
      COUNT(*) as total_notices,
      SUM(CASE WHEN is_pinned = 'Yes' THEN 1 ELSE 0 END) as pinned,
      SUM(CASE WHEN target_audience = 'All' THEN 1 ELSE 0 END) as for_all,
      SUM(CASE WHEN target_audience = 'Staff' THEN 1 ELSE 0 END) as for_staff,
      SUM(CASE WHEN target_audience = 'Students' THEN 1 ELSE 0 END) as for_students
    FROM notice_board
    WHERE status = 'Active'
  `;
  
  db.query(sql, (err, result) => {
    if (err) {
      console.error('Error fetching stats:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, data: result[0] || { total_notices: 0, pinned: 0, for_all: 0, for_staff: 0, for_students: 0 } });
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
// 1. LIVE CLASSES - FULL CRUD
// =============================================

// GET all live classes
app.get('/api/live-classes', (req, res) => {
  const sql = `
    SELECT lc.*, s.subject_name, CONCAT(st.first_name, ' ', st.last_name) as teacher_name
    FROM live_classes lc
    LEFT JOIN master_subjects s ON lc.subject_id = s.subject_id
    LEFT JOIN staff st ON lc.teacher_id = st.employee_id
    ORDER BY FIELD(lc.status, 'live', 'scheduled'), lc.date, lc.start_time
  `;
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    // Format dates
    const formatted = result.map(r => ({
      ...r,
      date: r.date ? new Date(r.date).toISOString().split('T')[0] : null
    }));
    res.json({ success: true, data: formatted });
  });
});

// ✅ FIXED: GET single live class by class_id or id
app.get('/api/live-classes/:id', (req, res) => {
  const { id } = req.params;
  const sql = "SELECT * FROM live_classes WHERE class_id = ? OR id = ?";
  db.query(sql, [id, id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    if (result.length === 0) {
      return res.status(404).json({ success: false, message: 'Class not found' });
    }
    const formatted = {
      ...result[0],
      date: result[0].date ? new Date(result[0].date).toISOString().split('T')[0] : null
    };
    res.json({ success: true, data: formatted });
  });
});

// POST - Create new live class
app.post('/api/live-classes', async (req, res) => {
  const {
    subject_id, teacher_id, topic, description, date, start_time, end_time, meet_link, status, created_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const formattedDate = formatDateOnly(date);
  
  if (!subject_id || !teacher_id || !formattedDate) {
    return res.status(400).json({ success: false, message: 'Subject, Teacher, and Date are required' });
  }
  
  try {
    const class_id = await generateLiveClassId(db);
    
    const sql = `
      INSERT INTO live_classes 
      (class_id, subject_id, teacher_id, topic, description, date, start_time, end_time, 
       meet_link, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      class_id, subject_id, teacher_id, topic || null, description || null, formattedDate, start_time || null, end_time || null,
      meet_link || null, status || 'scheduled', currentDateTime, created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Class scheduled successfully', data: { id: result.insertId, class_id } });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// PUT - Update live class
app.put('/api/live-classes/:class_id', (req, res) => {
  const { class_id } = req.params;
  const {
    subject_id, teacher_id, topic, description, date, start_time, end_time, meet_link, status, updated_by
  } = req.body;
  
  console.log('Updating class:', { class_id, subject_id, teacher_id, date, status });
  
  const currentDateTime = getCurrentDateTime();
  const formattedDate = formatDateOnly(date);
  
  const sql = `
    UPDATE live_classes 
    SET subject_id = ?, teacher_id = ?, topic = ?, description = ?, date = ?, 
        start_time = ?, end_time = ?, meet_link = ?, status = ?, updated_at = ?, updated_by = ?
    WHERE class_id = ?
  `;
  
  db.query(sql, [
    subject_id, teacher_id, topic, description, formattedDate, start_time, end_time, meet_link, status,
    currentDateTime, updated_by || 'admin', class_id
  ], (err, result) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Class not found' });
    }
    res.json({ success: true, message: 'Class updated successfully' });
  });
});

// DELETE - Delete live class
app.delete('/api/live-classes/:class_id', (req, res) => {
  const { class_id } = req.params;
  const sql = "DELETE FROM live_classes WHERE class_id = ?";
  db.query(sql, [class_id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Class deleted successfully' });
  });
});

// =============================================
// 2. CLASS RECORDINGS - FULL CRUD
// =============================================

// GET all recordings
app.get('/api/class-recordings', (req, res) => {
  const sql = `
    SELECT cr.*, s.subject_name, CONCAT(st.first_name, ' ', st.last_name) as teacher_name
    FROM class_recordings cr
    LEFT JOIN master_subjects s ON cr.subject_id = s.subject_id
    LEFT JOIN staff st ON cr.teacher_id = st.employee_id
    WHERE cr.status = 'Active'
    ORDER BY cr.id DESC
  `;
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    // Format dates
    const formatted = result.map(r => ({
      ...r,
      date: r.date ? new Date(r.date).toISOString().split('T')[0] : null
    }));
    res.json({ success: true, data: formatted });
  });
});

// GET single recording by recording_id or id
app.get('/api/class-recordings/:id', (req, res) => {
  const { id } = req.params;
  const sql = "SELECT * FROM class_recordings WHERE recording_id = ? OR id = ?";
  db.query(sql, [id, id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    if (result.length === 0) {
      return res.status(404).json({ success: false, message: 'Recording not found' });
    }
    const formatted = {
      ...result[0],
      date: result[0].date ? new Date(result[0].date).toISOString().split('T')[0] : null
    };
    res.json({ success: true, data: formatted });
  });
});

// POST - Create new recording
app.post('/api/class-recordings', async (req, res) => {
  const {
    subject_id, teacher_id, topic, description, recording_url, duration, date, created_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const formattedDate = formatDateOnly(date);
  
  if (!subject_id || !recording_url || !topic) {
    return res.status(400).json({ success: false, message: 'Subject, Topic and Recording URL are required' });
  }
  
  try {
    const recording_id = await generateRecordingId(db);
    const finalDate = formattedDate || new Date().toISOString().split('T')[0];
    
    const sql = `
      INSERT INTO class_recordings 
      (recording_id, subject_id, teacher_id, topic, description, recording_url, duration, date, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      recording_id, subject_id, teacher_id || null, topic, description || null, recording_url, duration || 0, finalDate,
      'Active', currentDateTime, created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      res.json({ success: true, message: 'Recording added successfully', data: { id: result.insertId, recording_id } });
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// PUT - Update recording
app.put('/api/class-recordings/:recording_id', (req, res) => {
  const { recording_id } = req.params;
  const {
    subject_id, teacher_id, topic, description, recording_url, duration, date, updated_by
  } = req.body;
  
  console.log('Updating recording:', { recording_id, subject_id, topic, recording_url });
  
  const currentDateTime = getCurrentDateTime();
  const formattedDate = formatDateOnly(date);
  
  const sql = `
    UPDATE class_recordings 
    SET subject_id = ?, teacher_id = ?, topic = ?, description = ?, recording_url = ?, 
        duration = ?, date = ?, updated_at = ?, updated_by = ?
    WHERE recording_id = ?
  `;
  
  db.query(sql, [
    subject_id, teacher_id, topic, description, recording_url, duration || 0, formattedDate,
    currentDateTime, updated_by || 'admin', recording_id
  ], (err, result) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Recording not found' });
    }
    res.json({ success: true, message: 'Recording updated successfully' });
  });
});

// DELETE - Delete recording
app.delete('/api/class-recordings/:recording_id', (req, res) => {
  const { recording_id } = req.params;
  const sql = "DELETE FROM class_recordings WHERE recording_id = ?";
  db.query(sql, [recording_id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Recording deleted successfully' });
  });
});

// =============================================
// 3. QUIZZES - FULL CRUD (FIXED)
// =============================================

// GET all quizzes
app.get('/api/quizzes', (req, res) => {
  const sql = `
    SELECT q.*, s.subject_name, CONCAT(st.first_name, ' ', st.last_name) as teacher_name
    FROM quizzes q
    LEFT JOIN master_subjects s ON q.subject_id = s.subject_id
    LEFT JOIN staff st ON q.teacher_id = st.employee_id
    ORDER BY q.id DESC
  `;
  db.query(sql, (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    // Format dates
    const formatted = result.map(r => ({
      ...r,
      date: r.date ? new Date(r.date).toISOString().split('T')[0] : null
    }));
    res.json({ success: true, data: formatted });
  });
});

// GET single quiz
app.get('/api/quizzes/:id', (req, res) => {
  const { id } = req.params;
  const sql = "SELECT * FROM quizzes WHERE quiz_id = ? OR id = ?";
  db.query(sql, [id, id], (err, result) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    if (result.length === 0) {
      return res.status(404).json({ success: false, message: 'Quiz not found' });
    }
    const formatted = {
      ...result[0],
      date: result[0].date ? new Date(result[0].date).toISOString().split('T')[0] : null
    };
    res.json({ success: true, data: formatted });
  });
});

// POST - Create new quiz
app.post('/api/quizzes', async (req, res) => {
  console.log('📥 Quiz create request body:', req.body);
  
  const {
    title, subject_id, teacher_id, description, date, start_time, end_time,
    duration_minutes, total_marks, total_questions, passing_marks,
    class_id, section_id, session_id, status, created_by
  } = req.body;
  
  const currentDateTime = getCurrentDateTime();
  const formattedDate = formatDateOnly(date);
  
  if (!title || !subject_id || !formattedDate) {
    return res.status(400).json({ 
      success: false, 
      message: 'Title, Subject and Date are required',
      received: { title, subject_id, date: formattedDate }
    });
  }
  
  try {
    const quiz_id = await generateQuizId(db);
    console.log('Generated quiz_id:', quiz_id);
    
    const sql = `
      INSERT INTO quizzes 
      (quiz_id, title, subject_id, teacher_id, description, date, start_time, end_time,
       duration_minutes, total_marks, total_questions, passing_marks, class_id, section_id,
       session_id, status, created_at, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sql, [
      quiz_id, title, subject_id, teacher_id || null, description || null, formattedDate, start_time || null, end_time || null,
      duration_minutes || 30, total_marks || 20, total_questions || 10, passing_marks || 10,
      class_id || null, section_id || null, session_id || null,
      status || 'scheduled', currentDateTime, created_by || 'admin'
    ], (err, result) => {
      if (err) {
        console.error('Insert error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      console.log('✅ Quiz inserted successfully, ID:', result.insertId);
      res.json({ success: true, message: 'Quiz scheduled successfully', data: { id: result.insertId, quiz_id } });
    });
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// PUT - Update quiz
app.put('/api/quizzes/:quiz_id', (req, res) => {
  const { quiz_id } = req.params;
  const {
    title, subject_id, teacher_id, description, date, start_time, end_time,
    duration_minutes, total_marks, total_questions, passing_marks,
    class_id, section_id, session_id, status, updated_by
  } = req.body;
  
  console.log('Updating quiz:', { quiz_id, title, subject_id, date });
  
  const currentDateTime = getCurrentDateTime();
  const formattedDate = formatDateOnly(date);
  
  const sql = `
    UPDATE quizzes 
    SET title = ?, subject_id = ?, teacher_id = ?, description = ?, date = ?,
        start_time = ?, end_time = ?, duration_minutes = ?, total_marks = ?,
        total_questions = ?, passing_marks = ?, class_id = ?, section_id = ?,
        session_id = ?, status = ?, updated_at = ?, updated_by = ?
    WHERE quiz_id = ?
  `;
  
  db.query(sql, [
    title, subject_id, teacher_id, description, formattedDate, start_time, end_time,
    duration_minutes, total_marks, total_questions, passing_marks,
    class_id, section_id, session_id, status,
    currentDateTime, updated_by || 'admin', quiz_id
  ], (err, result) => {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Quiz not found' });
    }
    res.json({ success: true, message: 'Quiz updated successfully' });
  });
});

// DELETE - Delete quiz
app.delete('/api/quizzes/:quiz_id', (req, res) => {
  const { quiz_id } = req.params;
  const sql = "DELETE FROM quizzes WHERE quiz_id = ?";
  db.query(sql, [quiz_id], (err) => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'Quiz deleted successfully' });
  });
});

// =============================================
// 4. CLASS STATS
// =============================================
app.get('/api/class-stats', (req, res) => {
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
app.get('/api/upcoming-classes', (req, res) => {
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
app.get('/fee-session-report', (req, res) => {
  const { class_id, section_id, session_id } = req.query;
  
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
      sr.father_name,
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
        WHEN COALESCE(SUM(fd.due_fee), 0) <= 0 THEN 'Paid'
        WHEN COALESCE(SUM(fd.paid_fee), 0) > 0 THEN 'Partial'
        ELSE 'Not Paid'
      END as status
    FROM student_registration sr
    INNER JOIN student_details sd ON sr.student_id = sd.student_id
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
      AND sr.status = 'Active'
    GROUP BY sr.student_id, sr.student_name, sr.father_name, sd.class_roll_number, cm.class_name, sm.section_name, sess.session_name
    ORDER BY sd.class_roll_number ASC
  `;
  
  db.query(sql, [class_id, section_id, session_id], (err, result) => {
    if (err) {
      console.error('Error fetching session report:', err);
      return res.status(500).json({ 
        success: false, 
        error: err.message 
      });
    }
    res.json({ success: true, data: result });
  });
});

console.log('✅ Session Fee Report API loaded');


// =============================================
// STAFF MONTHLY ATTENDANCE REPORT
// =============================================
app.get('/staff-monthly-attendance-report', (req, res) => {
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
app.get('/staff-monthly-attendance-report', (req, res) => {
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
app.get('/api/school-staff-by-roles', (req, res) => {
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
app.post('/api/auto-update-school-profile', async (req, res) => {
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

app.listen(PORT, '0.0.0.0', function () {
  console.log(`🚀 Server running on port ${PORT}`);
});