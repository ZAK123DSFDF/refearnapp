import fs from "fs"
import path from "path"
import crypto from "crypto"

const envPath = path.resolve(".env")

async function run() {
  console.log("\n🗄️ Database Setup & Sync (Self-Hosted Mode)\n")

  if (!fs.existsSync(envPath)) {
    fs.writeFileSync(envPath, "")
  }

  let envContent = fs.readFileSync(envPath, "utf8")

  // --- HELPER FUNCTIONS ---

  // 1. Cleans input by removing surrounding quotes and whitespace
  const cleanInput = (val) => {
    if (!val) return ""
    return val.trim().replace(/^["']|["']$/g, "")
  }

  // 2. Extracts existing values
  const getEnvValue = (key) => {
    const match = envContent.match(new RegExp(`^${key}=["']?(.*?)["']?$`, "m"))
    return match ? match[1] : null
  }

  if (!getEnvValue("ENCRYPTION_KEY")) {
    const key = crypto.randomBytes(32).toString("base64")
    envContent += `\nENCRYPTION_KEY="${key}"`
    console.log(
      "\n🔐 Generated ENCRYPTION_KEY. Add the SAME value to the environment your dashboard container runs with (e.g. Coolify) and back it up. If you lose it, saved Polar tokens cannot be decrypted."
    )
  }

  // --- STEP 1: INPUT COLLECTION ---

  // 1a. DATABASE_URL
  let dbUrl = getEnvValue("DATABASE_URL")
  if (!dbUrl) {
    const inputUrl = prompt("👉 Paste your Database Connection String:")
    if (!inputUrl) process.exit(1)
    dbUrl = cleanInput(inputUrl) // ✨ Cleaned
    envContent += `\nDATABASE_URL="${dbUrl}"`
  }

  // 1b. CURRENCY_API_KEY
  let currencyKey = getEnvValue("CURRENCY_API_KEY")
  if (!currencyKey) {
    console.log("\n💰 Currency API Key is required for live exchange rates.")
    const inputKey = prompt("👉 Paste your CURRENCY_API_KEY:")
    if (inputKey) {
      currencyKey = cleanInput(inputKey) // ✨ Cleaned
      envContent += `\nCURRENCY_API_KEY="${currencyKey}"`
    }
  }

  // 1c. UPSTASH_REDIS_URL
  let redisUrl = getEnvValue("UPSTASH_REDIS_REST_URL")
  if (!redisUrl) {
    const inputUrl = prompt("👉 Paste your UPSTASH_REDIS_REST_URL:")
    if (inputUrl) {
      redisUrl = cleanInput(inputUrl) // ✨ Cleaned
      envContent += `\nUPSTASH_REDIS_REST_URL="${redisUrl}"`
    }
  }

  // 1d. UPSTASH_REDIS_TOKEN
  let redisToken = getEnvValue("UPSTASH_REDIS_REST_TOKEN")
  if (!redisToken) {
    const inputToken = prompt("👉 Paste your UPSTASH_REDIS_REST_TOKEN:")
    if (inputToken) {
      redisToken = cleanInput(inputToken) // ✨ Cleaned
      envContent += `\nUPSTASH_REDIS_REST_TOKEN="${redisToken}"`
    }
  }

  // 1e. SELF_HOSTED FLAG
  if (!envContent.includes("NEXT_PUBLIC_SELF_HOSTED")) {
    envContent += `\nNEXT_PUBLIC_SELF_HOSTED="true"`
  }

  // --- STEP 2: SAVE & EXECUTE ---

  fs.writeFileSync(envPath, envContent.trim() + "\n")
  console.log("✅ .env updated and inputs cleaned.")
}
try {
  await run()
  console.log("✅ Database setup completed successfully!")
  process.exit(0)
} catch (err) {
  console.error("❌ Error during database setup:", err)
  process.exit(1)
}
