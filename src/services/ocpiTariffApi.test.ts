import { describe, expect, it } from 'vitest';
import {
  evaluateOcpiRawTariff,
  OcpiRawTariff,
  resolveActiveOcpiPrice,
} from './ocpiTariffApi';

describe('evaluateOcpiRawTariff', () => {
  const teslaSample: OcpiRawTariff = {
    id: 'tesla-1',
    party_id: 'TSL',
    currency: 'EUR',
    tax_included: 'YES',
    tariff_alt_url: 'https://www.tesla.com/support/charging/supercharger/fees',
    elements: [
      {
        restrictions: { max_duration: 300, min_duration: 0 },
        price_components: [{ type: 'CONGESTION_TIME', price: 0.0 }],
      },
      {
        restrictions: {
          start_time: '00:00:00',
          end_time: '04:00:00',
          day_of_week: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
        },
        price_components: [{ type: 'ENERGY', price: 0.22 }],
      },
      {
        restrictions: {
          start_time: '08:00:00',
          end_time: '21:00:00',
          day_of_week: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
        },
        price_components: [{ type: 'ENERGY', price: 0.53 }],
      },
      {
        restrictions: {
          start_time: '21:00:00',
          end_time: '00:00:00',
          day_of_week: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
        },
        price_components: [{ type: 'ENERGY', price: 0.22 }],
      },
      {
        price_components: [{ type: 'ENERGY', price: 0.47 }],
      },
    ],
  };

  it('selects off-peak vs peak time-of-day pricing including midnight 00:00:00 end_time', () => {
    const offPeakNight = evaluateOcpiRawTariff(teslaSample, new Date(2026, 10, 23, 2, 30));
    expect(offPeakNight?.currentPricePerKwh).toBe(0.22);
    expect(offPeakNight?.hasTimeOfDay).toBe(true);
    expect(offPeakNight?.minPricePerKwh).toBe(0.22);
    expect(offPeakNight?.maxPricePerKwh).toBe(0.53);

    const lateEvening = evaluateOcpiRawTariff(teslaSample, new Date(2026, 10, 23, 22, 15));
    expect(lateEvening?.currentPricePerKwh).toBe(0.22);

    const peakAfternoon = evaluateOcpiRawTariff(teslaSample, new Date(2026, 10, 23, 14, 0));
    expect(peakAfternoon?.currentPricePerKwh).toBe(0.53);

    // Fallback when hour falls in gap 04:00-08:00
    const gapFallback = evaluateOcpiRawTariff(teslaSample, new Date(2026, 10, 23, 6, 0));
    expect(gapFallback?.currentPricePerKwh).toBe(0.47);
  });

  it('converts HT price to TTC when tax_included is not YES and extracts FLAT fee', () => {
    const montaSample: OcpiRawTariff = {
      id: 'FRGRET16661',
      party_id: 'MON',
      currency: 'EUR',
      elements: [
        { price_components: [{ type: 'ENERGY', price: 0.42, vat: 20 }] },
        { price_components: [{ type: 'FLAT', price: 0.5, vat: 20 }] },
      ],
    };
    const res = evaluateOcpiRawTariff(montaSample, new Date(2026, 10, 23, 12, 0));
    expect(res?.currentPricePerKwh).toBe(0.504);
    expect(res?.flatFeeEur).toBe(0.6);
    expect(res?.hasTimeOfDay).toBe(false);
  });

  it('merges adjacent Tesla Cleunay slots and dynamically re-evaluates by time of day', () => {
    const cleunaySample: OcpiRawTariff = {
      id: 'ca593ff0-5979-4679-b650-ec59c00a1449',
      party_id: 'TSL',
      currency: 'EUR',
      tax_included: 'YES',
      elements: [
        {
          restrictions: {
            start_time: '00:00:00',
            end_time: '04:00:00',
            day_of_week: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
          },
          price_components: [{ type: 'ENERGY', price: 0.23 }],
        },
        {
          restrictions: {
            start_time: '04:00:00',
            end_time: '09:00:00',
            day_of_week: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
          },
          price_components: [{ type: 'ENERGY', price: 0.23 }],
        },
        {
          restrictions: {
            start_time: '09:00:00',
            end_time: '20:00:00',
            day_of_week: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
          },
          price_components: [{ type: 'ENERGY', price: 0.61 }],
        },
        {
          restrictions: {
            start_time: '20:00:00',
            end_time: '00:00:00',
            day_of_week: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
          },
          price_components: [{ type: 'ENERGY', price: 0.3 }],
        },
        {
          price_components: [{ type: 'ENERGY', price: 0.51 }],
        },
      ],
    };

    const evaluated = evaluateOcpiRawTariff(cleunaySample, new Date(2026, 11, 11, 2, 10));
    expect(evaluated).not.toBeNull();
    expect(evaluated?.timeSlots).toHaveLength(3);
    expect(evaluated?.timeSlots?.map((s) => `${s.startLabel}-${s.endLabel}:${s.pricePerKwh}`)).toEqual([
      '00h-09h:0.23',
      '09h-20h:0.61',
      '20h-00h:0.3',
    ]);
    expect(evaluated?.minPricePerKwh).toBe(0.23);
    expect(evaluated?.maxPricePerKwh).toBe(0.61);

    const night = resolveActiveOcpiPrice(evaluated!, new Date(2026, 11, 11, 2, 10));
    expect(night.pricePerKwh).toBe(0.23);
    expect(night.activeSlot?.startLabel).toBe('00h');
    expect(night.activeSlot?.endLabel).toBe('09h');
    expect(night.nextCheaperSlot).toBeNull();

    const afternoon = resolveActiveOcpiPrice(evaluated!, new Date(2026, 11, 11, 14, 0));
    expect(afternoon.pricePerKwh).toBe(0.61);
    expect(afternoon.activeSlot?.startLabel).toBe('09h');
    expect(afternoon.nextCheaperSlot?.startLabel).toBe('20h');
    expect(afternoon.nextCheaperSlot?.pricePerKwh).toBe(0.3);

    const evening = resolveActiveOcpiPrice(evaluated!, new Date(2026, 11, 11, 21, 30));
    expect(evening.pricePerKwh).toBe(0.3);
    expect(evening.nextCheaperSlot?.startLabel).toBe('00h');
    expect(evening.nextCheaperSlot?.pricePerKwh).toBe(0.23);

    // Dynamic boundary transition without re-fetching cache
    const beforeNine = resolveActiveOcpiPrice(evaluated!, new Date(2026, 11, 11, 8, 59));
    const atNine = resolveActiveOcpiPrice(evaluated!, new Date(2026, 11, 11, 9, 0));
    expect(beforeNine.pricePerKwh).toBe(0.23);
    expect(atNine.pricePerKwh).toBe(0.61);
  });

  it('rejects zero or negative OCPI ENERGY prices so unknown tariffs are never treated as free', () => {
    const zeroOcpi: OcpiRawTariff = {
      id: 'geeve-zero',
      party_id: 'GEE',
      currency: 'EUR',
      tax_included: 'YES',
      elements: [{ price_components: [{ type: 'ENERGY', price: 0 }] }],
    };
    expect(evaluateOcpiRawTariff(zeroOcpi, new Date(2026, 11, 13, 12, 0))).toBeNull();

    const negOcpi: OcpiRawTariff = {
      id: 'neg-1',
      party_id: 'NEG',
      currency: 'EUR',
      elements: [{ price_components: [{ type: 'ENERGY', price: -0.1 }] }],
    };
    expect(evaluateOcpiRawTariff(negOcpi, new Date(2026, 11, 13, 12, 0))).toBeNull();
  });
});
