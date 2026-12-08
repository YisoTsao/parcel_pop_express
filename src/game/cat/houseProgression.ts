export const ROOM_NAMES = { living: '客廳', bedroom: '臥室', playroom: '遊戲室', garden: '庭院' } as const;
export type RoomId = keyof typeof ROOM_NAMES;
export interface HouseUpgradeDefinition {
  name: string;
  deliveries: number;
  price: number;
  capacity: number;
  livingWidth: number;
  rooms: RoomId[];
  released: boolean;
}
export const HOUSE_STAGES: HouseUpgradeDefinition[] = [
  { name: '森林郵差的小窩', deliveries: 0, price: 0, capacity: 64, livingWidth: 8, rooms: ['living'], released: true },
  { name: '溫馨森林小屋', deliveries: 3, price: 160, capacity: 72, livingWidth: 10, rooms: ['living'], released: true },
  { name: '森林雙室住宅', deliveries: 7, price: 320, capacity: 72, livingWidth: 10, rooms: ['living', 'bedroom'], released: true },
  { name: '郵務員的夢想之家', deliveries: 0, price: 0, capacity: 72, livingWidth: 10, rooms: ['living','bedroom','playroom'], released: false },
  { name: '森林花園別墅', deliveries: 0, price: 0, capacity: 72, livingWidth: 10, rooms: ['living','bedroom','playroom','garden'], released: false },
  { name: '森林郵務生活圈', deliveries: 0, price: 0, capacity: 72, livingWidth: 10, rooms: ['living','bedroom','playroom','garden'], released: false },
];
export const stageOf = (level: number) => HOUSE_STAGES[level - 1]!;
export const roomWidth = (level: number, room: RoomId) => room === 'living' ? stageOf(level).livingWidth : 8;
