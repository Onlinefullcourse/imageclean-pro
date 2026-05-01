import { GoogleGenAI } from "@google/genai";

export interface WatermarkBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextBox {
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
}

export async function detectWatermarks(base64Image: string, mimeType: string): Promise<WatermarkBox[]> {
  const ai = new GoogleGenAI({ 
    apiKey: process.env.GEMINI_API_KEY as string 
  });
  
  const prompt = `
    Analyze this image and detect any watermarks, logos, or text overlays, especially in the bottom-right corner but scan the full image.
    Return only a JSON array of objects with the following structure:
    {"x": number, "y": number, "width": number, "height": number}
    Coordinates and sizes should be normalized between 0 and 1000 (standardized coordinate system).
    If no watermarks are found, return an empty array [].
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          parts: [
            { text: prompt },
            { inlineData: { data: base64Image.split(',')[1] || base64Image, mimeType } }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json"
      }
    });

    const result = JSON.parse(response.text || "[]");
    return Array.isArray(result) ? result : [];
  } catch (error) {
    console.error("Gemini Detection Error:", error);
    return [];
  }
}

export async function detectText(base64Image: string, mimeType: string): Promise<TextBox[]> {
  const ai = new GoogleGenAI({ 
    apiKey: process.env.GEMINI_API_KEY as string 
  });
  
  const prompt = `
    Identify all prominent text regions in this image.
    Return only a JSON array of objects with the following structure:
    {"x": number, "y": number, "width": number, "height": number}
    Coordinates and sizes should be normalized between 0 and 1000.
    Focus on making sure the boxes tightly encapsulate the text for enhancement.
    If no text is found, return [].
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          parts: [
            { text: prompt },
            { inlineData: { data: base64Image.split(',')[1] || base64Image, mimeType } }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json"
      }
    });

    const result = JSON.parse(response.text || "[]");
    return Array.isArray(result) ? result : [];
  } catch (error) {
    console.error("Gemini Text Detection Error:", error);
    return [];
  }
}
