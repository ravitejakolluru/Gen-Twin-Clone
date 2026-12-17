export type MachineStatus = 'Operational' | 'Warning' | 'Critical' | 'Offline' | 'Paused'

export type MachineKind =
  | 'press'
  | 'cutter'
  | 'drill'
  | 'welder'
  | 'assembly'
  | 'robot'
  | 'vision'
  | 'finisher'
  | 'metrology'
  | 'packer'
  | 'palletizer'
  | 'conveyor'

export const ROOM_WIDTH = 24
export const ROOM_DEPTH = 18

export interface FactoryRoom {
  id: string
  number: string
  name: string
  process: string
  centerX: number
  centerZ: number
  accent: string
  floor: string
}

export interface FactoryMachine {
  id: string
  name: string
  kind: MachineKind
  roomId: string
  line: string
  x: number
  z: number
  status: MachineStatus
  failurePart?: string
  temperature: number
  vibration: number
  pressure: number
  speed: number
  output: number
  health: number
}

export const FACTORY_ROOMS: FactoryRoom[] = [
  {
    id: 'fabrication',
    number: '01',
    name: 'Metal Fabrication',
    process: 'Forming and machining',
    centerX: -16,
    centerZ: -12,
    accent: '#b88947',
    floor: '#e7e2d8',
  },
  {
    id: 'assembly',
    number: '02',
    name: 'Welding & Assembly',
    process: 'Joining and assembly',
    centerX: 16,
    centerZ: -12,
    accent: '#bf7864',
    floor: '#e8dfdc',
  },
  {
    id: 'inspection',
    number: '03',
    name: 'Quality Inspection',
    process: 'Inspection and finishing',
    centerX: -16,
    centerZ: 12,
    accent: '#4f95a0',
    floor: '#dce8e9',
  },
  {
    id: 'dispatch',
    number: '04',
    name: 'Packaging & Dispatch',
    process: 'Packing and shipping',
    centerX: 16,
    centerZ: 12,
    accent: '#7185a6',
    floor: '#dfe5ec',
  },
]

const stationSpecs: Array<{
  roomId: string
  line: string
  stations: Array<{ name: string; kind: MachineKind; status?: MachineStatus; failurePart?: string }>
}> = [
  {
    roomId: 'fabrication',
    line: 'FAB-01',
    stations: [
      { name: 'Hydraulic Stamping Press', kind: 'press' },
      { name: 'CNC Profile Cutter', kind: 'cutter' },
      { name: 'Precision Drill Press', kind: 'drill' },
    ],
  },
  {
    roomId: 'assembly',
    line: 'ASM-02',
    stations: [
      { name: 'Robotic Welding Cell', kind: 'welder' },
      { name: 'Fixture Assembly Bench', kind: 'assembly', status: 'Warning', failurePart: 'Rotary fixture' },
      { name: 'Articulated Pick-and-Place', kind: 'robot' },
    ],
  },
  {
    roomId: 'inspection',
    line: 'QLT-03',
    stations: [
      { name: 'Vision Inspection Gate', kind: 'vision' },
      { name: 'Surface Finishing Cell', kind: 'finisher', status: 'Critical', failurePart: 'Grinding wheel' },
      { name: 'Coordinate Measuring Station', kind: 'metrology' },
    ],
  },
  {
    roomId: 'dispatch',
    line: 'PKG-04',
    stations: [
      { name: 'Automatic Case Packer', kind: 'packer' },
      { name: 'Palletizing Robot', kind: 'palletizer', status: 'Warning', failurePart: 'End-effector gripper' },
      { name: 'Dispatch Roller Conveyor', kind: 'conveyor', status: 'Offline', failurePart: 'Drive motor' },
    ],
  },
]

const stationOffsets = [-7, 0, 7]

export const FACTORY_MACHINES: FactoryMachine[] = stationSpecs.flatMap((line, roomIndex) => {
  const room = FACTORY_ROOMS.find((item) => item.id === line.roomId)
  if (!room) throw new Error(`Unknown factory room: ${line.roomId}`)

  return line.stations.map((station, stationIndex) => {
    const id = `M-${roomIndex + 1}${String(stationIndex + 1).padStart(2, '0')}`
    return {
      id,
      name: station.name,
      kind: station.kind,
      roomId: room.id,
      line: line.line,
      x: room.centerX + stationOffsets[stationIndex],
      z: room.centerZ + 0.7,
      status: station.status ?? 'Operational',
      failurePart: station.failurePart,
      temperature: 58 + roomIndex * 1.5 + stationIndex * 1.2,
      vibration: 0.6 + stationIndex * 0.15,
      pressure: 5.2 + roomIndex * 0.1,
      speed: 780 + roomIndex * 85 + stationIndex * 110,
      output: 1240 + roomIndex * 185 + stationIndex * 92,
      health: station.status === 'Critical' ? 62 : station.status === 'Warning' ? 84 : station.status === 'Offline' ? 0 : 96 - stationIndex * 2,
    }
  })
})
