const BrandMark = ({ size = 'md', showWordmark = true, className = '' }) => {
  const tileSize = size === 'sm' ? 'w-7 h-7 rounded-[8px]' : 'w-8 h-8 rounded-[10px]';
  const glyphSize = size === 'sm' ? 'w-[16px] h-[16px]' : 'w-[18px] h-[18px]';
  const textSize = size === 'sm' ? 'text-[17px]' : 'text-[18.5px]';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span
        aria-hidden="true"
        className={`${tileSize} shrink-0 bg-gradient-to-b from-[#eb3b5c] to-[#cd2142] flex items-center justify-center text-white ring-1 ring-inset ring-white/20 shadow-[0_2px_8px_-2px_rgba(224,46,79,0.42)]`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={glyphSize}
        >
          <path
            d="M4.2 10.6L12 4.6L19.8 10.6"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M7.2 10V18.8M16.8 10V18.8M7.2 14.3H16.8"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {showWordmark && (
        <span
          className={`font-display font-semibold ${textSize} leading-none tracking-[-0.025em] text-[#1f1b16] dark:text-[#efe9de]`}
        >
          Homexa
        </span>
      )}
    </span>
  );
};

export default BrandMark;
