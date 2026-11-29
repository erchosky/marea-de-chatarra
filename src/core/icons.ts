/**
 * Item & UI icons for «Marea de Chatarra».
 * Uses extracted Escape from Duckov 256x256 PNG sprites when available,
 * with clean SVG data URIs as instant fallback for custom/procedural items.
 */

function svgDataUri(inner: string, bg = '#131d21', border = '#2f454d'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
    <rect x="2" y="2" width="60" height="60" rx="10" fill="${bg}" stroke="${border}" stroke-width="2.5"/>
    ${inner}
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** Real PNG icons extracted from Escape from Duckov (served from public/assets/icons/). */
export const EXTRACTED_PNG_ICONS: Record<string, string> = {
  gun_glick: '/assets/icons/gun_glick.png',
  gun_ak47: '/assets/icons/gun_ak47.png',
  gun_mp155: '/assets/icons/gun_mp155.png',
  gun_m14: '/assets/icons/gun_m14.png',
  gun_rotomartillo: '/assets/icons/gun_rotomartillo.png',
  gun_aug: '/assets/icons/gun_aug.png',
  gun_sv98: '/assets/icons/gun_sv98.png',

  armor_lv2: '/assets/icons/armor_lv2.png',
  armor_lv4: '/assets/icons/armor_lv4.png',
  armor_lv5: '/assets/icons/armor_lv5.png',
  armor_storm: '/assets/icons/armor_storm.png',
  helmet_lv2: '/assets/icons/helmet_lv2.png',
  helmet_lv3: '/assets/icons/helmet_lv3.png',
  helmet_lv4: '/assets/icons/helmet_lv4.png',
  helmet_storm: '/assets/icons/helmet_storm.png',

  bandage: '/assets/icons/bandage.png',
  medkit: '/assets/icons/medkit.png',
  medkit_big: '/assets/icons/medkit_big.png',
  drink: '/assets/icons/drink.png',
  food: '/assets/icons/food.png',
  water: '/assets/icons/water.png',
  grenade: '/assets/icons/grenade.png',
  pill: '/assets/icons/pill.png',
  injector_heal: '/assets/icons/injector_heal.png',
  injector_armor: '/assets/icons/injector_armor.png',
  injector_stamina: '/assets/icons/injector_stamina.png',
  injector_storm: '/assets/icons/injector_storm.png',

  ammo: '/assets/icons/ammo.png',
  cash: '/assets/icons/cash.png',
  bolt: '/assets/icons/bolt.png',
  battery: '/assets/icons/battery.png',
  car_battery: '/assets/icons/car_battery.png',
  bitcoin: '/assets/icons/bitcoin.png',
  gpu: '/assets/icons/gpu.png',
  miner_gpu: '/assets/icons/gpu.png',
  watch: '/assets/icons/watch.png',
  ring: '/assets/icons/ring.png',
  crown: '/assets/icons/crown.png',
  coins: '/assets/icons/coins.png',
  gold: '/assets/icons/gold.png',
  phone: '/assets/icons/phone.png',
  chocolate: '/assets/icons/chocolate.png',

  keycard: '/assets/icons/keycard.png',
  keycard_red: '/assets/icons/keycard_red.png',
  hdd: '/assets/icons/hdd.png',
  corsa_key: '/assets/icons/corsa_key.png',
  logbook: '/assets/icons/logbook.png',
  radio: '/assets/icons/radio.png',
  tape: '/assets/icons/tape.png',
  seal_stamp: '/assets/icons/seal_stamp.png',
  coffee: '/assets/icons/coffee.png',

  mod_silencer: '/assets/icons/mod_silencer.png',
  mod_scope: '/assets/icons/mod_scope.png',
  mod_mag: '/assets/icons/mod_mag.png',
  mod_compensator: '/assets/icons/mod_compensator.png',
};

export const ORIGINAL_ICONS: Record<string, string> = {
  gun_glick: svgDataUri(
    `<path d="M14 26h32v9H34l-3 15h-9l2-15H14z" fill="#cbd5e1" stroke="#0f172a" stroke-width="2"/>
     <rect x="46" y="28" width="6" height="4" rx="1" fill="#f59e0b"/>
     <rect x="18" y="23" width="12" height="3" fill="#64748b"/>`,
    '#162127',
    '#475569'
  ),
  gun_ak47: svgDataUri(
    `<path d="M8 31h38l4 3v4H36l-3 12h-7l2-12H16l-6 5H7z" fill="#94a3b8" stroke="#0f172a" stroke-width="2"/>
     <rect x="46" y="32" width="10" height="3.5" fill="#cbd5e1"/>
     <path d="M35 38l5 13h-6l-4-13z" fill="#b45309"/>
     <rect x="18" y="31" width="11" height="5" fill="#d97706"/>`,
    '#1c1c18',
    '#78716c'
  ),
  gun_mp155: svgDataUri(
    `<path d="M8 35l10-6h36v5H24l-4 7H8z" fill="#94a3b8" stroke="#0f172a" stroke-width="2"/>
     <rect x="28" y="34" width="18" height="4" rx="1" fill="#b45309"/>
     <rect x="52" y="29" width="6" height="3.5" fill="#e2e8f0"/>`,
    '#1f1a17',
    '#9a3412'
  ),
  gun_m14: svgDataUri(
    `<path d="M7 33l10-5h39v5H35l-2 10h-7l1-10H16l-6 5H7z" fill="#64748b" stroke="#0f172a" stroke-width="2"/>
     <rect x="24" y="21" width="16" height="5" rx="2" fill="#38bdf8" stroke="#0f172a" stroke-width="1.5"/>
     <rect x="52" y="29" width="7" height="3" fill="#e2e8f0"/>`,
    '#151e29',
    '#38bdf8'
  ),
  gun_rotomartillo: svgDataUri(
    `<path d="M10 29h30l5-3v10l-5-2H33l-2 15h-8l2-15H10z" fill="#facc15" stroke="#0f172a" stroke-width="2"/>
     <rect x="42" y="29" width="14" height="5" fill="#94a3b8" stroke="#0f172a" stroke-width="1.5"/>`,
    '#231e0e',
    '#facc15'
  ),
  gun_aug: svgDataUri(
    `<path d="M10 30h38l4 4v4H32l-3 12h-7l2-12H12z" fill="#4d7c0f" stroke="#0f172a" stroke-width="2"/>
     <rect x="24" y="22" width="14" height="5" rx="2" fill="#38bdf8"/>`,
    '#141f14',
    '#65a30d'
  ),
  gun_sv98: svgDataUri(
    `<path d="M6 34l10-5h42v4H34l-2 11h-6l1-11H16l-7 5H6z" fill="#15803d" stroke="#0f172a" stroke-width="2"/>
     <rect x="22" y="21" width="18" height="5" rx="2" fill="#38bdf8"/>`,
    '#0f1f18',
    '#22c55e'
  ),
  armor_lv2: svgDataUri(
    `<path d="M20 14h24l6 10-4 28H18l-4-28z" fill="#3f6212" stroke="#d9f99d" stroke-width="2"/>
     <text x="32" y="46" text-anchor="middle" fill="#ecfccb" font-size="11" font-family="monospace" font-weight="bold">NV2</text>`,
    '#162115',
    '#4d7c0f'
  ),
  armor_lv4: svgDataUri(
    `<path d="M18 13h28l7 11-5 29H16l-5-29z" fill="#334155" stroke="#93c5fd" stroke-width="2.2"/>
     <text x="32" y="47" text-anchor="middle" fill="#e0f2fe" font-size="11" font-family="monospace" font-weight="bold">NV4</text>`,
    '#111a26',
    '#3b82f6'
  ),
  armor_lv5: svgDataUri(
    `<path d="M17 12h30l8 12-5 29H14l-5-29z" fill="#431407" stroke="#fb923c" stroke-width="2.2"/>
     <text x="32" y="47" text-anchor="middle" fill="#fed7aa" font-size="11" font-family="monospace" font-weight="bold">NV5</text>`,
    '#22120b',
    '#f97316'
  ),
  armor_storm: svgDataUri(
    `<path d="M17 12h30l8 12-5 29H14l-5-29z" fill="#0f766e" stroke="#67e8f9" stroke-width="2.2"/>
     <text x="32" y="47" text-anchor="middle" fill="#ecfeff" font-size="10" font-family="monospace" font-weight="bold">TOR</text>`,
    '#0d1f26',
    '#22d3ee'
  ),
  helmet_lv2: svgDataUri(
    `<path d="M14 38c0-13 8-22 18-22s18 9 18 22v6H14z" fill="#475569" stroke="#cbd5e1" stroke-width="2"/>`,
    '#172028',
    '#64748b'
  ),
  helmet_lv3: svgDataUri(
    `<path d="M13 38c0-14 8-23 19-23s19 9 19 23v7H13z" fill="#1e3a5f" stroke="#7dd3fc" stroke-width="2.2"/>`,
    '#101d2b',
    '#38bdf8'
  ),
  helmet_lv4: svgDataUri(
    `<path d="M12 38c0-14 8-24 20-24s20 10 20 24v7H12z" fill="#27272a" stroke="#facc15" stroke-width="2.2"/>`,
    '#1c1917',
    '#facc15'
  ),
  helmet_storm: svgDataUri(
    `<path d="M12 38c0-14 8-24 20-24s20 10 20 24v7H12z" fill="#0e7490" stroke="#67e8f9" stroke-width="2.2"/>`,
    '#0d222b',
    '#22d3ee'
  ),
  bandage: svgDataUri(
    `<rect x="14" y="22" width="36" height="20" rx="8" fill="#f1f5f9" stroke="#94a3b8" stroke-width="2"/>
     <path d="M30 27h4v10h-4zM27 30h10v4H27z" fill="#ef4444"/>`,
    '#1d1719',
    '#b91c1c'
  ),
  medkit: svgDataUri(
    `<rect x="12" y="18" width="40" height="32" rx="6" fill="#dc2626" stroke="#fecaca" stroke-width="2"/>
     <path d="M29 25h6v18h-6zM23 31h18v6H23z" fill="#ffffff"/>`,
    '#241214',
    '#ef4444'
  ),
  medkit_big: svgDataUri(
    `<rect x="10" y="16" width="44" height="36" rx="6" fill="#0f766e" stroke="#5eead4" stroke-width="2.2"/>
     <path d="M29 24h6v20h-6zM22 31h20v6H22z" fill="#fef08a"/>`,
    '#0e2220',
    '#14b8a6'
  ),
  drink: svgDataUri(
    `<rect x="22" y="16" width="20" height="36" rx="4" fill="#0284c7" stroke="#bae6fd" stroke-width="2"/>
     <path d="M33 24l-5 10h4l-2 9 7-11h-4z" fill="#fde047"/>`,
    '#0f1e29',
    '#38bdf8'
  ),
  food: svgDataUri(
    `<rect x="15" y="18" width="34" height="28" rx="5" fill="#b45309" stroke="#fde68a" stroke-width="2"/>`,
    '#221910',
    '#d97706'
  ),
  water: svgDataUri(
    `<path d="M32 13c9 13 15 21 15 29a15 15 0 0 1-30 0c0-8 6-16 15-29z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2"/>`,
    '#0e1e28',
    '#0284c7'
  ),
  grenade: svgDataUri(
    `<ellipse cx="32" cy="36" rx="13" ry="16" fill="#3f6212" stroke="#bef264" stroke-width="2"/>`,
    '#192114',
    '#65a30d'
  ),
  ammo: svgDataUri(
    `<rect x="16" y="26" width="8" height="24" rx="2" fill="#d97706"/>
     <rect x="28" y="26" width="8" height="24" rx="2" fill="#d97706"/>
     <rect x="40" y="26" width="8" height="24" rx="2" fill="#d97706"/>`,
    '#221b12',
    '#f59e0b'
  ),
  ammo_ap: svgDataUri(
    `<rect x="16" y="26" width="8" height="24" rx="2" fill="#94a3b8"/>
     <path d="M16 26l4-11 4 11z" fill="#ef4444"/>
     <rect x="28" y="26" width="8" height="24" rx="2" fill="#94a3b8"/>
     <path d="M28 26l4-11 4 11z" fill="#ef4444"/>
     <rect x="40" y="26" width="8" height="24" rx="2" fill="#94a3b8"/>
     <path d="M40 26l4-11 4 11z" fill="#ef4444"/>`,
    '#261515',
    '#f97316'
  ),
  cash: svgDataUri(
    `<circle cx="32" cy="32" r="18" fill="#ca8a04" stroke="#fef08a" stroke-width="2.5"/>
     <text x="32" y="38" text-anchor="middle" fill="#fefce8" font-size="18" font-family="monospace" font-weight="bold">¤</text>`,
    '#231d0e',
    '#eab308'
  ),
  bolt: svgDataUri(
    `<polygon points="24,14 40,14 46,24 40,34 24,34 18,24" fill="#94a3b8" stroke="#e2e8f0" stroke-width="2"/>
     <rect x="27" y="34" width="10" height="18" rx="2" fill="#64748b"/>`,
    '#192026',
    '#64748b'
  ),
  battery: svgDataUri(
    `<rect x="14" y="20" width="36" height="28" rx="4" fill="#0f766e" stroke="#5eead4" stroke-width="2"/>
     <path d="M33 25l-5 9h5l-2 9 7-10h-5z" fill="#fde047"/>`,
    '#102222',
    '#14b8a6'
  ),
  valuable: svgDataUri(
    `<polygon points="32,12 50,26 42,50 22,50 14,26" fill="#d97706" stroke="#fef08a" stroke-width="2.2"/>`,
    '#241b0f',
    '#f59e0b'
  ),
  tape: svgDataUri(
    `<rect x="12" y="18" width="40" height="28" rx="4" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
     <circle cx="24" cy="32" r="6" fill="#0f172a" stroke="#facc15" stroke-width="2"/>
     <circle cx="40" cy="32" r="6" fill="#0f172a" stroke="#facc15" stroke-width="2"/>`,
    '#101925',
    '#38bdf8'
  ),
  badge: svgDataUri(
    `<polygon points="32,10 38,23 52,25 41,35 44,50 32,43 20,50 23,35 12,25 26,23" fill="#f59e0b" stroke="#fef3c7" stroke-width="2"/>`,
    '#251c0e',
    '#facc15'
  ),
  logbook: svgDataUri(
    `<rect x="15" y="11" width="34" height="42" rx="4" fill="#1e3a5f" stroke="#facc15" stroke-width="2.5"/>`,
    '#121d2b',
    '#facc15'
  ),
  radio: svgDataUri(
    `<rect x="16" y="22" width="32" height="28" rx="4" fill="#334155" stroke="#4ade80" stroke-width="2"/>`,
    '#0f1f18',
    '#22c55e'
  ),
  keycard: svgDataUri(
    `<rect x="10" y="18" width="44" height="28" rx="4" fill="#0f766e" stroke="#5eead4" stroke-width="2.2"/>`,
    '#0d2322',
    '#2dd4bf'
  ),
  keycard_red: svgDataUri(
    `<rect x="10" y="18" width="44" height="28" rx="4" fill="#991b1b" stroke="#fca5a5" stroke-width="2.2"/>`,
    '#241010',
    '#ef4444'
  ),
  injector_heal: svgDataUri(
    `<rect x="26" y="12" width="12" height="36" rx="4" fill="#22c55e" stroke="#dcfce7" stroke-width="2"/>`,
    '#0d2315',
    '#4ade80'
  ),
  injector_armor: svgDataUri(
    `<rect x="26" y="12" width="12" height="36" rx="4" fill="#eab308" stroke="#fef9c3" stroke-width="2"/>`,
    '#221d0d',
    '#facc15'
  ),
  injector_stamina: svgDataUri(
    `<rect x="26" y="12" width="12" height="36" rx="4" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2"/>`,
    '#0d1d26',
    '#38bdf8'
  ),
  injector_storm: svgDataUri(
    `<rect x="26" y="12" width="12" height="36" rx="4" fill="#a855f7" stroke="#f3e8ff" stroke-width="2"/>`,
    '#1c1126',
    '#c084fc'
  ),
  mod_silencer: svgDataUri(
    `<rect x="12" y="26" width="40" height="12" rx="4" fill="#475569" stroke="#cbd5e1" stroke-width="2"/>`,
    '#161e24',
    '#64748b'
  ),
  mod_scope: svgDataUri(
    `<rect x="14" y="24" width="36" height="16" rx="4" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>`,
    '#111c26',
    '#38bdf8'
  ),
  mod_mag: svgDataUri(
    `<path d="M22 14h20l4 36H26z" fill="#475569" stroke="#f59e0b" stroke-width="2"/>`,
    '#1e1a14',
    '#f59e0b'
  ),
  mod_compensator: svgDataUri(
    `<rect x="14" y="23" width="36" height="18" rx="3" fill="#64748b" stroke="#fde047" stroke-width="2"/>`,
    '#1c1e20',
    '#eab308'
  ),
  corsa_key: svgDataUri(
    `<circle cx="22" cy="32" r="10" fill="#1e293b" stroke="#f97316" stroke-width="2.5"/>
     <path d="M32 30h20v5h-4v5h-4v-5z" fill="#e2e8f0"/>`,
    '#1e1612',
    '#f97316'
  ),
  hdd: svgDataUri(
    `<rect x="14" y="13" width="36" height="38" rx="4" fill="#334155" stroke="#38bdf8" stroke-width="2"/>`,
    '#111a24',
    '#38bdf8'
  ),
  coffee: svgDataUri(
    `<rect x="18" y="22" width="24" height="24" rx="4" fill="#0f172a" stroke="#4ade80" stroke-width="2"/>`,
    '#0d2016',
    '#4ade80'
  ),
  seal_stamp: svgDataUri(
    `<rect x="14" y="30" width="36" height="10" rx="2" fill="#dc2626" stroke="#fecaca" stroke-width="2"/>`,
    '#241315',
    '#ef4444'
  ),
  miner_gpu: svgDataUri(
    `<rect x="10" y="20" width="44" height="24" rx="3" fill="#1e293b" stroke="#facc15" stroke-width="2"/>`,
    '#1b1b12',
    '#facc15'
  ),
  splint: svgDataUri(
    `<rect x="14" y="18" width="36" height="28" rx="4" fill="#e2e8f0" stroke="#0f172a" stroke-width="2"/>
     <path d="M22 24h20M22 32h20M22 40h20" stroke="#0284c7" stroke-width="3" stroke-linecap="round"/>`,
    '#102430',
    '#38bdf8'
  ),
  ammo_inc: svgDataUri(
    `<path d="M22 48V24l6-10h8l6 10v24z" fill="#ea580c" stroke="#fed7aa" stroke-width="2"/>
     <circle cx="32" cy="34" r="5" fill="#fde047"/>`,
    '#2a160c',
    '#fb923c'
  ),
  ammo_hp: svgDataUri(
    `<path d="M22 48V24l6-10h8l6 10v24z" fill="#dc2626" stroke="#fecaca" stroke-width="2"/>
     <path d="M28 24h8l-4 8z" fill="#fef2f2"/>`,
    '#291215',
    '#f87171'
  ),
  totem: svgDataUri(
    `<path d="M32 10l14 10-4 28H22l-4-28z" fill="#1e293b" stroke="#facc15" stroke-width="2.5"/>
     <circle cx="32" cy="28" r="6" fill="#f59e0b"/>
     <path d="M26 39h12" stroke="#fde047" stroke-width="2.5"/>`,
    '#211a0b',
    '#facc15'
  ),
  backpack_gear: svgDataUri(
    `<rect x="16" y="16" width="32" height="36" rx="7" fill="#334155" stroke="#4ade80" stroke-width="2.5"/>
     <rect x="22" y="28" width="20" height="16" rx="3" fill="#1e293b" stroke="#94a3b8" stroke-width="1.5"/>
     <path d="M24 16v-4h16v4" fill="none" stroke="#4ade80" stroke-width="2.5"/>`,
    '#102116',
    '#4ade80'
  ),
  blueprint: svgDataUri(
    `<rect x="12" y="14" width="40" height="36" rx="3" fill="#1d4ed8" stroke="#93c5fd" stroke-width="2"/>
     <path d="M18 24h28M18 32h18M18 40h24" stroke="#dbeafe" stroke-width="2"/>`,
    '#0e1c38',
    '#60a5fa'
  ),
  contraband: svgDataUri(
    `<rect x="14" y="20" width="36" height="26" rx="4" fill="#3f3f46" stroke="#f97316" stroke-width="2.5"/>
     <path d="M24 20v-5h16v5M26 33h12" stroke="#fb923c" stroke-width="2.5"/>`,
    '#24150d',
    '#f97316'
  ),
  mod_tac_stock: svgDataUri(
    `<path d="M12 30l24-6v16l-24-2z" fill="#334155" stroke="#38bdf8" stroke-width="2"/>`,
    '#111d24',
    '#38bdf8'
  ),
  mod_heavy_barrel: svgDataUri(
    `<rect x="12" y="26" width="40" height="12" rx="2" fill="#475569" stroke="#f59e0b" stroke-width="2"/>`,
    '#1e1a12',
    '#f59e0b'
  ),
  mod_laser_grip: svgDataUri(
    `<rect x="18" y="22" width="28" height="16" rx="3" fill="#1e293b" stroke="#ef4444" stroke-width="2"/>
     <circle cx="40" cy="30" r="3" fill="#ef4444"/>`,
    '#241315',
    '#ef4444'
  ),
  mod_thermal_optic: svgDataUri(
    `<rect x="16" y="20" width="32" height="22" rx="4" fill="#0f172a" stroke="#a855f7" stroke-width="2"/>
     <circle cx="32" cy="31" r="6" fill="#e879f9"/>`,
    '#1f1229',
    '#c084fc'
  ),
};

export function getOriginalIcon(key: string): string {
  return EXTRACTED_PNG_ICONS[key] ?? ORIGINAL_ICONS[key] ?? ORIGINAL_ICONS.bolt;
}

export function getFallbackSvgIcon(key: string): string {
  return ORIGINAL_ICONS[key] ?? ORIGINAL_ICONS.bolt;
}
