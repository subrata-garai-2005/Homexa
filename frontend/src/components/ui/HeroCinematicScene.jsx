import { LOCAL_MEDIA, handleImageFallback } from '../../utils/media';

const HeroCinematicScene = ({
  imageSrc,
  imageAlt,
  videoSrc = '',
  children
}) => {
  return (
    <section className="relative overflow-hidden bg-[#141311] text-[#efe9de] isolate">
      <div className="absolute inset-0">
        {videoSrc ? (
          <video
            src={videoSrc}
            poster={imageSrc}
            autoPlay
            loop
            muted
            playsInline
            className="w-full h-full object-cover object-center opacity-80"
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
            className="w-full h-full object-cover object-center opacity-80"
          />
        )}
      </div>

      {/* Contrast scrims keeping headline readable */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#141311]/90 via-[#141311]/55 to-[#141311]/10 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#141311]/85 via-transparent to-[#141311]/30 pointer-events-none" />

      <div className="relative max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-28 sm:pt-28 sm:pb-32 lg:pt-32 lg:pb-36">
        {children}
      </div>
    </section>
  );
};

export default HeroCinematicScene;
