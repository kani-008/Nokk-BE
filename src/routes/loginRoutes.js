const express = require("express");
const router = express.Router();
const {
  // PAUSED: Meta WhatsApp OTP handlers paused in favour of Google Sign-In
  // sendLoginOtp,
  // verifyLoginOtp,
  // otpgenerate,
  // otpverify,
  // registerOtpCreate,
  setpassword,
  getlogin,
  register,
  checkPhone,
  refreshAccessToken,
  logout,
  reactivate,
  googleLogin,
  googleLinkConfirm,
} = require("../controllers/loginController.js");
const { loginLimiter } = require("../middleware/ratelimiter.js");
const authenticate = require("../middleware/auth.js");

const whatsappOtpPaused = (req, res) =>
  res.status(503).json({
    success: false,
    message: "WhatsApp OTP authentication is temporarily paused. Please sign in with Google.",
  });

// ── Password & Direct Login ──────────────────────────────────────
router.post("/user-login", loginLimiter, getlogin);
router.post("/register", loginLimiter, register);
router.post("/refresh-token", refreshAccessToken);
router.post("/reset-password", loginLimiter, setpassword);
router.post("/check-phone", loginLimiter, checkPhone);

// ── WhatsApp OTP Login & Verification Endpoints (PAUSED) ─────────
router.post("/otp-login-send", loginLimiter, whatsappOtpPaused);
router.post("/otp-login-verify", loginLimiter, whatsappOtpPaused);
router.post("/otp-create", loginLimiter, whatsappOtpPaused);
router.post("/otp-verify", loginLimiter, whatsappOtpPaused);
router.post("/register-otp", loginLimiter, whatsappOtpPaused);
// router.post("/otp-login-send", loginLimiter, sendLoginOtp);
// router.post("/otp-login-verify", loginLimiter, verifyLoginOtp);
// router.post("/otp-create", loginLimiter, otpgenerate);
// router.post("/otp-verify", loginLimiter, otpverify);
// router.post("/register-otp", loginLimiter, registerOtpCreate);

// ── Auth Management & OAuth ──────────────────────────────────────
router.post("/logout", authenticate, logout);
router.post("/reactivate", loginLimiter, reactivate);
router.post("/google-login", loginLimiter, googleLogin);
router.post("/google-link-confirm", loginLimiter, googleLinkConfirm);

module.exports = router;
