import { useRef } from 'react';
import { m, useMotionTemplate, useMotionValue, useSpring } from 'motion/react';

const TiltCard3D = ({
  children,
  className = '',
  maxTilt = 5,
  glareOpacity = 0.14,
  roundedClass = 'rounded-xl'
}) => {
  const ref = useRef(null);
  const rotateXRaw = useMotionValue(0);
  const rotateYRaw = useMotionValue(0);
  const glareX = useMotionValue(50);
  const glareY = useMotionValue(50);
  const glareAlpha = useMotionValue(0);

  const springCfg = { stiffness: 260, damping: 24, mass: 0.7 };
  const rotateX = useSpring(rotateXRaw, springCfg);
  const rotateY = useSpring(rotateYRaw, springCfg);
  const glareBackground = useMotionTemplate`radial-gradient(circle at ${glareX}% ${glareY}%, rgba(255, 228, 196, ${glareOpacity}), transparent 58%)`;

  const handlePointerMove = (e) => {
    if (e.pointerType === 'touch') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rotateYRaw.set((px - 0.5) * maxTilt * 2);
    rotateXRaw.set((0.5 - py) * maxTilt * 2);
    glareX.set(px * 100);
    glareY.set(py * 100);
    glareAlpha.set(1);
  };

  const handlePointerLeave = () => {
    rotateXRaw.set(0);
    rotateYRaw.set(0);
    glareAlpha.set(0);
  };

  return (
    <div style={{ perspective: '1000px' }} className={className}>
      <m.div
        ref={ref}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d'
        }}
        className={`relative h-full will-change-transform ${roundedClass}`}
      >
        {children}
        <m.div
          aria-hidden="true"
          style={{
            background: glareBackground,
            opacity: glareAlpha
          }}
          className={`pointer-events-none absolute inset-0 ${roundedClass} transition-opacity duration-300`}
        />
      </m.div>
    </div>
  );
};

export default TiltCard3D;
