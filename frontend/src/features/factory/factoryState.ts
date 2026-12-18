import { useSyncExternalStore } from 'react'
import { FACTORY_MACHINES, FACTORY_ROOMS, type FactoryMachine, type MachineStatus } from './factoryData'

export type IncidentSeverity = 'Critical' | 'Warning' | 'Low'
export type IncidentStatus =
  | 'Detected'
  | 'Awaiting Human Verification'
  | 'Technician Assigned'
  | 'Under Inspection'
  | 'Repair in Progress'
  | 'Awaiting Recovery Verification'
  | 'Automatic Recovery in Progress'
  | 'Recovered'
  | 'Closed'

export interface MachineTelemetry {
  latency: number
  threshold: number
  temperature: number
  vibration: number
  pressure: number
  history: {
    latency: number[]
    temperature: number[]
    vibration: number[]
    pressure: number[]
  }
}

export interface FactoryIncident {
  id: string
  machineId: string
  severity: IncidentSeverity
  status: IncidentStatus
  latency: number
  threshold: number
  component: string
  description: string
  probableCause: string
  correctiveAction: string
  technicianId: string | null
  repairNotes: string
  recoveryProgress: number
  history: Array<{ status: IncidentStatus; actor: 'Simulation' | 'Operator' | 'Technician'; details: string; at: string }>
  createdAt: string
  updatedAt: string
}

export interface FactoryState {
  tick: number
  running: boolean
  pausedMachineIds: string[]
  telemetry: Record<string, MachineTelemetry>
  incidents: FactoryIncident[]
  nextIncidentNumber: number
}

const STORAGE_KEY = 'gentwin.factory-state.v1'
const TECHNICIANS = [
  { id: 'TECH-01', name: 'Avery Chen', specialty: 'Controls & automation' },
  { id: 'TECH-02', name: 'Jordan Patel', specialty: 'Mechanical systems' },
  { id: 'TECH-03', name: 'Morgan Reyes', specialty: 'Electrical & drives' },
]

const componentByKind: Record<FactoryMachine['kind'], string> = {
  press: 'Hydraulic ram',
  cutter: 'Cutter spindle',
  drill: 'Drill head',
  welder: 'Welding torch',
  assembly: 'Rotary fixture',
  robot: 'Robot wrist actuator',
  vision: 'Inspection camera',
  finisher: 'Grinding wheel',
  metrology: 'Probe carriage',
  packer: 'Packing head',
  palletizer: 'End-effector gripper',
  conveyor: 'Drive motor',
}

function baselineTelemetry(machine: FactoryMachine, index: number, tick = 0): MachineTelemetry {
  const latency = Number((0.62 + (index % 5) * 0.012 + Math.sin((tick + index * 1.7) / 5) * 0.025).toFixed(2))
  return {
    latency,
    threshold: 1,
    temperature: Number((machine.temperature + Math.sin((tick + index) / 4) * 1.5).toFixed(1)),
    vibration: Number((machine.vibration + Math.sin((tick + index * 2) / 5) * 0.08).toFixed(2)),
    pressure: Number((machine.pressure + Math.sin((tick + index * 3) / 6) * 0.12).toFixed(1)),
    history: { latency: [], temperature: [], vibration: [], pressure: [] },
  }
}

function createInitialState(): FactoryState {
  return {
    tick: 0,
    running: true,
    pausedMachineIds: [],
    telemetry: Object.fromEntries(FACTORY_MACHINES.map((machine, index) => [
      machine.id,
      baselineTelemetry(machine, index),
    ])),
    incidents: [],
    nextIncidentNumber: 1,
  }
}

function readStoredState(): FactoryState {
  const stored = window.localStorage.getItem(STORAGE_KEY)
  if (!stored) return createInitialState()
  const parsed = JSON.parse(stored) as FactoryState
  const initial = createInitialState()
  return {
    ...initial,
    ...parsed,
    telemetry: Object.fromEntries(FACTORY_MACHINES.map((machine) => {
      const telemetry = parsed.telemetry?.[machine.id]
      return [machine.id, telemetry
        ? {
            ...initial.telemetry[machine.id],
            ...telemetry,
            history: {
              ...initial.telemetry[machine.id].history,
              ...(telemetry.history ?? {}),
            },
          }
        : initial.telemetry[machine.id]]
    })),
    incidents: (parsed.incidents ?? []).map((incident) => ({
      ...incident,
      history: incident.history ?? [{
        status: incident.status,
        actor: 'Simulation',
        details: `Recovered state restored for incident ${incident.id}.`,
        at: incident.updatedAt,
      }],
    })),
  }
}

let state = readStoredState()
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach((listener) => listener())
}

function commit(next: FactoryState) {
  state = next
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  notify()
}

function updateIncident(incidentId: string, update: Partial<FactoryIncident>) {
  commit({
    ...state,
    incidents: state.incidents.map((incident) => {
      if (incident.id !== incidentId) return incident
      const updatedAt = new Date().toISOString()
      const next = { ...incident, ...update, updatedAt }
      if (!update.status || update.status === incident.status) return next
      const actor = update.status === 'Automatic Recovery in Progress' || update.status === 'Recovered' && incident.severity === 'Low'
        ? 'Simulation'
        : update.status === 'Under Inspection' || update.status === 'Repair in Progress' || update.status === 'Awaiting Recovery Verification'
          ? 'Technician'
          : 'Operator'
      const assignedTechnician = update.technicianId
        ? TECHNICIANS.find((technician) => technician.id === update.technicianId)?.name
        : undefined
      const details = assignedTechnician
        ? `Assigned to ${assignedTechnician}.`
        : update.repairNotes
          ? `Repair notes recorded: ${update.repairNotes}`
          : `Incident moved to ${update.status}.`
      return {
        ...next,
        history: [...incident.history, { status: update.status, actor, details, at: updatedAt }],
      }
    }),
  })
}

function isActiveIncident(incident: FactoryIncident) {
  return incident.status !== 'Recovered' && incident.status !== 'Closed'
}

function classifyLatency(latency: number): IncidentSeverity | null {
  if (latency > 1) return 'Critical'
  if (latency >= 0.5 && latency <= 0.99) return 'Warning'
  if (latency < 0.5) return 'Low'
  return null
}

function createIncident(machineId: string, latency: number, severity: IncidentSeverity) {
  const machine = FACTORY_MACHINES.find((item) => item.id === machineId)
  if (!machine) throw new Error(`Unknown machine: ${machineId}`)
  const threshold = severity === 'Critical' ? 1 : severity === 'Warning' ? 0.5 : 0.5
  const component = machine.failurePart ?? componentByKind[machine.kind]
  const status: IncidentStatus = severity === 'Critical'
    ? 'Awaiting Human Verification'
    : severity === 'Low'
      ? 'Automatic Recovery in Progress'
      : 'Detected'
  const incident: FactoryIncident = {
    id: `INC-${String(state.nextIncidentNumber).padStart(6, '0')}`,
    machineId,
    severity,
    status,
    latency,
    threshold,
    component,
    description: severity === 'Critical'
      ? `Critical latency exceeded the 1.00 ms machine limit at ${component}.`
      : severity === 'Warning'
        ? `Latency entered the warning band at ${component}.`
        : `Low latency fault detected at ${component}; simulated automatic recovery started.`,
    probableCause: severity === 'Critical'
      ? 'Component response delay, control-loop congestion, or a simulated actuator fault.'
      : severity === 'Warning'
        ? 'Early component wear, transient load variation, or a simulated sensor delay.'
        : 'Transient sensor timing drift or a simulated short-lived control response fault.',
    correctiveAction: severity === 'Critical'
      ? `Inspect ${component}, check its drive and control signals, then run a supervised recovery test.`
      : severity === 'Warning'
        ? `Monitor ${component} latency and schedule a component inspection if the warning persists.`
        : `Run the simulated latency recalibration for ${component} and confirm the reading returns to baseline.`,
    technicianId: null,
    repairNotes: '',
    recoveryProgress: 0,
    history: [{
      status,
      actor: 'Simulation',
      details: `Latency event recorded at ${latency.toFixed(2)} ms.`,
      at: new Date().toISOString(),
    }],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  const currentTelemetry = state.telemetry[machineId]
  commit({
    ...state,
    nextIncidentNumber: state.nextIncidentNumber + 1,
    incidents: [incident, ...state.incidents],
    telemetry: {
      ...state.telemetry,
      [machineId]: {
        ...currentTelemetry,
        latency,
        history: {
          ...currentTelemetry.history,
          latency: [...currentTelemetry.history.latency.slice(-23), latency],
        },
      },
    },
  })
  return incident
}

export function subscribeFactory(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getFactoryState() {
  return state
}

export function useFactoryState() {
  return useSyncExternalStore(subscribeFactory, getFactoryState, getFactoryState)
}

export function machineStatus(machine: FactoryMachine, factory = state): MachineStatus {
  const active = factory.incidents.find((incident) => incident.machineId === machine.id && isActiveIncident(incident))
  if (active) return active.severity === 'Critical' ? 'Critical' : 'Warning'
  if (factory.pausedMachineIds.includes(machine.id)) return 'Paused'
  return machine.status
}

export function activeIncidents(factory = state) {
  return factory.incidents.filter(isActiveIncident)
}

export function techniciansFor(factory = state) {
  return TECHNICIANS.map((technician) => ({
    ...technician,
    available: !factory.incidents.some((incident) =>
      isActiveIncident(incident) && incident.technicianId === technician.id),
  }))
}

export function injectFault(machineId: string, latency: number) {
  const severity = classifyLatency(latency)
  if (severity === null) {
    throw new Error('Latency must be below 0.50, from 0.50 to 0.99, or above 1.00.')
  }
  if (!Number.isFinite(latency) || latency < 0) throw new Error('Enter a valid non-negative latency value.')
  if (activeIncidents().some((incident) => incident.machineId === machineId)) {
    throw new Error('Resolve the machine’s active incident before generating another fault.')
  }
  return createIncident(machineId, Number(latency.toFixed(2)), severity)
}

export function assignTechnician(incidentId: string, technicianId: string) {
  const incident = state.incidents.find((item) => item.id === incidentId)
  const technician = techniciansFor().find((item) => item.id === technicianId)
  if (!incident || incident.status !== 'Awaiting Human Verification') {
    throw new Error('This incident is no longer awaiting technician assignment.')
  }
  if (!technician?.available) throw new Error('That technician is not available.')
  updateIncident(incidentId, { technicianId, status: 'Technician Assigned' })
}

export function transitionIncident(incidentId: string, status: IncidentStatus, repairNotes?: string) {
  const incident = state.incidents.find((item) => item.id === incidentId)
  if (!incident) throw new Error(`Incident ${incidentId} was not found.`)
  const allowed: Partial<Record<IncidentStatus, IncidentStatus[]>> = {
    'Technician Assigned': ['Under Inspection'],
    'Under Inspection': ['Repair in Progress'],
    'Repair in Progress': ['Awaiting Recovery Verification'],
    'Awaiting Recovery Verification': ['Recovered'],
    Detected: ['Closed'],
    Recovered: ['Closed'],
  }
  if (!allowed[incident.status]?.includes(status)) {
    throw new Error(`Cannot move incident from ${incident.status} to ${status}.`)
  }
  if (status === 'Awaiting Recovery Verification' && !repairNotes?.trim()) {
    throw new Error('Enter repair notes before marking this task as fixed.')
  }
  updateIncident(incidentId, {
    status,
    ...(repairNotes !== undefined ? { repairNotes: repairNotes.trim() } : {}),
  })
}

export function setSimulationRunning(running: boolean) {
  commit({ ...state, running })
}

export function toggleMachinePause(machineId: string) {
  if (machineStatus(FACTORY_MACHINES.find((machine) => machine.id === machineId)!) !== 'Operational'
    && !state.pausedMachineIds.includes(machineId)) return
  const pausedMachineIds = state.pausedMachineIds.includes(machineId)
    ? state.pausedMachineIds.filter((id) => id !== machineId)
    : [...state.pausedMachineIds, machineId]
  commit({ ...state, pausedMachineIds })
}

export function advanceSimulation() {
  const tick = state.tick + 1
  const telemetry = Object.fromEntries(FACTORY_MACHINES.map((machine, index) => {
    const previous = state.telemetry[machine.id]
    const sampled = baselineTelemetry(machine, index, tick)
    return [machine.id, {
      ...sampled,
      history: {
        latency: [...previous.history.latency.slice(-23), sampled.latency],
        temperature: [...previous.history.temperature.slice(-23), sampled.temperature],
        vibration: [...previous.history.vibration.slice(-23), sampled.vibration],
        pressure: [...previous.history.pressure.slice(-23), sampled.pressure],
      },
    }]
  }))
  const incidents = state.incidents.map((incident) => {
    if (incident.status !== 'Automatic Recovery in Progress') return incident
    const recoveryProgress = Math.min(100, incident.recoveryProgress + 25)
    const updatedAt = new Date().toISOString()
    const recovered = recoveryProgress === 100
    return {
      ...incident,
      recoveryProgress,
      status: recovered ? 'Recovered' as const : incident.status,
      updatedAt,
      history: [...incident.history, {
        status: recovered ? 'Recovered' as const : incident.status,
        actor: 'Simulation' as const,
        details: recovered
          ? 'Simulated automatic recovery succeeded; machine latency returned to baseline.'
          : `Simulated automatic recovery ${recoveryProgress}% complete.`,
        at: updatedAt,
      }],
    }
  })
  const next = { ...state, tick, telemetry, incidents }
  state = next
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  notify()

  if (tick % 48 === 0) {
    const available = FACTORY_MACHINES.filter((machine) =>
      !activeIncidents().some((incident) => incident.machineId === machine.id))
    if (available.length) {
      const eventNumber = Math.floor(tick / 48)
      const machine = available[(eventNumber - 1) % available.length]
      const latency = eventNumber % 3 === 1 ? 0.75 : eventNumber % 3 === 2 ? 1.2 : 0.25
      injectFault(machine.id, latency)
    }
  }
}

export function resetSimulationClock() {
  commit({
    ...state,
    tick: 0,
    running: true,
    pausedMachineIds: [],
    telemetry: Object.fromEntries(FACTORY_MACHINES.map((machine, index) => [
      machine.id,
      baselineTelemetry(machine, index),
    ])),
  })
}

window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return
  if (!event.newValue) {
    state = createInitialState()
  } else {
    const parsed = JSON.parse(event.newValue) as FactoryState
    state = {
      ...createInitialState(),
      ...parsed,
      incidents: (parsed.incidents ?? []).map((incident) => ({
        ...incident,
        history: incident.history ?? [{
          status: incident.status,
          actor: 'Simulation',
          details: `Recovered state restored for incident ${incident.id}.`,
          at: incident.updatedAt,
        }],
      })),
    }
  }
  notify()
})

export function roomFor(machineId: string) {
  const machine = FACTORY_MACHINES.find((item) => item.id === machineId)
  return FACTORY_ROOMS.find((room) => room.id === machine?.roomId)
}
