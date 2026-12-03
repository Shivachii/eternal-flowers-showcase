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
const soundtrack = document.querySelector('#soundtrack');
const SOUNDTRACK_CUE = 0.32;
let soundtrackEnabled = false;
let waitingForAutoplay = false;
let resumeSoundtrack;

function setSoundtrackEnabled(enabled) {
  soundtrackEnabled = enabled;
  soundtrackToggle.setAttribute('aria-pressed', String(enabled));
  soundtrackToggle.title = enabled ? 'Mute soundtrack' : 'Play with soundtrack';
  if (!enabled) soundtrack.pause();
}

function playSoundtrackAt(time, restart = false) {
  const audioTime = time + SOUNDTRACK_CUE;
  if (audioTime >= soundtrack.duration) return;
  if (restart || Math.abs(soundtrack.currentTime - audioTime) > 0.08) {
    soundtrack.currentTime = audioTime;
  }
  return soundtrack.play();
}

function syncSoundtrack(playing, time, restart = false) {
  if (!soundtrackEnabled || !playing) {
    soundtrack.pause();
    return;
  }
  playSoundtrackAt(time, restart)?.catch((error) => {
    if (error.name !== 'AbortError') setSoundtrackEnabled(false);
  });
}

async function loadSoundtrack() {
  if (!soundtrack.hasAttribute('src')) {
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) return;
    const file = new URL('./local-soundtrack.mp3', import.meta.url);
    try {
      const response = await fetch(file, { method: 'HEAD' });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) return;
      soundtrack.src = file.href;
    } catch {
      return;
    }
  }
  setSoundtrackEnabled(true);
  music.open = false;
  music.hidden = true;
  soundtrackToggle.hidden = false;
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
    await playSoundtrackAt(0);
  } catch (error) {
    if (!waitingForAutoplay || error.name === 'NotAllowedError') return;
    setSoundtrackEnabled(false);
  }
  if (waitingForAutoplay) playback.click();
}

function showFallback(continuePlaying, time = 0) {
  canvas.hidden = true;
  butterflyTargets.hidden = true;
  film.muted = true;
  film.preload = 'auto';
  film.hidden = false;
  controls.hidden = false;
  const sync = () => {
    showPlaybackState(!film.paused, 'film');
    dedication.hidden = film.currentTime < 24;
  };
  const playFilm = () => film.play().catch((error) => {
    if (error.name !== 'AbortError') soundtrack.pause();
    sync();
  });
  resumeSoundtrack = () => syncSoundtrack(!film.paused, film.currentTime);
  replay.onclick = () => {
    waitingForAutoplay = false;
    film.currentTime = 0;
    sync();
    syncSoundtrack(true, 0, true);
    playFilm();
  };
  playback.onclick = () => {
    waitingForAutoplay = false;
    if (film.paused) {
      syncSoundtrack(true, film.currentTime);
      playFilm();
    } else {
      film.pause();
    }
    sync();
  };
  film.addEventListener('play', sync);
  film.addEventListener('pause', sync);
  film.addEventListener('pause', () => syncSoundtrack(false, film.currentTime));
  film.addEventListener('error', () => soundtrack.pause());
  film.addEventListener('timeupdate', sync);
  waitingForAutoplay = continuePlaying === undefined && soundtrackEnabled && !reducedMotion.matches;
  sync();
  if (continuePlaying) {
    if (time > 0) {
      film.addEventListener('loadedmetadata', () => {
        if (film.duration > 0) film.currentTime = time % film.duration;
      }, { once: true });
    }
    playFilm();
  } else if (waitingForAutoplay) {
    attemptSoundtrackAutoplay();
  } else if (continuePlaying === undefined && !reducedMotion.matches) {
    playFilm();
  }
}

async function start() {
  try {
    const { createShowcase, TIMING } = await import('./lily.js?v=mobile-playback');
    canvas.hidden = false;
    const showcase = createShowcase(canvas);
    waitingForAutoplay = soundtrackEnabled && !reducedMotion.matches;
    let playing = !reducedMotion.matches && !waitingForAutoplay;
    let time = reducedMotion.matches ? TIMING.bloom + 1.5 : 0;
    let previous;
    let request;
    let usingFilm = false;
    const letterAt = TIMING.bloom + 1;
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

    function useFilm() {
      if (usingFilm) return;
      usingFilm = true;
      cancelAnimationFrame(request);
      resize.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      showFallback(waitingForAutoplay ? undefined : playing, time);
    }
    function render() {
      showcase.render(time);
      dedication.hidden = time < letterAt;
      positionTargets();
    }
    function draw(now) {
      if (previous !== undefined) time += (now - previous) / 1000;
      if (soundtrackEnabled && !soundtrack.paused && !soundtrack.seeking && !soundtrack.ended) {
        const audioTime = soundtrack.currentTime - SOUNDTRACK_CUE;
        if (Number.isFinite(audioTime)) time = Math.max(time, audioTime);
      }
      previous = now;
      try {
        render();
        request = requestAnimationFrame(draw);
      } catch (error) {
        console.warn('Live flowers stopped rendering.', error);
        useFilm();
      }
    }
    function updatePlayback(restart = false) {
      cancelAnimationFrame(request);
      previous = undefined;
      showPlaybackState(playing, 'animation');
      syncSoundtrack(playing, time, restart);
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
      updatePlayback(true);
    };
    const resize = new ResizeObserver(() => {
      showcase.resize();
      if (!playing) render();
    });
    resize.observe(canvas);
    const onVisibilityChange = () => { previous = undefined; };
    document.addEventListener('visibilitychange', onVisibilityChange);
    canvas.addEventListener('webglcontextlost', useFilm, { once: true });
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
