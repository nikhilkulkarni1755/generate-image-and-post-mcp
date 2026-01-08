#!/usr/bin/env node

import readline from "readline";
import crypto from "crypto";
import http from "http";
import axios from "axios";
import open from "open";
import fs from "fs";
import path from "path";
import os from "os";

const CONFIG_DIR = path.join(os.homedir(), ".twitter_cli");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");
const TOKENS_FILE = path.join(CONFIG_DIR, "tokens.json");
const REDIRECT_URI = "http://localhost:8085/callback";

// PKCE helper functions
function generateCodeVerifier() {
  return crypto.randomBytes(32).toString("base64url");
}

function generateCodeChallenge(verifier) {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

function generateState() {
  return crypto.randomBytes(32).toString("base64url");
}

// Ensure config directory exists
function ensureConfigDir() {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  }
}

// Save config
function saveConfig(clientId, clientSecret) {
  ensureConfigDir();
  const config = {
    client_id: clientId,
    client_secret: clientSecret,
  };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), { mode: 0o600 });
}

// Save tokens
function saveTokens(accessToken, refreshToken, expiresIn, scope) {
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

// Build authorization URL
function buildAuthUrl(clientId, codeChallenge, state) {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    scope: "tweet.read tweet.write users.read offline.access",
    state: state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  return `https://x.com/i/oauth2/authorize?${params.toString()}`;
}

// Start callback server
function startCallbackServer(expectedState) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, `http://${req.headers.host}`);

      if (url.pathname !== "/callback") {
        res.writeHead(404);
        res.end("Not found");
        return;
      }

      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const error = url.searchParams.get("error");

      if (error) {
        const errorDesc = url.searchParams.get("error_description") || "Unknown error";
        res.writeHead(400, { "Content-Type": "text/html" });
        res.end(`
          <html>
          <body style="font-family: Arial; text-align: center; padding: 50px;">
          <h1>Authorization Failed</h1>
          <p><strong>${error}</strong></p>
          <p>${errorDesc}</p>
          <p>You can close this window and try again.</p>
          </body>
          </html>
        `);
        server.close();
        reject(new Error(`${error}: ${errorDesc}`));
        return;
      }

      if (!code) {
        res.writeHead(400, { "Content-Type": "text/html" });
        res.end("<html><body><h1>Error</h1><p>No authorization code received</p></body></html>");
        server.close();
        reject(new Error("No authorization code received"));
        return;
      }

      if (state !== expectedState) {
        res.writeHead(403, { "Content-Type": "text/html" });
        res.end("<html><body><h1>Error</h1><p>State mismatch - authentication failed</p></body></html>");
        server.close();
        reject(new Error("State mismatch - CSRF attack detected"));
        return;
      }

      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(`
        <html>
        <body style="font-family: Arial; text-align: center; padding: 50px;">
        <h1>Success!</h1>
        <p>You have successfully authenticated with Twitter.</p>
        <p>You can close this window and return to your terminal.</p>
        </body>
        </html>
      `);

      server.close();
      resolve(code);
    });

    server.listen(8085, () => {
      console.log("Waiting for authorization callback on http://localhost:8085/callback...");
    });

    // Timeout after 5 minutes
    setTimeout(() => {
      server.close();
      reject(new Error("Authorization callback timeout"));
    }, 300000);
  });
}

// Exchange code for tokens
async function exchangeCodeForTokens(code, codeVerifier, clientId, clientSecret) {
  try {
    const response = await axios.post(
      "https://api.x.com/2/oauth2/token",
      new URLSearchParams({
        code: code,
        grant_type: "authorization_code",
        redirect_uri: REDIRECT_URI,
        code_verifier: codeVerifier,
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

    return response.data;
  } catch (error) {
    throw new Error(`Failed to exchange code for tokens: ${error.response?.data?.error || error.message}`);
  }
}

// Get user info
async function getUserInfo(accessToken) {
  try {
    const response = await axios.get("https://api.x.com/2/users/me", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    return response.data.data;
  } catch (error) {
    throw new Error(`Failed to get user info: ${error.response?.data?.detail || error.message}`);
  }
}

// Prompt for input
function prompt(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function promptSecret(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    process.stdout.write(question);

    // Hide input
    process.stdin.setRawMode(true);
    let secret = "";

    process.stdin.on("data", (char) => {
      char = char.toString();

      if (char === "\n" || char === "\r" || char === "\u0004") {
        // Enter pressed
        process.stdin.setRawMode(false);
        process.stdin.pause();
        console.log("");
        rl.close();
        resolve(secret);
      } else if (char === "\u0003") {
        // Ctrl-C
        process.stdin.setRawMode(false);
        process.exit();
      } else if (char === "\u007f") {
        // Backspace
        secret = secret.slice(0, -1);
      } else {
        secret += char;
      }
    });
  });
}

// Main setup function
async function main() {
  try {
    console.log("=== Twitter OAuth 2.0 Setup ===\n");
    console.log("This will set up OAuth 2.0 credentials for posting tweets.\n");
    console.log("You'll need:");
    console.log("1. A Twitter Developer account (https://developer.twitter.com)");
    console.log("2. A Twitter app with OAuth 2.0 enabled");
    console.log("3. Your Client ID and Client Secret\n");

    const clientId = await prompt("Enter your Client ID: ");
    const clientSecret = await promptSecret("Enter your Client Secret: ");

    if (!clientId || !clientSecret) {
      console.error("\nError: Client ID and Client Secret are required");
      process.exit(1);
    }

    console.log("\nSaving credentials...");
    saveConfig(clientId, clientSecret);

    console.log("Generating PKCE challenge...");
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = generateCodeChallenge(codeVerifier);
    const state = generateState();

    const authUrl = buildAuthUrl(clientId, codeChallenge, state);

    console.log("\nOpening browser for authentication...");
    console.log(`If browser doesn't open, visit: ${authUrl}\n`);

    await open(authUrl);

    const authorizationCode = await startCallbackServer(state);

    console.log("\nExchanging authorization code for tokens...");
    const tokenData = await exchangeCodeForTokens(
      authorizationCode,
      codeVerifier,
      clientId,
      clientSecret
    );

    saveTokens(
      tokenData.access_token,
      tokenData.refresh_token,
      tokenData.expires_in,
      tokenData.scope || ""
    );

    console.log("Retrieving user information...");
    const userInfo = await getUserInfo(tokenData.access_token);
    const username = userInfo.username || "user";

    console.log(`\n✓ Successfully authenticated as @${username}`);
    console.log(`✓ OAuth 2.0 setup complete!`);
    console.log(`\nCredentials saved to: ${CONFIG_DIR}`);
    process.exit(0);
  } catch (error) {
    console.error(`\n✗ Setup failed: ${error.message}`);
    process.exit(1);
  }
}

main();
