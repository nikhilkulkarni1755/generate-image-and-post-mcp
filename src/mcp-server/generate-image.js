#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import fs from "fs";
import path from "path";
import os from "os";
import { GoogleGenAI } from "@google/genai";

class GenerateImageMCPServer {
  constructor() {
    this.server = new Server(
      {
        name: "generate-image-mcp-server",
        version: "1.0.0",
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.configDir = path.join(os.homedir(), ".twitter_cli");
    this.geminiConfigPath = path.join(this.configDir, "gemini.json");

    // Make storage directory configurable via environment variable or config
    this.imageStorageDir = this.getStorageDirectory();

    // Ensure storage directory exists
    if (!fs.existsSync(this.imageStorageDir)) {
      fs.mkdirSync(this.imageStorageDir, { recursive: true, mode: 0o755 });
    }

    this.setupHandlers();
  }

  getStorageDirectory() {
    // Priority: ENV var > config file > default
    if (process.env.TWITTER_MCP_IMAGE_DIR) {
      return process.env.TWITTER_MCP_IMAGE_DIR;
    }

    // Check if config file has a custom directory
    try {
      if (fs.existsSync(this.geminiConfigPath)) {
        const geminiConfig = JSON.parse(fs.readFileSync(this.geminiConfigPath, "utf8"));
        if (geminiConfig.image_storage_dir) {
          return geminiConfig.image_storage_dir;
        }
      }
    } catch (error) {
      // If error reading config, use default
    }

    // Default to ~/.twitter_cli/generated_images
    return path.join(this.configDir, "generated_images");
  }

  loadGeminiConfig() {
    try {
      const geminiData = fs.readFileSync(this.geminiConfigPath, "utf8");
      return JSON.parse(geminiData);
    } catch (error) {
      return null;
    }
  }

  async generateImage(prompt) {
    try {
      const geminiConfig = this.loadGeminiConfig();

      if (!geminiConfig || !geminiConfig.gemini_api_key) {
        throw new Error(
          "Gemini API key not found. Run 'npm run setup-gemini' first."
        );
      }

      const apiKey = geminiConfig.gemini_api_key;

      const ai = new GoogleGenAI({ apiKey });

      // Use Gemini 2.5 Flash Image model for image generation
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-image",
        contents: prompt,
      });

      // Extract image data from response
      const images = [];
      const textParts = [];

      if (response.candidates?.[0]?.content?.parts) {
        const parts = response.candidates[0].content.parts;

        for (const part of parts) {
          if (part.inlineData?.data) {
            // Image data is available
            const imageData = Buffer.from(part.inlineData.data, 'base64');
            const timestamp = Date.now();
            const fileName = `generated_${timestamp}.png`;
            const filePath = path.join(this.imageStorageDir, fileName);

            fs.writeFileSync(filePath, imageData);
            images.push({
              path: filePath,
              fileName: fileName,
              mimeType: part.inlineData.mimeType || "image/png",
            });

            console.error(`[DEBUG] Image saved to: ${filePath}`);
          } else if (part.text) {
            textParts.push(part.text);
          }
        }
      }

      return {
        images,
        text: textParts.join(''),
      };
    } catch (error) {
      console.error(`[DEBUG] Image generation error:`, error);
      throw new Error(
        `Failed to generate image: ${error.message}`
      );
    }
  }

  setupHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [
        {
          name: "generate_image",
          description:
            "Generate an image using Google's Gemini API based on a text prompt. Returns the generated image path and any accompanying text.",
          inputSchema: {
            type: "object",
            properties: {
              prompt: {
                type: "string",
                description: "The text prompt describing the image to generate",
              },
            },
            required: ["prompt"],
          },
        },
      ],
    }));

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      if (request.params.name === "generate_image") {
        return await this.handleGenerateImage(request.params.arguments);
      }

      throw new Error(`Unknown tool: ${request.params.name}`);
    });
  }

  async handleGenerateImage(args) {
    const prompt = args.prompt;

    if (typeof prompt !== "string") {
      throw new Error("prompt must be a string");
    }

    if (!prompt) {
      throw new Error("Missing required argument: prompt");
    }

    try {
      const result = await this.generateImage(prompt);

      const content = [];

      // Add text response if available
      if (result.text) {
        content.push({
          type: "text",
          text: result.text,
        });
      }

      // Add image information
      if (result.images && result.images.length > 0) {
        const imageNames = result.images.map(img => img.fileName).join(', ');
        const imagePaths = result.images.map(img => img.path).join('\n');
        content.push({
          type: "text",
          text: `Image generated successfully!\n\nFilename(s): ${imageNames}\n\nFull path(s):\n${imagePaths}\n\nStorage directory: ${this.imageStorageDir}\n\nYou can now use this image path with the post_tweet tool to tweet it!`,
        });
      }

      if (content.length === 0) {
        content.push({
          type: "text",
          text: "Image generated but no content was returned.",
        });
      }

      return { content };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Failed to generate image: ${error.message}`,
          },
        ],
      };
    }
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error("Generate Image MCP Server running on stdio");
    console.error(`Image storage directory: ${this.imageStorageDir}`);
  }
}

const server = new GenerateImageMCPServer();
server.run().catch(console.error);
