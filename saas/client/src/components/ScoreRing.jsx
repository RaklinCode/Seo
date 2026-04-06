import React, { useEffect, useState } from 'react';

export default function ScoreRing({ score = 0, size = 120, strokeWidth = 10 }) {
  const [animatedOffset, setAnimatedOffset] = useState(null);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const normalizedScore = Math.min(100, Math.max(0, score));
  const targetOffset = circumference - (normalizedScore / 100) * circumference;

  useEffect(() => {
    // Start from full offset (empty), then animate to target
    setAnimatedOffset(circumference);
    const timer = setTimeout(() => {
      setAnimatedOffset(targetOffset);
    }, 50);
    return () => clearTimeout(timer);
  }, [score, targetOffset, circumference]);

  let colorClass = 'score-green';
  if (normalizedScore < 50) colorClass = 'score-red';
  else if (normalizedScore < 70) colorClass = 'score-amber';

  const colorMap = {
    'score-red': 'var(--red)',
    'score-amber': 'var(--amber)',
    'score-green': 'var(--primary)',
  };

  const strokeColor = colorMap[colorClass];

  return (
    <div className={`score-ring ${colorClass}`} style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle
          className="score-ring__track"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
        />
        <circle
          className="score-ring__progress"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          stroke={strokeColor}
          strokeDasharray={circumference}
          strokeDashoffset={animatedOffset !== null ? animatedOffset : circumference}
        />
      </svg>
      <span
        className="score-ring__value"
        style={{
          fontSize: size * 0.28,
          color: strokeColor,
        }}
      >
        {normalizedScore}
      </span>
    </div>
  );
}
