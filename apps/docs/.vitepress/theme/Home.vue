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
      <figcaption>{{ request }}</figcaption>
      <a :href="pictures[i]" target="_blank"><img :src="pictures[i]" :alt="request" loading="lazy" /></a>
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
figure {
  margin: 40px 0 0;
}
figcaption {
  margin: 0 auto 16px;
  max-width: 640px;
  line-height: 1.6;
  color: var(--vp-c-text-2);
  text-wrap: balance;
}
/* The pictures are drawn for white paper. */
figure a {
  display: block;
  padding: 24px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: #fff;
}
img {
  margin: 0 auto;
  max-height: 860px;
}
@media (max-width: 640px) {
  .home {
    padding-top: 48px;
  }
  figure a {
    padding: 10px;
  }
}
</style>
