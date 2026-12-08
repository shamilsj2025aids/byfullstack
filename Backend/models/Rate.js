import mongoose from 'mongoose'

const rateSchema = new mongoose.Schema({
  materialName: {
    type: String,
    required: true,
    trim: true,
  },
  unit: {
    type: String,
    required: true,
    trim: true,
  },
  grade: {
    type: String,
    default: 'standard',
    trim: true,
    lowercase: true,
  },
  ratePerUnit: {
    type: Number,
    required: true,
    min: 0,
  },
  location: {
    type: String,
    required: true,
    trim: true,
  },
  sourceLabel: {
    type: String,
    default: '',
    trim: true,
  },
}, {
  timestamps: true,
  strict: 'throw',
})

rateSchema.index({ materialName: 1, unit: 1, grade: 1, location: 1 }, { unique: true })

export default mongoose.model('Rate', rateSchema)
