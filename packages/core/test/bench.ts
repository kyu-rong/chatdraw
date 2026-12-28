// Run: node packages/core/test/bench.ts
import { buildScene, emptyDoc, execute, type Doc, type Edge, type Node } from '../src/index.ts'

const make = (count: number): Doc => {
  const doc = emptyDoc()
  const cols = Math.ceil(Math.sqrt(count))
  for (let i = 0; i < count; i++) {
    doc.nodes[`n${i}`] = { id: `n${i}`, label: `Service ${i}`, x: (i % cols) * 288, y: Math.floor(i / cols) * 152 } as Node
    if (i % cols) doc.edges[`e${i}`] = { id: `e${i}`, from: `n${i - 1}`, to: `n${i}`, ...(i % 2 && { label: `sends event ${i}` }) } as Edge
    if (i >= cols && i % 3 === 0) doc.edges[`v${i}`] = { id: `v${i}`, from: `n${i - cols}`, to: `n${i}` } as Edge
  }
  return doc
}
for (const count of [20, 100, 500, 1000]) {
  let doc = make(count)
  buildScene(doc)
  const times: number[] = []
  for (let i = 0; i < 9; i++) {
    doc = execute(doc, [{ type: 'update_node', id: 'n5', x: 1440 + i * 7, y: 20 + i * 5 }], { kind: 'human', id: 'b', name: '' })
    const t = performance.now()
    buildScene(doc)
    times.push(performance.now() - t)
  }
  console.log(`${count} nodes, ${Object.keys(doc.edges).length} arrows: one drag frame ${times.sort((a, b) => a - b)[4]!.toFixed(1)}ms`)
}
