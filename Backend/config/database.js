import mongoose from 'mongoose'

export async function connectDatabase() {
  const mongoUri = process.env.MONGODB_URI
  if (!mongoUri) {
    throw new Error('MONGODB_URI must be set before starting the API.')
  }
  return mongoose.connect(mongoUri)
}
