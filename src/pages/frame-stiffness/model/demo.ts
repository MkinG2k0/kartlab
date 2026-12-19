import type { FrameBeam, FrameNode } from '@/features/frame-stiffness'

const nodes: FrameNode[] = [
  { id: 'rl', position: [0, -350, 0] },
  { id: 'rr', position: [0, 350, 0] },
  { id: 'ml', position: [550, -350, 100] },
  { id: 'mr', position: [550, 350, 100] },
  { id: 'fl', position: [1100, -350, 0] },
  { id: 'fr', position: [1100, 350, 0] },
]

const beams: FrameBeam[] = [
  ['rl', 'rr'], ['rl', 'ml'], ['rr', 'mr'], ['ml', 'mr'], ['ml', 'fl'],
  ['mr', 'fr'], ['fl', 'fr'], ['rl', 'mr'], ['ml', 'fr'],
].map(([from, to]) => ({
  id: from + to, from, to, section: { kind: 'rect', width: 30, height: 30, wall: 2 },
}))

export const demoFrame = {
  ok: true as const, nodes, beams, warnings: [] as string[], disconnectedParts: [], autoJointCount: 0,
  nodeLabels: {
    rl: 'Задняя опора 1', rr: 'Задняя опора 2', ml: 'Средний узел 1',
    mr: 'Средний узел 2', fl: 'Передняя точка 1', fr: 'Передняя точка 2',
  } as Record<string, string>,
}
