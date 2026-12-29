import { useState } from 'react';
import { getInitials, isSafeImageUrl } from '../../utils/media';

const Avatar = ({
  src = '',
  name = 'User',
  alt,
  className = 'w-10 h-10 rounded-full object-cover',
  fallbackClassName = '',
  textClassName = 'text-xs font-medium'
}) => {
  const candidate = typeof src === 'string' ? src.trim() : '';
  const isValid = Boolean(candidate) && isSafeImageUrl(candidate, { allowLocalAsset: false });
  const [failedSrc, setFailedSrc] = useState('');

  if (isValid && failedSrc !== candidate) {
    return (
      <img
        src={candidate}
        alt={alt || `${name} avatar`}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(candidate)}
        className={className}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={alt || `${name} avatar`}
      className={`${className} ${fallbackClassName} bg-[#1f1b16] text-[#efe9de] dark:bg-[#2c2925] dark:text-[#efe9de] flex items-center justify-center select-none shrink-0 ${textClassName}`}
    >
      {getInitials(name)}
    </div>
  );
};

export default Avatar;
