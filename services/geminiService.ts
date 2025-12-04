import { GoogleGenAI, Type } from "@google/genai";
import { DetailedAnalysis, LocationData } from "../types";

// Lazy initialization to prevent top-level 'process is not defined' crashes in some environments
let aiClient: GoogleGenAI | null = null;

const getAiClient = (): GoogleGenAI => {
  if (!aiClient) {
    // We assume process.env.API_KEY is available as per instruction.
    // However, we access it lazily to avoid module evaluation errors.
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      console.error("API_KEY is missing in process.env");
      throw new Error("API configuration missing. Please check your settings.");
    }
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
};

// Helper to encode image file to base64
export const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = (error) => reject(error);
  });
};

// Returns the full data URL for display
export const fileToDataURL = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
    });
  };

interface FullAnalysisResult {
  analysis: DetailedAnalysis;
  copy: string;
  tags: string[];
  imagePrompts: string[];
}

export const generateCreativeContent = async (
  imageBase64: string,
  location: LocationData | null,
  timestamp: Date,
  count: number
): Promise<FullAnalysisResult> => {
  
  const ai = getAiClient();
  const timeStr = timestamp.toLocaleString('zh-CN');
  const locStr = location ? `Lat: ${location.latitude}, Lng: ${location.longitude}` : "未知坐标";

  // We explicitly ask for specific shots to ensure variety while maintaining narrative consistency
  const prompt = `
    Context: Current Real Time (${timeStr}), Current Real Location (${locStr}).
    
    Task: Analyze the uploaded image deeply. 
    1. Extract visual data (Time, Location, Weather, Character/Activity, Emotion).
    2. Write a poetic Chinese copy (文案).
    3. **Generate ${count} distinct image generation prompts** to create a consistent set of artistic photos based on this original image.
    
    **Crucial Rule for Image Prompts**:
    - The goal is to generate variations OF THE SAME SCENE/PERSON.
    - Treat the uploaded image as the "Master Shot".
    - Create a "Physical ID" description (e.g., "A young woman with bob hair wearing a red knit sweater").
    - Generate ${count} different "Camera Shots" using that Physical ID.
    - Examples of shots: 
       - Shot 1: Close-up on emotion/face.
       - Shot 2: Medium shot interacting with an object in the scene.
       - Shot 3: Wide cinematic shot showing the environment.
       - Shot 4: Artistic angle (e.g., from behind, reflection, or low angle).
    - Each prompt must be in English and start with "Generate a photorealistic image based on the input image..."
    
    Return as JSON.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: "image/jpeg", 
              data: imageBase64
            }
          },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            visualTime: { type: Type.STRING, description: "Time of day inferred from image" },
            visualLocation: { type: Type.STRING, description: "Setting inferred from image" },
            weather: { type: Type.STRING, description: "Weather inferred from image" },
            characterState: { type: Type.STRING, description: "Description of person, action, and clothing" },
            emotion: { type: Type.STRING, description: "Mood or emotion" },
            copy: { type: Type.STRING, description: "Poetic Chinese copy" },
            tags: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Tags" },
            imagePrompts: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING }, 
              description: `Exactly ${count} distinct prompts for image generation` 
            }
          },
          required: ["visualTime", "visualLocation", "weather", "characterState", "emotion", "copy", "tags", "imagePrompts"]
        }
      }
    });

    const raw = JSON.parse(response.text || "{}");
    
    return {
      analysis: {
        visualTime: raw.visualTime,
        visualLocation: raw.visualLocation,
        weather: raw.weather,
        characterState: raw.characterState,
        emotion: raw.emotion
      },
      copy: raw.copy,
      tags: raw.tags,
      imagePrompts: raw.imagePrompts || []
    };

  } catch (error) {
    console.error("Error analyzing scene:", error);
    throw new Error("无法深入分析场景，请重试。");
  }
};

const generateSingleImageWithReference = async (originalBase64: string, prompt: string): Promise<string> => {
  try {
    const ai = getAiClient();
    
    // We pass the ORIGINAL image + the Text Prompt.
    // This tells Gemini to "Edit/Vary" the provided image based on the text.
    // This preserves identity and scene details much better than text-only generation.
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image", // or gemini-2.5-flash if that model supports multimodal output better in specific regions, but usually flash-image is preferred for explicit image tasks
      contents: {
        parts: [
          {
             inlineData: {
               mimeType: "image/jpeg",
               data: originalBase64
             }
          },
          { text: prompt + " Maintain high fidelity to the subject's appearance in the reference image. Photorealistic, 8k, cinematic lighting." }
        ]
      },
      // Note: responseMimeType is not supported for image models usually, we parse the response parts
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData && part.inlineData.data) {
        return part.inlineData.data;
      }
    }
    throw new Error("No image generated.");
  } catch (error) {
    console.error("Error generating single image:", error);
    throw error;
  }
};

export const generateArtisticImages = async (originalBase64: string, prompts: string[]): Promise<string[]> => {
  
  if (!prompts || prompts.length === 0) {
     throw new Error("No prompts generated for image creation.");
  }

  // Generate requests in parallel
  // We use the original image as the "Anchor" for every generation to ensure consistency.
  const promises = prompts.map(prompt => 
    generateSingleImageWithReference(originalBase64, prompt).catch(e => {
      console.warn("Image generation failed for one prompt:", e);
      return null;
    })
  );

  const results = await Promise.all(promises);
  const successfulImages = results.filter((img): img is string => img !== null);
  
  if (successfulImages.length === 0) {
    throw new Error("无法生成图片，请稍后再试。");
  }
  
  return successfulImages;
};