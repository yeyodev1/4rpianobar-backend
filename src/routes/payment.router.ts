import express from "express";
import {
  processPaymentezPayment,
  refundPaymentezPayment,
  listUserCards,
  deleteUserCard,
  requestPaymentVerification,
  listUserTransactions,
  verifyPaymentezOTP,
  initPaymentezReference,
  savePaymentezTransaction,
  receivePaymentezWebhook
} from "../controllers/payment.controller";

const router = express.Router();

router.post("/paymentez/charge", processPaymentezPayment);
router.post("/paymentez/refund", refundPaymentezPayment);
router.post("/paymentez/verify-code", requestPaymentVerification);
router.post("/paymentez/verify-otp", verifyPaymentezOTP);
router.post("/paymentez/init-reference", initPaymentezReference);
router.post("/paymentez/save-transaction", savePaymentezTransaction);
router.get("/paymentez/cards/:userId", listUserCards);
router.get("/paymentez/transactions/:userId", listUserTransactions);
router.delete("/paymentez/cards/:userId/:token", deleteUserCard);
router.post("/paymentez/webhook", receivePaymentezWebhook);

export default router;



