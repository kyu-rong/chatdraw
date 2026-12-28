<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import type { Player } from 'asciinema-player'
import { useData, withBase } from 'vitepress'
import 'asciinema-player/dist/bundle/asciinema-player.css'

/** All words are at the top of index.md in each language. */
const { frontmatter: words, lang } = useData()
/** A recording of the AI drawing (.mp4) and what came out (.svg). See publicDir in config.ts. */
const example = (i: number, type: string) => withBase(`/examples/${['aws', 'normal', 'login', 'db', 'story', 'venn'][i]}-${lang.value.slice(0, 2)}.${type}`)
const command = 'npx chatdraw'

const copied = ref(false)
async function copy() {
  await navigator.clipboard.writeText(command)
  copied.value = true
  setTimeout(() => (copied.value = false), 1500)
}

/** A recording of a real terminal in which the command is typed */
const terminal = ref<HTMLElement>()
let player: Player | undefined
onBeforeUnmount(() => player?.dispose())
onMounted(async () => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const { create } = await import('asciinema-player')
  if (!terminal.value) return
  player = create(withBase('/npx-chatdraw.cast'), terminal.value, {
    autoPlay: !still,
    // Someone who asked for less motion sees the whole command.
    poster: still ? 'npt:9' : undefined,
    controls: false,
    fit: 'width',
    terminalFontFamily: 'var(--vp-font-family-mono)',
    terminalLineHeight: 1.45,
  })
})

const recordings = ref<HTMLVideoElement[]>([])
type State = 'waiting' | 'ended' | 'still'
const inView = new Set<number>()
const states = reactive<State[]>(words.value.examples.requests.map(() => 'waiting'))
function draw(i: number) {
  states[i] = 'waiting'
  for (const recording of recordings.value) recording.pause()
  // A browser that refuses to play, such as a phone saving power, shows the finished drawing.
  recordings.value[i]!.play().catch((error: Error) => {
    if (error.name === 'NotAllowedError') states[i] = 'still'
  })
}
/** One at a time. On a phone two can be in view, and the second one waits for the first. */
function next() {
  if (recordings.value.some((recording) => !recording.paused)) return
  const i = [...inView].sort().find((at) => states[at] === 'waiting')
  if (i !== undefined) draw(i)
}
function ended(i: number) {
  states[i] = 'ended'
  next()
}
let watcher: IntersectionObserver | undefined
onBeforeUnmount(() => watcher?.disconnect())
// Videos play by themselves, except for people who asked for less motion.
onMounted(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return void states.fill('still')
  // Each drawing starts when a person scrolls to it, and waits while it is out of sight.
  watcher = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const i = recordings.value.indexOf(target as HTMLVideoElement)
        if (isIntersecting) inView.add(i)
        else {
          inView.delete(i)
          recordings.value[i]?.pause()
        }
      }
      next()
    },
    { threshold: 0.6 },
  )
  for (const recording of recordings.value) watcher.observe(recording)
})
</script>

<template>
  <main class="home">
    <img class="logo light" :src="withBase('/logo-light.svg')" alt="" width="88" height="88" />
    <img class="logo dark" :src="withBase('/logo-dark.svg')" alt="" width="88" height="88" />
    <h1>
      <span v-for="line in words.heading" :key="line">{{ line }}</span>
    </h1>
    <!-- Our own words with logos, from transformPageData in config.ts -->
    <p class="lead" v-html="words.lead" />
    <section class="run">
      <h2>{{ words.run.title }}</h2>
      <div class="terminal">
        <div class="bar">
          <i /><i /><i />
          <button class="copy" :aria-label="`${words.copy}: ${command}`" @click="copy">
            <code>{{ command }}</code>
            <span role="status">{{ copied ? words.copied : words.copy }}</span>
          </button>
        </div>
        <div ref="terminal" class="screen" aria-hidden="true" />
      </div>
      <p class="needs">{{ words.run.needs }} <a :href="withBase(words.start.link)">{{ words.start.text }}</a></p>
    </section>
    <h2>{{ words.examples.title }}</h2>
    <p class="about">{{ words.examples.about }}</p>
    <figure v-for="(request, i) in words.examples.requests" :key="request">
      <figcaption>
        <span class="name">{{ words.examples.me }}</span>
        <span class="said">{{ request }}</span>
      </figcaption>
      <div class="answer">
        <span class="name"><img class="light" :src="withBase('/logo-light.svg')" alt="" /><img class="dark" :src="withBase('/logo-dark.svg')" alt="" />chatdraw</span>
        <a :href="example(i, 'svg')" target="_blank" :aria-label="`${words.examples.open}: ${request}`">
          <img v-if="states[i] === 'still'" :src="example(i, 'svg')" alt="" />
          <video v-show="states[i] !== 'still'" ref="recordings" :src="example(i, 'mp4')" muted playsinline preload="metadata" width="1600" height="1000" @ended="ended(i)" />
        </a>
        <button v-if="states[i] !== 'waiting'" class="more again" @click="draw(i)">{{ words.examples.again }}</button>
      </div>
    </figure>
  </main>
</template>

<style scoped>
.home {
  max-width: 1040px;
  margin: 0 auto;
  padding: 56px 24px 120px;
  text-align: center;
}
h1 {
  font-size: clamp(38px, 7vw, 68px);
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.03em;
}
h1 span {
  display: block;
}
.lead {
  margin: 20px auto 0;
  max-width: 560px;
  font-size: 18px;
  line-height: 1.6;
  color: var(--vp-c-text-2);
  text-wrap: balance;
}
.run {
  margin: 44px 0 0;
}
.run h2 {
  margin: 0 0 20px;
}
.terminal {
  overflow: hidden;
  max-width: 620px;
  margin: 0 auto;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: #121314;
  color: #f4f4f5;
  text-align: left;
  box-shadow: 0 18px 50px rgb(0 0 0 / 0.28);
}
.bar {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 44px;
  padding: 0 14px;
}
.bar i {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: #8e8e93;
  opacity: 0.45;
}
.terminal .bar {
  background: #1f2023;
}
.copy {
  display: flex;
  gap: 12px;
  margin-left: auto;
  padding: 5px 12px;
  border-radius: 7px;
  font-size: 13px;
  font-weight: 500;
  background: rgb(255 255 255 / 0.12);
}
.copy:hover {
  background: rgb(255 255 255 / 0.2);
}
.copy span {
  opacity: 0.7;
}
/* Holds the place of the line until the player is there. */
.screen {
  aspect-ratio: 26 / 5;
}
.screen :deep(.ap-player) {
  border-radius: 0;
}
/* The play button of the player, which only someone who asked for less motion would see. */
.screen :deep(.ap-overlay) {
  display: none;
}
.screen :deep(.ap-term) {
  border-width: 0.8em;
}
.needs {
  margin: 32px auto 0;
  max-width: 620px;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.6;
  text-wrap: balance;
}
.needs a {
  color: var(--vp-c-brand-1);
  font-weight: 500;
  white-space: nowrap;
}
.more {
  display: flex;
  align-items: center;
  height: 46px;
  padding: 0 18px;
  border-radius: 10px;
  font-size: 15px;
  font-weight: 500;
}
.more {
  background: var(--vp-c-default-soft);
}
.more:hover {
  background: var(--vp-c-default-2);
}
video {
  display: block;
  width: 100%;
  height: auto;
}
h2 {
  margin: 96px 0 0;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.about {
  margin: 14px auto 0;
  max-width: 560px;
  line-height: 1.6;
  color: var(--vp-c-text-2);
  text-wrap: balance;
}
/* A chat: what the person said is on the right, and the drawing answers from the left. */
figure {
  margin: 56px 0 0;
  text-align: left;
}
figcaption {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  margin-bottom: 20px;
}
.name {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 4px 8px;
  font-size: 14px;
  font-weight: 600;
}
.name img {
  width: 24px;
  height: 24px;
}
.said {
  max-width: min(560px, 88%);
  padding: 14px 20px;
  border-radius: 20px 4px 20px 20px;
  font-size: 17px;
  line-height: 1.6;
  background: var(--vp-c-brand-3);
  color: #fff;
}
/* The drawings are made for white paper. */
figure a {
  display: block;
  overflow: hidden;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: #fff;
}
figure a img {
  margin: 0 auto;
  padding: 24px;
  max-height: 640px;
}
.answer {
  position: relative;
}
.again {
  position: absolute;
  right: 14px;
  bottom: 14px;
  height: 36px;
  padding: 0 14px;
  font-size: 14px;
  background: #f0f0f2;
  color: #3c3c43;
}
.again:hover {
  background: #e4e4e9;
}
.logo {
  margin: 0 auto 28px;
}
.dark,
:global(.dark .home .light) {
  display: none;
}
:global(.dark .home .dark) {
  display: block;
}
@media (max-width: 640px) {
  .home {
    padding-top: 48px;
  }
  .said {
    font-size: 16px;
  }
  .again {
    position: static;
    margin: 10px 0 0 auto;
  }
}
</style>
