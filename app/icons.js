const paths = {
  Studio: "M4 9v6m4-10v14m4-17v20m4-16v12m4-9v6",
  Orders: "M4 7l8-4 8 4v11l-8 4-8-4zm0 0 8 4 8-4m-8 4v11M8 5l8 4",
  Activity: "M2 12h5l3-9 4 18 3-9h5",
  Rules: "M3 6h4m4 0h10M3 17h10m4 0h4M7 4h4v4H7zM13 15h4v4h-4z",
  Developers: "m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  jack: "M5 19 19 5M6 5h13v13",
  arrow: "M3 12h17m-6-6 6 6-6 6",
  store:
    "M4 11v10h16V11M2 8l2-5h16l2 5q0 5-5 3-2 2-5 0-3 2-5 0-5 2-5-3ZM9 21v-6h6v6",
  copy: "M8 8h12v13H8zM4 16V3h12",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6",
  check: "m4 12 5 5L20 6",
  box: "M3 7h18v14H3zM7 9V7a5 5 0 1 1 10 0v2",
  bolt: "M14 2 4 14h7l-1 8 10-12h-7z",
  close: "M5 5l14 14M5 19 19 5",
  mic: "M5 10a7 7 0 0 0 14 0M12 17v5M9 22h6M9 5a3 3 0 1 1 6 0v5a3 3 0 0 1-6 0z",
  call: "M3 3h5l2 5-3 2c1 3 4 6 7 7l2-3 5 2v5C11 23 1 13 3 3Z",
};
export function I({ n, size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[n]} />
    </svg>
  );
}
export function Wave() {
  return (
    <svg
      className="wave"
      viewBox="0 0 720 160"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="line">
          <stop stopColor="#9df7cc" stopOpacity=".05" />
          <stop offset=".48" stopColor="#69f9b4" />
          <stop offset=".8" stopColor="#dafa65" />
          <stop offset="1" stopColor="#94ed8b" stopOpacity=".35" />
        </linearGradient>
      </defs>
      {Array.from({ length: 32 }, (_, j) => (
        <path
          key={j}
          fill="none"
          stroke="url(#line)"
          strokeWidth=".94"
          opacity=".84"
          d={Array.from({ length: 181 }, (_, i) => {
            const x = i * 4,
              t = j / 31,
              strength = Math.exp(-(((x - 460) / 207) ** 2));
            const y =
              85 +
              strength *
                (58 * Math.sin(x / 47 + t * 3.7) +
                  17 * Math.sin(x / 22 - t * 3.7)) +
              7 * Math.cos(x / 74 + j / 13);
            return (i ? "L" : "M") + x + " " + y.toFixed(2);
          }).join(" ")}
        />
      ))}
    </svg>
  );
}
