// Shared motion constants aligned with Homexa's calm architectural hospitality style
export const EASE_EDITORIAL = [0.22, 1, 0.36, 1];

export const SPRING_TACTILE = {
  type: 'spring',
  stiffness: 420,
  damping: 30,
  mass: 0.7
};

export const SPRING_PILL = {
  type: 'spring',
  stiffness: 380,
  damping: 32
};

export const VIEWPORT_ONCE = {
  once: true,
  amount: 'some'
};

export const OVERLAY_TRANSITION = {
  duration: 0.22,
  ease: EASE_EDITORIAL
};

export const PANEL_TRANSITION = {
  duration: 0.26,
  ease: EASE_EDITORIAL
};
