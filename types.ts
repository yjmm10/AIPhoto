export interface LocationData {
  latitude: number;
  longitude: number;
  displayName?: string;
}

export interface DetailedAnalysis {
  visualTime: string;
  visualLocation: string;
  weather: string;
  characterState: string; // Activity + Environment
  emotion: string;
}

export interface GeneratedContent {
  id: string;
  timestamp: number;
  location?: LocationData;
  originalImage?: string; // Base64
  
  // Analysis details
  analysis: DetailedAnalysis;
  
  copy: string;
  generatedImages: string[]; // Base64 array
  tags: string[];
}

export interface AppState {
  history: GeneratedContent[];
  isGenerating: boolean;
  error: string | null;
}

export enum ViewMode {
  CREATE = 'CREATE',
  HISTORY = 'HISTORY',
}