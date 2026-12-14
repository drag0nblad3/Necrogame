import { HOUSES } from '../data/houses';
import { HouseId } from '../types/game';

interface HouseCrestProps {
  houseId: HouseId;
  size?: number;
  className?: string;
}

export function HouseCrest({ houseId, size = 32, className = '' }: HouseCrestProps) {
  const house = HOUSES[houseId];
  const stroke = house.primaryColor;
  const accent = house.secondaryColor;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Outer octagonal industrial frame */}
      <polygon
        points="12,2 28,2 38,12 38,28 28,38 12,38 2,28 2,12"
        fill="#151b22"
        stroke={stroke}
        strokeWidth="2"
      />
      {houseId === 'escher' && (
        <>
          <path d="M20 8L27 20L20 32L13 20Z" stroke={stroke} strokeWidth="2" fill="none" />
          <path d="M20 6V34" stroke={accent} strokeWidth="1.8" />
          <circle cx="20" cy="20" r="3" fill={accent} />
        </>
      )}
      {houseId === 'goliath' && (
        <>
          <path d="M10 12H30L26 28H14L10 12Z" stroke={stroke} strokeWidth="2.2" fill="none" />
          <path d="M14 17H26M16 22H24" stroke={accent} strokeWidth="2" />
          <path d="M20 7V12" stroke={accent} strokeWidth="2.4" />
        </>
      )}
      {houseId === 'vansaar' && (
        <>
          <polygon points="20,8 30,26 10,26" stroke={stroke} strokeWidth="2" fill="none" />
          <circle cx="20" cy="20" r="4" stroke={accent} strokeWidth="2" />
          <path d="M20 26V32" stroke={stroke} strokeWidth="2" />
        </>
      )}
      {houseId === 'orlock' && (
        <>
          <circle cx="20" cy="20" r="9" stroke={stroke} strokeWidth="2.2" />
          <path d="M20 8V32M8 20H32" stroke={accent} strokeWidth="1.8" />
          <circle cx="20" cy="20" r="3.5" fill={stroke} />
        </>
      )}
      {houseId === 'cawdor' && (
        <>
          <path d="M20 7L24 17L20 33L16 17Z" stroke={stroke} strokeWidth="2" fill="none" />
          <path d="M11 16H29" stroke={accent} strokeWidth="2.2" />
          <path d="M14 11L20 7L26 11" stroke={accent} strokeWidth="1.6" />
        </>
      )}
      {houseId === 'delaque' && (
        <>
          <path d="M9 20C13 13 27 13 31 20C27 27 13 27 9 20Z" stroke={stroke} strokeWidth="2" fill="none" />
          <circle cx="20" cy="20" r="3.5" fill={accent} />
          <path d="M20 9V13M20 27V31" stroke={stroke} strokeWidth="1.8" />
        </>
      )}
      {houseId === 'enforcers' && (
        <>
          <path d="M11 10H29V21C29 27 20 32 20 32C20 32 11 27 11 21V10Z" stroke={stroke} strokeWidth="2" fill="none" />
          <path d="M20 13V27M14 18H26" stroke={accent} strokeWidth="2" />
        </>
      )}
      {houseId === 'corpsegrinder' && (
        <>
          <path d="M11 11L29 29M29 11L11 29" stroke={stroke} strokeWidth="2.4" />
          <circle cx="20" cy="20" r="6" fill="#151b22" stroke={accent} strokeWidth="2" />
        </>
      )}
      {houseId === 'nomads' && (
        <>
          <path d="M9 26L20 9L31 26H9Z" stroke={stroke} strokeWidth="2" fill="none" />
          <path d="M14 26L20 16L26 26" stroke={accent} strokeWidth="1.8" />
        </>
      )}
      {houseId === 'squats' && (
        <>
          <path d="M10 15H30L27 23H13L10 15Z" stroke={stroke} strokeWidth="2" fill="none" />
          <path d="M20 9V31M14 27H26" stroke={stroke} strokeWidth="2.2" />
          <path d="M13 11C17 9 23 9 27 11" stroke={accent} strokeWidth="2" />
        </>
      )}
      {houseId === 'spyrers' && (
        <>
          <polygon points="20,6 31,18 20,34 9,18" stroke={stroke} strokeWidth="2" fill="none" />
          <path d="M13 18L20 14L27 18L20 22Z" fill={accent} />
          <path d="M11 11L16 15M29 11L24 15" stroke={stroke} strokeWidth="1.8" />
        </>
      )}
      {houseId === 'genestealer' && (
        <>
          <path
            d="M27 12C22 8 13 10 11 18C9 26 16 32 24 30C28 29 30 25 30 21"
            stroke={stroke}
            strokeWidth="2.2"
            fill="none"
          />
          <path d="M20 14L26 20L20 26L15 20Z" stroke={accent} strokeWidth="1.8" fill="none" />
          <path d="M26 12L31 9M28 16L33 15M27 21L32 22" stroke={accent} strokeWidth="1.6" />
        </>
      )}
      {houseId === 'chaos_helot' && (
        <>
          <circle cx="20" cy="20" r="6" stroke={stroke} strokeWidth="2" fill="none" />
          <path
            d="M20 6V14M20 26V34M6 20H14M26 20H34M10 10L15.5 15.5M24.5 24.5L30 30M30 10L24.5 15.5M15.5 24.5L10 30"
            stroke={accent}
            strokeWidth="1.8"
          />
          <circle cx="20" cy="20" r="2.2" fill={stroke} />
        </>
      )}
      {houseId === 'venators' && (
        <>
          <circle cx="20" cy="20" r="9.5" stroke={stroke} strokeWidth="2" fill="none" />
          <path d="M20 6V13M20 27V34M6 20H13M27 20H34" stroke={accent} strokeWidth="2" />
          <polygon points="20,14 25,20 20,26 15,20" stroke={stroke} strokeWidth="1.8" fill="none" />
          <circle cx="20" cy="20" r="2" fill={accent} />
        </>
      )}
      {houseId === 'outcasts' && (
        <>
          <path d="M9 26L13 13L20 19L27 13L31 26H9Z" stroke={stroke} strokeWidth="2" fill="none" />
          <path d="M13 29H27" stroke={accent} strokeWidth="2.2" />
          <path d="M15 22L25 22" stroke={accent} strokeWidth="1.6" />
          <circle cx="20" cy="11" r="2.2" fill={accent} />
        </>
      )}
    </svg>
  );
}
