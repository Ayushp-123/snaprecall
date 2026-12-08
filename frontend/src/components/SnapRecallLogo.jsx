export default function SnapRecallLogo({ size = 20, className = '', ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 6.75h5.25l3.5 3.5V15.5a1.75 1.75 0 0 1-1.75 1.75h-7a1.75 1.75 0 0 1-1.75-1.75v-7A1.75 1.75 0 0 1 8.5 6.75Z"
        fill="#EFECE4"
      />
      <rect
        x="8.7"
        y="8.7"
        width="6.6"
        height="6.6"
        rx="1.4"
        transform="rotate(45 12 12)"
        fill="#B84323"
      />
      <circle cx="12" cy="12" r="1.45" fill="#FFFFFF" />
    </svg>
  );
}
