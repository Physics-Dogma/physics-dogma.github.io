const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const track = document.querySelector('.scroll-track');
const scene = track.querySelector('.overview-stage');
const golf = scene.querySelector('video');
const demos = [...document.querySelectorAll('.core video, .chapter video')];
const visible = new Set();
const resume = new Set();
const clamp = value => Math.max(0, Math.min(1, value));

const abstract = scene.querySelector('.abstract');
const menu = document.querySelector('.sections');

const authors = document.querySelector('.authors');
const filmBox = golf.parentElement;
let initialWidth;
const mobile = matchMedia('(max-width: 700px), (pointer: coarse)');
const canvas = scene.querySelector('.golf-frames');
const sheets = new Map();
let frameMode = false;
let frameError = false;
let wanted = 0;
let painted = -1;

// 362 frames at 30 fps. Keep the previous canvas pixels until the next sheet decodes.
function drawFrame() {
  if (!frameMode || painted === wanted) return;
  const image = sheets.get(Math.floor(wanted / 12));
  if (!image?.naturalWidth) return;
  const x = (wanted % 3) * 640;
  const y = Math.floor((wanted % 12) / 3) * 360;
  canvas.getContext('2d').drawImage(image, x, y, 640, 360, 0, 0, 640, 360);
  painted = wanted;
}

function showFrame(fraction) {
  const next = Math.round(fraction * 361);
  const direction = next < wanted ? -1 : 1;
  wanted = next;
  const index = Math.floor(next / 12);
  for (const key of sheets.keys()) {
    if (Math.abs(key - index) > 1) sheets.delete(key);
  }
  for (const key of [index, index + direction, index - direction]) {
    if (key < 0 || key > 30 || sheets.has(key)) continue;
    const image = new Image();
    sheets.set(key, image);
    image.onload = drawFrame;
    image.onerror = () => {
      sheets.delete(key);
      if (frameMode && key === Math.floor(wanted / 12)) {
        frameError = true;
        configurePlayback();
      }
    };
    image.src = 'media/golf-mobile/' + key + '.webp';
  }
  drawFrame();
}

function fitOverview() {
  const height = window.innerHeight - menu.offsetHeight;
  track.style.setProperty('--menu-height', menu.offsetHeight + 'px');
  const minFilm = Math.min(window.innerHeight * .36, scene.clientWidth * 9 / 16);
  track.classList.toggle('compact', !frameMode && abstract.offsetHeight + minFilm > height);
  const compact = track.classList.contains('compact');
  initialWidth = motion.matches || compact ? golf.getBoundingClientRect().width :
    Math.min(filmBox.clientWidth * .9, window.innerHeight * .79, filmBox.clientHeight * 1.6);
  authors.style.setProperty('--initial-film-width', initialWidth + 'px');
  onScroll();
}

function updateGolf() {
  const bounds = track.getBoundingClientRect();
  const distance = bounds.height - scene.offsetHeight;
  if (distance <= 0) return;
  const pin = menu.offsetHeight - bounds.top;
  const progress = clamp(pin / distance);
  const edge = .10;
  const entry = clamp(1 + pin / Math.max(1, track.offsetTop - menu.offsetHeight));
  const zoom = Math.min(entry, clamp((1 - progress) / edge));
  const eased = zoom * zoom * (3 - 2 * zoom);
  const height = filmBox.clientHeight;
  const width = Math.min(filmBox.clientWidth, 2.55 * height);
  const initial = initialWidth;
  const startHeight = initial * 9 / 16;
  scene.style.setProperty('--film-width', initial + (width - initial) * eased + 'px');
  scene.style.setProperty('--film-height', startHeight + (height - startHeight) * eased + 'px');
  const lift = progress > .5 ? startHeight - height : Math.min(60, window.innerHeight * .08);
  scene.style.setProperty('--lift', (1 - eased) * lift + 'px');

  if (frameMode) {
    showFrame(clamp(progress / (1 - edge)));
    return;
  }
  if (!Number.isFinite(golf.duration) || golf.seeking) return;
  const frame = 1 / Number(golf.dataset.fps);
  const target = clamp(progress / (1 - edge)) * (golf.duration - frame);
  // Keep the ball visible through the low bunker shot and the upward cut.
  const focus = 50 + 42 * clamp((target - .7) / .5) - 75 * clamp((target - 1.85) / .65)
    + 33 * clamp((target - 3.5) / .7);
  scene.style.setProperty('--focus', focus + '%');
  if (Math.abs(golf.currentTime - target) >= frame / 2) golf.currentTime = target;
}

let scheduled = false;
function onScroll() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    if (!motion.matches) updateGolf();
    highlightSection();
  });
}

function playDemo(video) {
  if (motion.matches || document.hidden || !visible.has(video)) return;
  if (video.ended) video.currentTime = 0;
  video.play().catch(error => {
    if (error.name !== 'AbortError') video.controls = true;
  });
}

const observer = new IntersectionObserver(entries => {
  for (const {target, intersectionRatio} of entries) {
    if (intersectionRatio >= 0.4) {
      visible.add(target);
      playDemo(target);
    } else {
      visible.delete(target);
      resume.delete(target);
      target.pause();
      if (target.closest('.core') && target.readyState) target.currentTime = 0;
    }
  }
}, {threshold: 0.4});
demos.forEach(video => observer.observe(video));

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    for (const video of demos) {
      if (!video.paused) resume.add(video);
      video.pause();
    }
  } else {
    resume.forEach(playDemo);
    resume.clear();
  }
});

function configurePlayback() {
  track.classList.toggle('scrubbing', !motion.matches);
  frameMode = mobile.matches && !motion.matches && !frameError;
  track.classList.toggle('frame-mode', frameMode);
  if (!frameMode) sheets.clear();
  golf.pause();
  golf.controls = motion.matches;
  golf.preload = frameMode ? 'none' : motion.matches ? 'metadata' : 'auto';
  for (const video of demos) {
    video.controls = motion.matches || !video.closest('.core');
    if (motion.matches) video.pause();
    else playDemo(video);
  }
  fitOverview();
}

golf.addEventListener('loadedmetadata', onScroll);
golf.addEventListener('seeked', onScroll);
if ('ResizeObserver' in window) {
  const sizeObserver = new ResizeObserver(fitOverview);
  [menu, abstract, scene].forEach(node => sizeObserver.observe(node));
}
window.addEventListener('scroll', onScroll, {passive: true});
window.addEventListener('resize', fitOverview);
window.addEventListener('pageshow', onScroll);
motion.addEventListener('change', configurePlayback);
mobile.addEventListener('change', configurePlayback);
configurePlayback();

const links = [...menu.querySelectorAll('a')];
const sections = links.map(link => document.getElementById(link.hash.slice(1)));

function highlightSection() {
  const threshold = window.innerHeight * 0.45;
  let index = 0;
  sections.forEach((section, i) => {
    if (section.getBoundingClientRect().top <= threshold) index = i;
  });
  if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
    index = links.length - 1;
  }
  const current = links[index];
  if (current.hasAttribute('aria-current')) return;
  menu.querySelector('[aria-current]')?.removeAttribute('aria-current');
  current.setAttribute('aria-current', 'location');
  menu.scrollLeft = current.offsetLeft + (current.offsetWidth - menu.clientWidth) / 2;
}

function jumpToSection(target) {
  let top = target.getBoundingClientRect().top + window.scrollY - menu.offsetHeight;
  if (target.id === "opening-title") top -= 20;
  if (scene.contains(target) && !motion.matches) {
    top = window.scrollY + track.getBoundingClientRect().top - menu.offsetHeight;
    if (target.closest('.abstract')) top += (track.offsetHeight - scene.offsetHeight) * .1;
  }
  window.scrollTo({top, behavior: 'instant'});
  target.tabIndex = -1;
  target.focus({preventScroll: true});
}

document.querySelectorAll('a[href^="#"]').forEach(link => {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    jumpToSection(target);
  });
});
window.addEventListener('load', () => {
  const target = document.getElementById(location.hash.slice(1));
  if (target) jumpToSection(target);
});
