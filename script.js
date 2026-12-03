const canvas = document.querySelector('#lily');
const film = document.querySelector('#flower-film');
const playback = document.querySelector('#playback');
const controls = document.querySelector('#playback-controls');
const replay = document.querySelector('#replay');
const pauseIcon = playback.querySelector('.pause-icon');
const playIcon = playback.querySelector('.play-icon');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const dedication = document.querySelector('#dedication');

function showPlaybackState(playing, media) {
  dedication.toggleAttribute('data-paused', !playing && !reducedMotion.matches);
  const label = playing ? `Pause ${media}` : `Play ${media}`;
  playback.setAttribute('aria-label', label);
  playback.title = label;
  pauseIcon.toggleAttribute('hidden', !playing);
  playIcon.toggleAttribute('hidden', playing);
}

function showFallback() {
  canvas.hidden = true;
  film.hidden = false;
  controls.hidden = false;
  const sync = () => {
    showPlaybackState(!film.paused, 'film');
    dedication.hidden = film.currentTime < 24;
  };
  replay.onclick = () => {
    film.currentTime = 0;
    sync();
    film.play().catch(sync);
  };
  playback.onclick = () => {
    if (film.paused) film.play().catch(sync);
    else film.pause();
  };
  film.addEventListener('play', sync);
  film.addEventListener('pause', sync);
  film.addEventListener('timeupdate', sync);
  if (!reducedMotion.matches) film.play().catch(sync);
  sync();
}

async function start() {
  try {
    const { createShowcase, TIMING } = await import('./lily.js?v=butterfly-arrival');
    canvas.hidden = false;
    const showcase = createShowcase(canvas);
    let playing = !reducedMotion.matches;
    let time = playing ? 0 : TIMING.bloom + 1.5;
    let previous;
    let request;

    function render() {
      showcase.render(time);
      dedication.hidden = time < TIMING.bloom + 0.75;
    }
    function draw(now) {
      if (previous !== undefined) time += (now - previous) / 1000;
      previous = now;
      render();
      request = requestAnimationFrame(draw);
    }
    function updatePlayback() {
      cancelAnimationFrame(request);
      previous = undefined;
      showPlaybackState(playing, 'animation');
      if (playing) request = requestAnimationFrame(draw);
    }
    playback.onclick = () => {
      playing = !playing;
      updatePlayback();
    };
    replay.onclick = () => {
      time = 0;
      playing = true;
      render();
      updatePlayback();
    };
    const resize = new ResizeObserver(() => {
      showcase.resize();
      if (!playing) render();
    });
    resize.observe(canvas);
    const onVisibilityChange = () => { previous = undefined; };
    document.addEventListener('visibilitychange', onVisibilityChange);
    canvas.addEventListener('webglcontextlost', () => {
      cancelAnimationFrame(request);
      resize.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      showFallback();
    }, { once: true });
    render();
    film.hidden = true;
    controls.hidden = false;
    updatePlayback();
  } catch (error) {
    console.warn('Unable to start the live flower showcase.', error);
    showFallback();
  }
}

start();
