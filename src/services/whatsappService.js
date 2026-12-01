const axios = require("axios");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");

const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
const WHATSAPP_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const OTP_TEMPLATE = process.env.WHATSAPP_OTP_TEMPLATE || process.env.WHATSAPP_OTP_TEMPLATE_NAME || "nokk_login_otp";
const WHATSAPP_API_VERSION = process.env.WHATSAPP_API_VERSION || "v21.0";
const WHATSAPP_OTP_LANGUAGE = process.env.WHATSAPP_OTP_LANGUAGE || "en";

// PAUSED: Meta WhatsApp OTP is temporarily paused in favour of Google Sign-In.
// Re-enable by setting WHATSAPP_OTP_PAUSED = false (or removing this guard)
// and restoring the env var assertion below.
const WHATSAPP_OTP_PAUSED = true;

/* --- Paused while Meta WhatsApp OTP is disabled ---
if (!WHATSAPP_PHONE_NUMBER_ID || !WHATSAPP_ACCESS_TOKEN) {
  throw new Error(
    "FATAL: WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN env vars must be set"
  );
}
-------------------------------------------------- */

const WHATSAPP_API_URL = `https://graph.facebook.com/${WHATSAPP_API_VERSION}/${WHATSAPP_PHONE_NUMBER_ID}/messages`;

/**
 * Normalizes a phone number to E.164 without '+'
 * - Strips '+', spaces, hyphens
 * - If number doesn't start with country code and is 10 digits, assumes India prefix '91'
 */
function normalizePhoneNumber(phone) {
  if (typeof phone !== "string") {
    phone = String(phone);
  }
  let cleaned = phone.replace(/[+\s-]/g, "");
  if (cleaned.length === 10 && /^\d+$/.test(cleaned)) {
    cleaned = "91" + cleaned;
  }
  return cleaned;
}

/**
 * Sends a template WhatsApp message to a phone number using Meta Cloud API
 */
async function sendWhatsAppTemplate(toPhone, otp) {
  if (WHATSAPP_OTP_PAUSED) {
    throw new Error("WhatsApp OTP service is temporarily paused");
  }
  const normalizedPhone = normalizePhoneNumber(toPhone);

  if (process.env.NODE_ENV !== "production") {
    console.log(`[WhatsApp Service] Sending template '${OTP_TEMPLATE}' (${WHATSAPP_OTP_LANGUAGE}) to ${normalizedPhone} with OTP: "${otp}"`);
  } else {
    console.log(`[WhatsApp Service] Sending template '${OTP_TEMPLATE}' to ${normalizedPhone}`);
  }

  try {
    const response = await axios.post(
      WHATSAPP_API_URL,
      {
        messaging_product: "whatsapp",
        to: normalizedPhone,
        type: "template",
        template: {
          name: OTP_TEMPLATE,
          language: {
            code: WHATSAPP_OTP_LANGUAGE,
          },
          components: [
            {
              type: "body",
              parameters: [
                {
                  type: "text",
                  text: String(otp),
                },
              ],
            },
            {
              type: "button",
              sub_type: "url",
              index: "0",
              parameters: [
                {
                  type: "text",
                  text: String(otp),
                },
              ],
            },
          ],
        },
      },
      {
        headers: {
          Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
          "Content-Type": "application/json",
        },
      }
    );

    const messageId = response.data?.messages?.[0]?.id;
    if (!messageId) {
      throw new Error("Invalid response format from Meta API: missing message ID");
    }
    return messageId;
  } catch (error) {
    // If template has only body component and no button, fallback to body-only component
    if (error.response?.data?.error?.code === 132000 || error.response?.data?.error?.message?.includes("button")) {
      try {
        console.warn("[WhatsApp Service] Retrying with body-only component format...");
        const fallbackRes = await axios.post(
          WHATSAPP_API_URL,
          {
            messaging_product: "whatsapp",
            to: normalizedPhone,
            type: "template",
            template: {
              name: OTP_TEMPLATE,
              language: {
                code: WHATSAPP_OTP_LANGUAGE,
              },
              components: [
                {
                  type: "body",
                  parameters: [
                    {
                      type: "text",
                      text: String(otp),
                    },
                  ],
                },
              ],
            },
          },
          {
            headers: {
              Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
              "Content-Type": "application/json",
            },
          }
        );
        const fallbackMsgId = fallbackRes.data?.messages?.[0]?.id;
        if (fallbackMsgId) return fallbackMsgId;
      } catch (fbErr) {
        console.error("[WhatsApp Service Error] Fallback also failed:", fbErr.response?.data || fbErr.message);
      }
    }

    if (error.response) {
      console.error(
        "[WhatsApp Service Error] Meta API error payload:",
        JSON.stringify(error.response.data, null, 2)
      );
    } else {
      console.error("[WhatsApp Service Error]:", error.message);
    }
    throw new Error(`Failed to send WhatsApp message: ${error.response?.data?.error?.message || error.message}`);
  }
}

/**
 * Generates a 6-digit OTP, hashes it, sends it via WhatsApp, and returns the hash and message ID.
 */
async function generateAndSendOtp(phone) {
  if (WHATSAPP_OTP_PAUSED) {
    throw new Error("WhatsApp OTP service is temporarily paused");
  }
  // Generate a random 6-digit OTP as a string
  const otp = String(crypto.randomInt(100000, 999999));
  
  // Hash it
  const otpHash = await bcrypt.hash(otp, 10);
  
  // Send via WhatsApp template
  const messageId = await sendWhatsAppTemplate(phone, otp);
  
  return { otpHash, messageId };
}

/**
 * Verifies a plain OTP against a stored hash
 */
async function verifyOtpHash(plainOtp, storedHash) {
  if (!storedHash) {
    return false;
  }
  try {
    return await bcrypt.compare(String(plainOtp).trim(), storedHash);
  } catch (err) {
    console.error("[WhatsApp Service] Error during OTP comparison:", err.message);
    return false;
  }
}

module.exports = {
  sendWhatsAppTemplate,
  generateAndSendOtp,
  verifyOtpHash,
};
