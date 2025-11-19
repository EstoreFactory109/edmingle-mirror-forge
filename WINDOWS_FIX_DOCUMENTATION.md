# Windows Compatibility Fix Documentation

## Overview
This document describes the changes made to fix Windows compatibility issues in the project.

## Issue
The project's npm scripts were using Unix/Linux-style environment variable syntax (`VAR=value command`), which does not work on Windows PowerShell/CMD. This caused the `dev` and `start` scripts to fail with the error:
```
'DOTENV_CONFIG_PATH' is not recognized as an internal or external command
```

## Files Modified

### 1. `package.json`
**Location:** `edmingle-mirror-forge/package.json`

**Changes Made:**
- Updated the `dev` script from:
  ```json
  "dev": "DOTENV_CONFIG_PATH=server/.env tsx watch server/src/index.ts"
  ```
  to:
  ```json
  "dev": "cross-env DOTENV_CONFIG_PATH=server/.env tsx watch server/src/index.ts"
  ```

- Updated the `start` script from:
  ```json
  "start": "DOTENV_CONFIG_PATH=server/.env node -r tsconfig-paths/register server/dist/index.js"
  ```
  to:
  ```json
  "start": "cross-env DOTENV_CONFIG_PATH=server/.env node -r tsconfig-paths/register server/dist/index.js"
  ```

- Added `cross-env` to `devDependencies`:
  ```json
  "cross-env": "^7.0.3"
  ```

## Solution
The `cross-env` package was introduced to provide cross-platform environment variable support. This package ensures that environment variables are set correctly on Windows, macOS, and Linux systems.

## Installation
After the changes, run:
```bash
npm install
```
or
```bash
pnpm install
```

## Usage
The scripts now work on all platforms:
- `npm run dev` or `pnpm dev` - Starts the development server
- `npm start` or `pnpm start` - Starts the production server

## Date
November 18, 2025

