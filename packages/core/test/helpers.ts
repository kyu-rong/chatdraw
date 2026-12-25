import assert from 'node:assert/strict'
import { NODE_H, NODE_W, Session, emptyDoc, groupBoxes, type Actor, type Command, type Doc } from '../src/index.ts'

export const me: Actor = { kind: 'human', id: 'me', name: 'Me' }

export const ai: Actor = { kind: 'agent', id: 'claude', name: 'Claude' }

export const shop: Command[] = [
  { type: 'add_node', id: 'web', label: 'Web', zone: 'client' },
  { type: 'add_node', id: 'api', label: 'API', zone: 'service' },
  { type: 'add_node', id: 'worker', label: 'Worker', zone: 'service' },
  { type: 'add_node', id: 'pg', label: 'PostgreSQL', zone: 'data' },
  { type: 'connect', from: 'web', to: 'api' },
  { type: 'connect', from: 'api', to: 'pg' },
  { type: 'connect', from: 'worker', to: 'pg' },
]

export const web = () => new Session(emptyDoc({ template: 'web-service' }))

export const noOverlap = (doc: Doc) => {
  const nodes = Object.values(doc.nodes)
  for (const a of nodes)
    for (const b of nodes) {
      if (a.id < b.id) assert.ok(Math.abs(a.x - b.x) >= NODE_W || Math.abs(a.y - b.y) >= NODE_H, `${a.id} overlaps ${b.id}`)
    }
}

export const cloud: Command[] = [
  { type: 'add_group', id: 'aws', label: 'AWS' },
  { type: 'add_group', id: 'vpc', label: 'VPC', parent: 'aws' },
  { type: 'add_node', id: 'user', label: 'User' },
  { type: 'add_node', id: 'lb', label: 'ALB', group: 'aws' },
  { type: 'add_node', id: 'app', label: 'ECS', note: 'API server', group: 'vpc' },
  { type: 'add_node', id: 'job', label: 'Batch', group: 'vpc' },
  { type: 'add_node', id: 'db', label: 'RDS', group: 'vpc' },
  { type: 'connect', from: 'user', to: 'lb', label: 'HTTPS' },
  { type: 'connect', from: 'lb', to: 'app' },
  { type: 'connect', from: 'app', to: 'db' },
  { type: 'connect', from: 'job', to: 'db' },
  { type: 'connect', from: 'db', to: 'app', label: 'back' },
]
/** A group wraps all of its own nodes and none of the others. */
export const groupsFit = (doc: Doc) => {
  for (const [id, box] of groupBoxes(doc))
    for (const n of Object.values(doc.nodes)) {
      let inside = false
      for (let g = n.group; g; g = doc.groups[g]!.parent) inside ||= g === id
      const within = n.x >= box.x && n.x + NODE_W <= box.x + box.w && n.y >= box.y && n.y + NODE_H <= box.y + box.h
      const clear = n.x >= box.x + box.w || n.x + NODE_W <= box.x || n.y >= box.y + box.h || n.y + NODE_H <= box.y
      assert.ok(inside ? within : clear, `${n.id} vs ${id}`)
    }
}

export const pay = (group?: string): Command[] => [
  ...['user', 'shop', 'card'].map((id): Command => ({ type: 'add_node', id, label: id, ...(group && { group }) })),
  { type: 'connect', from: 'user', to: 'shop', label: 'Payment' },
  { type: 'connect', from: 'shop', to: 'card', label: 'Request approval' },
  { type: 'connect', from: 'card', to: 'shop', label: 'Approve', dashed: true },
  { type: 'connect', from: 'shop', to: 'shop', label: 'Save' },
  { type: 'connect', from: 'shop', to: 'user', label: 'Done', dashed: true },
]
