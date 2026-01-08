import fs from "fs";
import path from "path";
import os from "os";

export const CONFIG_DIR = path.join(os.homedir(), ".twitter_cli");
export const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");
export const TOKENS_FILE = path.join(CONFIG_DIR, "tokens.json");
export const OAUTH1_TOKENS_FILE = path.join(CONFIG_DIR, "oauth1_tokens.json");

/**
 * Ensure config directory exists with secure permissions
 */
export function ensureConfigDir() {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  }
}

/**
 * Load OAuth 2.0 config (client_id, client_secret)
 */
export function loadConfig() {
  try {
    if (!fs.existsSync(CONFIG_FILE)) {
      return null;
    }
    const configData = fs.readFileSync(CONFIG_FILE, "utf8");
    return JSON.parse(configData);
  } catch (error) {
    throw new Error(`Failed to load config: ${error.message}`);
  }
}

/**
 * Save OAuth 2.0 config
 */
export function saveConfig(clientId, clientSecret) {
  ensureConfigDir();
  const config = {
    client_id: clientId,
    client_secret: clientSecret,
  };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), { mode: 0o600 });
}

/**
 * Load OAuth 2.0 tokens (access_token, refresh_token, expires_at, scope)
 */
export function loadTokens() {
  try {
    if (!fs.existsSync(TOKENS_FILE)) {
      return null;
    }
    const tokensData = fs.readFileSync(TOKENS_FILE, "utf8");
    return JSON.parse(tokensData);
  } catch (error) {
    throw new Error(`Failed to load tokens: ${error.message}`);
  }
}

/**
 * Save OAuth 2.0 tokens
 */
export function saveTokens(accessToken, refreshToken, expiresIn, scope) {
  ensureConfigDir();
  const expiresAt = Math.floor(Date.now() / 1000) + expiresIn;
  const tokens = {
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_at: expiresAt,
    scope: scope,
  };
  fs.writeFileSync(TOKENS_FILE, JSON.stringify(tokens, null, 2), { mode: 0o600 });
}

/**
 * Load OAuth 1.0a tokens
 */
export function loadOAuth1Tokens() {
  try {
    if (!fs.existsSync(OAUTH1_TOKENS_FILE)) {
      return null;
    }
    const tokensData = fs.readFileSync(OAUTH1_TOKENS_FILE, "utf8");
    return JSON.parse(tokensData);
  } catch (error) {
    throw new Error(`Failed to load OAuth 1.0a tokens: ${error.message}`);
  }
}

/**
 * Save OAuth 1.0a tokens
 */
export function saveOAuth1Tokens(apiKey, apiSecret, accessToken, accessTokenSecret) {
  ensureConfigDir();
  const tokens = {
    oauth1_api_key: apiKey,
    oauth1_api_secret: apiSecret,
    access_token: accessToken,
    access_token_secret: accessTokenSecret,
  };
  fs.writeFileSync(OAUTH1_TOKENS_FILE, JSON.stringify(tokens, null, 2), { mode: 0o600 });
}

/**
 * Check if OAuth 2.0 is configured
 */
export function isOAuth2Configured() {
  const config = loadConfig();
  const tokens = loadTokens();
  return config !== null && tokens !== null;
}

/**
 * Check if OAuth 1.0a is configured
 */
export function isOAuth1Configured() {
  const tokens = loadOAuth1Tokens();
  return tokens !== null &&
         tokens.oauth1_api_key &&
         tokens.oauth1_api_secret &&
         tokens.access_token &&
         tokens.access_token_secret;
}

/**
 * Clear all configurations (logout)
 */
export function clearAllConfig() {
  if (fs.existsSync(CONFIG_FILE)) {
    fs.unlinkSync(CONFIG_FILE);
  }
  if (fs.existsSync(TOKENS_FILE)) {
    fs.unlinkSync(TOKENS_FILE);
  }
  if (fs.existsSync(OAUTH1_TOKENS_FILE)) {
    fs.unlinkSync(OAUTH1_TOKENS_FILE);
  }
}
