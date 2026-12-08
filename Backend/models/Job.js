import mongoose from 'mongoose'

const materialLineSchema = new mongoose.Schema({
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
  theoreticalQuantity: {
    type: Number,
    required: true,
    min: 0,
  },
  correctionFactor: {
    type: Number,
    required: true,
    default: 1,
    min: 0,
  },
  correctionConfidence: {
    type: String,
    enum: ['high', 'low', 'fallback'],
    default: 'fallback',
    required: true,
  },
  exceptionMultiplier: {
    type: Number,
    default: 1,
    min: 0,
  },
  quantity: {
    type: Number,
    required: true,
    min: 0,
  },
  grade: {
    type: String,
    default: 'standard',
    trim: true,
  },
  ratePerUnit: {
    type: Number,
    required: true,
    min: 0,
  },
  totalCost: {
    type: Number,
    required: true,
    min: 0,
  },
}, {
  _id: false,
  strict: 'throw',
})

const roomSchema = new mongoose.Schema({
  roomId: {
    type: String,
    required: true,
    trim: true,
  },
  roomName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  roomNameRaw: {
    type: String,
    default: '',
    trim: true,
    maxlength: 120,
  },
  roomType: {
    type: String,
    enum: [
      'bedroom',
      'kitchen',
      'bathroom',
      'living_room',
      'utility',
      'pooja_room',
      'store_room',
      'balcony',
      'corridor',
      'other',
    ],
    default: 'other',
    required: true,
  },
  lengthFt: {
    type: Number,
    required: true,
    min: 0.1,
  },
  widthFt: {
    type: Number,
    required: true,
    min: 0.1,
  },
  areaSqft: {
    type: Number,
    required: true,
    min: 0.01,
  },
  ceilingHeightFt: {
    type: Number,
    required: true,
    min: 1,
  },
  wallThicknessFt: {
    type: Number,
    required: true,
    min: 0.1,
  },
  ceilingHeightIsDefault: {
    type: Boolean,
    default: false,
  },
  wallThicknessIsDefault: {
    type: Boolean,
    default: false,
  },
  floorType: {
    type: String,
    default: 'vitrified_tile',
    trim: true,
    maxlength: 60,
  },
  doorCount: {
    type: Number,
    default: 1,
    min: 0,
  },
  windowCount: {
    type: Number,
    default: 1,
    min: 0,
  },
  source: {
    type: String,
    enum: ['vision', 'manual'],
    default: 'manual',
    required: true,
  },
  confirmed: {
    type: Boolean,
    default: false,
  },
  exceptionText: {
    type: String,
    default: '',
    trim: true,
    maxlength: 300,
  },
  exceptionNote: {
    type: String,
    default: '',
    trim: true,
    maxlength: 300,
  },
  materials: {
    type: [materialLineSchema],
    default: [],
  },
  roomTotalCost: {
    type: Number,
    default: 0,
    min: 0,
  },
}, {
  _id: false,
  strict: 'throw',
})

const materialOverrideSchema = new mongoose.Schema({
  materialName: {
    type: String,
    required: true,
    trim: true,
  },
  grade: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
  },
}, {
  _id: false,
  strict: 'throw',
})

const jobSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  projectName: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 120,
  },
  location: {
    type: String,
    default: 'Tamil Nadu',
    trim: true,
    maxlength: 80,
  },
  status: {
    type: String,
    enum: [
      'created',
      'rooms_detected',
      'rooms_manual',
      'rooms_confirmed',
      'constraints_set',
      'calculated',
      'exported',
    ],
    default: 'created',
    required: true,
  },
  budgetCap: {
    type: Number,
    default: null,
    min: 0,
  },
  materialOverrides: {
    type: [materialOverrideSchema],
    default: [],
  },
  rooms: {
    type: [roomSchema],
    default: [],
  },
  totalCost: {
    type: Number,
    default: 0,
    min: 0,
  },
  notes: {
    type: [String],
    default: [],
  },
  sheetUrl: {
    type: String,
    default: '',
    trim: true,
  },
  sheetStatus: {
    type: String,
    enum: ['none', 'synced', 'failed'],
    default: 'none',
    required: true,
  },
  sheetError: {
    type: String,
    default: '',
    trim: true,
  },
  calculatedAt: {
    type: Date,
    default: null,
  },
}, {
  timestamps: true,
  strict: 'throw',
})

export default mongoose.model('Job', jobSchema)
