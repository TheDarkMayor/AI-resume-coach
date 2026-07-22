import React from 'react';
import styles from './score-dial.module.css';

export interface ScoreDialProps {
  score: number;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}

export const ScoreDial: React.FC<ScoreDialProps> = ({
  score = 0,
  size = 'md',
  showLabel = true,
  className = '',
}) => {
  const roundedScore = Math.max(0, Math.min(100, Math.round(score)));
  
  // Choose color based on score thresholds
  let scoreColorClass = styles.low;
  if (roundedScore >= 80) {
    scoreColorClass = styles.high;
  } else if (roundedScore >= 60) {
    scoreColorClass = styles.medium;
  }

  // Dimensions based on size
  const dimensions = {
    sm: { radius: 18, strokeWidth: 3, sizePx: 44 },
    md: { radius: 36, strokeWidth: 6, sizePx: 88 },
    lg: { radius: 54, strokeWidth: 8, sizePx: 128 },
  }[size];

  const circumference = 2 * Math.PI * dimensions.radius;
  const strokeDashoffset = circumference - (roundedScore / 100) * circumference;

  return (
    <div 
      className={`${styles.dialContainer} ${className}`} 
      style={{ width: dimensions.sizePx, height: dimensions.sizePx }}
      role="progressbar"
      aria-valuenow={roundedScore}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg
        width={dimensions.sizePx}
        height={dimensions.sizePx}
        viewBox={`0 0 ${dimensions.sizePx} ${dimensions.sizePx}`}
        className={styles.svg}
      >
        {/* Background Track */}
        <circle
          className={styles.track}
          cx={dimensions.sizePx / 2}
          cy={dimensions.sizePx / 2}
          r={dimensions.radius}
          strokeWidth={dimensions.strokeWidth}
        />
        {/* Foreground Progress */}
        <circle
          className={`${styles.progress} ${scoreColorClass}`}
          cx={dimensions.sizePx / 2}
          cy={dimensions.sizePx / 2}
          r={dimensions.radius}
          strokeWidth={dimensions.strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          transform={`rotate(-90 ${dimensions.sizePx / 2} ${dimensions.sizePx / 2})`}
        />
      </svg>
      {showLabel && (
        <div className={`${styles.labelContainer} ${styles[size]}`}>
          <span className={styles.scoreText}>{roundedScore}</span>
          {size === 'lg' && <span className={styles.percentSymbol}>%</span>}
        </div>
      )}
    </div>
  );
};

ScoreDial.displayName = 'ScoreDial';
