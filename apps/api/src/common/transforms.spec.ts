import { plainToInstance } from 'class-transformer';
import { NormalizePhone } from './transforms.js';

class Sample {
  @NormalizePhone() phone: unknown;
}

describe('NormalizePhone', () => {
  it.each(['01712345678', '01712-345678', '8801712345678', '+880 1712 345678'])(
    'understands %s',
    (phone) => {
      expect(plainToInstance(Sample, { phone }).phone).toBe('+8801712345678');
    },
  );

  it.each(['12345', '', 42, null])('leaves %s for validation', (phone) => {
    expect(plainToInstance(Sample, { phone }).phone).toBe(phone);
  });
});
