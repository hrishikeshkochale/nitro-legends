// Visual style per track theme.
import { ThemeId } from '../../../shared/tracks/defs';

export interface ThemeStyle {
  skyTop: string;
  skyHorizon: string;
  skyBottom: string;
  sunColor: string;
  sunIntensity: number;
  sunElevation: number; // rad
  sunAzimuth: number; // rad
  sunGlow: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fog: string;
  fogDensity: number;
  exposure: number;
  asphalt: string;
  roadRoughness: number;
  roadMetalness: number;
  roadEnv: number;
  edgeLine: string;
  centerLine: string;
  shoulder: string;
  ground: string;
  barrier: 'concrete' | 'guardrail';
  barrierColor: string;
  barrierStripe: string | null;
  stripeGlow: number;
  accent: string;
  night: boolean;
  stars: boolean;
  envPanels: { color: string; intensity: number }[];
}

export const THEMES: Record<ThemeId, ThemeStyle> = {
  proving: {
    skyTop: '#2f6fd1', skyHorizon: '#b9d6f2', skyBottom: '#8fa7b8', sunColor: '#fff4e0', sunIntensity: 3.2,
    sunElevation: 0.75, sunAzimuth: 0.9, sunGlow: 0.6, hemiSky: '#bcd8ff', hemiGround: '#4d5a3a', hemiIntensity: 1.1,
    fog: '#b9cde0', fogDensity: 0.0009, exposure: 1.0, asphalt: '#3a3d42', roadRoughness: 0.8, roadMetalness: 0.0, roadEnv: 0.4,
    edgeLine: '#f4f4f4', centerLine: '#f4f4f4', shoulder: '#575a5e', ground: '#4f7a3a', barrier: 'concrete', barrierColor: '#c8c8c4',
    barrierStripe: '#e03030', stripeGlow: 0, accent: '#ffb300', night: false, stars: false,
    envPanels: [{ color: '#ffffff', intensity: 2 }],
  },
  night: {
    skyTop: '#05060f', skyHorizon: '#1d1236', skyBottom: '#0a0a12', sunColor: '#8fa2ff', sunIntensity: 0.35,
    sunElevation: 0.9, sunAzimuth: -0.6, sunGlow: 0.0, hemiSky: '#3a3f8a', hemiGround: '#120b1a', hemiIntensity: 0.55,
    fog: '#140c26', fogDensity: 0.0024, exposure: 1.15, asphalt: '#1d1f24', roadRoughness: 0.22, roadMetalness: 0.35, roadEnv: 1.6,
    edgeLine: '#d8d8e8', centerLine: '#ffcf33', shoulder: '#26272c', ground: '#121318', barrier: 'concrete', barrierColor: '#3a3c44',
    barrierStripe: '#ff2fd6', stripeGlow: 2.2, accent: '#22e6ff', night: true, stars: true,
    envPanels: [{ color: '#ff2fd6', intensity: 6 }, { color: '#22e6ff', intensity: 6 }, { color: '#ffb347', intensity: 3 }],
  },
  sunset: {
    skyTop: '#2b3d7a', skyHorizon: '#ff8a4c', skyBottom: '#6b3d4f', sunColor: '#ffb070', sunIntensity: 3.0,
    sunElevation: 0.12, sunAzimuth: -1.9, sunGlow: 1.4, hemiSky: '#ffb38a', hemiGround: '#3c2a35', hemiIntensity: 0.9,
    fog: '#e48a6a', fogDensity: 0.0011, exposure: 1.0, asphalt: '#34353a', roadRoughness: 0.7, roadMetalness: 0.05, roadEnv: 0.6,
    edgeLine: '#f2efe6', centerLine: '#ffd24a', shoulder: '#6d6256', ground: '#8b7a55', barrier: 'guardrail', barrierColor: '#c9ccd2',
    barrierStripe: null, stripeGlow: 0, accent: '#ff7a3d', night: false, stars: false,
    envPanels: [{ color: '#ff9a5c', intensity: 3 }],
  },
  mountain: {
    skyTop: '#3e7fd6', skyHorizon: '#cfe3f5', skyBottom: '#7f8c99', sunColor: '#fff1d6', sunIntensity: 3.4,
    sunElevation: 0.6, sunAzimuth: 2.4, sunGlow: 0.5, hemiSky: '#cfe4ff', hemiGround: '#3c4a33', hemiIntensity: 1.0,
    fog: '#c3d6e8', fogDensity: 0.0014, exposure: 1.0, asphalt: '#38393d', roadRoughness: 0.85, roadMetalness: 0.0, roadEnv: 0.4,
    edgeLine: '#f4f4f4', centerLine: '#f4f4f4', shoulder: '#6e6a63', ground: '#5d6e45', barrier: 'guardrail', barrierColor: '#cfd3d8',
    barrierStripe: null, stripeGlow: 0, accent: '#7ee06a', night: false, stars: false,
    envPanels: [{ color: '#ffffff', intensity: 2 }],
  },
  drag: {
    skyTop: '#030409', skyHorizon: '#141a2c', skyBottom: '#07080c', sunColor: '#cfd8ff', sunIntensity: 1.6,
    sunElevation: 1.1, sunAzimuth: 0.3, sunGlow: 0, hemiSky: '#6d7cae', hemiGround: '#14151a', hemiIntensity: 0.6,
    fog: '#0b0e18', fogDensity: 0.0012, exposure: 1.1, asphalt: '#26282c', roadRoughness: 0.5, roadMetalness: 0.1, roadEnv: 0.9,
    edgeLine: '#ffffff', centerLine: '#f2f2f2', shoulder: '#2c2d31', ground: '#16181c', barrier: 'concrete', barrierColor: '#9aa0aa',
    barrierStripe: '#ffcc00', stripeGlow: 0.6, accent: '#ffcc00', night: true, stars: true,
    envPanels: [{ color: '#ffffff', intensity: 5 }],
  },
};
