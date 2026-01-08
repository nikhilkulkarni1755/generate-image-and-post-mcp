#!/usr/bin/env node

import readline from "readline";
import fs from "fs";
import path from "path";
import os from "os";
import axios from "axios";
import OAuth from "oauth-1.0a";
import crypto from "crypto";

const CONFIG_DIR = path.join(os.homedir(), ".twitter_cli");
const OAUTH1_TOKENS_FILE = path.join(CONFIG_DIR, "oauth1_tokens.json");

// Ensure config directory exists
function ensureConfigDir() {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  }
}

// Save OAuth 1.0a tokens
function saveOAuth1Tokens(apiKey, apiSecret, accessToken, accessTokenSecret) {
  ensureConfigDir();
  const tokens = {
    oauth1_api_key: apiKey,
    oauth1_api_secret: apiSecret,
    access_token: accessToken,
    access_token_secret: accessTokenSecret,
  };
  fs.writeFileSync(OAUTH1_TOKENS_FILE, JSON.stringify(tokens, null, 2), { mode: 0o600 });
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

// Verify OAuth 1.0a credentials
async function verifyCredentials(apiKey, apiSecret, accessToken, accessTokenSecret) {
  try {
    const oauth = new OAuth({
      consumer: {
        key: apiKey,
        secret: apiSecret,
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
      key: accessToken,
      secret: accessTokenSecret,
    };

    const requestData = {
      url: "https://api.twitter.com/1.1/account/verify_credentials.json",
      method: "GET",
    };

    const authHeader = oauth.toHeader(oauth.authorize(requestData, token));

    const response = await axios.get(requestData.url, {
      headers: authHeader,
    });

    return {
      valid: true,
      username: response.data.screen_name,
      name: response.data.name,
    };
  } catch (error) {
    return {
      valid: false,
      error: error.response?.data?.errors?.[0]?.message || error.message,
    };
  }
}

// Main setup function
async function main() {
  try {
    console.log("=== Twitter OAuth 1.0a Setup ===\n");
    console.log("This will set up OAuth 1.0a credentials for media uploads.\n");
    console.log("You'll need:");
    console.log("1. A Twitter Developer account (https://developer.twitter.com)");
    console.log("2. A Twitter app");
    console.log("3. Your API Key and API Key Secret (Consumer Key/Secret)");
    console.log("4. Your Access Token and Access Token Secret\n");
    console.log("To find these credentials:");
    console.log("1. Go to https://developer.twitter.com/en/portal/dashboard");
    console.log("2. Select your app");
    console.log("3. Go to 'Keys and tokens' tab");
    console.log("4. Under 'Authentication Tokens', you'll find:");
    console.log("   - API Key (Consumer Key)");
    console.log("   - API Key Secret (Consumer Secret)");
    console.log("   - Access Token");
    console.log("   - Access Token Secret\n");

    const apiKey = await prompt("Enter your API Key (Consumer Key): ");
    const apiSecret = await promptSecret("Enter your API Key Secret (Consumer Secret): ");
    const accessToken = await prompt("Enter your Access Token: ");
    const accessTokenSecret = await promptSecret("Enter your Access Token Secret: ");

    if (!apiKey || !apiSecret || !accessToken || !accessTokenSecret) {
      console.error("\nError: All credentials are required");
      process.exit(1);
    }

    console.log("\nVerifying credentials...");
    const verification = await verifyCredentials(apiKey, apiSecret, accessToken, accessTokenSecret);

    if (!verification.valid) {
      console.error(`\n✗ Credential verification failed: ${verification.error}`);
      console.error("\nPlease check your credentials and try again.");
      process.exit(1);
    }

    console.log(`✓ Credentials verified for @${verification.username} (${verification.name})`);

    console.log("\nSaving credentials...");
    saveOAuth1Tokens(apiKey, apiSecret, accessToken, accessTokenSecret);

    console.log(`\n✓ Successfully authenticated as @${verification.username}`);
    console.log(`✓ OAuth 1.0a setup complete!`);
    console.log(`\nCredentials saved to: ${OAUTH1_TOKENS_FILE}`);
    console.log("\nYou can now use the MCP server to post tweets with images!");
    process.exit(0);
  } catch (error) {
    console.error(`\n✗ Setup failed: ${error.message}`);
    process.exit(1);
  }
}

main();
