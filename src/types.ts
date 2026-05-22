export interface ButtonConfig {
  id: string;
  label: string;
  type: 'exe' | 'folder' | 'cmd';
  path: string;
  icon: string;
  color: string;
  size: 'normal' | 'large';
}

export interface ScreenInfo {
  DeviceName: string;
  Primary: boolean;
  X: number;
  Y: number;
  Width: number;
  Height: number;
}

export interface AppConfig {
  targetScreenDeviceName: string;
  autoDetectSmallScreens: boolean;
  widthThreshold: number;
  heightThreshold: number;
}
