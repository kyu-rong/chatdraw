import { z } from 'zod'
import { langs } from '../model/locale.ts'
import { dropDanglingEdges, isBlank } from '../model/model.ts'
import { isInside } from '../geometry/boxes.ts'
import { sectionOf, sectionOfEnd, sectionOfGroup, sectionsOf, zoneAt, type SectionKey } from '../model/sections.ts'
import { templates } from '../model/templates.ts'
import { themes } from '../model/themes.ts'
import { CommandError, define, drawsSets, groupOf, nodeOf, patched } from './define.ts'
import { id, label } from './fields.ts'

export const clear = define({
  description: 'Remove everything from the diagram.',
  input: z.object({}),
  run: (doc) => ({ ...doc, nodes: {}, edges: {}, groups: {}, zones: {} }),
})

export const tidy = define({
  description:
    'Lay out a figure again from its arrows and groups, also where a person placed things. Use this, not place_beside, when the user asks to rearrange, align or tidy up. It changes only positions: no box, word or arrow is added or removed.',
  input: z.object({ id: id.optional().describe('Id of a section. Omit to tidy the whole diagram') }),
  run(doc, { id: only }, ctx) {
    if (only && !groupOf(doc, only).template) throw new CommandError(`"${only}" is not a section. Omit "id" to tidy the whole diagram`)
    const keys = new Set<SectionKey>(only ? [only] : [undefined, ...sectionsOf(doc).map((g) => g.id)])
    for (const key of keys) ctx.tidy(key)
    const each = <T>(items: Record<string, T>, key: (item: T) => SectionKey, change: (item: T) => T) => Object.fromEntries(Object.entries(items).map(([k, v]) => [k, keys.has(key(v)) ? change(v) : v]))
    const filled = Object.values(doc.nodes)
    return {
      ...doc,
      // An area drawn by a person fits what is inside again. An empty one stays where it is.
      groups: each(
        doc.groups,
        (g) => sectionOfGroup(doc, g.id),
        ({ box, ...g }) => (box && !filled.some((n) => isInside(doc, n, g.id)) ? { ...g, box } : g),
      ),
      nodes: each(
        doc.nodes,
        (n) => sectionOf(doc, n),
        ({ pinned: _pinned, ...n }) => n,
      ),
      // A path or a zone frame set by hand fits only the old places.
      edges: each(
        doc.edges,
        (e) => sectionOfEnd(doc, e.from),
        ({ route: _route, sides: _sides, labelAt: _labelAt, ...e }) => e,
      ),
      zones: each(
        doc.zones,
        (z) => zoneAt(z.id).section,
        ({ x: _x, y: _y, w: _w, h: _h, ...z }) => z,
      ),
    }
  },
})

export const remove = define({
  description: 'Remove a box (with its arrows), a single arrow, or a group.',
  input: z.object({
    id,
    contents: z.enum(['keep', 'remove']).optional().describe('What happens to the boxes in a group. By default a section or a venn figure takes them along and other groups leave them'),
  }),
  run(doc, { id: target, contents }, ctx) {
    if (Object.hasOwn(doc.edges, target)) {
      const { [target]: _, ...edges } = doc.edges
      return { ...doc, edges }
    }
    if (Object.hasOwn(doc.groups, target)) {
      const { [target]: gone, ...groups } = doc.groups
      const key = sectionOfGroup(doc, target)
      const figure = gone!.template || drawsSets(doc, key)
      const whole = contents ? contents === 'remove' : figure
      if (figure || whole) {
        const inside = (g: string | undefined): boolean => g !== undefined && (g === target || inside(doc.groups[g]?.parent))
        if (key !== target) ctx.rewire(key)
        if (whole) {
          const rest = <T extends { id: string }>(items: Record<string, T>, at: (item: T) => string | undefined) => Object.fromEntries(Object.entries(items).filter(([, v]) => !inside(at(v))))
          return dropDanglingEdges({ ...doc, nodes: rest(doc.nodes, (n) => n.group), groups: rest(doc.groups, (g) => g.id), zones: rest(doc.zones, (z) => zoneAt(z.id).section) })
        }
        // Keep what was released in place, so that it does not mix with the rest and get laid out again.
        const up = gone!.parent ?? null
        const nodes = Object.fromEntries(
          Object.entries(doc.nodes).map(([k, n]) => [k, inside(n.group) ? patched(n, { ...(n.group === target && { group: up }), ...(gone!.template && { zone: null }), pinned: true }) : n]),
        )
        const freed = Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, g.parent === target ? patched(g, { parent: up }) : g]))
        return dropDanglingEdges({ ...doc, nodes, groups: freed, zones: Object.fromEntries(Object.entries(doc.zones).filter(([k]) => zoneAt(k).section !== target)) })
      }
      const lift = <T extends object>(items: Record<string, T>, key: 'group' | 'parent') =>
        Object.fromEntries(Object.entries(items).map(([k, v]) => [k, (v as Record<string, unknown>)[key] === target ? patched(v, { [key]: gone!.parent ?? null }) : v]))
      return dropDanglingEdges({ ...doc, nodes: lift(doc.nodes, 'group'), groups: lift(groups, 'parent') })
    }
    const { set } = nodeOf(doc, target)
    const home = sectionOf(doc, doc.nodes[target]!)
    const { [target]: _, ...rest } = doc.nodes
    if (!set) return dropDanglingEdges({ ...doc, nodes: rest })
    ctx.rewire(home)
    const nodes = Object.fromEntries(Object.entries(rest).map(([k, n]) => [k, n.in?.includes(target) ? { ...n, in: n.in.filter((v) => v !== target) } : n]))
    return dropDanglingEdges({ ...doc, nodes })
  },
})

export const set_meta = define({
  description: 'Change the title, theme or the language of zone titles.',
  input: z.object({ title: label.optional(), theme: z.enum(Object.keys(themes) as [string, ...string[]]).optional(), lang: z.enum(langs).optional() }),
  run: (doc, fields) => ({ ...doc, meta: patched(doc.meta, fields) }),
})

export const set_template = define({
  description: 'Choose the template. Only possible while the diagram is empty.',
  input: z.object({ template: z.enum(Object.keys(templates) as [string, ...string[]]) }),
  run(doc, { template }, { actor }) {
    if (!isBlank(doc)) throw new CommandError('The template can only change while the diagram is empty')
    if (actor.kind === 'agent' && doc.meta.chosen) throw new CommandError(`The user chose the "${doc.meta.template}" template. Keep it.`)
    return { ...doc, groups: {}, zones: {}, meta: { ...doc.meta, template, ...(actor.kind === 'human' && { chosen: true }) } }
  },
})
