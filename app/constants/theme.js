// constants/theme.js
const lightColors = {
  bg:            '#FAF7F2',
  bgAlt:         '#F2EDE3',
  bgCard:        '#FFFCF8',
  text:          '#2C2418',
  textMuted:     'rgba(44,36,24,0.55)',
  textSubtle:    'rgba(44,36,24,0.35)',
  accent:        '#C17F59',
  accentDark:    '#8B5A2B',
  accentLight:   'rgba(193,127,89,0.12)',
  accentLighter: 'rgba(193,127,89,0.07)',
  border:        'rgba(139,90,43,0.13)',
  borderMd:      'rgba(139,90,43,0.22)',
  green:         '#4A7A52',
  greenBg:       'rgba(74,122,82,0.12)',
  red:           '#A03030',
  redBg:         'rgba(160,48,48,0.1)',
  amber:         '#B07820',
  amberBg:       'rgba(176,120,32,0.1)',
  blue:          '#2E5A8A',
  blueBg:        'rgba(46,90,138,0.1)',
  drugColors:    ['#C17F59','#2E5A8A','#4A7A52','#B07820','#8B5A2B','#A03030'],
};

const darkColors = {
  bg:            '#111110',
  bgAlt:         '#1C1B19',
  bgCard:        '#1A1917',
  text:          '#F0EBE3',
  textMuted:     'rgba(240,235,227,0.55)',
  textSubtle:    'rgba(240,235,227,0.32)',
  accent:        '#C17F59',
  accentDark:    '#E8A87C',
  accentLight:   'rgba(193,127,89,0.18)',
  accentLighter: 'rgba(193,127,89,0.10)',
  border:        'rgba(255,255,255,0.09)',
  borderMd:      'rgba(255,255,255,0.16)',
  green:         '#5A9B65',
  greenBg:       'rgba(90,155,101,0.15)',
  red:           '#C94040',
  redBg:         'rgba(201,64,64,0.15)',
  amber:         '#C99030',
  amberBg:       'rgba(201,144,48,0.15)',
  blue:          '#4A7AB5',
  blueBg:        'rgba(74,122,181,0.15)',
  drugColors:    ['#C17F59','#4A7AB5','#5A9B65','#C99030','#E8A87C','#C94040'],
};

// Static export kept for any file that can't use hooks (e.g. nav options)
const Colors = lightColors;

const Radii   = { sm:8, md:12, lg:16, xl:22, full:999 };
const Spacing = { xs:4, sm:8, md:12, lg:16, xl:32, xxl:40 };

module.exports = { Colors, lightColors, darkColors, Radii, Spacing };
