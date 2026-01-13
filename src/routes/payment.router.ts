import express from "express";
import {
  processPaymentezPayment,
  refundPaymentezPayment,
  listUserCards,
  deleteUserCard,
  requestPaymentVerification,
  listUserTransactions
} from "../controllers/payment.controller";

const router = express.Router();

router.post("/paymentez/charge", processPaymentezPayment);
router.post("/paymentez/refund", refundPaymentezPayment);
router.post("/paymentez/verify-code", requestPaymentVerification);
router.get("/paymentez/cards/:userId", listUserCards);
router.get("/paymentez/transactions/:userId", listUserTransactions);
router.delete("/paymentez/cards/:userId/:token", deleteUserCard);

export default router;
