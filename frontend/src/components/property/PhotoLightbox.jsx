import { useEffect, useState, useRef, useCallback } from 'react';
import { AnimatePresence, m } from 'motion/react';
import {
  FiX,
  FiChevronLeft,
  FiChevronRight,
  FiShare2,
  FiMaximize2,
  FiMinimize2,
  FiCheck
} from 'react-icons/fi';
import { toast } from '../../utils/toast';
import { EASE_EDITORIAL, OVERLAY_TRANSITION } from '../../utils/motion';
import { LOCAL_MEDIA, extractImageUrl, handleImageFallback } from '../../utils/media';

const clampIndex = (idx, total) => {
  if (total <= 0) return 0;
  const num = Number(idx);
  if (!Number.isFinite(num)) return 0;
  return Math.min(Math.max(0, Math.floor(num)), total - 1);
};

const PhotoLightbox = ({ images = [], initialIndex = 0, isOpen, onClose, title = '' }) => {
  const safeImages = Array.isArray(images) ? images : [];
  const total = safeImages.length;

  const [currentIndex, setCurrentIndex] = useState(() => clampIndex(initialIndex, total));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [prevOpen, setPrevOpen] = useState(isOpen);
  const [prevInitial, setPrevInitial] = useState(initialIndex);
  const filmstripRef = useRef(null);
  const touchX = useRef(null);

  if (isOpen !== prevOpen || initialIndex !== prevInitial) {
    setPrevOpen(isOpen);
    setPrevInitial(initialIndex);
    if (isOpen) {
      setCurrentIndex(clampIndex(initialIndex, total));
    }
  }

  const activeIndex = clampIndex(currentIndex, total);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    }
    document.body.style.overflow = '';
    return undefined;
  }, [isOpen]);

  const goNext = useCallback(() => {
    if (total <= 1) return;
    setCurrentIndex((i) => (clampIndex(i, total) + 1) % total);
  }, [total]);

  const goPrev = useCallback(() => {
    if (total <= 1) return;
    setCurrentIndex((i) => (clampIndex(i, total) - 1 + total) % total);
  }, [total]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, goNext, goPrev]);

  // Keep active thumbnail in view
  useEffect(() => {
    if (!filmstripRef.current) return;
    const activeThumb = filmstripRef.current.children[activeIndex];
    if (activeThumb) {
      activeThumb.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeIndex]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      toast.success('Link copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const onTouchStart = (e) => {
    touchX.current = e.touches[0].clientX;
  };

  const onTouchEnd = (e) => {
    if (touchX.current == null) return;
    const diff = e.changedTouches[0].clientX - touchX.current;
    if (Math.abs(diff) > 40) {
      if (diff < 0) goNext();
      else goPrev();
    }
    touchX.current = null;
  };

  const currentImage = total > 0
    ? extractImageUrl(safeImages[activeIndex], LOCAL_MEDIA.defaultStay, { width: 1400, quality: 82 })
    : '';
  const safeTitle = String(title || 'Property').trim();

  return (
    <AnimatePresence>
      {isOpen && total > 0 && (
        <m.div
          role="dialog"
          aria-modal="true"
          aria-label={`${safeTitle} photo gallery`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={OVERLAY_TRANSITION}
          className="fixed inset-0 z-[110] bg-black/95 backdrop-blur-xl flex flex-col justify-between select-none overscroll-contain"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {/* Top bar */}
          <div className="flex items-center justify-between px-4 sm:px-8 py-4 text-white z-20 bg-gradient-to-b from-black/80 to-transparent">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close photo gallery"
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center transition-colors cursor-pointer"
              >
                <FiX className="w-5 h-5" />
              </button>
              <div>
                <p className="text-sm font-semibold tracking-wide line-clamp-1 max-w-[280px] sm:max-w-md">{safeTitle}</p>
                <p className="text-xs text-white/60 tabular-nums">
                  {activeIndex + 1} / {total} photos
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShare}
                aria-label="Share photo"
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center transition-colors cursor-pointer"
              >
                {copied ? <FiCheck className="w-4 h-4 text-emerald-400" /> : <FiShare2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label="Toggle fullscreen"
                className="hidden sm:flex w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur items-center justify-center transition-colors cursor-pointer"
              >
                {isFullscreen ? <FiMinimize2 className="w-4 h-4" /> : <FiMaximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Main photo view */}
          <div className="relative flex-1 flex items-center justify-center px-4 sm:px-16 overflow-hidden">
            {total > 1 && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous photo"
                  className="absolute left-3 sm:left-6 w-12 h-12 rounded-full bg-white/10 hover:bg-white/25 active:scale-95 text-white backdrop-blur flex items-center justify-center transition-[background-color,transform] z-20 shadow-xl cursor-pointer"
                >
                  <FiChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next photo"
                  className="absolute right-3 sm:right-6 w-12 h-12 rounded-full bg-white/10 hover:bg-white/25 active:scale-95 text-white backdrop-blur flex items-center justify-center transition-[background-color,transform] z-20 shadow-xl cursor-pointer"
                >
                  <FiChevronRight className="w-6 h-6" />
                </button>
              </>
            )}

            <div className="relative max-w-5xl max-h-[75vh] w-full h-full flex items-center justify-center">
              <AnimatePresence mode="wait">
                <m.img
                  key={`${activeIndex}-${currentImage}`}
                  src={currentImage}
                  onError={handleImageFallback(LOCAL_MEDIA.defaultStay)}
                  alt={`${safeTitle} — photo ${activeIndex + 1} of ${total}`}
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.985 }}
                  transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
                  className="max-h-[75vh] max-w-full object-contain rounded-2xl shadow-2xl"
                />
              </AnimatePresence>
            </div>
          </div>

          {/* Bottom filmstrip */}
          <div className="px-4 sm:px-8 py-4 bg-gradient-to-t from-black/90 to-transparent z-20">
            <div
              ref={filmstripRef}
              className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 max-w-4xl mx-auto justify-start sm:justify-center"
            >
              {safeImages.map((img, i) => {
                const thumbRaw = img && typeof img === 'object' ? (img.thumbnailUrl || img.url) : img;
                const thumb = extractImageUrl(thumbRaw, LOCAL_MEDIA.defaultStay, { width: 160, quality: 70 });
                const isActive = i === activeIndex;
                return (
                  <button
                    key={`${thumb}-${i}`}
                    type="button"
                    onClick={() => setCurrentIndex(i)}
                    aria-label={`View photo ${i + 1}`}
                    aria-current={isActive ? 'true' : undefined}
                    className={`relative shrink-0 w-16 h-12 rounded-xl overflow-hidden transition-[transform,opacity] duration-200 cursor-pointer ${
                      isActive
                        ? 'ring-2 ring-primary-500 scale-105 opacity-100 shadow-lg'
                        : 'opacity-55 hover:opacity-90 scale-95'
                    }`}
                  >
                    <img
                      src={thumb}
                      onError={handleImageFallback(LOCAL_MEDIA.defaultStay)}
                      alt={`${safeTitle} thumbnail ${i + 1}`}
                      width={64}
                      height={48}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
};

export default PhotoLightbox;
