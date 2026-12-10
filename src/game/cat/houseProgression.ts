import { localizeFields, localizeRecord } from '../../shared/i18n';
export const ROOM_NAMES = localizeRecord({ living: '客廳', bedroom: '臥室', playroom: '遊戲室', garden: '庭院' });
export type RoomId = keyof typeof ROOM_NAMES;
export interface HouseUpgradeDefinition {
  name: string;
  /** D86: map milestone — this campaign level must be delivered before the stage can be ordered. */
  milestone: number;
  price: number;
  /** D83: postage stamps spent on this stage. */
  stamps: number;
  /** D83: amount of each of the four materials (rush stamps cover shortfalls). */
  materials: number;
  /** D86: wins needed after ordering before the builders finish (no real-time timers). */
  buildDeliveries: number;
  capacity: number;
  livingWidth: number;
  rooms: RoomId[];
  released: boolean;
}
export const HOUSE_STAGES: HouseUpgradeDefinition[] = [
  { name: '森林郵差的小窩', milestone: 0, price: 0, stamps: 0, materials: 0, buildDeliveries: 0, capacity: 64, livingWidth: 8, rooms: ['living'], released: true },
  { name: '溫馨森林小屋', milestone: 10, price: 160, stamps: 6, materials: 6, buildDeliveries: 2, capacity: 72, livingWidth: 10, rooms: ['living'], released: true },
  { name: '森林雙室住宅', milestone: 25, price: 320, stamps: 15, materials: 14, buildDeliveries: 3, capacity: 80, livingWidth: 10, rooms: ['living', 'bedroom'], released: true },
  { name: '郵務員的夢想之家', milestone: 50, price: 520, stamps: 30, materials: 24, buildDeliveries: 4, capacity: 88, livingWidth: 10, rooms: ['living','bedroom','playroom'], released: true },
  { name: '森林花園別墅', milestone: 75, price: 800, stamps: 50, materials: 36, buildDeliveries: 5, capacity: 96, livingWidth: 10, rooms: ['living','bedroom','playroom','garden'], released: true },
  { name: '森林郵務生活圈', milestone: 100, price: 1200, stamps: 80, materials: 50, buildDeliveries: 6, capacity: 104, livingWidth: 10, rooms: ['living','bedroom','playroom','garden'], released: true },
];
for (const stage of HOUSE_STAGES) localizeFields(stage, ['name']);
export const stageOf = (level: number) => HOUSE_STAGES[level - 1]!;
export const roomWidth = (level: number, room: RoomId) => room === 'living' ? stageOf(level).livingWidth : 8;
