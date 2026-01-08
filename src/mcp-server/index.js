#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import axios from "axios";
import fs from "fs";
import path from "path";
import os from "os";
import OAuth from "oauth-1.0a";
import crypto from "crypto";
import FormData from "form-data";

class PostTweetMCPServer {
  constructor() {
    this.server = new Server(
      {
        name: "post-tweet-mcp-server",
        version: "1.0.0",
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.configDir = path.join(os.homedir(), ".twitter_cli");
    this.configPath = path.join(this.configDir, "config.json");
    this.tokensPath = path.join(this.configDir, "tokens.json");
    this.oauth1TokensPath = path.join(this.configDir, "oauth1_tokens.json");

    this.setupHandlers();
  }

  loadConfig() {
    try {
      const configData = fs.readFileSync(this.configPath, "utf8");
      return JSON.parse(configData);
    } catch (error) {
      throw new Error(
        `Failed to load config from ${this.configPath}: ${error.message}. Run 'npm run setup-oauth2' first.`
      );
    }
  }

  loadTokens() {
    try {
      const tokensData = fs.readFileSync(this.tokensPath, "utf8");
      return JSON.parse(tokensData);
    } catch (error) {
      return null;
    }
  }

  saveTokens(tokens) {
    try {
      fs.mkdirSync(this.configDir, { recursive: true, mode: 0o700 });
      fs.writeFileSync(this.tokensPath, JSON.stringify(tokens, null, 2), {
        mode: 0o600,
      });
    } catch (error) {
      throw new Error(`Failed to save tokens: ${error.message}`);
    }
  }

  loadOAuth1Tokens() {
    try {
      const tokensData = fs.readFileSync(this.oauth1TokensPath, "utf8");
      return JSON.parse(tokensData);
    } catch (error) {
      return null;
    }
  }

  isTokenExpired(expiresAt) {
    const currentTime = Math.floor(Date.now() / 1000);
    return currentTime >= expiresAt - 60;
  }

  async refreshAccessToken(refreshToken, clientId, clientSecret) {
    try {
      const response = await axios.post(
        "https://api.x.com/2/oauth2/token",
        new URLSearchParams({
          refresh_token: refreshToken,
          grant_type: "refresh_token",
        }),
        {
          auth: {
            username: clientId,
            password: clientSecret,
          },
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
        }
      );

      const tokenData = response.data;
      const expiresAt = Math.floor(Date.now() / 1000) + tokenData.expires_in;

      const tokens = {
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token || refreshToken,
        expires_at: expiresAt,
        scope: tokenData.scope,
      };

      this.saveTokens(tokens);
      return tokenData.access_token;
    } catch (error) {
      throw new Error(
        `Failed to refresh token: ${error.response?.data?.error || error.message}`
      );
    }
  }

  async getValidAccessToken() {
    const tokens = this.loadTokens();

    if (!tokens) {
      throw new Error("Not authenticated. Run 'npm run setup-oauth2' first.");
    }

    if (!this.isTokenExpired(tokens.expires_at)) {
      return tokens.access_token;
    }

    const config = this.loadConfig();
    return await this.refreshAccessToken(
      tokens.refresh_token,
      config.client_id,
      config.client_secret
    );
  }

  async uploadMedia(imagePath) {
    try {
      const imageData = fs.readFileSync(imagePath);

      console.error(`[DEBUG] Image file size: ${imageData.length} bytes`);
      console.error(`[DEBUG] Using OAuth 1.0a for media upload`);

      const oauth1Creds = this.loadOAuth1Tokens();

      if (!oauth1Creds) {
        throw new Error(
          `OAuth 1.0a credentials not found. Run 'npm run setup-oauth1' first.`
        );
      }

      if (!oauth1Creds.oauth1_api_key || !oauth1Creds.oauth1_api_secret) {
        throw new Error(
          `Missing oauth1_api_key or oauth1_api_secret. Run 'npm run setup-oauth1' first.`
        );
      }

      if (!oauth1Creds.access_token || !oauth1Creds.access_token_secret) {
        throw new Error(
          `Missing access_token or access_token_secret. Run 'npm run setup-oauth1' first.`
        );
      }

      const oauth = new OAuth({
        consumer: {
          key: oauth1Creds.oauth1_api_key,
          secret: oauth1Creds.oauth1_api_secret,
        },
        signature_method: "HMAC-SHA1",
        hash_function(base_string, key) {
          return crypto
            .createHmac("sha1", key)
            .update(base_string)
            .digest("base64");
        },
      });

      const token = {
        key: oauth1Creds.access_token,
        secret: oauth1Creds.access_token_secret,
      };

      const requestData = {
        url: "https://upload.twitter.com/1.1/media/upload.json",
        method: "POST",
      };

      const authHeader = oauth.toHeader(oauth.authorize(requestData, token));

      const formData = new FormData();
      formData.append('media', imageData, {
        filename: path.basename(imagePath),
        contentType: 'application/octet-stream',
      });

      const response = await axios.post(
        requestData.url,
        formData,
        {
          headers: {
            ...authHeader,
            ...formData.getHeaders(),
          },
          maxBodyLength: Infinity,
          maxContentLength: Infinity,
        }
      );

      console.error(`[DEBUG] Upload successful! Media ID: ${response.data.media_id_string}`);
      return response.data.media_id_string;
    } catch (error) {
      console.error(`[DEBUG] Upload failed with status: ${error.response?.status}`);
      console.error(`[DEBUG] Error response:`, JSON.stringify(error.response?.data, null, 2));

      throw new Error(
        `Failed to upload media: ${error.response?.data?.errors?.[0]?.message || error.response?.data?.detail || error.message}`
      );
    }
  }

  async postTweet(text, accessToken, mediaIds = []) {
    try {
      const tweetData = { text };

      if (mediaIds.length > 0) {
        tweetData.media = {
          media_ids: mediaIds,
        };
      }

      const response = await axios.post(
        "https://api.x.com/2/tweets",
        tweetData,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
        }
      );

      return response.data.data;
    } catch (error) {
      throw new Error(
        `Failed to post tweet: ${error.response?.data?.detail || error.message}`
      );
    }
  }

  async getUserInfo(accessToken) {
    try {
      const response = await axios.get("https://api.x.com/2/users/me", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      return response.data.data;
    } catch (error) {
      throw new Error(
        `Failed to get user info: ${error.response?.data?.detail || error.message}`
      );
    }
  }

  getTweetUrl(tweetId, username) {
    return `https://x.com/${username}/status/${tweetId}`;
  }

  setupHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [
        {
          name: "post_tweet",
          description:
            "Post a tweet to Twitter/X using OAuth 2.0 with optional images. Returns the tweet URL and ID. Can include up to 4 images.",
          inputSchema: {
            type: "object",
            properties: {
              text: {
                type: "string",
                description: "The tweet text to post (max 280 characters)",
                maxLength: 280,
              },
              image_paths: {
                type: "array",
                description: "Optional array of image file paths to attach to the tweet (max 4 images)",
                items: {
                  type: "string",
                },
                maxItems: 4,
              },
            },
            required: ["text"],
          },
        },
      ],
    }));

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      if (request.params.name === "post_tweet") {
        return await this.handlePostTweet(request.params.arguments);
      }

      throw new Error(`Unknown tool: ${request.params.name}`);
    });
  }

  async handlePostTweet(args) {
    const text = args.text;
    const imagePaths = args.image_paths || [];

    if (typeof text !== "string") {
      throw new Error("text must be a string");
    }

    if (!text) {
      throw new Error("Missing required argument: text");
    }

    if (imagePaths.length > 4) {
      throw new Error("Maximum 4 images allowed per tweet");
    }

    try {
      const accessToken = await this.getValidAccessToken();

      const mediaIds = [];
      if (imagePaths.length > 0) {
        for (const imagePath of imagePaths) {
          if (!fs.existsSync(imagePath)) {
            throw new Error(`Image file not found: ${imagePath}`);
          }
          const mediaId = await this.uploadMedia(imagePath);
          mediaIds.push(mediaId);
        }
      }

      const result = await this.postTweet(text, accessToken, mediaIds);
      const tweetId = result.id;

      const userInfo = await this.getUserInfo(accessToken);
      const username = userInfo.username || "unknown";

      const tweetUrl = this.getTweetUrl(tweetId, username);

      const successMessage = mediaIds.length > 0
        ? `Tweet posted successfully with ${mediaIds.length} image(s)!\nURL: ${tweetUrl}\nID: ${tweetId}`
        : `Tweet posted successfully!\nURL: ${tweetUrl}\nID: ${tweetId}`;

      return {
        content: [
          {
            type: "text",
            text: successMessage,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Failed to post tweet: ${error.message}`,
          },
        ],
      };
    }
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error("Post Tweet MCP Server running on stdio");
  }
}

const server = new PostTweetMCPServer();
server.run().catch(console.error);
