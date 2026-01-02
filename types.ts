
export enum AppStep {
  Splash = 0,
  Bluetooth = 1,
  Monitor = 2
}

export enum MonitorView {
  Live = 'LIVE',
  TX = 'TX',
  Logs = 'LOGS',
  Logic = 'LOGIC',
  ComPort = 'COM PORT',
  Graph = 'GRAPH'
}

export interface CanMessage {
  id: string;      // Hex ID (Standard or Extended)
  data: string;    // Hex Data bytes space separated
  count: number;
  timestamp: number;
  isExtended: boolean;
}

export type CanSpeed = '125' | '250' | '500';

export interface TransmitConfig {
  id: string;
  data: string;
  period: number; // ms
}

export interface SavedTransmitMessage extends TransmitConfig {
  id_key: string;
  name: string;
}

export interface CanRule {
  id: string;
  enabled: boolean;
  triggerId: string;
  triggerData: string; // Hex fragment or empty for any
  actionId: string;
  actionData: string;
}

export interface ComButton {
  id: string;
  name: string;
  command: string;
  mode: 'text' | 'hex';
  repeatCount: number;
  repeatPeriod: number; // ms
}

export interface GraphConfig {
  id: string;
  canId: string;
  bitOffset: number;
  bitLength: number;
  minVal: number;
  maxVal: number;
  label: string;
}
