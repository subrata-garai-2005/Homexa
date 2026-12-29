import { useEffect, useRef } from 'react';
import { m, useMotionValue, useSpring, useTransform } from 'motion/react';
import { LOCAL_MEDIA, handleImageFallback } from '../../utils/media';

const MOTE_COUNT = 28;
const RIPPLE_COUNT = 22;

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

const createMotes = () =>
  Array.from({ length: MOTE_COUNT }, (_, i) => {
    const depth = 0.35 + ((i * 37) % 65) / 100;
    return {
      x: (i * 0.6180339887) % 1,
      y: ((i * 0.3819660112) % 1),
      r: 0.9 + depth * 2.2,
      vy: 0.008 + depth * 0.012,
      vx: ((i % 2 === 0 ? 1 : -1) * (0.003 + (i % 5) * 0.0012)),
      phase: i * 1.17,
      depth,
      alpha: 0.14 + depth * 0.24
    };
  });

const createRipples = () =>
  Array.from({ length: RIPPLE_COUNT }, (_, i) => ({
    x: 0.24 + ((i * 0.19) % 0.72),
    y: 0.66 + ((i * 0.073) % 0.3),
    w: 0.06 + (i % 5) * 0.025,
    h: 0.004 + (i % 3) * 0.0022,
    speed: 0.35 + (i % 4) * 0.18,
    phase: i * 0.91,
    alpha: 0.05 + (i % 3) * 0.032
  }));

const HeroCinematicScene = ({
  imageSrc,
  imageAlt,
  videoSrc = '',
  children
}) => {
  const sectionRef = useRef(null);
  const canvasRef = useRef(null);
  const pointerTargetRef = useRef({ x: 0, y: 0 });
  const pointerSmoothRef = useRef({ x: 0, y: 0 });

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const smoothX = useSpring(mx, { stiffness: 75, damping: 24, mass: 0.8 });
  const smoothY = useSpring(my, { stiffness: 75, damping: 24, mass: 0.8 });

  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-3.2, 3.2]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [2.4, -2.4]);
  const mediaShiftX = useTransform(smoothX, [-0.5, 0.5], [14, -14]);
  const mediaShiftY = useTransform(smoothY, [-0.5, 0.5], [10, -10]);
  const contentShiftX = useTransform(smoothX, [-0.5, 0.5], [-7, 7]);
  const contentShiftY = useTransform(smoothY, [-0.5, 0.5], [-5, 5]);

  const handleMouseMove = (e) => {
    if (prefersReducedMotion()) return;
    const rect = sectionRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    mx.set(nx);
    my.set(ny);
    pointerTargetRef.current = { x: nx, y: ny };
  };

  const handleMouseLeave = () => {
    mx.set(0);
    my.set(0);
    pointerTargetRef.current = { x: 0, y: 0 };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const section = sectionRef.current;
    if (!canvas || !section || typeof window === 'undefined') return;

    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motes = createMotes();
    const ripples = createRipples();
    let width = 0;
    let height = 0;
    let rafId = 0;
    let inView = true;
    let lastTime = performance.now();
    let elapsed = 0;

    const resize = () => {
      const rect = section.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(section);

    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => {
          inView = entry?.isIntersecting ?? true;
        }, { threshold: 0.05 })
      : null;
    io?.observe(section);

    const draw = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (inView && !document.hidden) {
        elapsed += dt;
        const ps = pointerSmoothRef.current;
        const pt = pointerTargetRef.current;
        ps.x += (pt.x - ps.x) * Math.min(dt * 4, 1);
        ps.y += (pt.y - ps.y) * Math.min(dt * 4, 1);

        ctx.clearRect(0, 0, width, height);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        // 1. Breathing golden sunset glow near upper-right horizon
        const sunPulse = 0.85 + Math.sin(elapsed * 0.55) * 0.15;
        const sunX = width * (0.84 - ps.x * 0.06);
        const sunY = height * (0.28 - ps.y * 0.05);
        const sunGrad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, Math.max(width * 0.36, 220));
        sunGrad.addColorStop(0, `rgba(255, 196, 128, ${0.22 * sunPulse})`);
        sunGrad.addColorStop(0.42, `rgba(244, 134, 92, ${0.1 * sunPulse})`);
        sunGrad.addColorStop(1, 'rgba(244, 134, 92, 0)');
        ctx.fillStyle = sunGrad;
        ctx.fillRect(0, 0, width, height);

        // 2. Diagonal drifting sunset light rays
        for (let i = 0; i < 2; i++) {
          const rayDrift = Math.sin(elapsed * (0.22 + i * 0.08) + i * 2.1) * width * 0.04;
          const rayX = width * (0.72 + i * 0.13) + rayDrift - ps.x * 26;
          const rayW = width * (0.09 + i * 0.04);
          const rayGrad = ctx.createLinearGradient(rayX, 0, rayX - width * 0.24, height * 0.85);
          rayGrad.addColorStop(0, `rgba(255, 214, 165, ${0.075 * sunPulse})`);
          rayGrad.addColorStop(0.6, `rgba(255, 178, 122, ${0.028 * sunPulse})`);
          rayGrad.addColorStop(1, 'rgba(255, 178, 122, 0)');
          ctx.fillStyle = rayGrad;
          ctx.beginPath();
          ctx.moveTo(rayX - rayW * 0.5, 0);
          ctx.lineTo(rayX + rayW * 0.5, 0);
          ctx.lineTo(rayX - width * 0.18 + rayW * 0.9, height * 0.92);
          ctx.lineTo(rayX - width * 0.34, height * 0.92);
          ctx.closePath();
          ctx.fill();
        }

        // 3. Soft warm villa glass living-room pulse
        const villaPulse = 0.78 + Math.sin(elapsed * 0.9 + 0.6) * 0.22;
        const villaX = width * (0.5 - ps.x * 0.04);
        const villaY = height * (0.5 - ps.y * 0.03);
        const villaGrad = ctx.createRadialGradient(villaX, villaY, 0, villaX, villaY, width * 0.14);
        villaGrad.addColorStop(0, `rgba(255, 198, 118, ${0.1 * villaPulse})`);
        villaGrad.addColorStop(1, 'rgba(255, 198, 118, 0)');
        ctx.fillStyle = villaGrad;
        ctx.fillRect(villaX - width * 0.15, villaY - width * 0.15, width * 0.3, width * 0.3);

        // 4. Shimmering infinity pool & ocean surface ripples
        for (const r of ripples) {
          const wave = Math.sin(elapsed * r.speed + r.phase);
          const rx = width * r.x + wave * 18 - ps.x * 22;
          const ry = height * r.y + Math.cos(elapsed * r.speed * 0.6 + r.phase) * 3 - ps.y * 12;
          const rw = width * r.w * (0.85 + 0.15 * wave);
          const rh = Math.max(1.5, height * r.h);
          const alpha = r.alpha * (0.65 + 0.35 * Math.sin(elapsed * r.speed * 1.3 + r.phase));

          const rg = ctx.createRadialGradient(rx, ry, 0, rx, ry, rw * 0.5);
          rg.addColorStop(0, `rgba(255, 224, 178, ${alpha})`);
          rg.addColorStop(0.55, `rgba(255, 186, 130, ${alpha * 0.45})`);
          rg.addColorStop(1, 'rgba(255, 186, 130, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.ellipse(rx, ry, rw * 0.5, rh, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // 5. Floating 3D-depth sunset bokeh motes
        for (const p of motes) {
          p.y -= p.vy * dt;
          p.x += (p.vx + Math.sin(elapsed * 0.7 + p.phase) * 0.004) * dt;
          if (p.y < -0.05) {
            p.y = 1.05;
            p.x = (p.x + 1.37) % 1;
          }
          if (p.x < -0.05) p.x = 1.05;
          if (p.x > 1.05) p.x = -0.05;

          const px = p.x * width - ps.x * 38 * p.depth;
          const py = p.y * height - ps.y * 24 * p.depth;
          const twinkle = 0.65 + 0.35 * Math.sin(elapsed * 1.6 + p.phase);
          const radius = p.r * (0.9 + 0.15 * twinkle);
          const a = p.alpha * twinkle;

          const mg = ctx.createRadialGradient(px, py, 0, px, py, radius * 3.4);
          mg.addColorStop(0, `rgba(255, 232, 196, ${a})`);
          mg.addColorStop(0.4, `rgba(255, 188, 132, ${a * 0.45})`);
          mg.addColorStop(1, 'rgba(255, 188, 132, 0)');
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.arc(px, py, radius * 3.4, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      io?.disconnect();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ perspective: '1200px' }}
      className="relative overflow-hidden bg-[#141311] text-[#efe9de] isolate"
    >
      {/* 3D Drone-drift media layer */}
      <m.div
        style={{ rotateX, rotateY, x: mediaShiftX, y: mediaShiftY, transformStyle: 'preserve-3d' }}
        className="absolute -inset-6 sm:-inset-8 will-change-transform"
      >
        {videoSrc ? (
          <video
            src={videoSrc}
            poster={imageSrc}
            autoPlay
            loop
            muted
            playsInline
            className="w-full h-full object-cover object-center opacity-75 hero-drone-float"
          />
        ) : (
          <img
            src={imageSrc || LOCAL_MEDIA.heroGoa}
            onError={handleImageFallback(LOCAL_MEDIA.defaultStay)}
            alt={imageAlt}
            width={1344}
            height={756}
            fetchPriority="high"
            decoding="sync"
            className="w-full h-full object-cover object-center opacity-75 hero-drone-float"
          />
        )}
      </m.div>

      {/* Live atmospheric water shimmer, golden rays & 3D bokeh canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Contrast scrims keeping headline crisp and readable */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#141311]/92 via-[#141311]/58 to-[#141311]/15 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#141311] via-transparent to-[#141311]/35 pointer-events-none" />

      {/* Subtle floating foreground depth content */}
      <m.div
        style={{ x: contentShiftX, y: contentShiftY }}
        className="relative max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-28 sm:pt-28 sm:pb-32 lg:pt-32 lg:pb-36 will-change-transform"
      >
        {children}
      </m.div>
    </section>
  );
};

export default HeroCinematicScene;
