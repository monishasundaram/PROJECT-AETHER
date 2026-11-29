import { asm, part } from '../builders'
import type { ModelDef, Vec3 } from '../schema'

const AXIS_X: Vec3 = [0, 0, Math.PI / 2]
const RING_X: Vec3 = [0, Math.PI / 2, 0] // torus lies in XY; this points its axis along X

export const motor: ModelDef = {
  id: 'induction-motor',
  name: 'Induction motor',
  category: 'Electrical',
  description:
    'Simplified model of a foot-mounted AC induction motor. Illustrative geometry, not a specific motor.',
  source: 'procedural',
  dataQuality: 'sample',
  restY: 0.85,
  components: [
    asm('motor', 'Motor assembly', null, 'Converts electrical energy into rotary mechanical energy.', 'Frame, stator, rotor, bearings and cooling of a simplified induction motor.'),
    asm('frame', 'Frame and enclosure', 'motor', 'Supports and protects the working parts.', 'Housing, mounting feet, terminal box and end shields.'),
    asm('stator_asm', 'Stator assembly', 'motor', 'Creates the rotating magnetic field.', 'Laminated core and its end windings.'),
    asm('rotor_asm', 'Rotor assembly', 'motor', 'Turns and delivers the mechanical output.', 'Rotor core, shaft and key.'),
    asm('bearings', 'Bearings', 'motor', 'Let the shaft turn with low friction.', 'Front and rear shaft bearings.'),
    asm('cooling', 'Cooling', 'motor', 'Removes heat from the frame.', 'Fan and fan cover.'),

    part({
      id: 'housing', name: 'Stator frame', parent: 'frame',
      shape: { type: 'tube', outerRadius: 0.7, innerRadius: 0.58, height: 1.4 }, rot: AXIS_X, at: [0, 0, 0], color: '#475569', push: [[0, 1, 0], 0],
      fn: 'Encloses and supports the stator and carries the end shields.',
      about: 'The main cylindrical body. Cooling fins are not modelled.',
      material: 'Cast iron or aluminium (typical)',
    }),
    part({
      id: 'feet', name: 'Mounting feet', parent: 'frame',
      shape: { type: 'box', size: [1.2, 0.1, 0.8] }, at: [0, -0.75, 0], color: '#334155', push: [[0, -1, 0], 0.6],
      fn: 'Secure the motor to its base and take up reaction torque.',
      about: 'Modelled as one plate. Real motors usually have separate feet with bolt holes.',
      material: 'Cast iron or aluminium (typical)',
    }),
    part({
      id: 'terminal_box', name: 'Terminal box', parent: 'frame',
      shape: { type: 'box', size: [0.4, 0.25, 0.4] }, at: [0, 0.825, 0], color: '#64748b', push: [[0, 0, 1], 1.3],
      fn: 'Provides a protected connection point for the supply wiring.',
      about: 'Sits on top of the frame. Terminals and cable entry are not modelled.',
      material: 'Cast aluminium or sheet steel (typical)',
    }),
    part({
      id: 'cap_front', name: 'Front end shield', parent: 'frame',
      shape: { type: 'tube', outerRadius: 0.7, innerRadius: 0.2, height: 0.15 }, rot: AXIS_X, at: [0.775, 0, 0], color: '#475569', push: [[1, 0, 0], 0.75],
      fn: 'Closes the front of the frame and holds the front bearing.',
      about: 'A ring with a central bore for the bearing.',
      material: 'Cast iron or aluminium (typical)',
    }),
    part({
      id: 'cap_rear', name: 'Rear end shield', parent: 'frame',
      shape: { type: 'tube', outerRadius: 0.7, innerRadius: 0.2, height: 0.15 }, rot: AXIS_X, at: [-0.775, 0, 0], color: '#475569', push: [[-1, 0, 0], 0.75],
      fn: 'Closes the rear of the frame and holds the rear bearing.',
      about: 'A ring with a central bore for the bearing.',
      material: 'Cast iron or aluminium (typical)',
    }),

    part({
      id: 'stator_core', name: 'Stator core', parent: 'stator_asm',
      shape: { type: 'tube', outerRadius: 0.58, innerRadius: 0.42, height: 1.0 }, rot: AXIS_X, at: [0, 0, 0], color: '#94a3b8', push: [[0, 0, -1], 1.5],
      fn: 'Carries the stator windings and guides the magnetic flux.',
      about: 'Pressed into the frame. Winding slots are not modelled.',
      material: 'Laminated electrical steel (typical)',
    }),
    part({
      id: 'winding_front', name: 'Stator winding (front)', parent: 'stator_asm',
      shape: { type: 'torus', radius: 0.5, tube: 0.08 }, rot: RING_X, at: [0.55, 0, 0], color: '#b45309', push: [[0, 0, -1], 1.5],
      fn: 'Carries current that creates the rotating magnetic field.',
      about: 'The end turns of the winding where it loops out of the core.',
      material: 'Copper wire (typical)',
    }),
    part({
      id: 'winding_rear', name: 'Stator winding (rear)', parent: 'stator_asm',
      shape: { type: 'torus', radius: 0.5, tube: 0.08 }, rot: RING_X, at: [-0.55, 0, 0], color: '#b45309', push: [[0, 0, -1], 1.5],
      fn: 'Carries current that creates the rotating magnetic field.',
      about: 'The end turns of the winding where it loops out of the core.',
      material: 'Copper wire (typical)',
    }),

    part({
      id: 'rotor_core', name: 'Rotor core', parent: 'rotor_asm',
      shape: { type: 'tube', outerRadius: 0.4, innerRadius: 0.1, height: 0.9 }, rot: AXIS_X, at: [0, 0, 0], color: '#cbd5e1', push: [[0, 1, 0], 1.5],
      fn: 'Carries the rotor conductors. Torque is produced as the rotating field acts on them.',
      about: 'Fits on the shaft through its central bore. Rotor bars are not modelled.',
      material: 'Laminated electrical steel (typical)',
    }),
    part({
      id: 'shaft', name: 'Shaft', parent: 'rotor_asm',
      shape: { type: 'cylinder', radius: 0.1, height: 2.6 }, rot: AXIS_X, at: [0, 0, 0], color: '#e2e8f0', push: [[0, 1, 0], 1.5],
      fn: 'Transmits the rotor torque to the driven load.',
      about: 'Runs through the whole motor and extends out of the front.',
      material: 'Steel (typical)',
    }),
    part({
      id: 'key', name: 'Shaft key', parent: 'rotor_asm',
      shape: { type: 'box', size: [0.2, 0.04, 0.04] }, at: [1.1, 0.12, 0], color: '#38bdf8', push: [[0, 1, 0], 1.5],
      fn: 'Locks a pulley or coupling to the shaft so torque is transmitted.',
      about: 'Sits in a keyway on the shaft.',
      material: 'Steel (typical)',
    }),

    part({
      id: 'bearing_front', name: 'Front bearing', parent: 'bearings',
      shape: { type: 'tube', outerRadius: 0.2, innerRadius: 0.1, height: 0.2 }, rot: AXIS_X, at: [0.875, 0, 0], color: '#d4d4d8', push: [[1, 0, 0], 1.0],
      fn: 'Supports the shaft and lets it rotate with low friction.',
      about: 'Seats in the bore of the front end shield. Rolling elements are not modelled.',
      material: 'Bearing steel (typical)',
    }),
    part({
      id: 'bearing_rear', name: 'Rear bearing', parent: 'bearings',
      shape: { type: 'tube', outerRadius: 0.2, innerRadius: 0.1, height: 0.2 }, rot: AXIS_X, at: [-0.875, 0, 0], color: '#d4d4d8', push: [[-1, 0, 0], 1.0],
      fn: 'Supports the shaft and lets it rotate with low friction.',
      about: 'Seats in the bore of the rear end shield. Rolling elements are not modelled.',
      material: 'Bearing steel (typical)',
    }),

    part({
      id: 'fan', name: 'Cooling fan', parent: 'cooling',
      shape: { type: 'tube', outerRadius: 0.55, innerRadius: 0.1, height: 0.1 }, rot: AXIS_X, at: [-1.1, 0, 0], color: '#1e293b', push: [[-1, 0, 0], 1.45],
      fn: 'Drives air over the frame to remove heat.',
      about: 'Mounted on the rear end of the shaft. Blades are not modelled.',
      material: 'Plastic or aluminium (typical)',
    }),
    part({
      id: 'fan_cover', name: 'Fan cover', parent: 'cooling',
      shape: { type: 'tube', outerRadius: 0.65, innerRadius: 0.6, height: 0.3 }, rot: AXIS_X, at: [-1.15, 0, 0], color: '#64748b', opacity: 0.6, push: [[-1, 0, 0], 1.9],
      fn: 'Guards the fan and guides airflow along the frame.',
      about: 'A shroud around the fan. Shown as an open ring; the grille is not modelled.',
      material: 'Sheet steel (typical)',
    }),
  ],
  links: [
    { a: 'feet', b: 'housing', kind: 'bolted' },
    { a: 'terminal_box', b: 'housing', kind: 'bolted' },
    { a: 'cap_front', b: 'housing', kind: 'bolted' },
    { a: 'cap_rear', b: 'housing', kind: 'bolted' },
    { a: 'stator_core', b: 'housing', kind: 'press-fit' },
    { a: 'winding_front', b: 'stator_core', kind: 'seated', note: 'Wound through the core slots' },
    { a: 'winding_rear', b: 'stator_core', kind: 'seated', note: 'Wound through the core slots' },
    { a: 'rotor_core', b: 'shaft', kind: 'press-fit' },
    { a: 'key', b: 'shaft', kind: 'keyed' },
    { a: 'bearing_front', b: 'cap_front', kind: 'seated' },
    { a: 'bearing_rear', b: 'cap_rear', kind: 'seated' },
    { a: 'bearing_front', b: 'shaft', kind: 'press-fit' },
    { a: 'bearing_rear', b: 'shaft', kind: 'press-fit' },
    { a: 'fan', b: 'shaft', kind: 'clamped' },
    { a: 'fan_cover', b: 'cap_rear', kind: 'bolted' },
  ],
}