import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const seedDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'seed')
const openingsConfig = JSON.parse(readFileSync(resolve(seedDir, 'openings.json'), 'utf8'))
const materialsConfig = JSON.parse(readFileSync(resolve(seedDir, 'materials.json'), 'utf8'))
const defaultsConfig = JSON.parse(readFileSync(resolve(seedDir, 'defaults.json'), 'utf8'))

export function getRoomDefaults() {
  return { ...defaultsConfig }
}

export function getAllMaterialSpecs() {
  return materialsConfig.allMaterials.map((item) => ({ ...item }))
}

export function getMaterialsForRoomType(roomType) {
  const exclusions = new Set(materialsConfig.roomTypeExclusions[roomType] || [])
  return materialsConfig.allMaterials
    .filter((item) => !exclusions.has(item.materialName))
    .map((item) => ({ ...item }))
}

function roundTwo(value) {
  return Math.round(value * 100) / 100
}

export function calculateRoomQuantities(room) {
  const lengthFt = Number(room.lengthFt)
  const widthFt = Number(room.widthFt)
  if (!Number.isFinite(lengthFt) || lengthFt <= 0 || !Number.isFinite(widthFt) || widthFt <= 0) {
    const error = new Error('Room length and width must be positive numbers.')
    error.status = 400
    throw error
  }

  const areaSqft = Number.isFinite(Number(room.areaSqft)) && Number(room.areaSqft) > 0
    ? Number(room.areaSqft)
    : lengthFt * widthFt
  const ceilingHeightFt = Number.isFinite(Number(room.ceilingHeightFt)) && Number(room.ceilingHeightFt) > 0
    ? Number(room.ceilingHeightFt)
    : defaultsConfig.ceilingHeightFt
  const wallThicknessFt = Number.isFinite(Number(room.wallThicknessFt)) && Number(room.wallThicknessFt) > 0
    ? Number(room.wallThicknessFt)
    : defaultsConfig.wallThicknessFt
  const doorCount = Number.isFinite(Number(room.doorCount)) && Number(room.doorCount) >= 0
    ? Number(room.doorCount)
    : 0
  const windowCount = Number.isFinite(Number(room.windowCount)) && Number(room.windowCount) >= 0
    ? Number(room.windowCount)
    : 0

  const perimeterFt = 2 * (lengthFt + widthFt)
  const grossWallAreaSqft = perimeterFt * ceilingHeightFt
  const openingsAreaSqft = (doorCount * openingsConfig.doorOpeningAreaSqft)
    + (windowCount * openingsConfig.windowOpeningAreaSqft)
  const netWallAreaSqft = Math.max(0, grossWallAreaSqft - openingsAreaSqft)
  const wallVolumeCft = wallThicknessFt * perimeterFt * ceilingHeightFt

  const formulaValues = {
    flooring_vitrified_tile: roundTwo(areaSqft),
    wall_paint_emulsion: roundTwo(netWallAreaSqft),
    cement_plaster: roundTwo(netWallAreaSqft),
    brickwork: roundTwo(wallVolumeCft),
    concrete_rcc: roundTwo(wallVolumeCft),
  }

  return getMaterialsForRoomType(room.roomType).map((item) => ({
    materialName: item.materialName,
    unit: item.unit,
    theoreticalQuantity: formulaValues[item.materialName] ?? 0,
  }))
}
