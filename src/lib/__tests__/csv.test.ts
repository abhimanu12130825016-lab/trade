import { describe, expect, it } from 'vitest';
import { mapCsvRowsToDrafts, parseCsvMatrix, type CsvColumnMapping } from '../csv';

describe('CSV exit fill import', () => {
  it('imports multiple quantity-and-price exit fills', () => {
    const csv = [
      'instrument,entry_price,stop_loss,exit_price,exit_legs,quantity',
      'XAUUSD,100,90,106.67,"[{""quantity"":1,""price"":110},{""quantity"":2,""price"":105}]",3',
    ].join('\n');
    const { headers, rows } = parseCsvMatrix(csv);
    const mapping: CsvColumnMapping = {
      instrument: 'instrument',
      direction: '',
      entryPrice: 'entry_price',
      stopLoss: 'stop_loss',
      takeProfit: '',
      exitPrice: 'exit_price',
      exitLegs: 'exit_legs',
      quantity: 'quantity',
      contractMultiplier: '',
      fees: '',
      netPnl: '',
      openedAt: '',
      closedAt: '',
      setupTag: '',
      session: '',
      assetClass: '',
    };

    const [draft] = mapCsvRowsToDrafts(headers, rows, mapping);

    expect(draft.exitLegs).toEqual([
      { quantity: 1, price: 110 },
      { quantity: 2, price: 105 },
    ]);
    expect(draft.quantity).toBe(3);
  });
});
