import multer from 'multer'

export const maxPlanSize = 5 * 1024 * 1024

const allowedMimeTypes = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
])

export const planUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxPlanSize, files: 1 },
  fileFilter(req, file, callback) {
    if (!allowedMimeTypes.has(file.mimetype)) {
      const error = new Error('Upload a PNG, JPEG, WEBP image, or a PDF floor plan.')
      error.status = 400
      callback(error)
      return
    }
    callback(null, true)
  },
})
