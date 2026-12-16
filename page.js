const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const tracks = Array.from(document.querySelectorAll('.scroll-track'), element => ({
  element,
  scene: element.querySelector('.scene'),
  videos: [...element.querySelectorAll('video')]
}));
const players = tracks.flatMap(track => track.videos);
const clamp = value => Math.max(0, Math.min(1, value));

function scrub(video, progress) {
  const edge = 0.1;
  const zoom = clamp(Math.min(progress, 1 - progress) / edge);
  const eased = zoom * zoom * (3 - 2 * zoom);
  video.style.setProperty('--video-scale', 0.9 + 0.1 * eased);

  if (!Number.isFinite(video.duration) || video.seeking) return;
  const frame = 1 / Number(video.dataset.fps || 24);
  const playback = clamp((progress - edge) / (1 - 2 * edge));
  const target = playback * (video.duration - frame);
  if (Math.abs(video.currentTime - target) >= frame / 2) video.currentTime = target;
}

function updateTrack({element, scene, videos}) {
  const bounds = element.getBoundingClientRect();
  const section = scene.getBoundingClientRect();
  const distance = (bounds.height - section.height) / videos.length;
  if (distance <= 0) return;

  // The golf demo and Part 1 share a section. Let the page move normally
  // between their two pinned positions so the neighboring content stays visible.
  let pin = 0;
  videos.forEach((video, index) => {
    const rect = video.getBoundingClientRect();
    const center = rect.top - section.top + rect.height / 2;
    const start = Math.min(0, window.innerHeight / 2 - center);
    const top = bounds.top + index * distance;
    pin = Math.min(pin, Math.max(start, top));
    scrub(video, clamp((start - top) / distance));
  });
  scene.style.setProperty('--pin-top', pin + 'px');
}

let scheduled = false;
function onScroll() {
  if (scheduled || motion.matches) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    if (!motion.matches) tracks.forEach(updateTrack);
  });
}

function configurePlayback() {
  for (const {element, videos} of tracks) {
    element.style.setProperty('--clips', videos.length);
    element.classList.toggle('scrubbing', !motion.matches);
  }
  for (const video of players) {
    video.pause();
    video.controls = motion.matches;
    video.preload = motion.matches ? 'metadata' : 'auto';
  }
  onScroll();
}

for (const video of players) {
  video.addEventListener('loadedmetadata', onScroll);
  video.addEventListener('seeked', onScroll);
  video.addEventListener('play', () => {
    for (const other of players) {
      if (other !== video) other.pause();
    }
  });
}
if ('ResizeObserver' in window) {
  const observer = new ResizeObserver(onScroll);
  tracks.forEach(({scene}) => observer.observe(scene));
}
window.addEventListener('scroll', onScroll, {passive: true});
window.addEventListener('resize', onScroll);
window.addEventListener('pageshow', onScroll);
motion.addEventListener('change', configurePlayback);
configurePlayback();

if ('IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('arriving');
        reveal.unobserve(entry.target);
      }
    }
  }, {rootMargin: '0px 0px -12% 0px'});
  document.querySelectorAll('.reveal').forEach(section => reveal.observe(section));
}
