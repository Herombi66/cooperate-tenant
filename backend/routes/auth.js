const express = require('express');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const { login, getProfile, updateProfile, changePassword, logout, getCsrfToken, logSessionEvent, acceptBylaw, switchRole } = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// Rate limiting for login attempts (protection against credential stuffing / brute-force)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // Max 20 attempts per 15 minutes per IP
  message: {
    success: false,
    message: 'Too many login attempts from this network. Please try again after 15 minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Configure multer for profile image & supporting document uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'documentFile') {
      const allowedDocMimes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
      if (allowedDocMimes.includes(file.mimetype) || file.mimetype.startsWith('image/')) {
        return cb(null, true);
      }
      return cb(new Error('Supporting document must be a PDF, JPG, PNG, or WEBP file.'), false);
    }
    // Profile picture must be an image
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (JPG, PNG, WEBP) are allowed for profile pictures.'), false);
    }
  }
});

const profileUploadMiddleware = (req, res, next) => {
  const contentType = (req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('multipart/form-data')) {
    return next();
  }
  upload.fields([
    { name: 'profileImage', maxCount: 1 },
    { name: 'documentFile', maxCount: 1 }
  ])(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          success: false,
          message: 'Uploaded file is too large. Maximum allowed size is 5MB.'
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || 'Invalid file upload.'
      });
    }
    return next();
  });
};

// POST /auth/login
router.post('/login', loginLimiter, login);

// POST /auth/logout
router.post('/logout', logout);

router.post('/session-events', authenticateToken, logSessionEvent);

// GET /auth/me - Protected route to get current user profile
router.get('/me', authenticateToken, getProfile);

router.get('/csrf', authenticateToken, getCsrfToken);

// PUT /auth/profile - Protected route to update user profile with image & document upload
router.put(
  '/profile',
  authenticateToken,
  profileUploadMiddleware,
  updateProfile
);

// PUT /auth/change-password - Protected route to change user password
router.put('/change-password', authenticateToken, changePassword);

// POST /auth/accept-bylaw - Record member acceptance of cooperative bye-law
router.post('/accept-bylaw', authenticateToken, acceptBylaw);

// POST /auth/switch-role - Switch between linked role accounts (e.g. Member <-> Assistant Secretary)
router.post('/switch-role', authenticateToken, switchRole);

module.exports = router;
