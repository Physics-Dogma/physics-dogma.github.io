const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const hero = document.querySelector('.hero');
const opening = document.getElementById('opening');
const scenes = [...document.querySelectorAll('.hero-content, .hero-viewport, .chapter')];
const players = scenes.map(section => section.querySelector('video'));
let active = null;
let resumeOnShow = false;
let lastScrollY = window.scrollY;

function playVisible(video) {
  if (motion.matches || document.hidden || !video) return;
  video.play().catch(error => {
    // Scrolling away or hiding the tab can interrupt a pending play request.
    if (error.name === 'AbortError') return;
    if (active === opening && video === opening && opening.paused) hero.classList.add('held');
  });
}

function selectScene() {
  const scrollY = window.scrollY;
  const returning = scrollY < lastScrollY || (scrollY === lastScrollY && active === opening);
  lastScrollY = scrollY;
  const center = window.innerHeight / 2;
  const index = scenes.findIndex(section => {
    const bounds = section.getBoundingClientRect();
    return bounds.top <= center && center < bounds.bottom;
  });
  let next = players[index] || null;
  const golf = players[0].getBoundingClientRect();
  const intro = opening.getBoundingClientRect();
  if (center < intro.top) {
    // Wait for the golf demo to scroll into view, especially on narrow screens.
    next = golf.top <= window.innerHeight - golf.height / 2 ? players[0] : null;
  } else if (center < hero.getBoundingClientRect().bottom || (returning && intro.bottom > 0)) {
    next = opening;
  }
  if (active === next) return;

  if (active) active.pause();
  if (active === opening) {
    // Prepare the opening frame offscreen so returning needs no seek.
    opening.currentTime = 0;
  }
  active = next;
  resumeOnShow = false;
  if (!next) return;
  if (next === opening) {
    hero.classList.remove('held');
  } else if (next.ended) {
    next.currentTime = 0;
  }
  playVisible(next);
}

opening.addEventListener('ended', () => hero.classList.add('held'));
for (const player of players) {
  player.addEventListener('play', () => {
    if (player.paused) return;
    for (const other of players) {
      if (other !== player) other.pause();
    }
  });
}

let scheduled = false;
function onScroll() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    selectScene();
  });
}
window.addEventListener('scroll', onScroll, {passive: true});
window.addEventListener('resize', onScroll);
window.addEventListener('pageshow', onScroll);
selectScene();

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    resumeOnShow = !!active && !active.paused;
    players.forEach(video => video.pause());
  } else if (resumeOnShow) {
    resumeOnShow = false;
    playVisible(active);
  }
});
motion.addEventListener('change', () => {
  if (motion.matches) players.forEach(video => video.pause());
  else if (active && !active.ended) playVisible(active);
});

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
