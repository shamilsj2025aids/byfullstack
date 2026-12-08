export const jobStatuses = [
  'created',
  'rooms_detected',
  'rooms_manual',
  'rooms_confirmed',
  'constraints_set',
  'calculated',
  'exported',
]

const allowedTransitions = {
  created: ['rooms_detected', 'rooms_manual'],
  rooms_detected: ['rooms_confirmed'],
  rooms_manual: ['rooms_confirmed'],
  rooms_confirmed: ['rooms_confirmed', 'constraints_set'],
  constraints_set: ['rooms_confirmed', 'constraints_set', 'calculated'],
  calculated: ['rooms_confirmed', 'constraints_set', 'calculated', 'exported'],
  exported: ['rooms_confirmed', 'constraints_set', 'calculated', 'exported'],
}

export function canTransitionJob(currentStatus, nextStatus) {
  const allowed = allowedTransitions[currentStatus]
  if (!allowed) return false
  return allowed.includes(nextStatus)
}

export function assertJobTransition(currentStatus, nextStatus) {
  if (!canTransitionJob(currentStatus, nextStatus)) {
    const error = new Error(`Cannot move plan from '${currentStatus}' to '${nextStatus}'. Complete the previous step first.`)
    error.status = 409
    throw error
  }
}
