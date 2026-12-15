import WaveMark from "./HandyHand";
const Wordmark = ({
  width = 120,
  height,
  className = "",
}: {
  width?: number;
  height?: number;
  className?: string;
}) => (
  <span
    className={`inline-flex items-center justify-center gap-1.5 text-text ${className}`}
    style={{
      width,
      height,
      fontSize: width / 6.7,
      letterSpacing: "-0.045em",
      fontWeight: 700,
    }}
  >
    <WaveMark
      className="text-logo-primary"
      width={width / 5.5}
      height={width / 5.5}
    />
    {/* The product name is a brand, not translatable copy. */}
    {"LocalVoice"}
  </span>
);
export default Wordmark;
