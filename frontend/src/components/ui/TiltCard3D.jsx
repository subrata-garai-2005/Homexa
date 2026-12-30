const TiltCard3D = ({
  children,
  className = '',
  roundedClass = 'rounded-xl'
}) => {
  return (
    <div className={`relative h-full ${roundedClass} ${className}`}>
      {children}
    </div>
  );
};

export default TiltCard3D;
