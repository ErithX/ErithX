"use client";

import React, { useId } from 'react';

interface GlassBubbleIconProps {
  size?: number;
  className?: string;
}

export default function GlassBubbleIcon({
  size = 20,
  className = '',
}: GlassBubbleIconProps) {
  const uid = useId().replace(/:/g, '');
  const clipId = `gb-clip-${uid}`;
  const baseGradId = `gb-base-${uid}`;
  const bandGradId = `gb-band-${uid}`;
  const bandMaskId = `gb-band-mask-${uid}`;
  const cyanGradId = `gb-cyan-${uid}`;
  const pinkGradId = `gb-pink-${uid}`;
  const mintGradId = `gb-mint-${uid}`;
  const lavGradId = `gb-lav-${uid}`;
  const rimGradId = `gb-rim-${uid}`;
  const glowFilterId = `gb-glow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 overflow-visible ${className}`}
      aria-hidden="true"
    >
      <style>{`
        .gb-float-${uid} {
          animation: gbFloat-${uid} 7s ease-in-out infinite;
          transform-box: fill-box;
          transform-origin: center;
        }
        .gb-eyes-${uid} {
          animation: gbGaze-${uid} 12s ease-in-out infinite;
        }
        .gb-eye-${uid} {
          animation: gbBlink-${uid} 12s linear infinite;
          transform-box: fill-box;
          transform-origin: center;
        }
        @keyframes gbFloat-${uid} {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-2.4px); }
        }
        @keyframes gbGaze-${uid} {
          0%, 10% { transform: translate(0px, 0px); }
          14%, 28% { transform: translate(-5px, 0.4px); }
          32%, 46% { transform: translate(5px, -0.4px); }
          50%, 62% { transform: translate(-2.6px, -1.8px); }
          66%, 78% { transform: translate(2.4px, 1.4px); }
          82%, 100% { transform: translate(0px, 0px); }
        }
        @keyframes gbBlink-${uid} {
          0%, 4.0% { transform: scaleY(1); }
          4.6% { transform: scaleY(0.08); }
          5.2%, 10.4% { transform: scaleY(1); }
          11.0% { transform: scaleY(0.08); }
          11.6%, 28.4% { transform: scaleY(1); }
          29.0% { transform: scaleY(0.08); }
          29.6%, 46.4% { transform: scaleY(1); }
          47.0% { transform: scaleY(0.08); }
          47.6%, 62.2% { transform: scaleY(1); }
          62.8% { transform: scaleY(0.08); }
          63.4%, 64.2% { transform: scaleY(1); }
          64.8% { transform: scaleY(0.08); }
          65.4%, 78.4% { transform: scaleY(1); }
          79.0% { transform: scaleY(0.08); }
          79.6%, 100% { transform: scaleY(1); }
        }
        @media (prefers-reduced-motion: reduce) {
          .gb-float-${uid}, .gb-eyes-${uid}, .gb-eye-${uid} {
            animation: none !important;
          }
        }
      `}</style>

      <defs>
        <clipPath id={clipId}>
          <circle cx="50" cy="50" r="46" />
        </clipPath>

        {/* Frosted glass base */}
        <radialGradient id={baseGradId} cx="46%" cy="42%" r="60%">
          <stop offset="0%" stopColor="#f5f7ff" stopOpacity="0.92" />
          <stop offset="55%" stopColor="#dce4fd" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#bcc9f6" stopOpacity="0.95" />
        </radialGradient>

        {/* Diagonal refraction band */}
        <linearGradient id={bandGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e0dcfcf2" />
          <stop offset="28%" stopColor="#a6b6e6" />
          <stop offset="62%" stopColor="#c7cffb" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#cbd2fc" stopOpacity="0" />
        </linearGradient>

        <linearGradient id={bandMaskId} x1="0%" y1="0%" x2="80%" y2="85%">
          <stop offset="18%" stopColor="#000000" />
          <stop offset="28%" stopColor="#ffffff" />
          <stop offset="48%" stopColor="#ffffff" />
          <stop offset="58%" stopColor="#000000" />
        </linearGradient>

        <mask id={`${bandMaskId}-m`}>
          <rect width="100" height="100" fill={`url(#${bandMaskId})`} />
        </mask>

        {/* Cyan leak upper-left */}
        <radialGradient id={cyanGradId} cx="10%" cy="14%" r="48%">
          <stop offset="0%" stopColor="#9bd6fc" stopOpacity="0.95" />
          <stop offset="65%" stopColor="#9eb7f7" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#9eb7f7" stopOpacity="0" />
        </radialGradient>

        {/* Pink/violet right interior glow */}
        <radialGradient id={pinkGradId} cx="76%" cy="30%" r="42%">
          <stop offset="0%" stopColor="#f6befc" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#f0b8fb" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#e4acf8" stopOpacity="0" />
        </radialGradient>

        {/* Mint caustic at bottom */}
        <radialGradient id={mintGradId} cx="50%" cy="74%" r="34%">
          <stop offset="0%" stopColor="#68fbe9" stopOpacity="1" />
          <stop offset="42%" stopColor="#73f0e2" stopOpacity="0.75" />
          <stop offset="100%" stopColor="#96ebe0" stopOpacity="0" />
        </radialGradient>

        {/* Lower-right lavender glass shade */}
        <radialGradient id={lavGradId} cx="78%" cy="76%" r="30%">
          <stop offset="0%" stopColor="#a2b8ee" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#a2b8ee" stopOpacity="0" />
        </radialGradient>

        {/* Rim reflection gradient */}
        <linearGradient id={rimGradId} x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="75%" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.5" />
        </linearGradient>

        {/* Soft white glow for eyes */}
        <filter id={glowFilterId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <g className={`gb-float-${uid}`}>
        <g clipPath={`url(#${clipId})`}>
          {/* Base glass substrate */}
          <circle cx="50" cy="50" r="46" fill={`url(#${baseGradId})`} />

          {/* Diagonal upper-left refraction band */}
          <circle
            cx="50"
            cy="50"
            r="46"
            fill={`url(#${bandGradId})`}
            mask={`url(#${bandMaskId}-m)`}
          />

          {/* Cyan corner leak, pink right glow, mint bottom caustic, lavender shade */}
          <circle cx="50" cy="50" r="46" fill={`url(#${cyanGradId})`} />
          <circle cx="50" cy="50" r="46" fill={`url(#${pinkGradId})`} />
          <circle cx="50" cy="50" r="46" fill={`url(#${mintGradId})`} />
          <circle cx="50" cy="50" r="46" fill={`url(#${lavGradId})`} />

          {/* Upper-left inner sheen crescent */}
          <path
            d="M 15 41 A 37 37 0 0 1 42 14"
            stroke="#ffffff"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeOpacity="0.92"
          />

          {/* Lower-left wrap highlight */}
          <path
            d="M 13 60 A 39 39 0 0 0 36 84"
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinecap="round"
            strokeOpacity="0.72"
          />

          {/* Eyes: slight 3/4 offset matching original sphere */}
          <g className={`gb-eyes-${uid}`} filter={`url(#${glowFilterId})`}>
            <g transform="translate(50.5, 46.2) rotate(-2.6)">
              <rect
                className={`gb-eye-${uid}`}
                x="-2.6"
                y="-11"
                width="5.2"
                height="22"
                rx="2.6"
                fill="#fefeff"
              />
            </g>
            <g transform="translate(74.8, 45.2) rotate(-2.3)">
              <rect
                className={`gb-eye-${uid}`}
                x="-2.4"
                y="-10.8"
                width="4.8"
                height="21.6"
                rx="2.4"
                fill="#fefeff"
              />
            </g>
          </g>
        </g>

        {/* Outer glass rim */}
        <circle
          cx="50"
          cy="50"
          r="46"
          stroke={`url(#${rimGradId})`}
          strokeWidth="2.2"
        />
      </g>
    </svg>
  );
}
