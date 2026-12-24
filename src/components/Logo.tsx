/** The BIUI logo, same drawing as assets/logo-biui.svg of the app. */
export function Logo({ width = 92 }: { width?: number }) {
  return (
    <svg role="img" aria-label="BIUI" viewBox="60 355 910 315" width={width} height={(width * 315) / 910}>
      <g fill="none" stroke="#5D112B" strokeWidth={36} strokeLinecap="round" strokeLinejoin="round">
        <path d="M87 383 V640 M87 383 H176 A58.5 58.5 0 0 1 176 500 H87 M176 500 H190 A70 70 0 0 1 190 640 H87" />
        <path d="M360 383 V640" />
      </g>
      <path
        d="M495 440 C 533 431, 556 447, 590 465 C 616 478, 642 482, 676 482 V519.5 A90.5 90.5 0 0 1 495 519.5 Z"
        fill="#C9435E"
      />
      <path
        d="M465 383 V519.5 A120.5 120.5 0 0 0 706 519.5 V383"
        fill="none"
        stroke="#5D112B"
        strokeWidth={36}
        strokeLinecap="round"
      />
      <path
        d="M836 446 C 850 452, 858 468, 872 470 C 884 471, 893 476, 903 481 L 898 608 L 845 608 Z"
        fill="#F0A73F"
      />
      <path
        d="M808 383 H937 L927 640 H818 Z"
        fill="none"
        stroke="#5D112B"
        strokeWidth={36}
        strokeLinejoin="round"
      />
    </svg>
  );
}
