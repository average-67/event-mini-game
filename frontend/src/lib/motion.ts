export const calm = () =>
  document.documentElement.dataset.motion === 'reduce' ||
  (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
