import { describe, expect, it } from 'vitest'
import { FACTORY_MACHINES, FACTORY_ROOMS, ROOM_DEPTH, ROOM_WIDTH } from '../src/features/factory/factoryData'

describe('four-room factory layout', () => {
  it('keeps three dedicated machines inside each separate production room', () => {
    expect(FACTORY_ROOMS).toHaveLength(4)
    expect(new Set(FACTORY_MACHINES.map((machine) => machine.id)).size).toBe(12)
    expect(new Set(FACTORY_MACHINES.map((machine) => machine.line)).size).toBe(4)

    for (const room of FACTORY_ROOMS) {
      const machines = FACTORY_MACHINES.filter((machine) => machine.roomId === room.id)
      expect(machines).toHaveLength(3)

      for (const machine of machines) {
        expect(Math.abs(machine.x - room.centerX) + 1.9).toBeLessThan(ROOM_WIDTH / 2)
        expect(Math.abs(machine.z - room.centerZ) + 1.45).toBeLessThan(ROOM_DEPTH / 2)
      }
    }
  })

  it('leaves a visible gap between neighboring machine footprints in each room', () => {
    for (const room of FACTORY_ROOMS) {
      const machines = FACTORY_MACHINES
        .filter((machine) => machine.roomId === room.id)
        .sort((first, second) => first.x - second.x)

      for (let index = 1; index < machines.length; index += 1) {
        const centerDistance = machines[index].x - machines[index - 1].x
        expect(centerDistance - 3.8).toBeGreaterThanOrEqual(2.19)
      }
    }
  })
})
