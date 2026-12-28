import { execute, isPicture, partsOf, type Command, type Node } from '@chatdraw/core'
import { iconUrl } from '../canvas/renderer.ts'
import type { Editor } from '../editor/editor.ts'
import { $ } from '../shared/dom.ts'
import { lang, t, type Messages } from '../shared/i18n.ts'
import type { SyncClient } from '../shared/sync.ts'

type Topic = keyof Messages['peopleTopics']
interface Picture {
  name: string
  ko: string
  people: string[]
}
/** Large enough for a picture. A smaller box shows only an icon. */
const PICTURE = { w: 160, h: 188 }

/** The dialog for pictures of people: first what they do, then who they are. */
export function setupPeople(edit: Editor, sync: SyncClient, toIcons: () => void) {
  const dialog = $<HTMLDialogElement>('#people')
  const [pick, who] = [$('#people-pick'), $<HTMLFormElement>('#people-who')]
  const query = $<HTMLInputElement>('#people-query')
  let all: { actions: Picture[]; topics: Record<Topic, string[]> } | undefined
  let topic: Topic = 'often'
  let picture: Picture | undefined
  let names: string[] = []
  /** Set while a new person is added. Otherwise the selected box changes. */
  let add: ((fields: Partial<Node>) => void) | undefined

  const captionOf = (p: Picture) => (lang() === 'ko' ? p.ko : p.name.replaceAll('-', ' '))
  const now = () => (edit.selected ? sync.doc.nodes[edit.selected] : undefined)
  /** The looks are given out by the command, so the numbers here are all 0. */
  const fields = () => ({ icon: `people:${picture!.name}${'-0'.repeat(picture!.people.length)}`, ...(names.some(Boolean) && { people: names }) })
  const change = (node: Node): Command => ({ type: 'update_node', id: node.id, people: null, ...fields(), ...(!isPicture({ ...node, icon: 'people:' }) && PICTURE) })

  const show = (step: HTMLElement) => {
    pick.hidden = step !== pick
    who.hidden = step !== who
  }
  const pictures = () => {
    const wanted = query.value.trim().toLowerCase()
    for (const chip of $('#people-topics').children) chip.setAttribute('aria-pressed', String(!wanted && (chip as HTMLElement).dataset['topic'] === topic))
    const found = wanted
      ? all!.actions.filter((p) => p.ko.includes(wanted) || p.name.replaceAll('-', ' ').includes(wanted))
      : all!.topics[topic].map((name) => all!.actions.find((p) => p.name === name)!)
    $('#people-results').replaceChildren(
      ...found.map((p) => {
        const button = document.createElement('button')
        const image = Object.assign(new Image(), { loading: 'lazy', alt: '', src: iconUrl(`people:${p.name}${'-0'.repeat(p.people.length)}`) })
        button.append(image, Object.assign(document.createElement('span'), { textContent: captionOf(p) }))
        button.onclick = () => {
          picture = p
          names = p.people.map((_, i) => names[i] ?? '')
          askWho()
        }
        return button
      }),
    )
    if (!found.length) $('#people-results').textContent = t().noPerson
  }
  const preview = () => {
    const node = add ? undefined : now()
    const command = node ? change(node) : ({ type: 'add_node', id: 'preview', label: '', x: 0, y: 0, ...fields() } as Command)
    $<HTMLImageElement>('#people-now').src = iconUrl(execute(sync.doc, [command], sync.self).nodes[node?.id ?? 'preview']!.icon!)
  }
  const askWho = () => {
    $('#people-known').replaceChildren(...[...new Set(Object.values(sync.doc.nodes).flatMap((n) => n.people ?? []))].filter(Boolean).map((name) => new Option(name, name)))
    $('#people-names').replaceChildren(
      ...names.map((name, i) => {
        const input = Object.assign(document.createElement('input'), { value: name, maxLength: 40, placeholder: t().personName(i + 1, names.length), ariaLabel: t().personName(i + 1, names.length) })
        input.setAttribute('list', 'people-known')
        input.oninput = () => {
          names[i] = input.value.trim()
          preview()
        }
        return input
      }),
    )
    show(who)
    preview()
    who.querySelector('input')!.focus()
  }
  const choose = () => {
    query.value = ''
    query.placeholder = t().searchPeople
    show(pick)
    pictures()
  }

  query.oninput = pictures
  $('#people-other').onclick = choose
  $('#people-icons').onclick = () => {
    dialog.close()
    toIcons()
  }
  who.onsubmit = () => {
    dialog.close()
    if (add) return add(fields())
    const node = now()
    if (node) edit.run(change(node))
  }
  // Not onclick: returning false there would cancel the click on the button that sends the form.
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close())

  return async (adding?: typeof add) => {
    all ??= (await (await fetch('/api/people')).json()) as NonNullable<typeof all>
    add = adding
    const node = add ? undefined : now()
    if (!add && !node) return
    $('#people-icons').hidden = Boolean(add)
    $('#people-topics').replaceChildren(
      ...(Object.keys(all.topics) as Topic[]).map((name) => {
        const chip = Object.assign(document.createElement('button'), { textContent: t().peopleTopics[name] })
        chip.dataset['topic'] = name
        chip.onclick = () => {
          topic = name
          query.value = ''
          pictures()
        }
        return chip
      }),
    )
    const shown = partsOf(node?.icon)?.action
    picture = all.actions.find((p) => `people:${p.name}` === shown)
    names = picture ? picture.people.map((_, i) => node!.people?.[i] ?? '') : []
    dialog.showModal()
    if (picture) askWho()
    else choose()
  }
}
