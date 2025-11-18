const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { body } = require('express-validator');
const { validate } = require('../middleware/validation');
const profile = require('../controllers/profileController');

router.use(auth);

router.get('/me', profile.me);
router.patch('/me',
  [ body('name').optional().isString(), validate ],
  profile.update
);

module.exports = router;
