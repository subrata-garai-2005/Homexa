import { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence, m, useMotionValue, useSpring, useTransform } from 'motion/react';
import {
  FiX,
  FiPlay,
  FiPause,
  FiChevronLeft,
  FiChevronRight,
  FiMaximize2,
  FiMinimize2,
  FiMapPin
} from 'react-icons/fi';
import { EASE_EDITORIAL, OVERLAY_TRANSITION } from '../../utils/motion';
import { LOCAL_MEDIA, extractImageUrl, handleImageFallback } from '../../utils/media';

const SLIDE_DURATION_MS = 5200;

const CAMERA_PRESETS = [
  { from: { scale: 1.06, x: '-1.8%', y: '-0.8%' }, to: { scale: 1.15, x: '1.8%', y: '1.1%' } },
  { from: { scale: 1.14, x: '1.8%', y: '1.2%' }, to: { scale: 1.06, x: '-1.5%', y: '-0.8%' } },
  { from: { scale: 1.05, x: '0%', y: '1.8%' }, to: { scale: 1.14, x: '-1.2%', y: '-1.4%' } },
  { from: { scale: 1.15, x: '-1.5%', y: '0.6%' }, to: { scale: 1.06, x: '1.5%', y: '-1.2%' } }
];

const getSlideUrl = (img, fallback) =>
  extractImageUrl(img, fallback || LOCAL_MEDIA.defaultStay, { width: 1400, quality: 80 });

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

const PropertyCinemaTour = ({
  isOpen,
  onClose,
  images = [],
  title = '',
  location = '',
  price = null,
  priceUnit = 'night',
  fallbackImage = ''
}) => {
  const safeImages = images.length > 0 ? images : (fallbackImage ? [fallbackImage] : []);
  const total = safeImages.length;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0); // 0..1
  const [isFullscreen, setIsFullscreen] = useState(false);

  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const touchXRef = useRef(null);
  const elapsedRef = useRef(0);
  const wasOpenRef = useRef(false);

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 70, damping: 22, mass: 0.7 });
  const sy = useSpring(my, { stiffness: 70, damping: 22, mass: 0.7 });
  const tiltX = useTransform(sy, [-0.5, 0.5], [2.2, -2.2]);
  const tiltY = useTransform(sx, [-0.5, 0.5], [-2.8, 2.8]);

  const goTo = useCallback((idx) => {
    if (total === 0) return;
    const wrapped = ((idx % total) + total) % total;
    elapsedRef.current = 0;
    setProgress(0);
    setCurrentIndex(wrapped);
  }, [total]);

  const goNext = useCallback(() => {
    if (total <= 1) return;
    elapsedRef.current = 0;
    setProgress(0);
    setCurrentIndex((i) => (i + 1) % total);
  }, [total]);

  const goPrev = useCallback(() => {
    if (total <= 1) return;
    elapsedRef.current = 0;
    setProgress(0);
    setCurrentIndex((i) => (i - 1 + total) % total);
  }, [total]);

  const togglePlay = useCallback(() => {
    setIsPlaying((p) => !p);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = stageRef.current;
    if (!document.fullscreenElement && el?.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  // Reset only on transition closed -> open, manage scroll lock safely
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      document.body.style.overflow = 'hidden';
      const timer = setTimeout(() => {
        elapsedRef.current = 0;
        setCurrentIndex(0);
        setProgress(0);
        setIsPlaying(true);
      }, 0);
      return () => {
        clearTimeout(timer);
      };
    }
    if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      document.body.style.overflow = '';
    }
    return undefined;
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (wasOpenRef.current) {
        document.body.style.overflow = '';
      }
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Auto-advance timer synchronized with progress bar
  useEffect(() => {
    if (!isOpen || !isPlaying || total <= 1) return;
    let last = performance.now();
    let raf = 0;

    const tick = (now) => {
      if (!document.hidden) {
        const dt = Math.min(now - last, 100);
        elapsedRef.current += dt;
        if (elapsedRef.current >= SLIDE_DURATION_MS) {
          elapsedRef.current = 0;
          setProgress(0);
          setCurrentIndex((i) => (i + 1) % total);
        } else {
          setProgress(elapsedRef.current / SLIDE_DURATION_MS);
        }
      }
      last = now;
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, isPlaying, total]);

  // Keyboard controls
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, goNext, goPrev, togglePlay]);

  // Soft ambient sunset bokeh canvas overlay
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motes = Array.from({ length: 20 }, (_, i) => ({
      x: (i * 0.6180339) % 1,
      y: (i * 0.381966) % 1,
      r: 1.2 + (i % 4) * 0.85,
      vy: 0.008 + (i % 5) * 0.003,
      phase: i * 1.3,
      alpha: 0.14 + (i % 4) * 0.06
    }));

    let w = 0;
    let h = 0;
    let raf = 0;
    let last = performance.now();
    let t = 0;

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      w = Math.max(1, Math.floor(rect.width));
      h = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!document.hidden && isPlaying) {
        t += dt;
        ctx.clearRect(0, 0, w, h);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        for (const p of motes) {
          p.y -= p.vy * dt;
          if (p.y < -0.05) {
            p.y = 1.05;
            p.x = (p.x + 0.41) % 1;
          }
          const px = (p.x + Math.sin(t * 0.45 + p.phase) * 0.015) * w;
          const py = p.y * h;
          const tw = 0.65 + 0.35 * Math.sin(t * 1.5 + p.phase);
          const grad = ctx.createRadialGradient(px, py, 0, px, py, p.r * 3.8);
          grad.addColorStop(0, `rgba(255, 228, 192, ${p.alpha * tw})`);
          grad.addColorStop(1, 'rgba(255, 186, 130, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      raf = window.requestAnimationFrame(draw);
    };
    raf = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [isOpen, isPlaying]);

  const handlePointerMove = (e) => {
    if (e.pointerType === 'touch' || prefersReducedMotion()) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    mx.set(Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1) - 0.5);
    my.set(Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1) - 0.5);
  };

  const handlePointerLeave = () => {
    mx.set(0);
    my.set(0);
  };

  const activeIndex = Math.min(Math.max(0, currentIndex), Math.max(0, total - 1));
  const safeFallback = fallbackImage || LOCAL_MEDIA.defaultStay;
  const currentUrl = total > 0 ? getSlideUrl(safeImages[activeIndex], safeFallback) : '';
  const preset = CAMERA_PRESETS[activeIndex % CAMERA_PRESETS.length];
  const prefersReduced = prefersReducedMotion();

  return (
    <AnimatePresence>
      {isOpen && total > 0 && (
        <m.div
          ref={stageRef}
          role="dialog"
          aria-modal="true"
          aria-label={title ? `${title} 3D Cinema Tour` : '3D Cinema Tour'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={OVERLAY_TRANSITION}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onTouchStart={(e) => { touchXRef.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touchXRef.current == null) return;
            const dx = e.changedTouches[0].clientX - touchXRef.current;
            if (Math.abs(dx) > 40) {
              if (dx < 0) goNext();
              else goPrev();
            }
            touchXRef.current = null;
          }}
          style={{ perspective: '1400px' }}
          className="fixed inset-0 z-[115] bg-[#0e0d0b] text-[#efe9de] overflow-hidden select-none overscroll-contain flex flex-col justify-between"
        >
          {/* Full-bleed 3D Cinema Slide Stage */}
          <m.div
            style={{ rotateX: tiltX, rotateY: tiltY }}
            className="absolute -inset-6 will-change-transform"
          >
            <AnimatePresence mode="sync">
              <m.img
                key={`${activeIndex}-${currentUrl}`}
                src={currentUrl}
                onError={handleImageFallback(safeFallback)}
                alt={`${title || 'Verified stay'}${location ? ` in ${location}` : ''} — 3D tour view ${activeIndex + 1} of ${total}`}
                initial={
                  prefersReduced
                    ? { opacity: 0 }
                    : { opacity: 0, ...preset.from }
                }
                animate={
                  prefersReduced
                    ? { opacity: 1 }
                    : isPlaying
                      ? { opacity: 1, ...preset.to }
                      : { opacity: 1, scale: 1.09, x: '0%', y: '0%' }
                }
                exit={{ opacity: 0 }}
                transition={{
                  opacity: { duration: 0.85, ease: EASE_EDITORIAL },
                  scale: { duration: SLIDE_DURATION_MS / 1000 + 0.6, ease: 'linear' },
                  x: { duration: SLIDE_DURATION_MS / 1000 + 0.6, ease: 'linear' },
                  y: { duration: SLIDE_DURATION_MS / 1000 + 0.6, ease: 'linear' }
                }}
                draggable={false}
                className="absolute inset-0 w-full h-full object-cover object-center will-change-transform"
              />
            </AnimatePresence>
          </m.div>

          {/* Subtle golden atmospheric bokeh overlay */}
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none"
          />

          {/* Top & Bottom Cinema Gradient Scrims */}
          <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 via-black/35 to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none" />

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between px-4 sm:px-8 py-4 sm:py-5">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[11px] font-medium tracking-wide uppercase">
                <span className={`w-1.5 h-1.5 rounded-full ${isPlaying ? 'bg-primary-400' : 'bg-amber-300'}`} />
                3D Cinema Tour · {activeIndex + 1} / {total}
              </div>
              <h2 className="mt-1.5 font-display text-lg sm:text-2xl font-medium truncate max-w-[70vw]">
                {title}
              </h2>
              {location && (
                <p className="text-xs sm:text-sm text-[#d6cfc3] flex items-center gap-1 mt-0.5 truncate">
                  <FiMapPin className="w-3.5 h-3.5 shrink-0" /> {location}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                className="hidden sm:flex w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 items-center justify-center transition-colors cursor-pointer"
              >
                {isFullscreen ? <FiMinimize2 className="w-4 h-4" /> : <FiMaximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close 3D cinema tour"
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Center-edge Prev / Next Controls */}
          {total > 1 && (
            <div className="relative z-10 flex items-center justify-between px-3 sm:px-6 pointer-events-none">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous tour scene"
                className="pointer-events-auto w-11 h-11 rounded-full bg-black/40 hover:bg-black/65 backdrop-blur-md border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
              >
                <FiChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next tour scene"
                className="pointer-events-auto w-11 h-11 rounded-full bg-black/40 hover:bg-black/65 backdrop-blur-md border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
              >
                <FiChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}

          {/* Bottom Cinema Timeline & Controls */}
          <div className="relative z-10 px-4 sm:px-8 pb-5 sm:pb-6 space-y-3">
            {/* Segmented Timeline Progress Bar */}
            <div className="flex items-center gap-1.5" role="group" aria-label="Tour scene progress">
              {safeImages.map((_, i) => {
                const fill =
                  i < activeIndex ? 1 : i === activeIndex ? progress : 0;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => goTo(i)}
                    aria-label={`Jump to scene ${i + 1}`}
                    className="flex-1 h-1.5 rounded-full bg-white/25 hover:bg-white/40 overflow-hidden cursor-pointer transition-colors"
                  >
                    <span
                      className="block h-full bg-[#efe9de] rounded-full origin-left"
                      style={{ transform: `scaleX(${fill})` }}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause tour' : 'Play tour'}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#efe9de] text-[#1f1b16] hover:bg-white font-medium text-xs sm:text-sm transition-colors cursor-pointer"
                >
                  {isPlaying ? <FiPause className="w-4 h-4" /> : <FiPlay className="w-4 h-4" />}
                  {isPlaying ? 'Pause' : 'Play tour'}
                </button>
                <span className="hidden md:inline text-xs text-[#d6cfc3]">
                  Move mouse for 3D camera parallax · Space to play/pause · Esc to close
                </span>
              </div>

              {price != null && (
                <div className="px-3.5 py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-xs sm:text-sm tabular-nums">
                  <span className="font-semibold">₹{Number(price).toLocaleString('en-IN')}</span>
                  <span className="text-[#d6cfc3]"> / {priceUnit || 'night'}</span>
                </div>
              )}
            </div>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
};

export default PropertyCinemaTour;
