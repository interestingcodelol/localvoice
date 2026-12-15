const TrayIcon = ({
  state,
  size,
}: {
  state: "idle" | "recording" | "transcribing";
  size: number | string;
}) => (
  <svg
    aria-hidden="true"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
  >
    <rect
      width="24"
      height="24"
      rx="6"
      fill={state === "recording" ? "#74e4c4" : "#17191f"}
    />
    <path
      d={
        state === "transcribing"
          ? "M5 12h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1"
          : "M5 10v4m3.5-7v10M12 5v14m3.5-10v6M19 7v10"
      }
      stroke={state === "recording" ? "#17191f" : "#74e4c4"}
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);
export default TrayIcon;
