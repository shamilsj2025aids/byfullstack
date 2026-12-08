const roomRules = [
  {
    type: 'pooja_room',
    phrases: ['pooja room', 'puja room', 'prayer room', 'pooja', 'puja', 'mandir', 'shrine'],
  },
  {
    type: 'store_room',
    phrases: ['store room', 'storeroom', 'storage room', 'box room', 'pantry', 'store'],
  },
  {
    type: 'corridor',
    phrases: ['hallway', 'corridor', 'passage', 'foyer', 'lobby', 'gallery', 'veranda', 'verandah'],
  },
  {
    type: 'living_room',
    phrases: ['living room', 'living area', 'drawing room', 'family room', 'sitting room', 'dining hall', 'lounge', 'living', 'hall'],
  },
  {
    type: 'bedroom',
    phrases: ['master bedroom', 'guest bedroom', 'kids bedroom', 'bed room', 'bedroom', 'mbr', 'cbr', 'suite'],
  },
  {
    type: 'kitchen',
    phrases: ['modular kitchen', 'open kitchen', 'kitchenette', 'kitchen'],
  },
  {
    type: 'bathroom',
    phrases: ['attached bathroom', 'common bathroom', 'powder room', 'wash room', 'washroom', 'restroom', 'bath room', 'bathroom', 'toilet', 'lavatory', 'wc', 'bath'],
  },
  {
    type: 'utility',
    phrases: ['utility room', 'utility area', 'wash area', 'laundry room', 'service area', 'utility', 'laundry'],
  },
  {
    type: 'balcony',
    phrases: ['balcony', 'sit out', 'sitout', 'terrace', 'deck', 'patio'],
  },
]

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function classifyRoom(roomName, features = {}) {
  void features
  if (typeof roomName !== 'string' || !roomName.trim()) {
    return 'other'
  }

  const normalized = roomName
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  for (const rule of roomRules) {
    for (const phrase of rule.phrases) {
      const pattern = new RegExp(`\\b${escapeRegex(phrase)}\\b`, 'i')
      if (pattern.test(normalized)) {
        return rule.type
      }
    }
  }

  return 'other'
}
