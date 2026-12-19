import type { CSSProperties } from "react";
import styles from "./nii-face.module.css";

// All five stars travel in the same coordinate system as the star on nii's head.
const crown = [
  { x: -5, y: -4, size: 0.65, tilt: -22 },
  { x: 11, y: -15, size: 0.76, tilt: -12 },
  { x: 30, y: -20, size: 0.9, tilt: 0 },
  { x: 49, y: -15, size: 0.76, tilt: 12 },
  { x: 64, y: -4, size: 0.65, tilt: 22 },
];

function Star() {
  return (
    <>
      <path
        d="M0-9 2.7-3 9.2-2.4 4.2 2.1 5.7 8.4 0 4.9-5.7 8.4-4.2 2.1-9.2-2.4-2.7-3Z"
        fill="#ffcd41"
        stroke="#ed941b"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M0-7 2-2.1 6.8-1.7 0 1.6-4 5.6-3 1.7-6.8-1.7-2-2.1Z"
        fill="#fff2a0"
      />
    </>
  );
}

export function NiiFace({ idle = false }: { idle?: boolean }) {
  return (
    <svg
      viewBox="0 0 60 60"
      aria-hidden="true"
      fill="none"
      className={idle ? styles.idle : undefined}
    >
      <path
        d="M10 31C10 17 20 12 31 12S51 20 51 32 42 50 30 50c-4 0-7-.5-9-1.5L11 52l2-10c-2-3-3-7-3-11Z"
        fill="#fff"
      />
      <g className={styles.gaze}>
        <g className={styles.eyes} fill="#203371">
          <rect x="21" y="26" width="4.5" height="8" rx="2.25" />
          <rect x="35" y="26" width="4.5" height="8" rx="2.25" />
          <circle cx="22.6" cy="28" r=".85" fill="white" />
          <circle cx="36.6" cy="28" r=".85" fill="white" />
        </g>
        <path
          className={styles.smile}
          d="M26 37q4.5 6 9 0"
          stroke="#203371"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        {idle && (
          <ellipse
            className={styles.surprised}
            cx="30.5"
            cy="39"
            rx="2.5"
            ry="3"
            fill="#203371"
          />
        )}
      </g>
      <g className={styles.cheeks} fill="#ffaaa2">
        <ellipse cx="18.5" cy="36" rx="4" ry="2.3" />
        <ellipse cx="42" cy="36" rx="4" ry="2.3" />
      </g>
      {idle && (
        <g className={styles.happy}>
          <path
            d="M19 32q4-8 8 0m7 0q4-8 8 0"
            stroke="#203371"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path d="M24 36Q30.5 37 37 36C36 46 25 46 24 36Z" fill="#203371" />
          <path
            d="M26.2 41Q30.5 38.5 34.8 41Q30.5 46 26.2 41Z"
            fill="#ff827e"
          />
        </g>
      )}
      <g transform="translate(44 11)">
        {idle &&
          crown.map(({ x, y, size, tilt }, index) => (
            <g
              key={x}
              className={styles.spark}
              style={
                {
                  "--x": `${x - 44}px`,
                  "--y": `${y - 11}px`,
                  "--tilt": `${tilt}deg`,
                  "--delay": `${index * 150}ms`,
                } as CSSProperties
              }
            >
              <g transform={`scale(${size})`}>
                <Star />
              </g>
            </g>
          ))}
        <g className={styles.badge}>
          <Star />
        </g>
      </g>
    </svg>
  );
}
