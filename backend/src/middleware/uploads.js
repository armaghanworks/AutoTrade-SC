'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { ValidationError } = require('../errors');

const TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

// Photos go to disk with a random name; only JPG, PNG or WebP up to 2 MB are accepted.
function makeUpload(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return multer({
    storage: multer.diskStorage({
      destination: dir,
      filename: (req, file, cb) => cb(null, crypto.randomBytes(12).toString('hex') + (TYPES[file.mimetype] || '.bin')),
    }),
    limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, cb) => (TYPES[file.mimetype] ? cb(null, true) : cb(new ValidationError('Photo must be a JPG, PNG or WebP image.', 'photo'))),
  }).single('photo');
}

// The browser's MIME type can be faked, so also check the first bytes of the saved file (JPG, PNG or WebP signature).
function looksLikeImage(buf) {
  const jpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const png = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP';
  return jpg || png || webp;
}
function checkRealImage(req, res, next) {
  if (!req.file) return next();
  let head = Buffer.alloc(12);
  try {
    const fd = fs.openSync(req.file.path, 'r');
    fs.readSync(fd, head, 0, 12, 0);
    fs.closeSync(fd);
  } catch { head = Buffer.alloc(12); }
  if (looksLikeImage(head)) return next();
  fs.unlink(req.file.path, () => {});
  req.file = undefined;
  return next(new ValidationError('The file is not a real JPG, PNG or WebP image.', 'photo'));
}

function uploads(uploadDir) {
  return {
    vehiclePhoto: [makeUpload(path.join(uploadDir, 'vehicles')), checkRealImage],
    cnicPhoto: [makeUpload(path.join(uploadDir, 'cnic')), checkRealImage],
  };
}

module.exports = uploads;
