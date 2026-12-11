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
]);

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
    .replace(/\bSaint[\s-]+Gregoire\b/gi, 'Saint-Grégoire')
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

export function cleanStationAddress(
  rawAddress: string | null | undefined,
  city?: string | null
): string {
  if (!rawAddress) return '';
  let s = fixMojibake(rawAddress).replace(/\s+/g, ' ').trim();
  if (!s || /^[-–—.]+$/.test(s) || /^(?:n\/?a|null|inconnu|aucune?)$/i.test(s)) {
    return '';
  }

  // Reject Plus Codes used in place of an address (e.g. "46PJ+XR Pacé")
  if (isPlusCode(s)) {
    return '';
  }

  // Strip corrupted glued postal+city noise like "69Bordeaux 5"
  s = s.replace(/\b\d{2}[A-Za-zÀ-ÿ]{3,}\s+\d\b/g, ' ').replace(/\s+/g, ' ').trim();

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

  s = s.replace(/^,\s*|\s*,$/g, '').replace(/\s+/g, ' ').trim();
  if (!s || /^[-–—.\d\s]+$/.test(s)) return '';

  s = toFrenchTitleCase(s);

  // If city is known and address ends with "0" or lacks city after comma, leave clean street
  if (city && s.toLowerCase() === city.trim().toLowerCase()) {
    return toFrenchTitleCase(city);
  }
  return s;
}

export function normalizeAddressKey(address: string, city: string): string {
  const combined = (address || city || '')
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
  let s = fixMojibake(rawName || '').replace(/\s+/g, ' ').trim();

  // Strip internal prefix codes like "350112_RENNES MELESSE DSEM" or "LY616 - 8 Avenue..."
  s = s
    .replace(/^\d{4,}[_-]+/, '')
    .replace(/^[A-Z]{2}\d{2,4}\s*[-–]\s*/, '')
    .replace(/\s+DSEM$/i, '')
    .trim();

  if (!s || isRawTechnicalName(s)) {
    const cleanCity = toFrenchTitleCase(fixMojibake(city));
    const streetOnly = cleanedAddress
      ? cleanedAddress.replace(/,?\s*\b\d{5}\b.*$/, '').trim()
      : '';
    if (streetOnly && cleanCity && !streetOnly.toLowerCase().includes(cleanCity.toLowerCase())) {
      return `${brand} — ${streetOnly}, ${cleanCity}`;
    }
    if (streetOnly) {
      return `${brand} — ${streetOnly}`;
    }
    if (cleanCity) {
      return `${brand} — ${cleanCity}`;
    }
    return brand;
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
