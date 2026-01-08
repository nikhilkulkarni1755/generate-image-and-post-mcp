# Quick Setup Guide

This guide will help you set up the Twitter MCP Server in just a few minutes.

## Step 1: Install Dependencies

```bash
cd twitter-package
npm install
```

## Step 2: Get Twitter API Credentials

### A. Create a Twitter App

1. Go to [Twitter Developer Portal](https://developer.twitter.com/en/portal/dashboard)
2. Click "Create Project" (if you don't have one)
3. Create a new App within your project

### B. Configure App Settings

1. Go to your app's **"Settings"** tab
2. Click **"Set up"** under "User authentication settings"
3. Configure:
   - **App permissions**: "Read and write"
   - **Type of App**: "Web App, Automated App or Bot"
   - **Callback URI**: `http://localhost:8085/callback`
   - **Website URL**: Any valid URL (e.g., `https://example.com`)
4. Click **"Save"**

### C. Get Your Credentials

1. Go to **"Keys and tokens"** tab
2. You'll need these credentials:

#### For OAuth 2.0 (Required):
- **Client ID** (under "OAuth 2.0 Client ID and Client Secret")
- **Client Secret** (click "Regenerate" if needed)

#### For OAuth 1.0a (Required for images):
- **API Key** (under "Consumer Keys")
- **API Key Secret**
- **Access Token** (click "Generate" if you don't have one)
- **Access Token Secret**

## Step 3: Run Setup Wizards

### OAuth 2.0 Setup

```bash
npm run setup-oauth2
```

When prompted:
1. Enter your **Client ID**
2. Enter your **Client Secret**
3. Your browser will open - authorize the app
4. You'll see a success message

### OAuth 1.0a Setup

```bash
npm run setup-oauth1
```

When prompted:
1. Enter your **API Key**
2. Enter your **API Key Secret**
3. Enter your **Access Token**
4. Enter your **Access Token Secret**
5. You'll see a success message with your Twitter username

## Step 4: Test the MCP Server

Start the server:

```bash
npm start
```

You should see: `Post Tweet MCP Server running on stdio`

Press `Ctrl+C` to stop.

## Step 5: Configure Claude Desktop

### Find Your Config File

**macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

### Add the MCP Server

Edit the config file and add:

```json
{
  "mcpServers": {
    "twitter": {
      "command": "node",
      "args": [
        "/full/path/to/twitter-package/src/mcp-server/index.js"
      ]
    }
  }
}
```

**Important**: Replace `/full/path/to/twitter-package/` with the actual absolute path.

To find your absolute path:
```bash
# macOS/Linux
pwd

# Windows
cd
```

### Restart Claude Desktop

1. Quit Claude Desktop completely
2. Reopen Claude Desktop
3. The Twitter MCP server will now be available

## Step 6: Try It Out!

In Claude Desktop, try:

```
Post a tweet saying "Hello from Claude! 🤖"
```

Or with an image:

```
Post a tweet "Check this out!" with the image at /path/to/your/image.jpg
```

## Troubleshooting

### "Not authenticated" error
- Make sure you ran both setup commands
- Check that files exist in `~/.twitter_cli/`:
  - `config.json`
  - `tokens.json`
  - `oauth1_tokens.json`

### "Failed to upload media" error
- Verify your app has "Read and write" permissions
- Make sure you completed OAuth 1.0a setup
- Check that your image file path is correct

### Claude Desktop doesn't see the server
- Verify the absolute path in your config is correct
- Make sure you restarted Claude Desktop
- Check Claude Desktop logs for errors

### Browser doesn't open during OAuth 2.0 setup
- Copy the URL from the terminal and paste it in your browser
- Make sure the callback URL in Twitter settings is exactly: `http://localhost:8085/callback`

## Getting Help

- Check the full [README.md](README.md) for detailed documentation
- Review [Twitter API docs](https://developer.twitter.com/en/docs)
- Review [MCP documentation](https://modelcontextprotocol.io/)

## Next Steps

- Explore Claude's capabilities with tweeting
- Set up rate limiting if posting frequently
- Customize the MCP server for your needs

Happy tweeting! 🐦
