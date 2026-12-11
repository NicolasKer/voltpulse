const LOWER_PARTICLES = new Set([
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'sur',
  'en',
  'au',
  'aux',
  'et',
  'à',
  'sous',
  'dans',
  'par',
  'pour',
  'chez',
]);

const PRESERVED_ACRONYMS = new Set([
  'ZAC',
  'ZI',
  'ZA',
  'CC',
  'KFC',
  'IKEA',
  'BMW',
  'SNCF',
  'EV',
  'R3',
  'IONITY',
  'IZIVIA',
  'NW',
  'RN',
  'RD',
  'CCS',
  'DC',
  'AC',
  'SAS',
  'SCI',
  'SARL',
  'OET',
  'II',
  'III',
  'IV',
  'E-FLUX',
  'APRR',
  'ASF',
  'VINCI',
  'BP',
  'EDF',
  'ENGIE',
  'FFF',
  'SA',
  'AUTO',
]);

const DEPT_CENTROIDS: Record<string, [number, number]> = {
  '01': [46.1, 5.35], '02': [49.55, 3.55], '03': [46.39, 3.19], '04': [44.1, 6.24],
  '05': [44.66, 6.26], '06': [43.93, 7.12], '07': [44.75, 4.42], '08': [49.61, 4.64],
  '09': [42.92, 1.44], '10': [48.3, 4.16], '11': [43.1, 2.41], '12': [44.28, 2.68],
  '13': [43.54, 5.09], '14': [49.1, -0.36], '15': [45.05, 2.67], '16': [45.72, 0.2],
  '17': [45.78, -0.68], '18': [47.06, 2.49], '19': [45.36, 1.88], '20': [42.15, 9.05],
  '2A': [41.86, 8.98], '2B': [42.39, 9.21], '21': [47.42, 4.77], '22': [48.44, -2.86],
  '23': [46.09, 2.02], '24': [45.1, 0.74], '25': [47.17, 6.36], '26': [44.68, 5.17],
  '27': [49.11, 1.0], '28': [48.39, 1.37], '29': [48.26, -4.06], '30': [43.99, 4.18],
  '31': [43.36, 1.17], '32': [43.65, 0.45], '33': [44.82, -0.57], '34': [43.58, 3.37],
  '35': [48.15, -1.64], '36': [46.78, 1.58], '37': [47.26, 0.69], '38': [45.26, 5.58],
  '39': [46.73, 5.7], '40': [43.96, -0.78], '41': [47.62, 1.43], '42': [45.73, 4.16],
  '43': [45.13, 3.8], '44': [47.36, -1.68], '45': [47.91, 2.23], '46': [44.62, 1.61],
  '47': [44.37, 0.46], '48': [44.52, 3.5], '49': [47.39, -0.56], '50': [49.08, -1.33],
  '51': [48.95, 4.24], '52': [48.11, 5.23], '53': [48.15, -0.66], '54': [48.79, 6.16],
  '55': [48.99, 5.38], '56': [47.84, -2.81], '57': [49.04, 6.66], '58': [47.11, 3.5],
  '59': [50.45, 3.22], '60': [49.41, 2.43], '61': [48.62, 0.13], '62': [50.49, 2.29],
  '63': [45.73, 3.14], '64': [43.26, -0.76], '65': [43.05, 0.16], '66': [42.6, 2.52],
  '67': [48.67, 7.55], '68': [47.86, 7.27], '69': [45.87, 4.64], '70': [47.64, 6.08],
  '71': [46.64, 4.54], '72': [47.92, 0.22], '73': [45.48, 6.44], '74': [46.03, 6.43],
  '75': [48.86, 2.35], '76': [49.65, 1.03], '77': [48.63, 2.93], '78': [48.81, 1.84],
  '79': [46.56, -0.32], '80': [49.96, 2.28], '81': [43.78, 2.17], '82': [44.08, 1.28],
  '83': [43.44, 6.24], '84': [44.01, 5.18], '85': [46.67, -1.3], '86': [46.56, 0.46],
  '87': [45.89, 1.23], '88': [48.2, 6.38], '89': [47.84, 3.56], '90': [47.63, 6.93],
  '91': [48.52, 2.24], '92': [48.84, 2.24], '93': [48.91, 2.48], '94': [48.77, 2.47],
  '95': [49.08, 2.13],
};

function quickKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function normalizeFrenchPostalCode(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length === 5) return digits;
  if (digits.length === 4 && Number.parseInt(digits, 10) >= 1000) {
    return `0${digits}`;
  }
  return '';
}

export function isPostalGeoPlausible(
  postalOrAddress: string,
  lat: number,
  lon: number
): boolean {
  if (!postalOrAddress) return true;
  const match = postalOrAddress.match(/\b((?:0[1-9]|[1-8]\d|9[0-5])\d{3})\b/);
  if (!match) return true;
  const postal = match[1];
  const dept = postal.startsWith('20')
    ? Number.parseInt(postal, 10) < 20200
      ? '2A'
      : '2B'
    : postal.slice(0, 2);
  const centroid = DEPT_CENTROIDS[dept];
  if (!centroid) return true;
  return quickKm(lat, lon, centroid[0], centroid[1]) <= 180;
}

export function stripRoamingOperatorSuffix(text: string): string {
  return text.replace(/(?:\s*\|\s*|\s+)[A-Z]{2}\*[A-Z0-9]+$/i, '').trim();
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function fixMojibake(text: string): string {
  if (!text) return '';
  return text
    // Quadruple/double-encoded MacRoman/UTF-8 seen in IRVE (e.g. Ch‚àö¬¢teaugiron, All√©e)
    .replace(/‚àö¬¢/g, 'â')
    .replace(/‚àö¬©/g, 'é')
    .replace(/‚àö¬®/g, 'è')
    .replace(/‚àö¬†/g, 'à')
    .replace(/‚àö¬ß/g, 'ç')
    .replace(/‚àö¬´/g, 'ô')
    .replace(/‚àö¬Æ/g, 'î')
    .replace(/‚àö¬π/g, 'ù')
    .replace(/√©/g, 'é')
    .replace(/√®/g, 'è')
    .replace(/√™/g, 'ê')
    .replace(/√†/g, 'à')
    .replace(/√¢/g, 'â')
    .replace(/√´/g, 'ô')
    .replace(/√π/g, 'ù')
    .replace(/√ª/g, 'û')
    .replace(/√ß/g, 'ç')
    .replace(/√Æ/g, 'î')
    .replace(/√Ø/g, 'ï')
    .replace(/√â/g, 'É')
    // Standard Latin-1 / UTF-8 mojibake
    .replace(/Ã©/g, 'é')
    .replace(/Ã¨/g, 'è')
    .replace(/Ãª/g, 'ê')
    .replace(/Ã /g, 'à ')
    .replace(/Ã¡/g, 'á')
    .replace(/Ã¢/g, 'â')
    .replace(/Ã´/g, 'ô')
    .replace(/Ã¹/g, 'ù')
    .replace(/Ã»/g, 'û')
    .replace(/Ã§/g, 'ç')
    .replace(/Ã®/g, 'î')
    .replace(/Ã¯/g, 'ï')
    .replace(/Ã‰/g, 'É')
    .replace(/â€™/g, '’')
    .replace(/â‚¬/g, '€')
    // Legacy ODRÉ single-char replacements
    .replace(/Ć/g, '€')
    .replace(/ķ/g, 'é')
    .replace(/č/g, 'è')
    .replace(/ŕ/g, 'à');
}

function applyFrenchAccentsAndTypos(text: string): string {
  return text
    .replace(/\bIntermarche\b/gi, 'Intermarché')
    .replace(/\bSupermarche\b/gi, 'Supermarché')
    .replace(/\bHypermarche\b/gi, 'Hypermarché')
    .replace(/\bChateaugiron\b/gi, 'Châteaugiron')
    .replace(/\bVenissieux\b/gi, 'Vénissieux')
    .replace(/\bPace\b/g, 'Pacé')
    .replace(/\bPACE\b/g, 'Pacé')
    .replace(/\bVaulx[\s-]+en[\s-]+Velin\b/gi, 'Vaulx-en-Velin')
    .replace(/\bVaulx[\s-]+en[\s-]+Vexin\b/gi, 'Vaulx-en-Velin')
    .replace(/\bAmberieux[\s-]+en[\s-]+Dombes\b/gi, 'Ambérieux-en-Dombes')
    .replace(/\bThorign[eé][\s-]+Fouillard\b/gi, 'Thorigné-Fouillard')
    .replace(/\bLa[\s-]+Mezi[eè]re\b/gi, 'La Mézière')
    .replace(/\bAvenur\b/gi, 'Avenue')
    .replace(/\bSaint[\s-]+Exup[eé]ry\b/gi, 'Saint-Exupéry')
    .replace(/\bVal\s+de\s+So[aâ]ne\b/gi, 'Val de Saône')
    .replace(/\bVern[\s-]+sur[\s-]+Seiche?\b/gi, 'Vern-sur-Seiche')
    .replace(/\bSaint[\s-]+Gr[eé]goire\b/gi, 'Saint-Grégoire')
    .replace(/\bSt[\s-]+Gr[eé]goire\b/gi, 'Saint-Grégoire')
    .replace(/\bGeveze\b/gi, 'Gévezé')
    .replace(/\bVezin[\s-]+le[\s-]+Coquet\b/gi, 'Vezin-le-Coquet')
    .replace(/\bBelle[\s-]+Epine\b/gi, 'Belle-Épine')
    .replace(/\bMateriaux\b/gi, 'Matériaux')
    .replace(/\bControle\b/gi, 'Contrôle')
    .replace(/\bSt[\s-]+Galmier\b/gi, 'Saint-Galmier')
    .replace(/\bSaint[\s-]+Brieuc\b/gi, 'Saint-Brieuc')
    .replace(/\ble\s+Mans\b/gi, 'Le Mans')
    .replace(/\bSt[\s-]+(?=[A-ZÀ-Ÿ])/g, 'Saint-')
    .replace(/\bSaint[\s-]+Jacques[\s-]+de[\s-]+la[\s-]+Lande\b/gi, 'Saint-Jacques-de-la-Lande')
    .replace(/\bCesson[\s-]+Sevigne\b/gi, 'Cesson-Sévigné')
    .replace(/\bhonore\b/gi, 'Honoré')
    .replace(/\bmarechal\b/gi, 'Maréchal')
    .replace(/\bEspa\.\s*Perfomance\b/gi, 'Espace Performance')
    .replace(/\bPerfomance\b/gi, 'Performance')
    .replace(/\bAll[ée]e\b/gi, 'Allée')
    .replace(/\bAvenue\b/gi, 'Avenue')
    .replace(/\bGeneral\b/gi, 'Général')
    .replace(/\bRepublique\b/gi, 'République')
    .replace(/\bEglise\b/gi, 'Église')
    .replace(/\bAeroport\b/gi, 'Aéroport');
}

export function toFrenchTitleCase(text: string): string {
  if (!text) return '';
  const cleaned = fixMojibake(text).replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';

  const letters = cleaned.replace(/[^A-Za-zÀ-ÿ]/g, '');
  const isAllUpper = letters.length >= 3 && letters === letters.toUpperCase();
  const isAllLower = letters.length >= 3 && letters === letters.toLowerCase();
  const shouldTransformCase = isAllUpper || isAllLower;

  const words = cleaned.split(' ');
  const mapped = words.map((word, idx) => {
    if (!word) return word;

    // Handle hyphenated chunks e.g. "saint-jacques-de-la-lande"
    if (word.includes('-')) {
      return word
        .split('-')
        .map((part, partIdx) => {
          if (!part) return part;
          const upperPart = part.toUpperCase();
          if (PRESERVED_ACRONYMS.has(upperPart)) return upperPart;
          const lowerPart = part.toLowerCase();
          if ((idx > 0 || partIdx > 0) && LOWER_PARTICLES.has(lowerPart)) {
            return lowerPart;
          }
          if (!shouldTransformCase && /[A-ZÀ-Ÿ]/.test(part[0]) && /[a-zà-ÿ]/.test(part.slice(1))) {
            return part;
          }
          return lowerPart.charAt(0).toUpperCase() + lowerPart.slice(1);
        })
        .join('-');
    }

    // Handle apostrophes like d'Argoat / l'Enclos
    const aposMatch = word.match(/^([DLdl]['’])(.+)$/);
    if (aposMatch) {
      const prefix = idx === 0 ? aposMatch[1].toUpperCase() : aposMatch[1].toLowerCase();
      const rest = aposMatch[2];
      const upperRest = rest.toUpperCase();
      if (PRESERVED_ACRONYMS.has(upperRest)) return prefix + upperRest;
      const formattedRest =
        !shouldTransformCase && /[A-ZÀ-Ÿ]/.test(rest[0]) && /[a-zà-ÿ]/.test(rest.slice(1))
          ? rest
          : rest.charAt(0).toUpperCase() + rest.slice(1).toLowerCase();
      return prefix + formattedRest;
    }

    // Preserve leading/trailing parens around tokens like "(ZA" or "Ecoparc)"
    const parenMatch = word.match(/^(\(+)(.+?)(\)*)$/);
    if (parenMatch && (parenMatch[1] || parenMatch[3])) {
      const lead = parenMatch[1];
      const core = parenMatch[2];
      const trail = parenMatch[3];
      const coreBare = core.replace(/[.,;:!?]+$/, '');
      if (PRESERVED_ACRONYMS.has(coreBare.toUpperCase())) {
        return lead + core.toUpperCase() + trail;
      }
      const formattedCore =
        !shouldTransformCase && /[A-ZÀ-Ÿ]/.test(core[0]) && /[a-zà-ÿ]/.test(core.slice(1))
          ? core
          : core.charAt(0).toUpperCase() + core.slice(1).toLowerCase();
      return lead + formattedCore + trail;
    }

    const upper = word.toUpperCase().replace(/[.,;:!?]+$/, '');
    if (PRESERVED_ACRONYMS.has(upper)) {
      return word.toUpperCase();
    }

    const lower = word.toLowerCase();
    if (idx > 0 && LOWER_PARTICLES.has(lower)) {
      return lower;
    }

    if (!shouldTransformCase && /[A-ZÀ-Ÿ]/.test(word[0]) && /[a-zà-ÿ]/.test(word.slice(1))) {
      return word;
    }
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  });

  return applyFrenchAccentsAndTypos(mapped.join(' '));
}

export function isPlusCode(text: string): boolean {
  const s = text.trim();
  return /^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}(?:\b|,|\s|$)/i.test(s);
}

function invertTrailingStreetNumber(text: string): string {
  return text.replace(
    /^((?:rue|av\.?|avenue|bd\.?|boulevard|all\.?|all[ée]e|esplanade|imp\.?|impasse|pl\.?|place|ch\.?|chemin|rte\.?|route|cours|quai|passage|voie|mail|square)\s+[^,]{2,}?)\s+(\d{1,4}[a-z]?)(?=$|,|\s+\d{5}\b)/i,
    (match, street: string, num: string) => {
      const numVal = Number.parseInt(num, 10);
      if (
        numVal >= 1800 &&
        numVal <= 2100 &&
        /\b(?:janvier|f[eé]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[eé]cembre|nov\.?|sept\.?|oct\.?|d[eé]c\.?)\b/i.test(
          street
        )
      ) {
        return match;
      }
      if (/\b(?:rn|rd|n|d|a|lot|b[aâ]t\.?|zone|phase|tranche|secteur)$/i.test(street.trim())) {
        return match;
      }
      return `${num} ${street}`;
    }
  );
}

export function cleanStationAddress(
  rawAddress: string | null | undefined,
  city?: string | null
): string {
  if (!rawAddress) return '';
  let s = fixMojibake(rawAddress).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s || /^[-–—.]+$/.test(s) || /^(?:n\/?a|null|inconnu|aucune?)$/i.test(s)) {
    return '';
  }

  // Reject Plus Codes used in place of an address (e.g. "46PJ+XR Pacé")
  if (isPlusCode(s)) {
    return '';
  }

  // Add missing space before opening parenthesis glued to a letter (e.g. "Newton(ZA")
  s = s.replace(/([A-Za-zÀ-ÿ])\(/g, '$1 (');

  // Strip corrupted glued postal+city noise like "69Bordeaux 5" or "69bordeaux"
  s = s
    .replace(
      /\b(?:0[1-9]|[1-8]\d|9[0-5])(?!(?:bis|ter|quater|[eè]me|i[eè]me)\b)[A-Za-zÀ-ÿ]{4,}(?:\s+\d\b)?/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();

  // Clean orphan spaces/commas like "Route de Saint Brieuc, , , Pacé" or "All. Morvan Lebesque , 8 , Rennes"
  s = s
    .replace(/\s*,\s*/g, ', ')
    .replace(/(?:,\s*){2,}/g, ', ')
    .replace(/^,\s*|\s*,$/g, '')
    .trim();

  // Fix comma-separated inverted street number: "Rue de Saint-Brieuc, 31, Saint-Gilles" -> "31 Rue de Saint-Brieuc, Saint-Gilles"
  s = s.replace(
    /^((?:rue|av\.?|avenue|bd\.?|boulevard|all\.?|all[ée]e|esplanade|imp\.?|impasse|pl\.?|place|ch\.?|chemin|rte\.?|route|cours|quai|passage|voie|mail|square)\s+[^,]{2,}),\s*(\d{1,4}(?:\s?(?:bis|ter|[a-z]))?)(?=$|,)/i,
    '$2 $1'
  );

  // Fix trailing space-separated street number: "Rue du Temple 140", "Rue Pasteur 34, 69300 Caluire", "Rue Newton (ZA Ecoparc) 8"
  s = invertTrailingStreetNumber(s);

  // Deduplicate consecutive identical 5-digit postal codes ("35131 35131" -> "35131")
  s = s.replace(/\b(\d{5})\s+\1\b/g, '$1');

  // Strip parasite commas after leading street number ("85, Rue Jules Vallès") and 5-digit postal code ("35132, Vezin-le-Coquet")
  s = s.replace(/^(\d{1,4}(?:\s?(?:bis|ter|[a-z]))?),\s+(?=[A-Za-zÀ-ÿ])/i, '$1 ');
  s = s.replace(/\b(\d{5}),\s+(?=[A-Za-zÀ-ÿ])/g, '$1 ');

  // Strip spurious 4-5 digit prefix before non-street POI names (e.g. "5588 Centre de Contrôle Technique")
  s = s.replace(
    /^\d{4,5}\s+(?=(?:centre|parking|station|aire|garage|h[oô]tel|magasin|supermarch[eé]|hypermarch[eé])\b)/i,
    ''
  );

  // Restore missing leading 0 on 4-digit postal code before a commune name (Ain 01390/01330, etc., including trailing "(01)"), never before Rue/Avenue/etc. or years
  s = s.replace(
    /(^|,\s*|\s-\s*|\s)([1-9]\d{3})(\s+(?!(?:Rue|Av\.?|Avenue|Bd\.?|Boulevard|All\.?|All[ée]e|Esplanade|Imp\.?|Impasse|Pl\.?|Place|Ch\.?|Chemin|Rte\.?|Route|Cours|Quai|Passage|Voie|Mail|Square|Zone|ZAC|Parc|Parking|Centre|Lieu|Rond|Carrefour|Espace|B[aâ]timent|Immeuble|Bis|Ter|France|Cedex)\b)[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’\-]+(?:\s+(?:sur|en|de|du|des|la|le|les|l['’]|d['’]|[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’\-]+)){0,4})(?=$|,|\s*\(\d{2,3}\))/gi,
    (match, sep: string, digits: string, after: string) => {
      if (sep === ' ' && /^(?:18|19|20)\d{2}$/.test(digits)) {
        return match;
      }
      return `${sep}0${digits}${after}`;
    }
  );

  // Strip leading "0 " or trailing " 0" placeholders
  s = s.replace(/^0+\s+(?=[A-Za-zÀ-ÿ])/, '').replace(/\s+0(?=$|,|\s+\d{5}\b)/g, '').trim();

  // Fix duplicate leading street numbers like "10 9 Rue de la Viabert" -> "9 Rue de la Viabert"
  s = s.replace(
    /^\d{1,4}\s+(\d{1,4}\s+(?:bis\s+|ter\s+)?(?:rue|av\.?|avenue|bd\.?|boulevard|all[ée]e|imp\.?|impasse|pl\.?|place|ch\.?|chemin|rte\.?|route|cours|quai|passage|voie|mail|square)\b)/i,
    '$1'
  );

  // Strip spurious 5-digit prefix jammed directly before a street type when > 9999 (e.g. "23535 Av. du Chater" -> "Av. du Chater")
  s = s.replace(
    /^(\d{5})\s+(?=(?:av\.?|avenue|rue|bd\.?|boulevard|rte\.?|route|pl\.?|place)\b)/i,
    (_m, numStr: string) => {
      const n = Number.parseInt(numStr, 10);
      return n >= 10000 ? '' : `${numStr} `;
    }
  );

  s = s.replace(/^,\s*|\s*,$/g, '').replace(/(?:,\s*){2,}/g, ', ').replace(/\s+/g, ' ').trim();
  if (!s || /^[-–—.\d\s]+$/.test(s)) return '';

  s = toFrenchTitleCase(s);

  // If city is known and address ends with "0" or equals city, return formatted city
  if (city && s.toLowerCase() === city.trim().toLowerCase()) {
    return toFrenchTitleCase(city);
  }
  return s;
}

export function normalizeAddressKey(address: string, city: string): string {
  const withoutPoiPrefix = address.replace(/^[^,]+,\s*(?=\d{1,4}\s+)/, '');
  const combined = (withoutPoiPrefix || address || city || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b\d{5}\b/g, ' ')
    .replace(/\bav\.?\b/g, 'avenue')
    .replace(/\bbd\.?\b/g, 'boulevard')
    .replace(/\brte\.?\b/g, 'route')
    .replace(/\bpl\.?\b/g, 'place')
    .replace(/\bch\.?\b/g, 'chemin')
    .replace(/\bst\b/g, 'saint')
    .replace(/\bste\b/g, 'sainte')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return combined;
}

export function extractStreetKey(address: string): string {
  if (!address) return '';
  const beforePostalOrComma = address.split(',')[0].replace(/\s+\b\d{5}\b.*$/, '').trim();
  return normalizeAddressKey(beforePostalOrComma, '');
}

export function normalizeNameKey(name: string): string {
  if (!name) return '';
  return applyFrenchAccentsAndTypos(fixMojibake(name))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(?:st)\b/g, 'saint')
    .replace(/\b(?:ste)\b/g, 'sainte')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isTestStationRecord(rec: {
  nom_station?: string | null;
  nom_enseigne?: string | null;
  nom_operateur?: string | null;
  id_station_itinerance?: string | null;
}): boolean {
  const fields = [
    rec.nom_station,
    rec.nom_enseigne,
    rec.nom_operateur,
    rec.id_station_itinerance,
  ];
  return fields.some((f) => {
    if (!f) return false;
    const s = f.trim();
    return /\[test\]|\btest[\s_-]*(?:station|apricom|borne|lab|dev|irve)?\b|\bspare\d*\b|^demo\b/i.test(
      s
    );
  });
}

export function isRawTechnicalName(name: string): boolean {
  const s = name.trim();
  if (!s) return true;
  // UUID anywhere in name (e.g. "E-Flux - 3a7b4b06-1234-..." or "Qwello France SAS/9369552f-...")
  if (/[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s)) return true;
  // Trailing truncated hex UUID or opaque hex token (e.g. "E-Flux - 3a7b4b06")
  if (/\b[0-9a-f]{8,}\b/i.test(s) && /\d/.test(s) && /[a-f]/i.test(s)) return true;
  // Bare OCPI roaming party prefix e.g. "FR*Y55", "FR*FZD", "FR*BHM", "FR*WII", "LY*"
  if (/^[A-Z]{2}\*[A-Z0-9_-]*$/i.test(s)) return true;
  // Short internal zone/site codes e.g. "Chm01", "Sdm01", "Ven05", "Brn01", "Sigerly-Chp02"
  if (/^[A-Za-z]{2,4}\d{2,4}$/.test(s)) return true;
  if (/^[A-Za-z]+[-_\s][A-Za-z]{2,4}\d{2,4}$/.test(s)) return true;
  // Mixed-case opaque hash token e.g. "JOzahcOX" (multiple camel/random case switches, single token)
  if (
    !/\s/.test(s) &&
    /^[A-Za-z0-9]{6,14}$/.test(s) &&
    (s.match(/[a-z][A-Z]|[A-Z][a-z]/g)?.length ?? 0) >= 2 &&
    !/^(?:PowerDot|DriveCo|FreshMile|BioCbon|Carrefour|Intermarche|FastNed|SuperU|QuickCharge|Speedy)$/i.test(
      s
    )
  ) {
    return true;
  }
  // Generic non-descriptive labels used instead of station name
  if (
    /^(?:voirie\s+publique|qwello(?:\s+(?:france|gmbh|sas)){0,2}|borne\s+publique|station\s+de\s+recharge)$/i.test(
      s
    )
  ) {
    return true;
  }
  // Slash-separated technical code (e.g. "Freshmile France/MCNYGZ", "Zunder/304328", "FR*Y55/210957...")
  if (/^[^/]+\/[A-Z0-9*_-]{4,}$/i.test(s)) return true;
  // Lidl EVCP hardware IDs (LFR1953EVCP02)
  if (/^LFR\d+EVCP\d+$/i.test(s)) return true;
  // Roaming-style raw EVSE ID (FR*Y55*... or FRXXX...)
  if (/^[A-Z]{2}\*?[A-Z0-9]{2,4}[*/_-][A-Z0-9]{4,}$/i.test(s)) return true;
  // Single opaque token with digits & uppercase >= 6 chars (no spaces)
  if (!/\s/.test(s) && /^[A-Z0-9_-]{6,}$/.test(s) && /\d/.test(s)) return true;
  // Bare "69200 Vénissieux" / postal code + city used as station name
  if (/^\d{5}\s+[^,]+$/.test(s)) return true;
  return false;
}

export function formatReadableStationName(
  rawName: string | null | undefined,
  brand: string,
  cleanedAddress: string,
  city: string
): string {
  const cleanBrand = stripRoamingOperatorSuffix(fixMojibake(brand)) || 'Borne';
  let s = fixMojibake(rawName || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

  // Strip internal prefix/suffix codes like "350112_RENNES MELESSE DSEM", "LY616 - 8 Avenue...", "Vil10 - Centre", "FRC03 -...", "Sixense Lyon-C1", "Fr-Denis-Materiaux-..."
  s = s
    .replace(/^50five[-_\s]*S\s+FR[-_\s]*(?:\d{5}\s+)?/i, '50five — ')
    .replace(/^FR[-_\s]+(?=\d{5}\b|[A-Za-zÀ-ÿ])/i, '')
    .replace(/^[A-Z]{2}\*[A-Z0-9_-]*\s*[-–]?\s*/i, '')
    .replace(/^\d{4,}[\s_-]+/, '')
    .replace(/^(?:[A-Za-z]+[-_])?[A-Za-z]{2,4}\d{2,4}\s*[-–]\s*/, '')
    .replace(/[-_][A-Z]\d{1,2}$/, '')
    .replace(/\s+DSEM$/i, '')
    .trim();

  // Convert hyphenated slugs without spaces into space-separated words (e.g. "Denis-Matériaux-Mordelles")
  const hyphenCount = s.match(/-/g)?.length ?? 0;
  if (
    s &&
    !/\s/.test(s) &&
    (hyphenCount >= 3 ||
      (hyphenCount === 2 &&
        !/^(?:Saint|Sainte)-/i.test(s) &&
        !/(?:^|-)(?:sur|en|sous|de|du|des|le|la|les|l['’]|d['’]|au|aux|l[eè]s)(?:-|$)/i.test(s)))
  ) {
    s = s.replace(/-/g, ' ');
  }

  s = invertTrailingStreetNumber(s);

  const isBareGenericWord = /^(?:centre|nord|sud|est|ouest|parking)$/i.test(s);

  if (!s || isBareGenericWord || isRawTechnicalName(s)) {
    const cleanCity = toFrenchTitleCase(fixMojibake(city));
    const streetOnly = cleanedAddress
      ? cleanedAddress.replace(/,?\s*\b\d{5}\b.*$/, '').trim()
      : '';
    if (isBareGenericWord && cleanCity) {
      return `${cleanBrand} — ${toFrenchTitleCase(s)}, ${cleanCity}`;
    }
    if (streetOnly && cleanCity && !streetOnly.toLowerCase().includes(cleanCity.toLowerCase())) {
      return `${cleanBrand} — ${streetOnly}, ${cleanCity}`;
    }
    if (streetOnly) {
      return `${cleanBrand} — ${streetOnly}`;
    }
    if (cleanCity) {
      return `${cleanBrand} — ${cleanCity}`;
    }
    return `Borne ${cleanBrand}`;
  }

  return toFrenchTitleCase(s);
}

export function formatHoraires(raw: string | null | undefined): string {
  if (!raw || !raw.trim()) return '24/7';
  const s = fixMojibake(raw).replace(/\s+/g, ' ').replace(/:\s+/g, ':').trim();
  if (/24\s*\/\s*7|24h\s*\/\s*24|00:00(?::00)?\s*[-–]\s*(?:24:00|23:59)|(?:7|Mo-Su)\s*:?\s*00:00(?::00)?\s*[-–]\s*00:0[01]/i.test(s)) {
    return '24/7';
  }
  return s.replace(/(\d{2}:\d{2}):00/g, '$1').replace(/\s*-\s*/g, '–');
}

export function formatEur(amount: number, decimals = 2): string {
  const rounded = decimals === 2 ? round2(amount) : amount;
  return `${rounded.toLocaleString('fr-FR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}\u00A0€`;
}

export function formatDuration(minutes: number): string {
  const totalMin = Math.max(1, Math.round(minutes));
  if (totalMin < 60) {
    return `${totalMin}\u00A0min`;
  }
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}\u00A0h\u00A0${String(m).padStart(2, '0')}`;
}

export function formatCount(count: number, singular: string, plural: string): string {
  return `${count}\u00A0${count > 1 ? plural : singular}`;
}

export function formatFrenchNumber(
  value: number,
  maxDecimals = 1,
  minDecimals = 0
): string {
  return value.toLocaleString('fr-FR', {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  });
}
