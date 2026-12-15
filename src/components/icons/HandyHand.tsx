const WaveMark = ({
  width = 24,
  height = 24,
  className,
}: {
  width?: number | string;
  height?: number | string;
  className?: string;
}) => (
  <svg
    aria-hidden="true"
    width={width}
    height={height}
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.8"
    strokeLinecap="round"
  >
    <path d="M3 10v4m4.5-8v12M12 3v18m4.5-13v8M21 6v12" />
  </svg>
);
export default WaveMark;
