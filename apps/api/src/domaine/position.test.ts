import { describe, expect, it } from 'vitest';
import { positionApproximative } from './position';

describe('positionApproximative', () => {
  it('arrondit à 0,01 degré, au nord comme au sud', () => {
    expect(positionApproximative({ latitude: 0.37714, longitude: 9.45331 })).toEqual({
      latitude: 0.38,
      longitude: 9.45,
    });
    expect(positionApproximative({ latitude: -0.7152, longitude: 8.7788 })).toEqual({
      latitude: -0.72,
      longitude: 8.78,
    });
  });
});
