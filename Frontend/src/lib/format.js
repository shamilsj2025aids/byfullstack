const materialLabels = {
  flooring_vitrified_tile: 'Vitrified Tile Flooring',
  wall_paint_emulsion: 'Wall Paint (Emulsion)',
  cement_plaster: 'Cement Plaster',
  brickwork: 'Brickwork Masonry',
  concrete_rcc: 'Concrete (RCC)',
}

const roomTypeLabels = {
  bedroom: 'Bedroom',
  kitchen: 'Kitchen',
  bathroom: 'Bathroom',
  living_room: 'Living Room',
  utility: 'Utility',
  pooja_room: 'Pooja Room',
  store_room: 'Store Room',
  balcony: 'Balcony',
  corridor: 'Corridor',
  other: 'Other',
}

const statusLabels = {
  created: 'Created',
  rooms_detected: 'Rooms Detected',
  rooms_manual: 'Rooms Entered',
  rooms_confirmed: 'Rooms Confirmed',
  constraints_set: 'Constraints Set',
  calculated: 'BOQ Ready',
  exported: 'Exported',
}

export function formatInr(amount) {
  const numeric = Number(amount || 0)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(numeric)
}

export function formatMaterialName(key) {
  return materialLabels[key] || key
}

export function formatRoomType(key) {
  return roomTypeLabels[key] || key
}

export function formatStatus(key) {
  return statusLabels[key] || key
}

export const roomTypeOptions = Object.entries(roomTypeLabels).map(([value, label]) => ({
  value,
  label,
}))

export const materialOptions = Object.entries(materialLabels).map(([value, label]) => ({
  value,
  label,
}))

export const gradeOptions = [
  { value: 'economy', label: 'Economy' },
  { value: 'standard', label: 'Standard' },
  { value: 'premium', label: 'Premium' },
]

export function routeForJobStatus(job) {
  const id = job._id || job.id
  if (job.status === 'created') return `/plans/${id}/rooms`
  if (job.status === 'rooms_detected' || job.status === 'rooms_manual') return `/plans/${id}/confirm`
  if (job.status === 'rooms_confirmed' || job.status === 'constraints_set') return `/plans/${id}/constraints`
  return `/plans/${id}/results`
}
