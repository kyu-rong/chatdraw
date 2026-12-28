import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Command, CommandName } from '../../core/src/index.ts'

type Fields<K extends CommandName> = Exclude<keyof Extract<Command, { type: K }>, 'type' | 'id'>
/** The file that sends the command, then how a person does it: an element of index.html, or words for a gesture or a list made in code. */
type Control = readonly [file: string, how: string]

const look = <K extends string>(...keys: K[]) =>
  Object.fromEntries(keys.map((k) => [k, k === 'opacity' ? ['ui/panel.ts', '#opacity'] : ['ui/panel.ts', `[data-look="${k}"]`]])) as unknown as Record<K, Control>
const shape = look('stroke', 'fill', 'weight', 'line', 'rough', 'corners', 'opacity')
const place = { x: ['editor/commands.ts', 'drag'], y: ['editor/commands.ts', 'drag'], w: ['editor/commands.ts', 'drag a corner'], h: ['editor/commands.ts', 'drag a corner'] } as const
const typed: Control = ['ui/label.ts', '[data-action="label"]']
const star: Control = ['main.ts', '[data-action="emphasis"]']
/** A person cannot do this on screen yet. It comes with editing people by clicking them. */
const people: Control = ['ui/icons.ts', 'no control yet']
const icon: Control = ['ui/icons.ts', '[data-action="icon"]']

/**
 * Where a person finds each thing that the commands can do. The AI uses the same commands, so what is missing here is something that only the AI could do.
 * A new command or field does not pass the type check until it is added, together with its control.
 */
const controls: { [K in CommandName]: { [F in Fields<K>]-?: Control } } = {
  add_node: {
    ...shape,
    ...look('size'),
    ...place,
    angle: ['editor/commands.ts', 'drag the round handle above the shape'],
    label: typed,
    note: typed,
    columns: typed,
    shape: ['editor/commands.ts', '[data-action="rect"]'],
    zone: ['editor/commands.ts', 'drop it in the zone'],
    group: ['editor/commands.ts', 'drop it in the group'],
    in: ['editor/commands.ts', 'drop it in the circles'],
    icon,
    people,
    emphasis: star,
    scale: ['ui/panel.ts', '#scale'],
    link: ['ui/link.ts', '[data-action="link"]'],
    cell: ['editor/commands.ts', 'drag'],
    set: ['editor/clip.ts', '[data-action="duplicate"]'],
  },
  update_node: {
    ...shape,
    ...look('size'),
    ...place,
    angle: ['editor/commands.ts', 'drag the round handle above the shape'],
    label: typed,
    note: typed,
    columns: typed,
    shape: ['ui/panel.ts', '[data-shape]'],
    zone: ['editor/commands.ts', 'drop it in the zone'],
    group: ['main.ts', '[data-action="group"]'],
    in: ['editor/commands.ts', 'drop it in the circles'],
    icon,
    people,
    emphasis: star,
    scale: ['ui/panel.ts', '#scale'],
    link: ['ui/link.ts', '[data-action="link"]'],
    overridePinned: ['editor/commands.ts', 'drag'],
  },
  add_set: { label: typed, group: ['ui/figures.ts', '#figures'] },
  reorder: { ids: ['main.ts', 'select'], to: ['main.ts', '[data-action="front"]'] },
  set_zone: { ...shape, title: typed, box: ['editor/commands.ts', 'drag a corner'], hidden: ['editor/commands.ts', '[data-action="remove"]'] },
  clear: {},
  place_beside: { anchor: ['editor/commands.ts', 'drag'], side: ['editor/commands.ts', 'drag'], overridePinned: ['editor/commands.ts', 'drag'] },
  tidy: {},
  connect: {
    from: ['editor/commands.ts', '[data-action="arrow"]'],
    to: ['editor/commands.ts', '[data-action="arrow"]'],
    label: typed,
    relation: look('relation').relation,
    dashed: look('line').line,
    emphasis: star,
    after: ['editor/commands.ts', 'drag a message up or down'],
  },
  update_edge: {
    ...look('stroke', 'weight', 'line', 'rough', 'heads', 'opacity', 'relation'),
    from: ['main.ts', '[data-action="reverse"]'],
    to: ['main.ts', '[data-action="reverse"]'],
    label: typed,
    dashed: look('line').line,
    emphasis: star,
    after: ['editor/commands.ts', 'drag a message up or down'],
    sides: ['editor/commands.ts', 'drop the end on a side'],
    route: ['main.ts', '[data-action="autoRoute"]'],
    labelAt: ['main.ts', '[data-action="autoRoute"]'],
  },
  add_section: { label: typed, template: ['ui/figures.ts', '[data-action="addFigure"]'], side: ['editor/commands.ts', 'drag'] },
  add_group: { label: typed, note: typed, parent: ['main.ts', '[data-action="group"]'], icon, emphasis: star, fill: shape.fill },
  update_group: { label: typed, note: typed, icon, folded: ['editor/editor.ts', '[data-action="fold"]'], emphasis: star, fill: shape.fill },
  remove: { contents: ['main.ts', '[data-action="ungroup"]'] },
  set_meta: { title: ['main.ts', '#title'], theme: ['main.ts', '#themes'], lang: ['ui/label.ts', 'double-click the title of a zone'] },
  set_template: { template: ['main.ts', '#structures'] },
}

test('everything that the commands can do has a control on screen', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const page = read('../index.html')
  const exists = (how: string) => {
    const name = /^#([\w-]+)$/.exec(how)
    return !/^[#[]/.test(how) || page.includes(name ? `id="${name[1]}"` : how.slice(1, -1))
  }
  for (const [command, fields] of Object.entries(controls))
    for (const [field, [file, how]] of Object.entries(fields)) {
      assert.ok(exists(how), `${command}.${field}: ${how} is not in index.html`)
      // What is added is often changed right after, with the command for changes.
      const sent = command.startsWith('update_') ? [command] : [command, 'update_node', 'update_edge', 'update_group']
      const code = read(`../src/${file}`)
      assert.ok(
        sent.some((name) => code.includes(`'${name}'`)),
        `${command}.${field}: ${file} does not send it`,
      )
    }
})
