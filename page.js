const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const demos = [...document.querySelectorAll('.golf-demo, .core video, .chapter video')];
const intro = document.querySelector('.golf-demo');
const touchScreen = matchMedia('(hover: none), (pointer: coarse)');

// Leave the native player available for reduced motion and blocked autoplay.
function configureIntroControls() {
  intro.controls = motion.matches || !touchScreen.matches;
  intro.tabIndex = 0;
}
intro.addEventListener('click', event => {
  if (intro.controls) return;
  event.preventDefault();
  intro.controls = true;
});
intro.addEventListener('focus', () => {
  if (intro.matches(':focus-visible')) intro.controls = true;
});
touchScreen.addEventListener('change', configureIntroControls);

const visible = new Set();
const resume = new Set();
const menu = document.querySelector('.sections');

let scheduled = false;
function onScroll() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    highlightSection();
  });
}

function playDemo(video) {
  if (video.hidden) return;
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
  for (const video of demos) {
    if (video === intro) configureIntroControls();
    else video.controls = motion.matches || !video.closest('.core');
    if (motion.matches) video.pause();
    else playDemo(video);
  }
}

window.addEventListener('scroll', onScroll, {passive: true});
window.addEventListener('resize', onScroll);
window.addEventListener('pageshow', onScroll);
motion.addEventListener('change', configurePlayback);
onScroll();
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
