#!/usr/bin/env node

import readline from "readline";
import fs from "fs";
import path from "path";
import os from "os";

const CONFIG_DIR = path.join(os.homedir(), ".twitter_cli");
const GEMINI_CONFIG_FILE = path.join(CONFIG_DIR, "gemini.json");

// Ensure config directory exists
function ensureConfigDir() {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  }
}

// Save Gemini config
function saveGeminiConfig(apiKey, imageStorageDir) {
  ensureConfigDir();
  const config = {
    gemini_api_key: apiKey,
    image_storage_dir: imageStorageDir,
  };
  fs.writeFileSync(GEMINI_CONFIG_FILE, JSON.stringify(config, null, 2), { mode: 0o600 });
}

// Load existing Gemini config
function loadGeminiConfig() {
  try {
    if (!fs.existsSync(GEMINI_CONFIG_FILE)) {
      return null;
    }
    const configData = fs.readFileSync(GEMINI_CONFIG_FILE, "utf8");
    return JSON.parse(configData);
  } catch (error) {
    return null;
  }
}

// Prompt for input
function prompt(question, defaultValue = null) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    const promptText = defaultValue
      ? `${question} (default: ${defaultValue}): `
      : `${question}: `;

    rl.question(promptText, (answer) => {
      rl.close();
      resolve(answer || defaultValue);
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
    console.log("=== Google Gemini API Setup ===\n");
    console.log("This will set up Google Gemini API credentials for image generation.\n");
    console.log("You'll need:");
    console.log("1. A Google Cloud account");
    console.log("2. A Gemini API key from Google AI Studio\n");
    console.log("To get your API key:");
    console.log("1. Go to https://aistudio.google.com/apikey");
    console.log("2. Click 'Create API key'");
    console.log("3. Copy your API key\n");

    // Check if config already exists
    const existingConfig = loadGeminiConfig();
    if (existingConfig) {
      console.log("✓ Existing Gemini configuration found.");
      const update = await prompt("Do you want to update it? (y/N)", "n");
      if (update.toLowerCase() !== "y") {
        console.log("Setup cancelled.");
        process.exit(0);
      }
    }

    const apiKey = await promptSecret("Enter your Gemini API Key: ");

    if (!apiKey) {
      console.error("\nError: Gemini API key is required");
      process.exit(1);
    }

    // Default storage directory
    const defaultStorageDir = path.join(CONFIG_DIR, "generated_images");

    console.log(`\nConfigure image storage directory.`);
    console.log(`Images will be saved here when generated.`);
    const imageStorageDir = await prompt(
      "Image storage directory",
      defaultStorageDir
    );

    // Expand home directory if using ~
    const expandedDir = imageStorageDir.replace(/^~/, os.homedir());

    // Create the directory if it doesn't exist
    if (!fs.existsSync(expandedDir)) {
      console.log(`\nCreating directory: ${expandedDir}`);
      fs.mkdirSync(expandedDir, { recursive: true, mode: 0o755 });
    }

    console.log("\nSaving configuration...");
    saveGeminiConfig(apiKey, expandedDir);

    console.log(`\n✓ Gemini API setup complete!`);
    console.log(`✓ API key saved`);
    console.log(`✓ Image storage directory: ${expandedDir}`);
    console.log(`\nConfiguration saved to: ${GEMINI_CONFIG_FILE}`);
    console.log("\nYou can now use the generate-image MCP server!");
    process.exit(0);
  } catch (error) {
    console.error(`\n✗ Setup failed: ${error.message}`);
    process.exit(1);
  }
}

main();
