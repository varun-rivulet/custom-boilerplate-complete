const initMediaText = (root = document) => {
  root.querySelectorAll('[data-media-text]').forEach((section) => {
    if (section.dataset.mediaTextInit === 'true') return;
    section.dataset.mediaTextInit = 'true';
    section.querySelectorAll('[data-video]').forEach((frame) => {
      const button = frame.querySelector('[data-video-play]');
      const src = frame.dataset.videoSrc;
      if (!button || !src) return;
      button.addEventListener('click', () => {
        let player;
        if (frame.dataset.videoType === 'file') {
          player = document.createElement('video');
          player.controls = true;
          player.autoplay = true;
          player.playsInline = true;
          player.src = src;
        } else {
          player = document.createElement('iframe');
          player.src = src;
          player.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
          player.allowFullscreen = true;
        }
        player.title = frame.dataset.videoTitle || 'Video';
        frame.replaceChildren(player);
        player.focus();
      });
    });
  });
};

initMediaText();
