import { describe, expect, it } from 'vitest'
import { statusFor } from '../src/lib/status'
import { advanceTelemetry, initialTelemetry } from '../src/types/telemetry'
import type { Machine } from '../src/types/machine'
import { useTwin } from '../src/store/twin'
import { SAMPLE_MACHINES } from '../src/sample'

const machine: Machine = {
  id: 'TEST-01',
  name: 'Test press',
  template: 'press',
  line_id: 'L1',
  position: { x: 0, z: 0 },
  camera_online: true,
  health: 0.8,
}

describe('factory simulation telemetry', () => {
  it('only advances production while a machine is producing', () => {
    const initial = initialTelemetry(machine)
    const running = advanceTelemetry(machine, initial, 1, true)
    const paused = advanceTelemetry(machine, running, 2, false)

    expect(running.productionCount).toBeGreaterThan(0)
    expect(paused.productionCount).toBe(running.productionCount)
    expect(paused.speedRpm).toBe(0)
    expect(paused.utilization).toBe(0)
  })

  it('derives repeatable sensor readings from machine identity and tick', () => {
    const initial = initialTelemetry(machine)

    expect(advanceTelemetry(machine, initial, 5, true)).toEqual(
      advanceTelemetry(machine, initial, 5, true),
    )
  })
})

describe('operator pause status', () => {
  it('pauses an otherwise operational machine without hiding critical or offline states', () => {
    expect(statusFor(null, true, true)).toBe('paused')
    expect(statusFor({ event_type: 'defect', decision: 'escalate' }, true, true)).toBe('critical')
    expect(statusFor(null, false, true)).toBe('offline')
  })
})

describe('simulation controls', () => {
  it('pauses, resumes, and resets the simulated factory state', () => {
    useTwin.setState({
      machines: [machine],
      telemetry: { [machine.id]: { ...initialTelemetry(machine), productionCount: 18 } },
      simulationTick: 6,
      pausedMachineIds: new Set([machine.id]),
    })
    useTwin.getState().setSimulationRunning(false)
    expect(useTwin.getState().simulationRunning).toBe(false)
    useTwin.getState().setSimulationRunning(true)
    expect(useTwin.getState().simulationRunning).toBe(true)

    useTwin.getState().resetSimulation()
    expect(useTwin.getState().simulationTick).toBe(0)
    expect(useTwin.getState().telemetry[machine.id].productionCount).toBe(0)
    expect(useTwin.getState().pausedMachineIds.has(machine.id)).toBe(false)
  })
})

describe('sample factory rooms', () => {
  it('places machines in all four factory quadrants', () => {
    const occupiedRooms = new Set(
      SAMPLE_MACHINES.map(({ position }) => `${position.x < 0 ? 'west' : 'east'}-${position.z < 0 ? 'north' : 'south'}`),
    )

    expect(occupiedRooms.size).toBe(4)
    expect(SAMPLE_MACHINES.some((machine) => machine.id === 'M-303')).toBe(true)
  })
})
