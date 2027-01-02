import type { Role } from '../users/user.entity.js';
import type { SaveFaresDto } from '../fares/fares.dto.js';
import type { AddCoachDto, AddTrainDto } from '../trains/trains.dto.js';

// SAMPLE DATA. The times, distances, coaches and fares only look realistic.
// This is not an official timetable or price list.

export const STATIONS = {
  DHAKA: ['Dhaka', 'ঢাকা'],
  BIMAN_BANDAR: ['Biman Bandar', 'বিমান বন্দর'],
  NARSINGDI: ['Narsingdi', 'নরসিংদী'],
  BHAIRAB_BAZAR: ['Bhairab Bazar', 'ভৈরব বাজার'],
  BRAHMANBARIA: ['Brahmanbaria', 'ব্রাহ্মণবাড়িয়া'],
  AKHAURA: ['Akhaura', 'আখাউড়া'],
  CUMILLA: ['Cumilla', 'কুমিল্লা'],
  LAKSAM: ['Laksam', 'লাকসাম'],
  GUNABATI: ['Gunabati', 'গুণবতী'],
  FENI: ['Feni', 'ফেনী'],
  CHATTOGRAM: ['Chattogram', 'চট্টগ্রাম'],
} as const;

/** Station, arrival minute, departure minute, chargeable km. */
type SampleStop = readonly [keyof typeof STATIONS, number, number, number];

interface SampleTrain extends Omit<AddTrainDto, 'routeId'> {
  routeName: string;
  stops: readonly SampleStop[];
}

const COACHES: AddCoachDto[] = [
  { code: 'KA', seatClass: 'shovan_chair', seatCount: 60 },
  { code: 'KHA', seatClass: 'shovan_chair', seatCount: 60 },
  { code: 'GA', seatClass: 'snigdha', seatCount: 50 },
  { code: 'GHA', seatClass: 'ac_seat', seatCount: 30 },
];

export const TRAINS: SampleTrain[] = [
  {
    number: 704,
    nameEn: 'Mahanagar Provati',
    nameBn: 'মহানগর প্রভাতী',
    departureTime: '07:45',
    weeklyOffDay: null,
    zone: 'east',
    coaches: COACHES,
    routeName: 'Dhaka to Chattogram, day (sample)',
    stops: [
      ['DHAKA', 0, 0, 0],
      ['BIMAN_BANDAR', 22, 27, 19],
      ['NARSINGDI', 63, 65, 57],
      ['BHAIRAB_BAZAR', 88, 91, 88],
      ['BRAHMANBARIA', 112, 115, 109],
      ['AKHAURA', 138, 141, 126],
      ['CUMILLA', 185, 187, 191],
      ['LAKSAM', 210, 212, 215],
      ['GUNABATI', 233, 235, 238],
      ['FENI', 252, 254, 255],
      ['CHATTOGRAM', 345, 345, 346],
    ],
  },
  {
    number: 742,
    nameEn: 'Turna',
    nameBn: 'তূর্ণা',
    departureTime: '23:15',
    weeklyOffDay: null,
    zone: 'east',
    coaches: COACHES,
    routeName: 'Dhaka to Chattogram, night (sample)',
    stops: [
      ['DHAKA', 0, 0, 0],
      ['BIMAN_BANDAR', 23, 28, 19],
      ['BHAIRAB_BAZAR', 95, 98, 88],
      ['BRAHMANBARIA', 119, 122, 109],
      ['AKHAURA', 145, 148, 126],
      ['CUMILLA', 195, 197, 191],
      ['LAKSAM', 221, 223, 215],
      ['FENI', 265, 267, 255],
      ['CHATTOGRAM', 360, 360, 346],
    ],
  },
];

export const FARES: SaveFaresDto['fares'] = [
  { seatClass: 'shovan_chair', fullFarePaisa: 40_500 },
  { seatClass: 'snigdha', fullFarePaisa: 77_700 },
  { seatClass: 'ac_seat', fullFarePaisa: 93_200 },
];

/** Public, so these accounts are never created in production. */
export const SAMPLE_PASSWORD = 'local_dev_only';

export const USERS: { name: string; email: string; role: Role }[] = [
  {
    name: 'Sample Passenger',
    email: 'passenger@example.com',
    role: 'passenger',
  },
  { name: 'Sample Admin', email: 'admin@example.com', role: 'admin' },
  { name: 'Sample Checker', email: 'checker@example.com', role: 'checker' },
];
