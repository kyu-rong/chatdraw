<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import video from '../../../../docs/demo.mp4'

/** All words are at the top of index.md in each language. */
const { frontmatter: words } = useData()
// The same files as in the README. See publicDir in config.ts.
const pictures = ['db-marketplace', 'sequence-login', 'aws-multi-region'].map((name) => withBase(`/${name}.svg`))
const command = 'npx chatdraw'

const copied = ref(false)
async function copy() {
  await navigator.clipboard.writeText(command)
  copied.value = true
  setTimeout(() => (copied.value = false), 1500)
}

/** The seconds before this show pictures by other tools, which look like ours without the story around them. */
const from = 11
const player = ref<HTMLVideoElement>()
function again() {
  player.value!.currentTime = from
  void player.value!.play()
}
// Plays by itself, except for people who asked for less motion.
onMounted(() => {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) player.value?.play().catch(() => {})
})
</script>

<template>
  <main class="home">
    <img class="logo light" :src="withBase('/logo-light.svg')" alt="" width="88" height="88" />
    <img class="logo dark" :src="withBase('/logo-dark.svg')" alt="" width="88" height="88" />
    <h1>
      <span v-for="line in words.heading" :key="line">{{ line }}</span>
    </h1>
    <p class="lead">{{ words.lead }}</p>
    <div class="start">
      <button class="command" :aria-label="`${words.copy}: ${command}`" @click="copy">
        <code>{{ command }}</code>
        <span role="status">{{ copied ? words.copied : words.copy }}</span>
      </button>
      <a class="more" :href="withBase(words.start.link)">{{ words.start.text }}</a>
    </div>
    <video ref="player" :src="`${video}#t=${from}`" :aria-label="words.video" controls muted playsinline preload="metadata" width="1280" height="720" @ended="again" />
    <h2>{{ words.examples.title }}</h2>
    <figure v-for="(request, i) in words.examples.requests" :key="request">
      <figcaption>
        <span class="name">{{ words.examples.me }}</span>
        <span class="said">{{ request }}</span>
      </figcaption>
      <div class="answer">
        <span class="name"><img class="light" :src="withBase('/logo-light.svg')" alt="" /><img class="dark" :src="withBase('/logo-dark.svg')" alt="" />chatdraw</span>
        <a :href="pictures[i]" target="_blank"><img :src="pictures[i]" :alt="request" loading="lazy" /></a>
      </div>
    </figure>
  </main>
</template>

<style scoped>
.home {
  max-width: 1040px;
  margin: 0 auto;
  padding: 88px 24px 120px;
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
.start {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin: 32px 0 64px;
}
.command,
.more {
  display: flex;
  align-items: center;
  height: 46px;
  padding: 0 18px;
  border-radius: 10px;
  font-size: 15px;
  font-weight: 500;
}
.command {
  gap: 18px;
  background: var(--vp-c-text-1);
  color: var(--vp-c-bg);
}
.command span {
  font-size: 13px;
  opacity: 0.7;
}
.more {
  background: var(--vp-c-default-soft);
}
.more:hover {
  background: var(--vp-c-default-2);
}
video {
  width: 100%;
  height: auto;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
}
h2 {
  margin: 112px 0 0;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.02em;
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
/* The pictures are drawn for white paper. */
figure a {
  display: block;
  padding: 24px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: #fff;
}
figure a img {
  margin: 0 auto;
  max-height: 860px;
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
  figure a {
    padding: 10px;
  }
}
</style>
