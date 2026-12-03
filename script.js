const canvas = document.querySelector('#lily');
const film = document.querySelector('#flower-film');
const playback = document.querySelector('#playback');
const controls = document.querySelector('#playback-controls');
const replay = document.querySelector('#replay');
const pauseIcon = playback.querySelector('.pause-icon');
const playIcon = playback.querySelector('.play-icon');
const startLabel = playback.querySelector('.start-label');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const dedication = document.querySelector('#dedication');
const butterflyTargets = document.querySelector('#butterfly-targets');
const music = document.querySelector('.music');
const musicPanel = music.querySelector('.music-panel');
const musicPlayer = music.querySelector('#music-player');
const soundtrackToggle = document.querySelector('#soundtrack-toggle');
const soundtrack = new Audio();
soundtrack.preload = 'none';
let soundtrackEnabled = false;
let waitingForAutoplay = false;
let resumeSoundtrack;

function setSoundtrackEnabled(enabled) {
  soundtrackEnabled = enabled;
  soundtrackToggle.setAttribute('aria-pressed', String(enabled));
  soundtrackToggle.title = enabled ? 'Mute soundtrack' : 'Play with soundtrack';
  if (!enabled) soundtrack.pause();
}

function syncSoundtrack(playing, time) {
  if (!soundtrackEnabled || !playing) {
    soundtrack.pause();
    return;
  }
  if (Number.isFinite(soundtrack.duration) && time >= soundtrack.duration) return;
  if (Math.abs(soundtrack.currentTime - time) > 0.08 || (time === 0 && soundtrack.currentTime > 0)) {
    soundtrack.currentTime = time;
  }
  soundtrack.play().catch((error) => {
    if (error.name !== 'AbortError') setSoundtrackEnabled(false);
  });
}

async function loadSoundtrack() {
  const builtSoundtrack = document.documentElement.dataset.soundtrack;
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
  if (!builtSoundtrack && !local) return;
  const file = new URL(builtSoundtrack || './local-soundtrack.mp3', import.meta.url);
  try {
    const response = await fetch(file, { method: 'HEAD' });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) return;
    soundtrack.src = file.href;
    setSoundtrackEnabled(true);
    music.open = false;
    music.hidden = true;
    soundtrackToggle.hidden = false;
  } catch {
    // Keep the Apple Music player when the soundtrack file is unavailable.
  }
}

soundtrackToggle.onclick = () => {
  setSoundtrackEnabled(!soundtrackEnabled);
  if (waitingForAutoplay) playback.click();
  else if (soundtrackEnabled) resumeSoundtrack();
};

music.addEventListener('toggle', () => {
  const player = musicPanel.querySelector('iframe');
  if (music.open && !player) musicPanel.prepend(musicPlayer.content.cloneNode(true));
  if (!music.open) player?.remove();
});

music.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !music.open) return;
  music.open = false;
  music.querySelector('summary').focus();
});

function showPlaybackState(playing, media) {
  dedication.toggleAttribute('data-paused', !playing && !reducedMotion.matches);
  const label = waitingForAutoplay ? startLabel.textContent : playing ? `Pause ${media}` : `Play ${media}`;
  playback.toggleAttribute('data-start-prompt', waitingForAutoplay);
  startLabel.hidden = !waitingForAutoplay;
  playback.setAttribute('aria-label', label);
  playback.title = label;
  pauseIcon.toggleAttribute('hidden', !playing);
  playIcon.toggleAttribute('hidden', playing);
}

async function attemptSoundtrackAutoplay() {
  try {
    await soundtrack.play();
  } catch (error) {
    if (!waitingForAutoplay || error.name === 'NotAllowedError') return;
    setSoundtrackEnabled(false);
  }
  if (waitingForAutoplay) playback.click();
}

function showFallback() {
  canvas.hidden = true;
  butterflyTargets.hidden = true;
  film.hidden = false;
  controls.hidden = false;
  const sync = () => {
    showPlaybackState(!film.paused, 'film');
    dedication.hidden = film.currentTime < 24;
  };
  resumeSoundtrack = () => syncSoundtrack(!film.paused, film.currentTime);
  replay.onclick = () => {
    waitingForAutoplay = false;
    film.currentTime = 0;
    sync();
    syncSoundtrack(true, 0);
    film.play().catch(sync);
  };
  playback.onclick = () => {
    waitingForAutoplay = false;
    if (film.paused) {
      syncSoundtrack(true, film.currentTime);
      film.play().catch(sync);
    } else {
      film.pause();
    }
    sync();
  };
  film.addEventListener('play', sync);
  film.addEventListener('pause', sync);
  film.addEventListener('playing', () => syncSoundtrack(true, film.currentTime));
  film.addEventListener('pause', () => syncSoundtrack(false, film.currentTime));
  film.addEventListener('waiting', () => syncSoundtrack(false, film.currentTime));
  film.addEventListener('seeked', () => syncSoundtrack(!film.paused, film.currentTime));
  film.addEventListener('timeupdate', sync);
  waitingForAutoplay = soundtrackEnabled && !reducedMotion.matches;
  sync();
  if (waitingForAutoplay) attemptSoundtrackAutoplay();
  else if (!reducedMotion.matches) film.play().catch(sync);
}

async function start() {
  try {
    const { createShowcase, TIMING } = await import('./lily.js?v=pollen-trails');
    canvas.hidden = false;
    const showcase = createShowcase(canvas);
    waitingForAutoplay = soundtrackEnabled && !reducedMotion.matches;
    let playing = !reducedMotion.matches && !waitingForAutoplay;
    let time = reducedMotion.matches ? TIMING.bloom + 1.5 : 0;
    let previous;
    let request;
    const interactiveAt = TIMING.bloom + 1.45;
    const targets = Array.from({ length: showcase.butterflyCount }, (_, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'butterfly-target';
      button.setAttribute('aria-label', `Send butterfly ${index + 1} around the nearest flower`);
      button.onclick = () => {
        if (playing && time >= interactiveAt) showcase.flutter(index, time);
      };
      butterflyTargets.append(button);
      return button;
    });

    function positionTargets() {
      butterflyTargets.hidden = !playing || time < interactiveAt;
      if (butterflyTargets.hidden) return;
      showcase.butterflyPositions().forEach(({ x, y, visible }, index) => {
        const target = targets[index];
        target.hidden = !visible;
        if (!visible) return;
        target.style.left = `${x.toFixed(2)}%`;
        target.style.top = `${y.toFixed(2)}%`;
      });
    }

    function render() {
      showcase.render(time);
      dedication.hidden = time < TIMING.bloom + 0.75;
      positionTargets();
    }
    function draw(now) {
      if (soundtrackEnabled && !soundtrack.paused && !soundtrack.ended) {
        time = soundtrack.currentTime;
      } else if (previous !== undefined) {
        time += (now - previous) / 1000;
      }
      previous = now;
      render();
      request = requestAnimationFrame(draw);
    }
    function updatePlayback() {
      cancelAnimationFrame(request);
      previous = undefined;
      showPlaybackState(playing, 'animation');
      syncSoundtrack(playing, time);
      positionTargets();
      if (playing) request = requestAnimationFrame(draw);
    }
    resumeSoundtrack = () => syncSoundtrack(playing, time);
    playback.onclick = () => {
      waitingForAutoplay = false;
      playing = !playing;
      updatePlayback();
    };
    replay.onclick = () => {
      waitingForAutoplay = false;
      time = 0;
      playing = true;
      showcase.resetFlights();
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
    if (waitingForAutoplay) {
      showPlaybackState(false, 'animation');
      attemptSoundtrackAutoplay();
    } else {
      updatePlayback();
    }
  } catch (error) {
    console.warn('Unable to start the live flower showcase.', error);
    showFallback();
  }
}

await loadSoundtrack();
start();
