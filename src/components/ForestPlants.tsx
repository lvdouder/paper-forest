import React from 'react';
import { AppLanguage, SubmissionStatus } from '../types';

export type PlantGrowthStage =
  | 'sprout'
  | 'seedling'
  | 'young-tree'
  | 'blooming-tree'
  | 'repotted';

export function getPlantGrowthStage(status: SubmissionStatus): PlantGrowthStage {
  switch (status) {
    case 'Submitted':
    case 'With Editor':
      return 'sprout';
    case 'Under Review':
      return 'seedling';
    case 'Major Revision':
    case 'Minor Revision':
      return 'young-tree';
    case 'Accepted':
    case 'Published':
      return 'blooming-tree';
    case 'Desk Reject':
    case 'Rejected':
    case 'Transferred':
      return 'repotted';
    default:
      return 'sprout';
  }
}

export function getPlantStageMeta(
  stage: PlantGrowthStage,
  lang: AppLanguage,
  status?: SubmissionStatus
): {
  title: string;
  subtitle: string;
  group: 'tree' | 'seedling';
} {
  const isEn = lang === 'en';
  switch (stage) {
    case 'blooming-tree':
      return {
        title:
          status === 'Published'
            ? isEn
              ? 'Published Forest Tree'
              : '丰茂成果大树'
            : isEn
              ? 'Blooming Tree'
              : '开花大树',
        subtitle:
          status === 'Published'
            ? isEn
              ? 'Published achievement in full bloom'
              : '已发表成果，开花结果、硕果满枝'
            : isEn
              ? 'Accepted & in full bloom'
              : '已接收，硕果满枝',
        group: 'tree',
      };
    case 'young-tree':
      return {
        title: isEn ? 'Budding Young Tree' : '成长小树',
        subtitle: isEn ? 'In revision, flower buds forming' : '修回打磨中，花苞初绽',
        group: 'tree',
      };
    case 'seedling':
      return {
        title: isEn ? 'Vigorous Seedling' : '活力小苗',
        subtitle: isEn ? 'Under review, absorbing feedback' : '外审抽枝中，汲取养分',
        group: 'seedling',
      };
    case 'repotted':
      return {
        title: isEn ? 'Repotted Sapling' : '换盆小树苗',
        subtitle: isEn ? 'Fresh pot, ready to grow again' : '换盆重种，蓄力再出发',
        group: 'seedling',
      };
    case 'sprout':
    default:
      return {
        title: isEn ? 'Tender Sprout' : '嫩绿小苗',
        subtitle: isEn ? 'Freshly planted & emerging' : '刚破土而出，静待成长',
        group: 'seedling',
      };
  }
}

interface ForestPlantIllustrationProps {
  stage: PlantGrowthStage;
  size?: number;
  swayDelayMs?: number;
  className?: string;
}

export const ForestPlantIllustration: React.FC<ForestPlantIllustrationProps> = ({
  stage,
  size = 112,
  swayDelayMs = 0,
  className = '',
}) => {
  const swayStyle: React.CSSProperties = {
    animationDelay: `${swayDelayMs}ms`,
  };

  // Stage 1: Tender Sprout (Submitted / With Editor) — 嫩绿小苗（两片圆润小芽）
  if (stage === 'sprout') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        {/* Soft meadow shadow */}
        <ellipse cx="60" cy="101" rx="34" ry="8" fill="#D5ECD3" />
        {/* Warm soil mound */}
        <path
          d="M32 100C34 88 45 82 60 82C75 82 86 88 88 100C79 103 41 103 32 100Z"
          fill="#C9A27E"
        />
        <path
          d="M39 98C43 90 50 86 60 86C70 86 77 90 81 98"
          fill="#D9B694"
        />
        <circle cx="46" cy="95" r="2" fill="#B38A67" />
        <circle cx="72" cy="94" r="1.8" fill="#B38A67" />
        <circle cx="62" cy="97" r="1.4" fill="#B38A67" />

        {/* Swaying tender sprout */}
        <g className="animate-forest-sway" style={swayStyle}>
          {/* Stem */}
          <path
            d="M60 87C60 76 60 68 60 58"
            stroke="#52A86E"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          {/* Left plump leaf */}
          <path
            d="M60 64C46 65 36 56 37 45C48 44 59 51 60 64Z"
            fill="#86DB9E"
          />
          <path
            d="M59 63C52 58 46 53 41 49"
            stroke="#58B675"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Right plump leaf */}
          <path
            d="M60 61C74 62 84 52 82 41C71 41 61 48 60 61Z"
            fill="#5EC17E"
          />
          <path
            d="M61 60C68 55 74 50 78 46"
            stroke="#3F9A5E"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Cute soft specular highlight on left leaf */}
          <ellipse
            cx="47"
            cy="50"
            rx="3.5"
            ry="1.6"
            transform="rotate(-18 47 50)"
            fill="#C7F5D3"
          />
        </g>

        {/* Little tufts of grass */}
        <path
          d="M34 99C31 94 29 91 27 89M86 99C89 94 91 91 93 89"
          stroke="#72C48A"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // Stage 2: Vigorous Seedling (Under Review) — 活力小苗（多片叶子 + 晶莹小水滴）
  if (stage === 'seedling') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <ellipse cx="60" cy="102" rx="36" ry="8" fill="#D5ECD3" />
        {/* Warm soil mound */}
        <path
          d="M31 101C33 89 45 83 60 83C75 83 87 89 89 101C78 104 42 104 31 101Z"
          fill="#C59C77"
        />
        <path d="M38 99C42 91 50 87 60 87C70 87 78 91 82 99" fill="#D6B18D" />

        {/* Swaying branching seedling */}
        <g className="animate-forest-sway" style={swayStyle}>
          {/* Main stem & side shoots */}
          <path
            d="M60 89C60 72 59 58 60 40"
            stroke="#469D63"
            strokeWidth="4.4"
            strokeLinecap="round"
          />
          <path
            d="M59 71C51 67 46 62 43 58"
            stroke="#469D63"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M60 65C68 61 74 56 77 52"
            stroke="#469D63"
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          {/* Lower left leaf */}
          <path
            d="M46 61C34 62 26 53 29 44C39 44 47 50 46 61Z"
            fill="#69C988"
          />
          {/* Lower right leaf */}
          <path
            d="M74 55C86 56 94 47 91 38C81 38 73 45 74 55Z"
            fill="#56B976"
          />
          {/* Mid left leaf */}
          <path
            d="M59 53C46 52 38 42 42 32C52 33 59 41 59 53Z"
            fill="#84DDA0"
          />
          {/* Mid right leaf */}
          <path
            d="M60 49C73 48 80 38 76 29C66 30 60 38 60 49Z"
            fill="#66C585"
          />
          {/* Top crown bud leaf */}
          <path
            d="M60 41C55 32 56 22 60 19C65 23 65 32 60 41Z"
            fill="#9BE8B3"
          />
          {/* Subtle leaf highlight */}
          <ellipse
            cx="48"
            cy="39"
            rx="3.2"
            ry="1.5"
            transform="rotate(-24 48 39)"
            fill="#D4F9DF"
          />
        </g>

        {/* Glistening crystal water droplets */}
        <g className="animate-forest-float" style={swayStyle}>
          {/* Left droplet */}
          <path
            d="M28 28C28 28 22 36 22 40C22 43.3 24.7 46 28 46C31.3 46 34 43.3 34 40C34 36 28 28 28 28Z"
            fill="#7DD3FC"
          />
          <circle cx="26.5" cy="39.5" r="1.6" fill="#FFFFFF" />
          {/* Right smaller droplet */}
          <path
            d="M93 22C93 22 88.5 28 88.5 31C88.5 33.5 90.5 35.5 93 35.5C95.5 35.5 97.5 33.5 97.5 31C97.5 28 93 22 93 22Z"
            fill="#38BDF8"
          />
          <circle cx="91.8" cy="30.5" r="1.2" fill="#FFFFFF" />
          {/* Tiny dew sparkle */}
          <circle cx="82" cy="64" r="2.6" fill="#BAE6FD" />
        </g>
      </svg>
    );
  }

  // Stage 3: Budding Young Tree (Major / Minor Revision) — 圆润小树（树干 + 茂盛树冠 + 小花苞）
  if (stage === 'young-tree') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <ellipse cx="60" cy="103" rx="38" ry="8" fill="#D4EBD2" />
        {/* Grassy hill */}
        <path
          d="M27 101C32 91 45 87 60 87C75 87 88 91 93 101C82 105 38 105 27 101Z"
          fill="#9ED9A8"
        />

        <g className="animate-forest-sway" style={swayStyle}>
          {/* Cute sturdy wooden trunk */}
          <path
            d="M54 94C55 83 55 72 56 61H64C65 72 65 83 66 94C62 96 58 96 54 94Z"
            fill="#B5845E"
          />
          <path
            d="M60 72L50 61M60 69L70 60"
            stroke="#A1724E"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {/* Subtle trunk highlight */}
          <path
            d="M57.5 90V68"
            stroke="#CAA07D"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Plump rounded layered green canopy */}
          <circle cx="42" cy="54" r="19" fill="#52B072" />
          <circle cx="78" cy="54" r="19" fill="#4BA76B" />
          <circle cx="60" cy="40" r="24" fill="#63C282" />
          <circle cx="60" cy="57" r="21" fill="#58B878" />
          {/* Soft sunlit canopy highlight */}
          <circle cx="53" cy="33" r="10" fill="#82DA9E" opacity="0.7" />

          {/* Cute little flower buds perched on the crown */}
          {/* Bud 1 (cream yellow) */}
          <g>
            <circle cx="43" cy="48" r="4.5" fill="#FEF08A" />
            <path d="M39 50C41 53 45 53 47 50" stroke="#3C9159" strokeWidth="2" strokeLinecap="round" />
          </g>
          {/* Bud 2 (soft pink) */}
          <g>
            <circle cx="63" cy="28" r="4.8" fill="#FBCFE8" />
            <path d="M59 30.5C61 33.5 65 33.5 67 30.5" stroke="#3C9159" strokeWidth="2" strokeLinecap="round" />
          </g>
          {/* Bud 3 (cream yellow) */}
          <g>
            <circle cx="78" cy="46" r="4.3" fill="#FEF08A" />
            <path d="M74.5 48C76.5 50.8 80 50.8 81.5 48" stroke="#3C9159" strokeWidth="2" strokeLinecap="round" />
          </g>
          {/* Bud 4 (blush pink) */}
          <g>
            <circle cx="54" cy="58" r="4" fill="#F9A8D4" />
            <path d="M51 60C52.5 62.5 55.5 62.5 57 60" stroke="#3C9159" strokeWidth="1.8" strokeLinecap="round" />
          </g>
          {/* Bud 5 (cream yellow) */}
          <g>
            <circle cx="71" cy="60" r="3.8" fill="#FDE68A" />
            <path d="M68 62C69.5 64 72.5 64 74 62" stroke="#3C9159" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        </g>
      </svg>
    );
  }

  // Stage 4: Blooming Tree (Accepted) — 开花/结果大树（饱满高大树冠 + 粉/奶黄花朵 + 闪烁星光）
  if (stage === 'blooming-tree') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <ellipse cx="60" cy="105" rx="42" ry="8.5" fill="#CEE9CC" />
        {/* Lush meadow base */}
        <path
          d="M22 103C29 91 44 87 60 87C76 87 91 91 98 103C84 107 36 107 22 103Z"
          fill="#8FD19C"
        />

        <g className="animate-forest-sway" style={swayStyle}>
          {/* Majestic warm rounded trunk with little roots */}
          <path
            d="M49 98C53 91 54 78 54 63H66C66 78 67 91 71 98C64 100 56 100 49 98Z"
            fill="#A6744E"
          />
          <path
            d="M57 93V67"
            stroke="#C2946F"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M60 72L47 61M60 69L73 60"
            stroke="#946441"
            strokeWidth="4.4"
            strokeLinecap="round"
          />

          {/* Full abundant multi-layered forest canopy */}
          <circle cx="35" cy="54" r="21" fill="#439E63" />
          <circle cx="85" cy="54" r="21" fill="#3D945C" />
          <circle cx="46" cy="36" r="22" fill="#52B374" />
          <circle cx="74" cy="36" r="22" fill="#4AAA6C" />
          <circle cx="60" cy="29" r="22" fill="#63C484" />
          <circle cx="60" cy="56" r="24" fill="#4FAF70" />
          {/* Sunlit highlight */}
          <circle cx="52" cy="24" r="10" fill="#88DFA4" opacity="0.65" />

          {/* Blooming Pink & Cream-Yellow Flowers */}
          {/* Flower 1 — Pink top-left */}
          <g transform="translate(42, 34)">
            <circle cx="0" cy="-4.2" r="3.4" fill="#FBCFE8" />
            <circle cx="4" cy="-1.2" r="3.4" fill="#F9A8D4" />
            <circle cx="2.5" cy="3.4" r="3.4" fill="#FBCFE8" />
            <circle cx="-2.5" cy="3.4" r="3.4" fill="#F9A8D4" />
            <circle cx="-4" cy="-1.2" r="3.4" fill="#FBCFE8" />
            <circle cx="0" cy="0" r="2.4" fill="#FBBF24" />
          </g>

          {/* Flower 2 — Cream-yellow top-center */}
          <g transform="translate(65, 25)">
            <circle cx="0" cy="-4.2" r="3.4" fill="#FEF08A" />
            <circle cx="4" cy="-1.2" r="3.4" fill="#FDE68A" />
            <circle cx="2.5" cy="3.4" r="3.4" fill="#FEF08A" />
            <circle cx="-2.5" cy="3.4" r="3.4" fill="#FDE68A" />
            <circle cx="-4" cy="-1.2" r="3.4" fill="#FEF08A" />
            <circle cx="0" cy="0" r="2.3" fill="#F59E0B" />
          </g>

          {/* Flower 3 — Pink right */}
          <g transform="translate(82, 46)">
            <circle cx="0" cy="-4" r="3.2" fill="#FBCFE8" />
            <circle cx="3.8" cy="-1" r="3.2" fill="#F9A8D4" />
            <circle cx="2.3" cy="3.2" r="3.2" fill="#FBCFE8" />
            <circle cx="-2.3" cy="3.2" r="3.2" fill="#F9A8D4" />
            <circle cx="-3.8" cy="-1" r="3.2" fill="#FBCFE8" />
            <circle cx="0" cy="0" r="2.2" fill="#FBBF24" />
          </g>

          {/* Flower 4 — Cream-yellow center */}
          <g transform="translate(57, 49)">
            <circle cx="0" cy="-4" r="3.2" fill="#FEF3C7" />
            <circle cx="3.8" cy="-1" r="3.2" fill="#FDE68A" />
            <circle cx="2.3" cy="3.2" r="3.2" fill="#FEF3C7" />
            <circle cx="-2.3" cy="3.2" r="3.2" fill="#FDE68A" />
            <circle cx="-3.8" cy="-1" r="3.2" fill="#FEF3C7" />
            <circle cx="0" cy="0" r="2.2" fill="#F59E0B" />
          </g>

          {/* Flower 5 — Pink lower-left */}
          <g transform="translate(36, 58)">
            <circle cx="0" cy="-3.6" r="2.9" fill="#FBCFE8" />
            <circle cx="3.4" cy="-1" r="2.9" fill="#F9A8D4" />
            <circle cx="2.1" cy="2.9" r="2.9" fill="#FBCFE8" />
            <circle cx="-2.1" cy="2.9" r="2.9" fill="#F9A8D4" />
            <circle cx="-3.4" cy="-1" r="2.9" fill="#FBCFE8" />
            <circle cx="0" cy="0" r="2" fill="#FBBF24" />
          </g>

          {/* Flower 6 — Cream-yellow lower-right */}
          <g transform="translate(74, 62)">
            <circle cx="0" cy="-3.5" r="2.8" fill="#FEF08A" />
            <circle cx="3.3" cy="-0.9" r="2.8" fill="#FDE68A" />
            <circle cx="2" cy="2.8" r="2.8" fill="#FEF08A" />
            <circle cx="-2" cy="2.8" r="2.8" fill="#FDE68A" />
            <circle cx="-3.3" cy="-0.9" r="2.8" fill="#FEF08A" />
            <circle cx="0" cy="0" r="1.9" fill="#F59E0B" />
          </g>
        </g>

        {/* Subtle twinkling starlight sparkles around the crown */}
        <path
          d="M21 24L22.8 18.8L24.6 24L29.8 25.8L24.6 27.6L22.8 32.8L21 27.6L15.8 25.8L21 24Z"
          fill="#FBBF24"
          className="animate-forest-sparkle-1"
        />
        <path
          d="M96 19L97.5 14.5L99 19L103.5 20.5L99 22L97.5 26.5L96 22L91.5 20.5L96 19Z"
          fill="#FCD34D"
          className="animate-forest-sparkle-2"
        />
        <path
          d="M101 41L102 38L103 41L106 42L103 43L102 46L101 43L98 42L101 41Z"
          fill="#FDE68A"
          className="animate-forest-sparkle-3"
        />
      </svg>
    );
  }

  // Stage 5: Repotted Sapling (Desk Reject / Rejected / Transferred) — 换盆小树苗（花盆 + 新生小苗 + 暖色小落叶）
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Soft grass shadow */}
      <ellipse cx="60" cy="103" rx="37" ry="8" fill="#D5ECD3" />

      {/* Warm terracotta pot */}
      <path
        d="M40 73H80L74 100C73.4 102.3 71.3 104 69 104H51C48.7 104 46.6 102.3 46 100L40 73Z"
        fill="#DE9B78"
      />
      {/* Pot specular & rim */}
      <path
        d="M47 78L50 98"
        stroke="#EEB798"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.7"
      />
      <rect x="35" y="65" width="50" height="10" rx="5" fill="#E8AE8C" />
      {/* Soil peek inside pot rim */}
      <ellipse cx="60" cy="65.5" rx="19" ry="3.5" fill="#9E7352" />

      {/* Fresh resilient sapling growing upward */}
      <g className="animate-forest-sway" style={swayStyle}>
        <path
          d="M60 65C60 54 60 44 60 33"
          stroke="#4EA86D"
          strokeWidth="3.8"
          strokeLinecap="round"
        />
        {/* Left fresh leaf */}
        <path
          d="M60 51C47 52 38 43 40 33C50 33 59 40 60 51Z"
          fill="#82DA9E"
        />
        {/* Right fresh leaf */}
        <path
          d="M60 47C73 48 82 39 80 29C70 29 61 36 60 47Z"
          fill="#5DC07D"
        />
        {/* Top budding sprout leaf */}
        <path
          d="M60 35C56 27 57 19 60 17C64 20 64 27 60 35Z"
          fill="#9CE8B4"
        />
        <ellipse
          cx="49"
          cy="39"
          rx="3"
          ry="1.4"
          transform="rotate(-18 49 39)"
          fill="#CCF6D7"
        />
      </g>

      {/* Single warm autumn fallen leaf resting beside the pot (hopeful renewal) */}
      <g transform="translate(83, 92) rotate(14)">
        <path
          d="M0 7C2 -1 11 -3 18 1C15 9 7 12 0 7Z"
          fill="#F49D72"
        />
        <path
          d="M2 6C7 4 11 3 15 2"
          stroke="#D7764C"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>

      {/* Tiny fresh grass blade on left */}
      <path
        d="M32 101C29 96 27 94 25 92"
        stroke="#73C48A"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const WaitingSeedIllustration: React.FC = () => (
  <svg
    width="136"
    height="112"
    viewBox="0 0 136 112"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="mb-3"
    aria-hidden="true"
  >
    {/* Soft meadow halo */}
    <ellipse cx="68" cy="94" rx="48" ry="11" fill="#D9F0D8" />
    {/* Cozy soil mound */}
    <path
      d="M30 92C35 76 50 68 68 68C86 68 101 76 106 92C92 97 44 97 30 92Z"
      fill="#C9A27E"
    />
    <path
      d="M39 89C45 78 55 73 68 73C81 73 91 78 97 89"
      fill="#DAB896"
    />

    {/* Waiting plump seed nestled in soil */}
    <g className="animate-forest-float">
      <path
        d="M68 42C77 48 81 60 77 70C74 76 62 76 59 70C55 60 59 48 68 42Z"
        fill="#F4D396"
        stroke="#C59049"
        strokeWidth="2.4"
      />
      {/* Cute seed stripe & smile */}
      <path
        d="M68 46C65 55 65 64 68 72"
        stroke="#DEAF66"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="63.5" cy="60" r="1.5" fill="#6E4E27" />
      <circle cx="72.5" cy="60" r="1.5" fill="#6E4E27" />
      <path
        d="M65.5 64C67 65.8 69 65.8 70.5 64"
        stroke="#6E4E27"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Little warm rosy cheeks */}
      <circle cx="61" cy="62.5" r="1.8" fill="#F9A8D4" opacity="0.7" />
      <circle cx="75" cy="62.5" r="1.8" fill="#F9A8D4" opacity="0.7" />
    </g>

    {/* Gentle sunbeam dashes inviting growth */}
    <path
      d="M68 18V26M48 25L53 31M88 25L83 31"
      stroke="#F5B942"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    {/* Tiny grass sprouts */}
    <path
      d="M33 88C29 82 26 79 23 77M103 88C107 82 110 79 113 77"
      stroke="#68C184"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
  </svg>
);
