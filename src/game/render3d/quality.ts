import type { Quality } from '../../shared/storage';

export type Quality3D = Exclude<Quality, '2d'>;

export interface QualityProfile {
  dpr: [number, number];
  shadowMap: number; // 0 = no shadow map
  contactShadows: boolean; // drei ContactShadows (soft, short-range)
  particlesPerBatch: number;
  antialias: boolean;
  /** Full-screen ink-outline + paper-grain post pass (High only). */
  inkPost: boolean;
  /** Floating dust / snow motes in the window light. */
  motes: number;
  /** Little parcels riding the decorative belt around the tray. */
  beltParcels: number;
  /** Shelf / container instances in the back layer. */
  shelfDetail: number;
}

/** TECH_ARCHITECTURE §7 table (+ v2.3 stage). Medium is the phone default; DPR ≤ 1.5 there. */
export const QUALITY: Record<Quality3D, QualityProfile> = {
  low: { dpr: [1, 1], shadowMap: 0, contactShadows: false, particlesPerBatch: 12, antialias: false, inkPost: false, motes: 0, beltParcels: 3, shelfDetail: 0.5 },
  medium: { dpr: [1, 1.5], shadowMap: 0, contactShadows: true, particlesPerBatch: 32, antialias: true, inkPost: false, motes: 24, beltParcels: 6, shelfDetail: 0.8 },
  high: { dpr: [1, 2], shadowMap: 2048, contactShadows: false, particlesPerBatch: 64, antialias: true, inkPost: true, motes: 48, beltParcels: 8, shelfDetail: 1 },
};
